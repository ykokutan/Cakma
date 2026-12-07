import fs from 'fs';
import path from 'path';

interface SqliteStatement {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): Record<string, unknown> | undefined;
}

interface SqliteDatabaseSync {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

export class DedicatedSqliteStore {
  readonly dbPath: string;
  private db: SqliteDatabaseSync | null = null;
  private initPromise: Promise<boolean> | null = null;
  private engineReason = 'initializing';

  constructor(dataDir: string) {
    this.dbPath = path.join(dataDir, 'dedicated.sqlite');
  }

  async init(): Promise<boolean> {
    if (this.db) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
        const mod = (await import('node:sqlite')) as {
          DatabaseSync?: new (location: string) => SqliteDatabaseSync;
        };
        if (typeof mod?.DatabaseSync !== 'function') {
          this.engineReason = 'node:sqlite DatabaseSync unavailable';
          return false;
        }
        const instance = new mod.DatabaseSync(this.dbPath);
        instance.exec(`
          PRAGMA journal_mode = WAL;
          PRAGMA synchronous = NORMAL;
          CREATE TABLE IF NOT EXISTS kv_state (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
        `);
        this.db = instance;
        this.engineReason = 'node:sqlite-wal';
        return true;
      } catch (err) {
        this.engineReason = err instanceof Error ? err.message : 'sqlite init failed';
        this.db = null;
        return false;
      }
    })();

    return this.initPromise;
  }

  isActive(): boolean {
    return Boolean(this.db);
  }

  getEngineName(): string {
    return this.db ? 'node:sqlite-wal' : `json-fallback (${this.engineReason})`;
  }

  getJson<T = unknown>(key: string): T | null {
    if (!this.db) return null;
    try {
      const row = this.db.prepare('SELECT value FROM kv_state WHERE key = ?').get(key);
      if (row && typeof row.value === 'string') {
        return JSON.parse(row.value) as T;
      }
    } catch {}
    return null;
  }

  setJson(key: string, data: unknown): boolean {
    if (!this.db) return false;
    try {
      this.db
        .prepare('INSERT OR REPLACE INTO kv_state (key, value, updated_at) VALUES (?, ?, ?)')
        .run(key, JSON.stringify(data), new Date().toISOString());
      return true;
    } catch {
      return false;
    }
  }

  close(): void {
    if (this.db) {
      try {
        this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        this.db.close();
      } catch {}
      this.db = null;
    }
    this.initPromise = null;
  }
}

const storesByDir = new Map<string, DedicatedSqliteStore>();

export async function getOrInitDedicatedSqliteStore(dataDir: string): Promise<DedicatedSqliteStore> {
  const key = path.resolve(dataDir);
  let store = storesByDir.get(key);
  if (!store) {
    store = new DedicatedSqliteStore(key);
    storesByDir.set(key, store);
  }
  await store.init();
  return store;
}

export function getLoadedDedicatedSqliteStore(dataDir: string): DedicatedSqliteStore | null {
  return storesByDir.get(path.resolve(dataDir)) || null;
}

export function closeAllDedicatedSqliteStores(): void {
  for (const store of storesByDir.values()) {
    store.close();
  }
  storesByDir.clear();
}
