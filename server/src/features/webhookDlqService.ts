import crypto from 'crypto';
import type { Express, RequestHandler, Response } from 'express';
import type { SqliteKvBackend } from '../sqliteStore.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import { validateExternalWebhookUrl } from '../utils/adminAuth.js';

export interface WebhookDlqItem {
  id: string;
  source: string;
  url: string;
  payload: unknown;
  attempts: number;
  lastError: string;
  lastStatus?: number;
  createdAt: string;
  lastAttemptAt: string;
}

const KV_KEY = 'webhook_dlq_v1';
const MAX_DLQ_ITEMS = 200;

export class WebhookDlqStore {
  private items: WebhookDlqItem[] = [];
  private kvBackend: SqliteKvBackend | null = null;

  attachKvBackend(backend: SqliteKvBackend): void {
    this.kvBackend = backend;
    if (!backend.isActive()) return;
    const saved = backend.get<WebhookDlqItem[]>(KV_KEY);
    if (Array.isArray(saved)) {
      this.items = saved.slice(0, MAX_DLQ_ITEMS);
    } else if (this.items.length > 0) {
      backend.set(KV_KEY, this.items);
    }
  }

  private persist(): void {
    if (this.kvBackend?.isActive()) {
      this.kvBackend.set(KV_KEY, this.items);
    }
  }

  list(): WebhookDlqItem[] {
    return [...this.items];
  }

  enqueue(input: Omit<WebhookDlqItem, 'id' | 'createdAt' | 'lastAttemptAt'>): WebhookDlqItem {
    const nowIso = new Date().toISOString();
    const record: WebhookDlqItem = {
      id: `dlq-${crypto.randomUUID().slice(0, 12)}`,
      source: String(input.source || 'webhook').slice(0, 64),
      url: String(input.url || '').slice(0, 500),
      payload: input.payload,
      attempts: Math.max(1, Number(input.attempts || 1)),
      lastError: String(input.lastError || 'Teslimat başarısız').slice(0, 240),
      ...(typeof input.lastStatus === 'number' ? { lastStatus: input.lastStatus } : {}),
      createdAt: nowIso,
      lastAttemptAt: nowIso,
    };
    this.items.unshift(record);
    if (this.items.length > MAX_DLQ_ITEMS) {
      this.items = this.items.slice(0, MAX_DLQ_ITEMS);
    }
    this.persist();
    return record;
  }

  remove(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((i) => i.id !== id);
    if (this.items.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  getById(id: string): WebhookDlqItem | undefined {
    return this.items.find((i) => i.id === id);
  }

  updateAttempt(id: string, errMsg: string, status?: number): WebhookDlqItem | undefined {
    const target = this.items.find((i) => i.id === id);
    if (!target) return undefined;
    target.attempts += 1;
    target.lastError = String(errMsg || 'Tekrar deneme başarısız').slice(0, 240);
    target.lastAttemptAt = new Date().toISOString();
    if (typeof status === 'number') target.lastStatus = status;
    this.persist();
    return target;
  }
}

export async function dispatchWebhookWithRetry(opts: {
  source: string;
  url: string;
  payload: unknown;
  headers?: Record<string, string>;
  maxAttempts?: number;
  baseDelayMs?: number;
  fetchImpl?: typeof fetch;
  skipDnsCheck?: boolean;
  dlqStore?: WebhookDlqStore;
}): Promise<{ ok: boolean; attempts: number; status?: number; error?: string; dlqItem?: WebhookDlqItem }> {
  const maxAttempts = Math.min(Math.max(opts.maxAttempts ?? 3, 1), 5);
  const baseDelayMs = Math.max(0, opts.baseDelayMs ?? 150);
  const fetchFn = opts.fetchImpl || fetch;

  const ssrf = await validateExternalWebhookUrl(opts.url, { skipDns: Boolean(opts.skipDnsCheck) });
  if (!ssrf.ok || !ssrf.normalizedUrl) {
    const err = ssrf.error || 'Güvensiz webhook hedefi engellendi.';
    const dlqItem = opts.dlqStore?.enqueue({
      source: opts.source,
      url: opts.url,
      payload: opts.payload,
      attempts: 1,
      lastError: err,
    });
    return { ok: false, attempts: 1, error: err, dlqItem };
  }

  let lastStatus: number | undefined;
  let lastError = 'Bilinmeyen webhook hatası';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchFn(ssrf.normalizedUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(opts.headers || {}),
        },
        body: JSON.stringify(opts.payload),
      });
      lastStatus = res.status;
      if (res.ok) {
        return { ok: true, attempts: attempt, status: res.status };
      }
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    if (attempt < maxAttempts && baseDelayMs > 0) {
      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  const dlqItem = opts.dlqStore?.enqueue({
    source: opts.source,
    url: ssrf.normalizedUrl,
    payload: opts.payload,
    attempts: maxAttempts,
    lastError,
    lastStatus,
  });
  return { ok: false, attempts: maxAttempts, status: lastStatus, error: lastError, dlqItem };
}

export function registerWebhookDlqRoutes(
  app: Express,
  deps: {
    store: WebhookDlqStore;
    requireAdminPermission: (permission: AdminPermission) => RequestHandler;
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
    fetchImpl?: typeof fetch;
    skipDnsCheck?: boolean;
  }
): void {
  app.get(
    '/api/admin/webhooks/dlq',
    deps.requireAdminPermission('manage_system_config'),
    (_req, res: Response) => {
      return res.json({ ok: true, items: deps.store.list() });
    }
  );

  app.post(
    '/api/admin/webhooks/dlq/:id/retry',
    deps.requireAdminPermission('manage_system_config'),
    async (req, res: Response) => {
      const item = deps.store.getById(req.params.id || '');
      if (!item) {
        return res.status(404).json({ ok: false, error: 'DLQ kaydı bulunamadı.' });
      }
      const outcome = await dispatchWebhookWithRetry({
        source: item.source,
        url: item.url,
        payload: item.payload,
        maxAttempts: 1,
        baseDelayMs: 0,
        fetchImpl: deps.fetchImpl,
        skipDnsCheck: deps.skipDnsCheck,
      });
      if (outcome.ok) {
        deps.store.remove(item.id);
        deps.addAuditLog('WEBHOOK_DLQ_RETRY_OK', `DLQ işi yeniden gönderildi: ${item.source}`, 'info');
        return res.json({ ok: true, delivered: true, items: deps.store.list() });
      }
      deps.store.updateAttempt(item.id, outcome.error || 'Teslimat başarısız', outcome.status);
      return res.status(502).json({
        ok: false,
        delivered: false,
        error: outcome.error || 'Webhook hedefi yanıt vermedi.',
        items: deps.store.list(),
      });
    }
  );

  app.delete(
    '/api/admin/webhooks/dlq/:id',
    deps.requireAdminPermission('manage_system_config'),
    (req, res: Response) => {
      const removed = deps.store.remove(req.params.id || '');
      if (!removed) {
        return res.status(404).json({ ok: false, error: 'DLQ kaydı bulunamadı.' });
      }
      return res.json({ ok: true, items: deps.store.list() });
    }
  );
}
