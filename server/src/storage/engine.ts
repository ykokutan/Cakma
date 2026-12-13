import fs from 'fs';
import path from 'path';
import type { AuditLog, Message, RegisteredAccount } from '../types.js';
import {
  ShardedMessageStore,
  getInitialMessagesSlice,
  getChannelMessagesPage,
  searchAllMessages,
  parseServerSearchQuery,
  matchesServerSearchQuery,
} from '../messageStore.js';
import { SqliteStore } from '../sqliteStore.js';
import { logger } from '../utils/logger.js';

export { getInitialMessagesSlice, getChannelMessagesPage, searchAllMessages };

export function getPersistentDir(): string {
  const override = process.env.CAKMA_DATA_DIR?.trim();
  if (override) return path.resolve(override);
  const cwd = process.cwd();
  if (path.basename(cwd) === 'server' && fs.existsSync(path.resolve(cwd, '..', 'package.json'))) {
    return path.resolve(cwd, '..', 'data');
  }
  return path.resolve(cwd, 'data');
}

export const DATA_DIR = getPersistentDir();
export const messageStore = new ShardedMessageStore(DATA_DIR);
export const sqliteStore = new SqliteStore(DATA_DIR);

export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

const pendingWrites = new Map<string, unknown>();
const pendingTimers = new Map<string, NodeJS.Timeout>();
const inFlightWrites = new Map<string, Promise<void>>();

export function safeWriteJson(filename: string, data: unknown): void {
  try {
    ensureDataDir();
    const filePath = path.join(DATA_DIR, filename);
    const tempPath = `${filePath}.tmp-${Date.now()}`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, filePath);
    if (sqliteStore.isActive()) sqliteStore.putJsonSnapshot(filename, data);
  } catch (err) {
    logger.error(`[Storage] ${filename} yazılamadı`, { err });
  }
}

async function writeJsonAsync(filename: string, data: unknown): Promise<void> {
  const prev = inFlightWrites.get(filename) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      try {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
        const filePath = path.join(DATA_DIR, filename);
        const tempPath = `${filePath}.tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await fs.promises.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf-8');
        await fs.promises.rename(tempPath, filePath);
        if (sqliteStore.isActive()) sqliteStore.putJsonSnapshot(filename, data);
      } catch (err) {
        logger.error(`[Storage] ${filename} asenkron yazılamadı`, { err });
      }
    });
  inFlightWrites.set(filename, next);
  try {
    await next;
  } finally {
    if (inFlightWrites.get(filename) === next) inFlightWrites.delete(filename);
  }
}

export function scheduleWriteJson(filename: string, data: unknown, delayMs = 250): void {
  pendingWrites.set(filename, data);
  const existing = pendingTimers.get(filename);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    pendingTimers.delete(filename);
    const snapshot = pendingWrites.get(filename);
    if (snapshot !== undefined) {
      pendingWrites.delete(filename);
      void writeJsonAsync(filename, snapshot);
    }
  }, delayMs);
  timer.unref?.();
  pendingTimers.set(filename, timer);
}

export function flushPendingWritesSync(): void {
  for (const [filename, timer] of pendingTimers.entries()) {
    clearTimeout(timer);
    pendingTimers.delete(filename);
  }
  const batchSnapshots: Array<[string, unknown]> = [];
  for (const [filename, data] of pendingWrites.entries()) {
    pendingWrites.delete(filename);
    try {
      ensureDataDir();
      const filePath = path.join(DATA_DIR, filename);
      const tempPath = `${filePath}.tmp-${Date.now()}`;
      fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tempPath, filePath);
      batchSnapshots.push([filename, data]);
    } catch (err) {
      logger.error(`[Storage] ${filename} yazılamadı`, { err });
    }
  }
  if (batchSnapshots.length > 0 && sqliteStore.isActive()) {
    sqliteStore.putJsonSnapshotBatch(batchSnapshots);
  }
  messageStore.flushSync();
}

export function flushAllSnapshotsToSqlite(snapshots: Array<[string, unknown]>): number {
  return sqliteStore.putJsonSnapshotBatch(snapshots);
}

export function getPendingWriteCount(): number {
  return pendingWrites.size + inFlightWrites.size + messageStore.getPendingCount();
}

export function safeReadJson<T>(filename: string, defaultValue: T): T {
  try {
    ensureDataDir();
    const filePath = path.join(DATA_DIR, filename);
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch (err) {
    logger.warn(`[Storage] ${filename} okunamadı, varsayılan kullanılıyor`, { err });
  }
  return defaultValue;
}

export function readUnifiedJsonDoc<T>(filename: string, defaultValue: T): T {
  if (sqliteStore.isActive()) {
    ensureDataDir();
    const filePath = path.join(DATA_DIR, filename);
    const fromSql = sqliteStore.importLegacyJsonIfAbsent<T>(filename, filePath);
    if (fromSql !== null && fromSql !== undefined) return fromSql;
  }
  return safeReadJson<T>(filename, defaultValue);
}

export function writeUnifiedJsonDoc(filename: string, data: unknown, syncWrite = false): void {
  if (sqliteStore.isActive()) sqliteStore.setJsonDocument(filename, data);
  if (syncWrite) safeWriteJson(filename, data);
  else scheduleWriteJson(filename, data);
}

export async function initStorageEngine(
  messagesMap?: Record<string, Message[]>,
  opts?: { accounts?: Map<string, RegisteredAccount>; auditLogs?: AuditLog[] }
) {
  const ok = await sqliteStore.init();
  if (ok && messagesMap) {
    const existingCount = sqliteStore.getMessageCount();
    if (existingCount === 0) {
      const imported = sqliteStore.importMessagesMap(messagesMap);
      logger.info(`[Storage] SQLite WAL + FTS5 aktif (${imported} mesaj JSON'dan SQLite'a aktarıldı).`);
    } else {
      const recent = sqliteStore.loadRecentMessagesPerChannel(300);
      for (const chId of Object.keys(messagesMap)) {
        if (!recent[chId]) delete messagesMap[chId];
      }
      for (const [chId, msgs] of Object.entries(recent)) {
        messagesMap[chId] = msgs;
      }
      logger.info(`[Storage] SQLite WAL + FTS5 aktif (toplam ${existingCount} mesaj, son pencere yüklendi).`);
    }
  } else {
    logger.info(`[Storage] Depolama motoru: ${sqliteStore.getEngineName()} (${sqliteStore.getInfo().reason})`);
  }

  if (ok && opts?.accounts) {
    sqliteStore.syncAccountsIndex(opts.accounts);
    const sqlCursors = sqliteStore.getAllReadCursors();
    for (const [unameLower, acc] of opts.accounts.entries()) {
      const sqlMap = sqlCursors.get(unameLower);
      const jsonMap = acc.readCursors || {};
      if (sqlMap) {
        acc.readCursors = { ...jsonMap, ...sqlMap };
      } else if (Object.keys(jsonMap).length > 0) {
        for (const [chId, msgId] of Object.entries(jsonMap)) {
          sqliteStore.upsertReadCursor(unameLower, chId, msgId);
        }
      }
    }
  }

  if (ok && opts?.auditLogs) {
    const sqlLogs = sqliteStore.listAuditLogs(200);
    if (sqlLogs.length === 0 && opts.auditLogs.length > 0) sqliteStore.importAuditLogs(opts.auditLogs);
    else if (sqlLogs.length > 0) opts.auditLogs.splice(0, opts.auditLogs.length, ...sqlLogs);
  }

  return sqliteStore.getInfo();
}

export function getStorageEngineInfo() {
  return sqliteStore.getInfo();
}

export function closeStorageEngine() {
  sqliteStore.close();
}

export function searchMessagesSmart(
  allMessages: Record<string, Message[]>,
  query: string,
  allowedChannelIds?: Set<string>,
  limit = 50
) {
  if (sqliteStore.isActive()) {
    const ftsHits = sqliteStore.searchMessagesFts(query, limit * 2);
    if (ftsHits.length > 0) {
      const byId = new Map<string, Message>();
      const chIds = new Set(ftsHits.map((h) => h.channelId));
      for (const chId of chIds) {
        if (allowedChannelIds && !allowedChannelIds.has(chId)) continue;
        for (const msg of allMessages[chId] || []) byId.set(msg.id, msg);
      }
      const parsed = parseServerSearchQuery(query);
      const hydrated: Array<{ channelId: string; message: Message }> = [];
      for (const hit of ftsHits) {
        if (allowedChannelIds && !allowedChannelIds.has(hit.channelId)) continue;
        let found = byId.get(hit.id);
        if (!found) {
          const fromDb = sqliteStore.getMessageById(hit.id);
          if (fromDb && fromDb.channelId === hit.channelId) found = fromDb.message;
        }
        if (found && matchesServerSearchQuery(found, parsed)) hydrated.push({ channelId: hit.channelId, message: found });
        if (hydrated.length >= limit) break;
      }
      if (hydrated.length > 0) return hydrated;
    }
  }
  return searchAllMessages(allMessages, query, allowedChannelIds, limit);
}

export function getChannelMessagesPageSmart(
  allMessages: Record<string, Message[]>,
  channelId: string,
  beforeId?: string,
  limit = 50
): { messages: Message[]; hasMore: boolean } {
  if (sqliteStore.isActive()) {
    const page = sqliteStore.getChannelMessagesPage(channelId, beforeId, limit);
    if (page.messages.length > 0 || !allMessages[channelId]?.length) return page;
  }
  return getChannelMessagesPage(allMessages[channelId], beforeId, limit);
}

export function getChannelMessageContextSmart(
  allMessages: Record<string, Message[]>,
  channelId: string,
  messageId: string,
  radius = 25
): { messages: Message[]; hasMoreBefore: boolean; hasMoreAfter: boolean; found: boolean } {
  if (sqliteStore.isActive()) {
    const ctx = sqliteStore.getMessagesAround(channelId, messageId, radius);
    if (ctx.found) return ctx;
  }
  const list = allMessages[channelId] || [];
  const idx = list.findIndex((m) => m.id === messageId);
  if (idx === -1) return { messages: [], hasMoreBefore: false, hasMoreAfter: false, found: false };
  const start = Math.max(0, idx - radius);
  const end = Math.min(list.length, idx + radius + 1);
  return { messages: list.slice(start, end), hasMoreBefore: start > 0, hasMoreAfter: end < list.length, found: true };
}
