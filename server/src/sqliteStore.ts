import fs from 'fs';
import path from 'path';
import type { AuditLog, ContentReport, Message, RegisteredAccount } from './types.js';
import {
  SQLITE_INIT_SCHEMA_SQL,
  buildMessageFtsDocument,
  extractErrorMessage,
  type FtsSearchHit,
  type SqliteDatabaseLike,
  type SqliteKvBackend,
} from './sqlite/ftsUtils.js';
import {
  sqlDeleteLastNChannelMessages,
  sqlDeleteMessagesBulk,
  sqlExportAllMessagesMap,
  sqlExtractReferencedUrls,
  sqlGetChannelMessagesPage,
  sqlGetMessagesAround,
  sqlImportMessagesMap,
  sqlIndexMessage,
  sqlLoadChannelRecentMessages,
  sqlLoadRecentMessagesPerChannel,
  sqlReplaceChannelMessages,
  sqlSearchMessagesFts,
  sqlSweepExpiredMessages,
  sqlSyncAllMessages,
  sqlUpsertMessage,
  type SeqState,
} from './sqlite/messageQueries.js';
import {
  sqlBackupToFile,
  sqlCreateSnapshotBackup,
  sqlImportAuditLogs,
  sqlListAccountSummaries,
  sqlSyncAccountsIndex,
  sqlSyncContentReports,
  sqlSyncServersRelational,
} from './sqlite/entityAndRelationalQueries.js';
import { sqlSearchSocialPostsFts, sqlSyncSocialPostsFts } from './sqlite/socialQueries.js';
import type { SocialPostRecord } from './types.js';

export type { FtsSearchHit, SqliteKvBackend };
export { buildMessageFtsDocument };

/**
 * Zero-native optional SQLite (WAL + FTS5) primary message & snapshot adapter powered by `node:sqlite`.
 * Gracefully stays disabled on runtimes without `node:sqlite` or when `STORAGE_ENGINE=json`.
 */
export class SqliteStore {
  private db: SqliteDatabaseLike | null = null;
  private active = false;
  private seqState: SeqState = { nextSeq: 0 };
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
      const sqliteMod = (await import(modName)) as { DatabaseSync?: new (p: string) => SqliteDatabaseLike };
      const DatabaseSync = sqliteMod?.DatabaseSync;
      if (typeof DatabaseSync !== 'function') {
        this.initReason = 'no-DatabaseSync';
        return false;
      }
      this.db = new DatabaseSync(this.dbPath);
      this.db.exec(SQLITE_INIT_SCHEMA_SQL);
      const seqRow = this.db.prepare('SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM messages').get();
      this.seqState.nextSeq = Number(seqRow?.maxSeq || 0);
      this.active = true;
      this.initReason = 'ok';
      this.runSchemaMigrations();
      return true;
    } catch (err: unknown) {
      this.db = null;
      this.active = false;
      this.initReason = extractErrorMessage(err, 'unavailable');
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
    if (!this.isActive() || !this.db) return;
    try {
      this.db
        .prepare('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)')
        .run(key, JSON.stringify(value), new Date().toISOString());
    } catch {}
  }

  putJsonSnapshotBatch(entries: Array<[string, unknown]>): number {
    if (!this.isActive() || !this.db || !Array.isArray(entries) || entries.length === 0) return 0;
    let written = 0;
    try {
      this.db.exec('BEGIN IMMEDIATE');
      const stmt = this.db.prepare('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)');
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

  getJsonSnapshot<T = unknown>(key: string): T | null {
    if (!this.isActive() || !this.db) return null;
    try {
      const row = this.db.prepare('SELECT value FROM kv_store WHERE key = ?').get(key);
      if (row && typeof row.value === 'string') return JSON.parse(row.value) as T;
    } catch {}
    return null;
  }

  private runSchemaMigrations(): void {
    if (!this.isActive() || !this.db) return;
    const migrations = [
      { version: 1, name: 'v1_unified_kv_stores' },
      { version: 2, name: 'v2_complete_kv_and_dlq' },
      { version: 3, name: 'v3_social_media_platform' },
    ];
    try {
      const checkStmt = this.db.prepare('SELECT version FROM schema_migrations WHERE version = ?');
      const insertStmt = this.db.prepare(
        'INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
      );
      for (const m of migrations) {
        if (!checkStmt.get(m.version)) insertStmt.run(m.version, m.name, new Date().toISOString());
      }
    } catch {}
  }

  getSchemaVersion(): number {
    if (!this.isActive() || !this.db) return 0;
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
    if (!this.isActive() || !this.db || !docKey) return false;
    try {
      this.db
        .prepare('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)')
        .run(docKey, JSON.stringify(value), new Date().toISOString());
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
      importLegacy: <T = unknown>(key: string, filePath: string) => this.importLegacyJsonIfAbsent<T>(key, filePath),
    };
  }

  getMessageCount(): number {
    if (!this.isActive() || !this.db) return 0;
    try {
      const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM messages').get();
      return Number(row?.cnt || 0);
    } catch {
      return 0;
    }
  }

  upsertMessage(channelId: string, msg: Message): void {
    if (this.isActive() && this.db) sqlUpsertMessage(this.db, this.seqState, channelId, msg);
  }

  deleteMessage(id: string): void {
    if (!this.isActive() || !this.db || !id) return;
    try {
      this.db.prepare('DELETE FROM messages WHERE id = ?').run(id);
      this.removeMessage(id);
    } catch {}
  }

  getChannelMessageCount(channelId: string): number {
    if (!this.isActive() || !this.db || !channelId) return 0;
    try {
      const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM messages WHERE channel_id = ?').get(channelId);
      return Number(row?.cnt || 0);
    } catch {
      return 0;
    }
  }

  loadChannelRecentMessages(channelId: string, limit = 300): Message[] {
    return this.isActive() && this.db ? sqlLoadChannelRecentMessages(this.db, channelId, limit) : [];
  }

  deleteLastNChannelMessages(channelId: string, count: number, recentLimit = 300) {
    if (!this.isActive() || !this.db) return { deletedIds: [] as string[], remainingRecent: [] as Message[] };
    return sqlDeleteLastNChannelMessages(this.db, channelId, count, recentLimit);
  }

  sweepExpiredMessages(nowMs = Date.now()) {
    return this.isActive() && this.db ? sqlSweepExpiredMessages(this.db, nowMs) : [];
  }

  deleteMessagesBulk(ids: string[]): number {
    return this.isActive() && this.db ? sqlDeleteMessagesBulk(this.db, ids) : 0;
  }

  deleteChannelMessages(channelId: string): void {
    if (!this.isActive() || !this.db || !channelId) return;
    try {
      this.db.prepare('DELETE FROM messages WHERE channel_id = ?').run(channelId);
      this.db.prepare('DELETE FROM messages_fts WHERE channel_id = ?').run(channelId);
    } catch {}
  }

  replaceChannelMessages(channelId: string, list: Message[]): void {
    if (this.isActive() && this.db) sqlReplaceChannelMessages(this.db, this.seqState, channelId, list);
  }

  importMessagesMap(messagesMap: Record<string, Message[]>, clearExisting = false): number {
    return this.isActive() && this.db ? sqlImportMessagesMap(this.db, this.seqState, messagesMap, clearExisting) : 0;
  }

  loadRecentMessagesPerChannel(limitPerChannel = 300): Record<string, Message[]> {
    return this.isActive() && this.db ? sqlLoadRecentMessagesPerChannel(this.db, limitPerChannel) : {};
  }

  exportAllMessagesMap(): Record<string, Message[]> {
    return this.isActive() && this.db ? sqlExportAllMessagesMap(this.db) : {};
  }

  getChannelMessagesPage(channelId: string, beforeId?: string, limit = 50) {
    return this.isActive() && this.db
      ? sqlGetChannelMessagesPage(this.db, channelId, beforeId, limit)
      : { messages: [], hasMore: false };
  }

  getMessageById(id: string): { channelId: string; message: Message } | null {
    if (!this.isActive() || !this.db || !id) return null;
    try {
      const row = this.db
        .prepare('SELECT channel_id as channelId, payload FROM messages WHERE id = ?')
        .get(id) as { channelId: string; payload: string } | undefined;
      return row ? { channelId: row.channelId, message: JSON.parse(row.payload) as Message } : null;
    } catch {
      return null;
    }
  }

  getMessagesAround(channelId: string, messageId: string, radius = 25) {
    return this.isActive() && this.db
      ? sqlGetMessagesAround(this.db, channelId, messageId, radius)
      : { messages: [], hasMoreBefore: false, hasMoreAfter: false, found: false };
  }

  upsertReadCursor(username: string, channelId: string, lastMessageId: string): void {
    if (!this.isActive() || !this.db || !username || !channelId || !lastMessageId) return;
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
    if (!this.isActive() || !this.db || !username) return {};
    const out: Record<string, string> = {};
    try {
      const rows = this.db
        .prepare('SELECT channel_id as channelId, last_message_id as lastMessageId FROM read_cursors WHERE username = ?')
        .all(username.trim().toLowerCase()) as unknown as Array<{ channelId: string; lastMessageId: string }>;
      for (const row of rows) out[row.channelId] = row.lastMessageId;
    } catch {}
    return out;
  }

  getAllReadCursors(): Map<string, Record<string, string>> {
    const out = new Map<string, Record<string, string>>();
    if (!this.isActive() || !this.db) return out;
    try {
      const rows = this.db
        .prepare('SELECT username, channel_id as channelId, last_message_id as lastMessageId FROM read_cursors')
        .all() as unknown as Array<{ username: string; channelId: string; lastMessageId: string }>;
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
    if (!this.isActive() || !this.db || !username) return;
    try {
      this.db.prepare('DELETE FROM read_cursors WHERE username = ?').run(username.trim().toLowerCase());
    } catch {}
  }

  insertAuditLog(entry: AuditLog): void {
    if (!this.isActive() || !this.db || !entry?.id) return;
    try {
      this.db
        .prepare('INSERT OR IGNORE INTO audit_logs (id, action, details, type, timestamp) VALUES (?, ?, ?, ?, ?)')
        .run(entry.id, entry.action, entry.details, entry.type, entry.timestamp);
    } catch {}
  }

  importAuditLogs(entries: AuditLog[]): number {
    return this.isActive() && this.db ? sqlImportAuditLogs(this.db, entries) : 0;
  }

  listAuditLogs(limit = 200): AuditLog[] {
    if (!this.isActive() || !this.db) return [];
    const clamped = Math.min(Math.max(Number(limit) || 200, 1), 1000);
    try {
      const rows = this.db
        .prepare('SELECT id, action, details, type, timestamp FROM audit_logs ORDER BY rowid DESC LIMIT ?')
        .all(clamped) as unknown as AuditLog[];
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  }

  indexMessage(
    channelId: string,
    msg: Pick<Message, 'id' | 'content' | 'author'> & Partial<Pick<Message, 'attachments' | 'forumPost' | 'lfg'>>
  ): void {
    if (this.isActive() && this.db) sqlIndexMessage(this.db, channelId, msg);
  }

  removeMessage(id: string): void {
    if (!this.isActive() || !this.db || !id) return;
    try {
      this.db.prepare('DELETE FROM messages_fts WHERE id = ?').run(id);
    } catch {}
  }

  syncAllMessages(messagesMap: Record<string, Message[]>): number {
    return this.isActive() && this.db ? sqlSyncAllMessages(this.db, messagesMap) : 0;
  }

  searchMessagesFts(query: string, limit = 50): FtsSearchHit[] {
    return this.isActive() && this.db ? sqlSearchMessagesFts(this.db, query, limit) : [];
  }

  backupToFile(destPath: string): { ok: boolean; bytes?: number; error?: string } {
    if (!this.isActive() || !this.db) return { ok: false, error: 'SQLite depolama motoru aktif değil.' };
    return sqlBackupToFile(this.db, destPath);
  }

  getAllReferencedAttachmentUrls(): string[] {
    return this.isActive() && this.db ? sqlExtractReferencedUrls(this.db, false) : [];
  }

  getPinnedAttachmentUrls(): string[] {
    return this.isActive() && this.db ? sqlExtractReferencedUrls(this.db, true) : [];
  }

  syncAccountsIndex(accounts: Map<string, RegisteredAccount>): number {
    return this.isActive() && this.db ? sqlSyncAccountsIndex(this.db, accounts) : 0;
  }

  listAccountSummaries(limit = 500) {
    return this.isActive() && this.db ? sqlListAccountSummaries(this.db, limit) : [];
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
    return this.isActive() && this.db ? sqlSyncContentReports(this.db, reports) : 0;
  }

  listContentReports(status?: ContentReport['status'], limit = 200): ContentReport[] {
    if (!this.isActive() || !this.db) return [];
    const capped = Math.min(Math.max(limit, 1), 1000);
    try {
      const rows = status
        ? (this.db
            .prepare('SELECT payload FROM content_reports WHERE status = ? ORDER BY created_at DESC LIMIT ?')
            .all(status, capped) as unknown as Array<{ payload?: string }>)
        : (this.db
            .prepare('SELECT payload FROM content_reports ORDER BY created_at DESC LIMIT ?')
            .all(capped) as unknown as Array<{ payload?: string }>);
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
        .all(capped) as unknown as Array<{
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
      return fs.existsSync(walPath) ? fs.statSync(walPath).size || 0 : 0;
    } catch {
      return 0;
    }
  }

  runWalPassiveCheckpoint(): { busy: number; log: number; checkpointed: number; walBytesAfter: number } {
    if (!this.isActive() || !this.db) return { busy: 0, log: 0, checkpointed: 0, walBytesAfter: 0 };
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
    return this.isActive() && this.db ? sqlSyncServersRelational(this.db, serversList) : { servers: 0, channels: 0, members: 0 };
  }

  getServersRelational(): { servers: Array<Record<string, unknown>>; channelsCount: number; membersCount: number } {
    if (!this.isActive() || !this.db) return { servers: [], channelsCount: 0, membersCount: 0 };
    try {
      const serverRows = this.db
        .prepare(
          'SELECT id, name, owner, category, is_discoverable AS isDiscoverable, member_count AS memberCount, channel_count AS channelCount, updated_at AS updatedAt FROM servers_index'
        )
        .all() as Array<Record<string, unknown>>;
      const chCountRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM channels_index').get() as { cnt?: number } | undefined;
      const memCountRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM server_members_index').get() as { cnt?: number } | undefined;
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
    if (!this.isActive() || !this.db) return { servers: 0, channels: 0, members: 0, walBytes: 0 };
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

  createSnapshotBackup(targetFilePath: string) {
    if (!this.isActive() || !this.db) return { ok: false, error: 'SQLite depolama motoru etkin değil.' };
    return sqlCreateSnapshotBackup(this.db, targetFilePath);
  }

  syncSocialPostsFts(posts: SocialPostRecord[]): void {
    if (!this.isActive() || !this.db) return;
    sqlSyncSocialPostsFts(this.db, posts);
  }

  searchSocialPostsFts(query: string, limit = 80): string[] {
    if (!this.isActive() || !this.db) return [];
    return sqlSearchSocialPostsFts(this.db, query, limit);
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
