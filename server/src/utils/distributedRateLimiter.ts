import type { SqliteKvBackend } from '../sqliteStore.js';

export interface RateLimitBucket {
  count: number;
  blockedUntil?: number;
  lastAttempt?: number;
}

export interface DistributedLimiterRedisHook {
  publishUpdate?: (namespace: string, key: string, bucket: RateLimitBucket | null) => void;
}

export class DistributedRateLimiter {
  private readonly namespace: string;
  private readonly kvKey: string;
  private readonly maxEntries: number;
  private readonly buckets = new Map<string, RateLimitBucket>();
  private kvBackend: SqliteKvBackend | null = null;
  private redisHook: DistributedLimiterRedisHook | null = null;

  constructor(opts: { namespace: string; kvKey?: string; maxEntries?: number }) {
    this.namespace = opts.namespace;
    this.kvKey = opts.kvKey || `ratelimit_${opts.namespace}_v1`;
    this.maxEntries = opts.maxEntries ?? 2000;
  }

  attachKvBackend(backend: SqliteKvBackend): void {
    this.kvBackend = backend;
    if (!backend.isActive()) return;
    const saved = backend.get<Record<string, RateLimitBucket>>(this.kvKey);
    if (saved && typeof saved === 'object') {
      const now = Date.now();
      for (const [k, entry] of Object.entries(saved)) {
        if (!entry || typeof entry !== 'object') continue;
        // Skip expired lockouts older than 1 hour
        if (entry.blockedUntil && entry.blockedUntil < now) continue;
        if (entry.lastAttempt && now - entry.lastAttempt > 60 * 60 * 1000) continue;
        this.buckets.set(k, {
          count: Number(entry.count || 0),
          blockedUntil: entry.blockedUntil,
          lastAttempt: entry.lastAttempt,
        });
      }
      this.persist();
    }
  }

  attachRedisHook(hook: DistributedLimiterRedisHook): void {
    this.redisHook = hook;
  }

  applyRemoteUpdate(key: string, bucket: RateLimitBucket | null): void {
    if (!key) return;
    if (!bucket) {
      this.buckets.delete(key);
    } else {
      this.buckets.set(key, bucket);
    }
  }

  private persist(): void {
    if (!this.kvBackend?.isActive()) return;
    const obj: Record<string, RateLimitBucket> = {};
    for (const [k, v] of this.buckets.entries()) {
      obj[k] = v;
    }
    this.kvBackend.set(this.kvKey, obj);
  }

  check(key: string, now = Date.now()): { allowed: boolean; retryAfterSeconds?: number } {
    const entry = this.buckets.get(key);
    if (entry && entry.blockedUntil && entry.blockedUntil > now) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((entry.blockedUntil - now) / 1000),
      };
    }
    return { allowed: true };
  }

  recordFailure(
    key: string,
    maxAttempts: number,
    lockoutMs: number,
    now = Date.now()
  ): RateLimitBucket {
    const clampedMax = Math.max(1, maxAttempts);
    const entry = this.buckets.get(key) || { count: 0 };
    entry.count += 1;
    entry.lastAttempt = now;
    if (entry.count >= clampedMax) {
      entry.blockedUntil = now + Math.max(1000, lockoutMs);
      entry.count = 0;
    }
    if (this.buckets.size >= this.maxEntries && !this.buckets.has(key)) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey) this.buckets.delete(oldestKey);
    }
    this.buckets.set(key, entry);
    this.persist();
    this.redisHook?.publishUpdate?.(this.namespace, key, entry);
    return entry;
  }

  clear(key: string): void {
    if (this.buckets.delete(key)) {
      this.persist();
      this.redisHook?.publishUpdate?.(this.namespace, key, null);
    }
  }

  pruneExpired(now = Date.now()): number {
    let removed = 0;
    for (const [key, entry] of this.buckets.entries()) {
      const expiredLock = entry.blockedUntil && entry.blockedUntil < now;
      const staleAttempt = entry.lastAttempt && now - entry.lastAttempt > 60 * 60 * 1000;
      if (expiredLock || staleAttempt) {
        this.buckets.delete(key);
        removed += 1;
      }
    }
    if (removed > 0) this.persist();
    return removed;
  }

  size(): number {
    return this.buckets.size;
  }
}
