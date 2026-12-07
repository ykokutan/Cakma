import fs from 'fs';
import path from 'path';
import type { AuditLog, ContentReport, Message, RegisteredAccount } from './types.js';

export interface FtsSearchHit {
  id: string;
  channelId: string;
  author: string;
  content: string;
}

export interface SqliteKvBackend {
  isActive(): boolean;
  get<T = unknown>(key: string): T | null;
  set(key: string, value: unknown): boolean;
  importLegacy?<T = unknown>(key: string, legacyFilePath: string): T | null;
}

const CODE_LANG_ALIASES: Record<string, string[]> = {
  ts: ['ts', 'typescript'],
  typescript: ['ts', 'typescript'],
  js: ['js', 'javascript'],
  javascript: ['js', 'javascript'],
  py: ['py', 'python'],
  python: ['py', 'python'],
  cs: ['cs', 'csharp'],
  csharp: ['cs', 'csharp'],
  sh: ['sh', 'bash', 'shell'],
  bash: ['sh', 'bash', 'shell'],
  cpp: ['cpp', 'c++'],
  yml: ['yml', 'yaml'],
  yaml: ['yml', 'yaml'],
};

/**
 * Builds the searchable FTS5 document combining message body, attachment names/extensions,
 * media flags (has_video / has_audio / has_image), LFG/forum metadata, and fenced code languages.
 */
export function buildMessageFtsDocument(
  msg: Partial<Pick<Message, 'content' | 'attachments' | 'forumPost' | 'lfg' | 'transcript'>>
): string {
  const parts: string[] = [];
  const rawContent = String(msg.content || '');
  if (rawContent.trim()) {
    parts.push(rawContent);
  }
  if (typeof msg.transcript === 'string' && msg.transcript.trim()) {
    parts.push(msg.transcript.trim());
  }

  // Fenced code blocks: ```ts ... ```
  const codeBlockRe = /```([a-zA-Z0-9_+-]*)\s*[\r\n][\s\S]*?```/g;
  let hasCode = false;
  let match: RegExpExecArray | null;
  while ((match = codeBlockRe.exec(rawContent)) !== null) {
    hasCode = true;
    const rawLang = (match[1] || '').trim().toLowerCase().replace(/[^a-z0-9_+-]/g, '');
    if (rawLang) {
      const variants = CODE_LANG_ALIASES[rawLang] || [rawLang];
      for (const v of variants) {
        parts.push(`lang_${v.replace(/[^a-z0-9_]/g, '')}`);
      }
    }
  }
  if (hasCode) {
    parts.push('has_code');
  }

  if (Array.isArray(msg.attachments)) {
    for (const att of msg.attachments) {
      if (!att) continue;
      const name = String(att.e2ee?.origName || att.name || '').trim();
      if (name) {
        parts.push(name);
        const dotIdx = name.lastIndexOf('.');
        if (dotIdx > 0 && dotIdx < name.length - 1) {
          const ext = name.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
          if (ext) parts.push(`ext_${ext}`);
        }
      }
      const mime = String(att.e2ee?.origType || att.type || '').toLowerCase();
      if (mime.startsWith('image/')) parts.push('has_image');
      if (mime.startsWith('video/')) parts.push('has_video');
      if (mime.startsWith('audio/')) parts.push('has_audio');
    }
  }

  if (msg.forumPost?.title) {
    parts.push(msg.forumPost.title);
    if (Array.isArray(msg.forumPost.tags) && msg.forumPost.tags.length > 0) {
      parts.push(msg.forumPost.tags.join(' '));
    }
  }

  if (msg.lfg) {
    parts.push(msg.lfg.game, msg.lfg.title);
    if (msg.lfg.rankOrNote) {
      parts.push(msg.lfg.rankOrNote);
    }
  }

  return parts.join(' ').trim();
}

/**
 * Zero-native optional SQLite (WAL + FTS5) primary message & snapshot adapter powered by `node:sqlite`.
 * Gracefully stays disabled on runtimes without `node:sqlite` or when `STORAGE_ENGINE=json`.
 */
export class SqliteStore {
  private db: any = null;
  private active = false;
  private nextSeq = 0;
  private readonly dbPath: string;
  private initReason = 'not-initialized';

  constructor(private readonly dataDir: string) {
    this.dbPath = path.join(dataDir, 'cakma.sqlite');
  }

  async init(): Promise<boolean> {
    if (process.env.STORAGE_ENGINE === 'json') {
      this.active = false;
      this.initReason = 'forced-json';
      return false;
    }
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const modName = 'node:sqlite';
      const sqliteMod = (await import(modName)) as any;
      const DatabaseSync = sqliteMod?.DatabaseSync;
      if (typeof DatabaseSync !== 'function') {
        this.initReason = 'no-DatabaseSync';
        return false;
      }
      this.db = new DatabaseSync(this.dbPath);
      this.db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        CREATE TABLE IF NOT EXISTS kv_store (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY,
          channel_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          payload TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_messages_channel_seq ON messages(channel_id, seq);
        CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
          id UNINDEXED,
          channel_id UNINDEXED,
          author,
          content
        );
        CREATE TABLE IF NOT EXISTS read_cursors (
          username TEXT NOT NULL,
          channel_id TEXT NOT NULL,
          last_message_id TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (username, channel_id)
        );
        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          action TEXT NOT NULL,
          details TEXT NOT NULL,
          type TEXT NOT NULL,
          timestamp TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS accounts_index (
          username_lower TEXT PRIMARY KEY,
          id TEXT NOT NULL,
          username TEXT NOT NULL,
          email TEXT NOT NULL,
          role TEXT NOT NULL,
          is_banned INTEGER NOT NULL DEFAULT 0,
          wallet_balance REAL NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS content_reports (
          id TEXT PRIMARY KEY,
          reporter_username TEXT NOT NULL,
          target_username TEXT NOT NULL,
          reason TEXT NOT NULL,
          status TEXT NOT NULL,
          created_at TEXT NOT NULL,
          payload TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_content_reports_status ON content_reports(status, created_at DESC);
        CREATE TABLE IF NOT EXISTS payment_webhook_events (
          event_id TEXT PRIMARY KEY,
          event_type TEXT NOT NULL,
          username TEXT NOT NULL,
          summary TEXT NOT NULL,
          processed_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_payment_webhooks_processed ON payment_webhook_events(processed_at DESC);
        CREATE TABLE IF NOT EXISTS servers_index (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          owner TEXT NOT NULL,
          category TEXT,
          is_discoverable INTEGER NOT NULL DEFAULT 0,
          member_count INTEGER NOT NULL DEFAULT 0,
          channel_count INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS channels_index (
          id TEXT PRIMARY KEY,
          server_id TEXT NOT NULL,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          category_id TEXT,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_channels_index_server ON channels_index(server_id);
        CREATE TABLE IF NOT EXISTS server_members_index (
          server_id TEXT NOT NULL,
          username TEXT NOT NULL,
          role_ids_json TEXT,
          joined_at TEXT,
          PRIMARY KEY (server_id, username)
        );
        CREATE INDEX IF NOT EXISTS idx_server_members_user ON server_members_index(username);
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          applied_at TEXT NOT NULL
        );
      `);
      const seqRow = this.db.prepare('SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM messages').get();
      this.nextSeq = Number(seqRow?.maxSeq || 0);
      this.active = true;
      this.initReason = 'ok';
      this.runSchemaMigrations();
      return true;
    } catch (err: any) {
      this.db = null;
      this.active = false;
      this.initReason = err?.message || 'unavailable';
      return false;
    }
  }

  isActive(): boolean {
    return this.active && Boolean(this.db);
  }

  getEngineName(): 'sqlite-wal-fts5' | 'json-sharded' {
    return this.isActive() ? 'sqlite-wal-fts5' : 'json-sharded';
  }

  getInfo() {
    return {
      engine: this.getEngineName(),
      sqliteAvailable: this.isActive(),
      dbPath: this.dbPath,
      reason: this.initReason,
    };
  }

  putJsonSnapshot(key: string, value: unknown): void {
    if (!this.isActive()) return;
    try {
      const stmt = this.db.prepare(
        'INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)'
      );
      stmt.run(key, JSON.stringify(value), new Date().toISOString());
    } catch {}
  }

  putJsonSnapshotBatch(entries: Array<[string, unknown]>): number {
    if (!this.isActive() || !Array.isArray(entries) || entries.length === 0) return 0;
    let written = 0;
    try {
      this.db.exec('BEGIN IMMEDIATE');
      const stmt = this.db.prepare(
        'INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)'
      );
      const nowIso = new Date().toISOString();
      for (const [key, value] of entries) {
        if (!key) continue;
        stmt.run(key, JSON.stringify(value), nowIso);
        written += 1;
      }
      this.db.exec('COMMIT');
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      return 0;
    }
    return written;
  }

  getJsonSnapshot<T = any>(key: string): T | null {
    if (!this.isActive()) return null;
    try {
      const row = this.db.prepare('SELECT value FROM kv_store WHERE key = ?').get(key);
      if (row && typeof row.value === 'string') {
        return JSON.parse(row.value) as T;
      }
    } catch {}
    return null;
  }

  private runSchemaMigrations(): void {
    if (!this.isActive()) return;
    const migrations: Array<{ version: number; name: string }> = [
      { version: 1, name: 'v1_unified_kv_stores' },
      { version: 2, name: 'v2_complete_kv_and_dlq' },
    ];
    try {
      const checkStmt = this.db.prepare('SELECT version FROM schema_migrations WHERE version = ?');
      const insertStmt = this.db.prepare(
        'INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
      );
      for (const m of migrations) {
        const existing = checkStmt.get(m.version);
        if (!existing) {
          insertStmt.run(m.version, m.name, new Date().toISOString());
        }
      }
    } catch {
      // ignore migration table edge cases
    }
  }

  getSchemaVersion(): number {
    if (!this.isActive()) return 0;
    try {
      const row = this.db.prepare('SELECT COALESCE(MAX(version), 0) AS ver FROM schema_migrations').get();
      return Number(row?.ver || 0);
    } catch {
      return 0;
    }
  }

  getJsonDocument<T = unknown>(docKey: string): T | null {
    return this.getJsonSnapshot<T>(docKey);
  }

  setJsonDocument(docKey: string, value: unknown): boolean {
    if (!this.isActive() || !docKey) return false;
    try {
      const stmt = this.db.prepare(
        'INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)'
      );
      stmt.run(docKey, JSON.stringify(value), new Date().toISOString());
      return true;
    } catch {
      return false;
    }
  }

  importLegacyJsonIfAbsent<T = unknown>(docKey: string, legacyFilePath: string): T | null {
    if (!this.isActive() || !docKey) return null;
    const existing = this.getJsonDocument<T>(docKey);
    if (existing !== null) return existing;
    if (!legacyFilePath || !fs.existsSync(legacyFilePath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(legacyFilePath, 'utf-8')) as T;
      this.setJsonDocument(docKey, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  asKvBackend(): SqliteKvBackend {
    return {
      isActive: () => this.isActive(),
      get: <T = unknown>(key: string) => this.getJsonDocument<T>(key),
      set: (key: string, value: unknown) => this.setJsonDocument(key, value),
      importLegacy: <T = unknown>(key: string, filePath: string) =>
        this.importLegacyJsonIfAbsent<T>(key, filePath),
    };
  }

  getMessageCount(): number {
    if (!this.isActive()) return 0;
    try {
      const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM messages').get();
      return Number(row?.cnt || 0);
    } catch {
      return 0;
    }
  }

  upsertMessage(channelId: string, msg: Message): void {
    if (!this.isActive() || !msg?.id || !channelId) return;
    try {
      const serialized = JSON.stringify(msg);
      const existing = this.db.prepare('SELECT seq FROM messages WHERE id = ?').get(msg.id);
      if (existing) {
        this.db.prepare('UPDATE messages SET payload = ?, channel_id = ? WHERE id = ?').run(serialized, channelId, msg.id);
      } else {
        this.nextSeq += 1;
        this.db
          .prepare('INSERT INTO messages (id, channel_id, seq, payload) VALUES (?, ?, ?, ?)')
          .run(msg.id, channelId, this.nextSeq, serialized);
      }
      this.indexMessage(channelId, msg);
    } catch {}
  }

  deleteMessage(id: string): void {
    if (!this.isActive() || !id) return;
    try {
      this.db.prepare('DELETE FROM messages WHERE id = ?').run(id);
      this.removeMessage(id);
    } catch {}
  }

  getChannelMessageCount(channelId: string): number {
    if (!this.isActive() || !channelId) return 0;
    try {
      const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM messages WHERE channel_id = ?').get(channelId);
      return Number(row?.cnt || 0);
    } catch {
      return 0;
    }
  }

  loadChannelRecentMessages(channelId: string, limit = 300): Message[] {
    if (!this.isActive() || !channelId) return [];
    const safeLimit = Math.min(Math.max(Number(limit) || 300, 1), 2000);
    try {
      const rows = this.db
        .prepare('SELECT payload FROM messages WHERE channel_id = ? ORDER BY seq DESC LIMIT ?')
        .all(channelId, safeLimit) as Array<{ payload: string }>;
      const parsed: Message[] = [];
      for (let i = rows.length - 1; i >= 0; i--) {
        try {
          parsed.push(JSON.parse(rows[i].payload) as Message);
        } catch {}
      }
      return parsed;
    } catch {
      return [];
    }
  }

  deleteLastNChannelMessages(
    channelId: string,
    count: number,
    recentLimit = 300
  ): { deletedIds: string[]; remainingRecent: Message[] } {
    if (!this.isActive() || !channelId || count <= 0) {
      return { deletedIds: [], remainingRecent: this.loadChannelRecentMessages(channelId, recentLimit) };
    }
    const safeCount = Math.min(Math.max(Math.floor(count), 1), 1000);
    try {
      const rows = this.db
        .prepare('SELECT id FROM messages WHERE channel_id = ? ORDER BY seq DESC LIMIT ?')
        .all(channelId, safeCount) as Array<{ id: string }>;
      const deletedIds = rows.map((r) => r.id).filter(Boolean);
      if (deletedIds.length > 0) {
        this.deleteMessagesBulk(deletedIds);
      }
      return {
        deletedIds,
        remainingRecent: this.loadChannelRecentMessages(channelId, recentLimit),
      };
    } catch {
      return { deletedIds: [], remainingRecent: [] };
    }
  }

  sweepExpiredMessages(nowMs = Date.now()): Array<{ channelId: string; message: Message }> {
    if (!this.isActive() || !this.db) return [];
    const expired: Array<{ channelId: string; message: Message }> = [];
    try {
      const rows = this.db
        .prepare('SELECT channel_id as channelId, payload FROM messages WHERE payload LIKE \'%"expiresAt"%\'')
        .all() as Array<{ channelId: string; payload: string }>;
      for (const row of rows) {
        try {
          const msg = JSON.parse(row.payload) as Message;
          if (!msg?.id || !msg.expiresAt) continue;
          const expMs = Date.parse(msg.expiresAt);
          if (Number.isFinite(expMs) && expMs <= nowMs) {
            expired.push({ channelId: row.channelId, message: msg });
          }
        } catch {}
      }
      if (expired.length > 0) {
        this.deleteMessagesBulk(expired.map((item) => item.message.id));
      }
    } catch {}
    return expired;
  }

  deleteMessagesBulk(ids: string[]): number {
    if (!this.isActive() || !Array.isArray(ids) || ids.length === 0) return 0;
    const unique = Array.from(
      new Set(ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
    );
    if (unique.length === 0) return 0;

    let deleted = 0;
    try {
      this.db.exec('BEGIN IMMEDIATE');
      const delMsg = this.db.prepare('DELETE FROM messages WHERE id = ?');
      const delFts = this.db.prepare('DELETE FROM messages_fts WHERE id = ?');
      for (const id of unique) {
        const info = delMsg.run(id);
        if (info && Number(info.changes) > 0) deleted += 1;
        delFts.run(id);
      }
      this.db.exec('COMMIT');
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      return 0;
    }
    return deleted;
  }

  deleteChannelMessages(channelId: string): void {
    if (!this.isActive() || !channelId) return;
    try {
      this.db.prepare('DELETE FROM messages WHERE channel_id = ?').run(channelId);
      this.db.prepare('DELETE FROM messages_fts WHERE channel_id = ?').run(channelId);
    } catch {}
  }

  replaceChannelMessages(channelId: string, list: Message[]): void {
    if (!this.isActive() || !channelId) return;
    try {
      this.db.exec('BEGIN');
      this.db.prepare('DELETE FROM messages WHERE channel_id = ?').run(channelId);
      this.db.prepare('DELETE FROM messages_fts WHERE channel_id = ?').run(channelId);
      const insMsg = this.db.prepare(
        'INSERT INTO messages (id, channel_id, seq, payload) VALUES (?, ?, ?, ?)'
      );
      const insFts = this.db.prepare(
        'INSERT INTO messages_fts (id, channel_id, author, content) VALUES (?, ?, ?, ?)'
      );
      for (const msg of list || []) {
        if (!msg?.id) continue;
        this.nextSeq += 1;
        insMsg.run(msg.id, channelId, this.nextSeq, JSON.stringify(msg));
        const author = String(msg.author?.username || '');
        const content = buildMessageFtsDocument(msg);
        if (content || author.trim()) {
          insFts.run(msg.id, channelId, author, content);
        }
      }
      this.db.exec('COMMIT');
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
    }
  }

  importMessagesMap(messagesMap: Record<string, Message[]>, clearExisting = false): number {
    if (!this.isActive()) return 0;
    let imported = 0;
    try {
      this.db.exec('BEGIN');
      if (clearExisting) {
        this.db.exec('DELETE FROM messages');
        this.db.exec('DELETE FROM messages_fts');
        this.nextSeq = 0;
      }
      const insMsg = this.db.prepare(
        'INSERT OR IGNORE INTO messages (id, channel_id, seq, payload) VALUES (?, ?, ?, ?)'
      );
      const delFts = this.db.prepare('DELETE FROM messages_fts WHERE id = ?');
      const insFts = this.db.prepare(
        'INSERT INTO messages_fts (id, channel_id, author, content) VALUES (?, ?, ?, ?)'
      );
      for (const [channelId, list] of Object.entries(messagesMap || {})) {
        if (!Array.isArray(list)) continue;
        for (const msg of list) {
          if (!msg?.id) continue;
          this.nextSeq += 1;
          const info = insMsg.run(msg.id, channelId, this.nextSeq, JSON.stringify(msg));
          if (info && Number(info.changes) > 0) {
            imported++;
            const author = String(msg.author?.username || '');
            const content = buildMessageFtsDocument(msg);
            if (content || author.trim()) {
              delFts.run(msg.id);
              insFts.run(msg.id, channelId, author, content);
            }
          }
        }
      }
      this.db.exec('COMMIT');
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
    }
    return imported;
  }

  loadRecentMessagesPerChannel(limitPerChannel = 300): Record<string, Message[]> {
    if (!this.isActive()) return {};
    const limit = Math.min(Math.max(Number(limitPerChannel) || 300, 1), 2000);
    const out: Record<string, Message[]> = {};
    try {
      const channels = this.db.prepare('SELECT DISTINCT channel_id as channelId FROM messages').all() as Array<{ channelId: string }>;
      const selectStmt = this.db.prepare(
        'SELECT payload FROM messages WHERE channel_id = ? ORDER BY seq DESC LIMIT ?'
      );
      for (const ch of channels) {
        const rows = selectStmt.all(ch.channelId, limit) as Array<{ payload: string }>;
        const parsed: Message[] = [];
        for (let i = rows.length - 1; i >= 0; i--) {
          try {
            parsed.push(JSON.parse(rows[i].payload) as Message);
          } catch {}
        }
        out[ch.channelId] = parsed;
      }
    } catch {}
    return out;
  }

  exportAllMessagesMap(): Record<string, Message[]> {
    if (!this.isActive()) return {};
    const out: Record<string, Message[]> = {};
    try {
      const rows = this.db.prepare('SELECT channel_id as channelId, payload FROM messages ORDER BY seq ASC').all() as Array<{
        channelId: string;
        payload: string;
      }>;
      for (const row of rows) {
        try {
          const msg = JSON.parse(row.payload) as Message;
          if (!out[row.channelId]) out[row.channelId] = [];
          out[row.channelId].push(msg);
        } catch {}
      }
    } catch {}
    return out;
  }

  getChannelMessagesPage(
    channelId: string,
    beforeId?: string,
    limit = 50
  ): { messages: Message[]; hasMore: boolean } {
    if (!this.isActive() || !channelId) return { messages: [], hasMore: false };
    const clampedLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    try {
      let rows: Array<{ payload: string }> = [];
      if (beforeId) {
        const anchor = this.db
          .prepare('SELECT seq FROM messages WHERE channel_id = ? AND id = ?')
          .get(channelId, beforeId) as { seq?: number } | undefined;
        if (!anchor || typeof anchor.seq !== 'number') {
          return { messages: [], hasMore: false };
        }
        rows = this.db
          .prepare('SELECT payload FROM messages WHERE channel_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?')
          .all(channelId, anchor.seq, clampedLimit + 1) as Array<{ payload: string }>;
      } else {
        rows = this.db
          .prepare('SELECT payload FROM messages WHERE channel_id = ? ORDER BY seq DESC LIMIT ?')
          .all(channelId, clampedLimit + 1) as Array<{ payload: string }>;
      }

      const hasMore = rows.length > clampedLimit;
      const slice = hasMore ? rows.slice(0, clampedLimit) : rows;
      const messages: Message[] = [];
      for (let i = slice.length - 1; i >= 0; i--) {
        try {
          messages.push(JSON.parse(slice[i].payload) as Message);
        } catch {}
      }
      return { messages, hasMore };
    } catch {
      return { messages: [], hasMore: false };
    }
  }

  getMessageById(id: string): { channelId: string; message: Message } | null {
    if (!this.isActive() || !id) return null;
    try {
      const row = this.db
        .prepare('SELECT channel_id as channelId, payload FROM messages WHERE id = ?')
        .get(id) as { channelId: string; payload: string } | undefined;
      if (!row) return null;
      return {
        channelId: row.channelId,
        message: JSON.parse(row.payload) as Message,
      };
    } catch {
      return null;
    }
  }

  getMessagesAround(
    channelId: string,
    messageId: string,
    radius = 25
  ): { messages: Message[]; hasMoreBefore: boolean; hasMoreAfter: boolean; found: boolean } {
    if (!this.isActive() || !channelId || !messageId) {
      return { messages: [], hasMoreBefore: false, hasMoreAfter: false, found: false };
    }
    const clampedRadius = Math.min(Math.max(Number(radius) || 25, 1), 100);
    try {
      const target = this.db
        .prepare('SELECT seq FROM messages WHERE channel_id = ? AND id = ?')
        .get(channelId, messageId) as { seq?: number } | undefined;
      if (!target || typeof target.seq !== 'number') {
        return { messages: [], hasMoreBefore: false, hasMoreAfter: false, found: false };
      }

      const beforeRows = this.db
        .prepare('SELECT payload FROM messages WHERE channel_id = ? AND seq <= ? ORDER BY seq DESC LIMIT ?')
        .all(channelId, target.seq, clampedRadius + 2) as Array<{ payload: string }>;
      const hasMoreBefore = beforeRows.length > clampedRadius + 1;
      const beforeSlice = hasMoreBefore ? beforeRows.slice(0, clampedRadius + 1) : beforeRows;

      const afterRows = this.db
        .prepare('SELECT payload FROM messages WHERE channel_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?')
        .all(channelId, target.seq, clampedRadius + 1) as Array<{ payload: string }>;
      const hasMoreAfter = afterRows.length > clampedRadius;
      const afterSlice = hasMoreAfter ? afterRows.slice(0, clampedRadius) : afterRows;

      const result: Message[] = [];
      for (let i = beforeSlice.length - 1; i >= 0; i--) {
        try {
          result.push(JSON.parse(beforeSlice[i].payload) as Message);
        } catch {}
      }
      for (const row of afterSlice) {
        try {
          result.push(JSON.parse(row.payload) as Message);
        } catch {}
      }
      return { messages: result, hasMoreBefore, hasMoreAfter, found: true };
    } catch {
      return { messages: [], hasMoreBefore: false, hasMoreAfter: false, found: false };
    }
  }

  upsertReadCursor(username: string, channelId: string, lastMessageId: string): void {
    if (!this.isActive() || !username || !channelId || !lastMessageId) return;
    try {
      this.db
        .prepare(
          `INSERT INTO read_cursors (username, channel_id, last_message_id, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(username, channel_id)
           DO UPDATE SET last_message_id = excluded.last_message_id, updated_at = excluded.updated_at`
        )
        .run(username.trim().toLowerCase(), channelId, lastMessageId, new Date().toISOString());
    } catch {}
  }

  getReadCursorsForUser(username: string): Record<string, string> {
    if (!this.isActive() || !username) return {};
    const out: Record<string, string> = {};
    try {
      const rows = this.db
        .prepare('SELECT channel_id as channelId, last_message_id as lastMessageId FROM read_cursors WHERE username = ?')
        .all(username.trim().toLowerCase()) as Array<{ channelId: string; lastMessageId: string }>;
      for (const row of rows) {
        out[row.channelId] = row.lastMessageId;
      }
    } catch {}
    return out;
  }

  getAllReadCursors(): Map<string, Record<string, string>> {
    const out = new Map<string, Record<string, string>>();
    if (!this.isActive()) return out;
    try {
      const rows = this.db
        .prepare('SELECT username, channel_id as channelId, last_message_id as lastMessageId FROM read_cursors')
        .all() as Array<{ username: string; channelId: string; lastMessageId: string }>;
      for (const row of rows) {
        const key = row.username.toLowerCase();
        const existing = out.get(key) || {};
        existing[row.channelId] = row.lastMessageId;
        out.set(key, existing);
      }
    } catch {}
    return out;
  }

  deleteReadCursorsForUser(username: string): void {
    if (!this.isActive() || !username) return;
    try {
      this.db.prepare('DELETE FROM read_cursors WHERE username = ?').run(username.trim().toLowerCase());
    } catch {}
  }

  insertAuditLog(entry: AuditLog): void {
    if (!this.isActive() || !entry?.id) return;
    try {
      this.db
        .prepare('INSERT OR IGNORE INTO audit_logs (id, action, details, type, timestamp) VALUES (?, ?, ?, ?, ?)')
        .run(entry.id, entry.action, entry.details, entry.type, entry.timestamp);
    } catch {}
  }

  importAuditLogs(entries: AuditLog[]): number {
    if (!this.isActive() || !Array.isArray(entries) || entries.length === 0) return 0;
    let inserted = 0;
    try {
      this.db.exec('BEGIN');
      const stmt = this.db.prepare(
        'INSERT OR IGNORE INTO audit_logs (id, action, details, type, timestamp) VALUES (?, ?, ?, ?, ?)'
      );
      // entries are newest-first; insert oldest-first so rowid ordering stays consistent
      for (let i = entries.length - 1; i >= 0; i--) {
        const e = entries[i];
        if (!e?.id) continue;
        const info = stmt.run(e.id, e.action, e.details, e.type || 'info', e.timestamp || '');
        if (info && Number(info.changes) > 0) inserted += 1;
      }
      this.db.exec('COMMIT');
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
    }
    return inserted;
  }

  listAuditLogs(limit = 200): AuditLog[] {
    if (!this.isActive()) return [];
    const clamped = Math.min(Math.max(Number(limit) || 200, 1), 1000);
    try {
      const rows = this.db
        .prepare('SELECT id, action, details, type, timestamp FROM audit_logs ORDER BY rowid DESC LIMIT ?')
        .all(clamped) as AuditLog[];
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  }

  indexMessage(
    channelId: string,
    msg: Pick<Message, 'id' | 'content' | 'author'> & Partial<Pick<Message, 'attachments' | 'forumPost' | 'lfg'>>
  ): void {
    if (!this.isActive() || !msg?.id) return;
    try {
      this.db.prepare('DELETE FROM messages_fts WHERE id = ?').run(msg.id);
      const author = String(msg.author?.username || '');
      const content = buildMessageFtsDocument(msg);
      if (content || author.trim()) {
        this.db
          .prepare('INSERT INTO messages_fts (id, channel_id, author, content) VALUES (?, ?, ?, ?)')
          .run(msg.id, channelId, author, content);
      }
    } catch {}
  }

  removeMessage(id: string): void {
    if (!this.isActive() || !id) return;
    try {
      this.db.prepare('DELETE FROM messages_fts WHERE id = ?').run(id);
    } catch {}
  }

  syncAllMessages(messagesMap: Record<string, Message[]>): number {
    if (!this.isActive()) return 0;
    let count = 0;
    try {
      this.db.exec('BEGIN');
      this.db.exec('DELETE FROM messages_fts');
      const ins = this.db.prepare(
        'INSERT INTO messages_fts (id, channel_id, author, content) VALUES (?, ?, ?, ?)'
      );
      for (const [channelId, list] of Object.entries(messagesMap || {})) {
        if (!Array.isArray(list)) continue;
        for (const msg of list) {
          if (!msg?.id) continue;
          const author = String(msg.author?.username || '');
          const content = buildMessageFtsDocument(msg);
          if (content || author.trim()) {
            ins.run(msg.id, channelId, author, content);
            count++;
          }
        }
      }
      this.db.exec('COMMIT');
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
    }
    return count;
  }

  searchMessagesFts(query: string, limit = 50): FtsSearchHit[] {
    if (!this.isActive()) return [];
    const rawParts = String(query || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const tokens: string[] = [];
    for (const part of rawParts) {
      const lower = part.toLowerCase();
      if (lower === 'has:code' || lower === 'has:kod') {
        tokens.push('has_code');
      } else if (lower === 'has:video') {
        tokens.push('has_video');
      } else if (lower === 'has:audio' || lower === 'has:ses' || lower === 'has:voice') {
        tokens.push('has_audio');
      } else if (lower === 'has:image' || lower === 'has:resim') {
        tokens.push('has_image');
      } else if (lower.startsWith('ext:')) {
        const ext = lower.slice(4).replace(/^\./, '').replace(/[^a-z0-9]/g, '');
        if (ext) tokens.push(`ext_${ext}`);
      } else if (lower.startsWith('lang:')) {
        const lang = lower.slice(5).replace(/[^a-z0-9_+-]/g, '');
        if (lang) tokens.push(`lang_${lang.replace(/[^a-z0-9_]/g, '')}`);
      } else if (lower.startsWith('from:')) {
        const user = lower.slice(5).replace(/^@/, '').replace(/[^\p{L}\p{N}_-]/gu, '');
        if (user) tokens.push(user);
      } else if (lower === 'has:file' || lower === 'has:dosya' || lower === 'has:link' || lower === 'is:pinned' || lower === 'is:sabit') {
        continue;
      } else {
        const clean = part.replace(/[^\p{L}\p{N}_-]/gu, '');
        if (clean) tokens.push(clean);
      }
      if (tokens.length >= 6) break;
    }
    if (tokens.length === 0) return [];

    const matchQuery = tokens.map((t) => `"${t}"*`).join(' AND ');
    try {
      const rows = this.db
        .prepare(
          'SELECT id, channel_id as channelId, author, content FROM messages_fts WHERE messages_fts MATCH ? LIMIT ?'
        )
        .all(matchQuery, Math.min(Math.max(limit, 1), 200));
      return Array.isArray(rows) ? (rows as FtsSearchHit[]) : [];
    } catch {
      return [];
    }
  }

  backupToFile(destPath: string): { ok: boolean; bytes?: number; error?: string } {
    if (!this.isActive() || !this.db) {
      return { ok: false, error: 'SQLite depolama motoru aktif değil.' };
    }
    try {
      const dir = path.dirname(destPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (fs.existsSync(destPath)) {
        fs.unlinkSync(destPath);
      }
      const escaped = destPath.replace(/'/g, "''");
      this.db.exec(`VACUUM INTO '${escaped}'`);
      const st = fs.statSync(destPath);
      return { ok: true, bytes: st.size };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'SQLite yedekleme başarısız.' };
    }
  }

  getAllReferencedAttachmentUrls(): string[] {
    if (!this.isActive() || !this.db) return [];
    const out = new Set<string>();
    const urlRegex = /(?:\/api\/sounds\/|\/uploads\/)([a-zA-Z0-9._-]+)/g;
    try {
      const rows = this.db
        .prepare("SELECT payload FROM messages WHERE payload LIKE '%/uploads/%' OR payload LIKE '%/api/sounds/%'")
        .all() as Array<{ payload?: string }>;
      for (const row of rows) {
        if (!row?.payload) continue;
        try {
          const msg = JSON.parse(row.payload) as Message;
          if (Array.isArray(msg.attachments)) {
            for (const att of msg.attachments) {
              if (typeof att?.url === 'string' && att.url) out.add(att.url);
            }
          }
          if (typeof msg.content === 'string' && msg.content) {
            urlRegex.lastIndex = 0;
            let m: RegExpExecArray | null;
            while ((m = urlRegex.exec(msg.content)) !== null) {
              if (m[0]) out.add(m[0]);
            }
          }
        } catch {}
      }
    } catch {}
    return Array.from(out);
  }

  getPinnedAttachmentUrls(): string[] {
    if (!this.isActive() || !this.db) return [];
    const out = new Set<string>();
    const urlRegex = /(?:\/api\/sounds\/|\/uploads\/)([a-zA-Z0-9._-]+)/g;
    try {
      const rows = this.db
        .prepare(
          'SELECT payload FROM messages WHERE payload LIKE \'%"isPinned":true%\' AND (payload LIKE \'%/uploads/%\' OR payload LIKE \'%/api/sounds/%\')'
        )
        .all() as Array<{ payload?: string }>;
      for (const row of rows) {
        if (!row?.payload) continue;
        try {
          const msg = JSON.parse(row.payload) as Message;
          if (!msg?.isPinned) continue;
          if (Array.isArray(msg.attachments)) {
            for (const att of msg.attachments) {
              if (typeof att?.url === 'string' && att.url) out.add(att.url);
            }
          }
          if (typeof msg.content === 'string' && msg.content) {
            urlRegex.lastIndex = 0;
            let m: RegExpExecArray | null;
            while ((m = urlRegex.exec(msg.content)) !== null) {
              if (m[0]) out.add(m[0]);
            }
          }
        } catch {}
      }
    } catch {}
    return Array.from(out);
  }

  syncAccountsIndex(accounts: Map<string, RegisteredAccount>): number {
    if (!this.isActive() || !this.db || !accounts || accounts.size === 0) return 0;
    const nowIso = new Date().toISOString();
    let count = 0;
    try {
      this.db.exec('BEGIN');
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO accounts_index
          (username_lower, id, username, email, role, is_banned, wallet_balance, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const [unameLower, acc] of accounts.entries()) {
        stmt.run(
          unameLower,
          acc.id,
          acc.username,
          acc.email || '',
          acc.role || 'user',
          acc.isBanned ? 1 : 0,
          Number(acc.walletBalance) || 0,
          acc.createdAt || nowIso,
          nowIso
        );
        count += 1;
      }
      this.db.exec('COMMIT');
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
    }
    return count;
  }

  listAccountSummaries(limit = 500): Array<{
    id: string;
    username: string;
    email: string;
    role: string;
    isBanned: boolean;
    walletBalance: number;
  }> {
    if (!this.isActive() || !this.db) return [];
    try {
      const rows = this.db
        .prepare(
          'SELECT id, username, email, role, is_banned as isBanned, wallet_balance as walletBalance FROM accounts_index ORDER BY username_lower ASC LIMIT ?'
        )
        .all(Math.min(Math.max(limit, 1), 2000)) as Array<{
        id: string;
        username: string;
        email: string;
        role: string;
        isBanned: number;
        walletBalance: number;
      }>;
      return (Array.isArray(rows) ? rows : []).map((r) => ({
        id: String(r.id),
        username: String(r.username),
        email: String(r.email || ''),
        role: String(r.role || 'user'),
        isBanned: Boolean(r.isBanned),
        walletBalance: Number(r.walletBalance) || 0,
      }));
    } catch {
      return [];
    }
  }

  upsertContentReport(report: ContentReport): void {
    if (!this.isActive() || !this.db || !report?.id) return;
    try {
      this.db
        .prepare(
          `INSERT OR REPLACE INTO content_reports
            (id, reporter_username, target_username, reason, status, created_at, payload)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          report.id,
          report.reporterUsername,
          report.targetUsername,
          report.reason,
          report.status,
          report.createdAt,
          JSON.stringify(report)
        );
    } catch {}
  }

  syncContentReports(reports: ContentReport[]): number {
    if (!this.isActive() || !this.db || !Array.isArray(reports)) return 0;
    let count = 0;
    try {
      this.db.exec('BEGIN');
      const stmt = this.db.prepare(
        `INSERT OR REPLACE INTO content_reports
          (id, reporter_username, target_username, reason, status, created_at, payload)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const r of reports) {
        if (!r?.id) continue;
        stmt.run(
          r.id,
          r.reporterUsername,
          r.targetUsername,
          r.reason,
          r.status,
          r.createdAt,
          JSON.stringify(r)
        );
        count += 1;
      }
      this.db.exec('COMMIT');
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
    }
    return count;
  }

  listContentReports(status?: ContentReport['status'], limit = 200): ContentReport[] {
    if (!this.isActive() || !this.db) return [];
    const capped = Math.min(Math.max(limit, 1), 1000);
    try {
      const rows = status
        ? (this.db
            .prepare('SELECT payload FROM content_reports WHERE status = ? ORDER BY created_at DESC LIMIT ?')
            .all(status, capped) as Array<{ payload?: string }>)
        : (this.db
            .prepare('SELECT payload FROM content_reports ORDER BY created_at DESC LIMIT ?')
            .all(capped) as Array<{ payload?: string }>);
      const out: ContentReport[] = [];
      for (const row of rows || []) {
        if (!row?.payload) continue;
        try {
          out.push(JSON.parse(row.payload) as ContentReport);
        } catch {}
      }
      return out;
    } catch {
      return [];
    }
  }

  hasPaymentWebhookEvent(eventId: string): boolean {
    if (!this.isActive() || !this.db || !eventId) return false;
    try {
      const row = this.db
        .prepare('SELECT 1 AS found FROM payment_webhook_events WHERE event_id = ? LIMIT 1')
        .get(eventId) as { found?: number } | undefined;
      return Boolean(row?.found);
    } catch {
      return false;
    }
  }

  recordPaymentWebhookEvent(event: {
    eventId: string;
    eventType: string;
    username: string;
    summary: string;
    processedAt?: string;
  }): void {
    if (!this.isActive() || !this.db || !event?.eventId) return;
    try {
      this.db
        .prepare(
          `INSERT OR REPLACE INTO payment_webhook_events
            (event_id, event_type, username, summary, processed_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          event.eventId,
          event.eventType,
          event.username,
          event.summary,
          event.processedAt || new Date().toISOString()
        );
    } catch {}
  }

  listPaymentWebhookEvents(limit = 50): Array<{
    eventId: string;
    eventType: string;
    username: string;
    summary: string;
    processedAt: string;
  }> {
    if (!this.isActive() || !this.db) return [];
    const capped = Math.min(Math.max(limit, 1), 200);
    try {
      const rows = this.db
        .prepare(
          'SELECT event_id as eventId, event_type as eventType, username, summary, processed_at as processedAt FROM payment_webhook_events ORDER BY processed_at DESC LIMIT ?'
        )
        .all(capped) as Array<{
        eventId: string;
        eventType: string;
        username: string;
        summary: string;
        processedAt: string;
      }>;
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  }

  getWalBytes(): number {
    if (!this.dbPath || this.dbPath === ':memory:') return 0;
    try {
      const walPath = `${this.dbPath}-wal`;
      if (!fs.existsSync(walPath)) return 0;
      return fs.statSync(walPath).size || 0;
    } catch {
      return 0;
    }
  }

  runWalPassiveCheckpoint(): {
    busy: number;
    log: number;
    checkpointed: number;
    walBytesAfter: number;
  } {
    if (!this.isActive() || !this.db) {
      return { busy: 0, log: 0, checkpointed: 0, walBytesAfter: 0 };
    }
    try {
      const row = this.db
        .prepare('PRAGMA wal_checkpoint(PASSIVE)')
        .get() as { busy?: number; log?: number; checkpointed?: number } | undefined;
      return {
        busy: Number(row?.busy || 0),
        log: Number(row?.log || 0),
        checkpointed: Number(row?.checkpointed || 0),
        walBytesAfter: this.getWalBytes(),
      };
    } catch {
      return { busy: 0, log: 0, checkpointed: 0, walBytesAfter: this.getWalBytes() };
    }
  }

  syncServersRelational(
    serversList: Array<{
      id: string;
      name: string;
      owner?: string;
      category?: string;
      isDiscoverable?: boolean;
      channels?: Array<{ id: string; name: string; type?: string; categoryId?: string | null }>;
      members?: Array<{ username: string; roleIds?: string[]; joinedAt?: string }>;
    }>
  ): { servers: number; channels: number; members: number } {
    if (!this.isActive() || !this.db) return { servers: 0, channels: 0, members: 0 };
    const now = Date.now();
    let totalChannels = 0;
    let totalMembers = 0;
    try {
      this.db.exec('BEGIN IMMEDIATE');
      this.db.exec('DELETE FROM server_members_index; DELETE FROM channels_index; DELETE FROM servers_index;');

      const insertServer = this.db.prepare(
        `INSERT INTO servers_index
          (id, name, owner, category, is_discoverable, member_count, channel_count, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insertChannel = this.db.prepare(
        `INSERT INTO channels_index
          (id, server_id, name, type, category_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      const insertMember = this.db.prepare(
        `INSERT OR REPLACE INTO server_members_index
          (server_id, username, role_ids_json, joined_at)
         VALUES (?, ?, ?, ?)`
      );

      for (const srv of serversList || []) {
        if (!srv?.id) continue;
        const channels = Array.isArray(srv.channels) ? srv.channels : [];
        const members = Array.isArray(srv.members) ? srv.members : [];
        insertServer.run(
          srv.id,
          srv.name || 'Sunucu',
          srv.owner || '',
          srv.category || null,
          srv.isDiscoverable ? 1 : 0,
          members.length,
          channels.length,
          now
        );
        for (const ch of channels) {
          if (!ch?.id) continue;
          insertChannel.run(
            ch.id,
            srv.id,
            ch.name || 'genel',
            ch.type || 'text',
            ch.categoryId || null,
            now
          );
          totalChannels++;
        }
        for (const mem of members) {
          if (!mem?.username) continue;
          insertMember.run(
            srv.id,
            mem.username,
            JSON.stringify(Array.isArray(mem.roleIds) ? mem.roleIds : []),
            mem.joinedAt || null
          );
          totalMembers++;
        }
      }
      this.db.exec('COMMIT');
      return { servers: (serversList || []).length, channels: totalChannels, members: totalMembers };
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      return { servers: 0, channels: 0, members: 0 };
    }
  }

  getServersRelational(): {
    servers: Array<Record<string, unknown>>;
    channelsCount: number;
    membersCount: number;
  } {
    if (!this.isActive() || !this.db) {
      return { servers: [], channelsCount: 0, membersCount: 0 };
    }
    try {
      const serverRows = this.db
        .prepare(
          'SELECT id, name, owner, category, is_discoverable AS isDiscoverable, member_count AS memberCount, channel_count AS channelCount, updated_at AS updatedAt FROM servers_index'
        )
        .all() as Array<Record<string, unknown>>;
      const chCountRow = this.db
        .prepare('SELECT COUNT(*) AS cnt FROM channels_index')
        .get() as { cnt?: number } | undefined;
      const memCountRow = this.db
        .prepare('SELECT COUNT(*) AS cnt FROM server_members_index')
        .get() as { cnt?: number } | undefined;
      return {
        servers: Array.isArray(serverRows) ? serverRows : [],
        channelsCount: Number(chCountRow?.cnt || 0),
        membersCount: Number(memCountRow?.cnt || 0),
      };
    } catch {
      return { servers: [], channelsCount: 0, membersCount: 0 };
    }
  }

  getRelationalStats(): { servers: number; channels: number; members: number; walBytes: number } {
    if (!this.isActive() || !this.db) {
      return { servers: 0, channels: 0, members: 0, walBytes: 0 };
    }
    try {
      const s = this.db.prepare('SELECT COUNT(*) AS cnt FROM servers_index').get() as { cnt?: number } | undefined;
      const c = this.db.prepare('SELECT COUNT(*) AS cnt FROM channels_index').get() as { cnt?: number } | undefined;
      const m = this.db.prepare('SELECT COUNT(*) AS cnt FROM server_members_index').get() as { cnt?: number } | undefined;
      return {
        servers: Number(s?.cnt || 0),
        channels: Number(c?.cnt || 0),
        members: Number(m?.cnt || 0),
        walBytes: this.getWalBytes(),
      };
    } catch {
      return { servers: 0, channels: 0, members: 0, walBytes: this.getWalBytes() };
    }
  }

  createSnapshotBackup(targetFilePath: string): {
    ok: boolean;
    path?: string;
    sizeBytes?: number;
    error?: string;
  } {
    if (!this.isActive() || !this.db) {
      return { ok: false, error: 'SQLite depolama motoru etkin değil.' };
    }
    try {
      const resolved = path.resolve(targetFilePath);
      fs.mkdirSync(path.dirname(resolved), { recursive: true });
      if (fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
      const escapedSqlPath = resolved.replace(/'/g, "''");
      this.db.exec(`VACUUM INTO '${escapedSqlPath}'`);
      const sizeBytes = fs.existsSync(resolved) ? fs.statSync(resolved).size : 0;
      return { ok: true, path: resolved, sizeBytes };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'SQLite yedek oluşturulamadı.' };
    }
  }

  close(): void {
    if (this.db) {
      try {
        this.db.close();
      } catch {}
      this.db = null;
      this.active = false;
    }
  }
}
