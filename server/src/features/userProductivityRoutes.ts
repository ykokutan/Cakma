import fs from 'node:fs';
import path from 'node:path';
import type { Express, RequestHandler, Response } from 'express';
import type { Message } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { SqliteKvBackend } from '../sqliteStore.js';
import { bookmarksUpsertBodySchema, missedCallsAckBodySchema, validateBody } from '../validation/index.js';

export const MAX_BOOKMARKS_PER_USER = 200;
export const MAX_MISSED_CALLS_PER_USER = 50;

export interface SyncedBookmarkEntry {
  message: Message;
  note?: string;
  tag?: string;
  savedAt: string;
}

export interface MissedCallRecord {
  id: string;
  callerUsername: string;
  callerAvatar?: string;
  targetUsername: string;
  reason: 'missed' | 'timeout';
  createdAt: string;
  acked: boolean;
}

const BOOKMARKS_KV_KEY = 'store:user_bookmarks';
const MISSED_CALLS_KV_KEY = 'store:missed_calls';

export class BookmarksStore {
  private readonly filePath: string;
  private kvBackend?: SqliteKvBackend;
  private byUser: Record<string, SyncedBookmarkEntry[]>;

  constructor(filePath: string, kvBackend?: SqliteKvBackend) {
    this.filePath = filePath;
    this.kvBackend = kvBackend;
    this.byUser = this.load();
  }

  public attachKvBackend(kvBackend: SqliteKvBackend): void {
    this.kvBackend = kvBackend;
    if (!kvBackend.isActive()) return;
    const fromSql =
      kvBackend.get<Record<string, SyncedBookmarkEntry[]>>(BOOKMARKS_KV_KEY) ??
      kvBackend.importLegacy?.<Record<string, SyncedBookmarkEntry[]>>(BOOKMARKS_KV_KEY, this.filePath);
    if (fromSql && typeof fromSql === 'object' && !Array.isArray(fromSql)) {
      this.byUser = fromSql;
    } else {
      kvBackend.set(BOOKMARKS_KV_KEY, this.byUser);
    }
  }

  private load(): Record<string, SyncedBookmarkEntry[]> {
    if (this.kvBackend?.isActive()) {
      const fromSql =
        this.kvBackend.get<Record<string, SyncedBookmarkEntry[]>>(BOOKMARKS_KV_KEY) ??
        this.kvBackend.importLegacy?.<Record<string, SyncedBookmarkEntry[]>>(BOOKMARKS_KV_KEY, this.filePath);
      if (fromSql && typeof fromSql === 'object' && !Array.isArray(fromSql)) {
        return fromSql;
      }
    }
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, SyncedBookmarkEntry[]>;
        }
      }
    } catch {
      // ignore corrupted store
    }
    return {};
  }

  private persist(): void {
    if (this.kvBackend?.isActive()) {
      this.kvBackend.set(BOOKMARKS_KV_KEY, this.byUser);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.byUser, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // ignore disk write failures
    }
  }

  public listForUser(username: string): SyncedBookmarkEntry[] {
    const key = username.trim().toLowerCase();
    return [...(this.byUser[key] || [])];
  }

  public upsertForUser(
    username: string,
    items: Array<{ message: Message; note?: string; tag?: string; savedAt?: string }>
  ): SyncedBookmarkEntry[] {
    const key = username.trim().toLowerCase();
    if (!key) return [];
    const current = [...(this.byUser[key] || [])];

    for (const raw of items) {
      if (!raw?.message || typeof raw.message.id !== 'string' || !raw.message.id.trim()) {
        continue;
      }
      const msgId = raw.message.id.trim();
      const idx = current.findIndex((entry) => entry.message.id === msgId);
      const nextEntry: SyncedBookmarkEntry = {
        message: raw.message,
        note: raw.note !== undefined ? String(raw.note).slice(0, 240) : idx >= 0 ? current[idx].note : undefined,
        tag: raw.tag !== undefined ? String(raw.tag).slice(0, 32) : idx >= 0 ? current[idx].tag : undefined,
        savedAt: raw.savedAt || (idx >= 0 ? current[idx].savedAt : new Date().toISOString()),
      };
      if (idx >= 0) {
        current.splice(idx, 1);
      }
      current.unshift(nextEntry);
    }

    const capped = current.slice(0, MAX_BOOKMARKS_PER_USER);
    this.byUser[key] = capped;
    this.persist();
    return [...capped];
  }

  public removeForUser(username: string, messageId: string): SyncedBookmarkEntry[] {
    const key = username.trim().toLowerCase();
    const cleanId = messageId.trim();
    if (!key || !cleanId) return this.listForUser(username);
    const current = this.byUser[key] || [];
    const next = current.filter((entry) => entry.message.id !== cleanId);
    this.byUser[key] = next;
    this.persist();
    return [...next];
  }
}

export class MissedCallsStore {
  private readonly filePath: string;
  private kvBackend?: SqliteKvBackend;
  private byUser: Record<string, MissedCallRecord[]>;

  constructor(filePath: string, kvBackend?: SqliteKvBackend) {
    this.filePath = filePath;
    this.kvBackend = kvBackend;
    this.byUser = this.load();
  }

  public attachKvBackend(kvBackend: SqliteKvBackend): void {
    this.kvBackend = kvBackend;
    if (!kvBackend.isActive()) return;
    const fromSql =
      kvBackend.get<Record<string, MissedCallRecord[]>>(MISSED_CALLS_KV_KEY) ??
      kvBackend.importLegacy?.<Record<string, MissedCallRecord[]>>(MISSED_CALLS_KV_KEY, this.filePath);
    if (fromSql && typeof fromSql === 'object' && !Array.isArray(fromSql)) {
      this.byUser = fromSql;
    } else {
      kvBackend.set(MISSED_CALLS_KV_KEY, this.byUser);
    }
  }

  private load(): Record<string, MissedCallRecord[]> {
    if (this.kvBackend?.isActive()) {
      const fromSql =
        this.kvBackend.get<Record<string, MissedCallRecord[]>>(MISSED_CALLS_KV_KEY) ??
        this.kvBackend.importLegacy?.<Record<string, MissedCallRecord[]>>(MISSED_CALLS_KV_KEY, this.filePath);
      if (fromSql && typeof fromSql === 'object' && !Array.isArray(fromSql)) {
        return fromSql;
      }
    }
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, MissedCallRecord[]>;
        }
      }
    } catch {
      // ignore corrupted store
    }
    return {};
  }

  private persist(): void {
    if (this.kvBackend?.isActive()) {
      this.kvBackend.set(MISSED_CALLS_KV_KEY, this.byUser);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.byUser, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // ignore disk write failures
    }
  }

  public recordMissedCall(input: {
    callerUsername: string;
    callerAvatar?: string;
    targetUsername: string;
    reason?: 'missed' | 'timeout';
  }): MissedCallRecord | null {
    const targetKey = input.targetUsername.trim().toLowerCase();
    const callerClean = input.callerUsername.trim();
    if (!targetKey || !callerClean) return null;

    const record: MissedCallRecord = {
      id: `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      callerUsername: callerClean,
      callerAvatar: input.callerAvatar,
      targetUsername: input.targetUsername.trim(),
      reason: input.reason === 'timeout' ? 'timeout' : 'missed',
      createdAt: new Date().toISOString(),
      acked: false,
    };

    const current = [...(this.byUser[targetKey] || [])];
    current.unshift(record);
    this.byUser[targetKey] = current.slice(0, MAX_MISSED_CALLS_PER_USER);
    this.persist();
    return record;
  }

  public listForUser(username: string): MissedCallRecord[] {
    const key = username.trim().toLowerCase();
    return [...(this.byUser[key] || [])];
  }

  public countUnread(username: string): number {
    return this.listForUser(username).filter((item) => !item.acked).length;
  }

  public ackForUser(username: string, ids?: string[]): MissedCallRecord[] {
    const key = username.trim().toLowerCase();
    if (!key) return [];
    const current = this.byUser[key] || [];
    const idSet = Array.isArray(ids) && ids.length > 0 ? new Set(ids.map((id) => String(id).trim())) : null;
    const next = current.map((entry) => {
      if (!idSet || idSet.has(entry.id)) {
        return { ...entry, acked: true };
      }
      return entry;
    });
    this.byUser[key] = next;
    this.persist();
    return [...next];
  }
}

export function registerUserProductivityRoutes(
  app: Express,
  deps: {
    bookmarksStore: BookmarksStore;
    missedCallsStore: MissedCallsStore;
    requireAuth: RequestHandler;
  }
): void {
  app.get('/api/bookmarks', deps.requireAuth, (req, res: Response) => {
    const username = (req as AuthenticatedRequest).authUser?.username;
    if (!username) {
      res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
      return;
    }
    const bookmarks = deps.bookmarksStore.listForUser(username);
    res.json({ ok: true, bookmarks });
  });

  app.put('/api/bookmarks', deps.requireAuth, validateBody(bookmarksUpsertBodySchema), (req, res: Response) => {
    const username = (req as AuthenticatedRequest).authUser?.username;
    if (!username) {
      res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
      return;
    }
    const body = (req.body || {}) as {
      message?: Message;
      note?: string;
      tag?: string;
      bookmarks?: Array<{ message: Message; note?: string; tag?: string; savedAt?: string }>;
    };

    const items = Array.isArray(body.bookmarks)
      ? body.bookmarks
      : body.message
        ? [{ message: body.message, note: body.note, tag: body.tag }]
        : [];

    if (items.length === 0) {
      res.status(400).json({ ok: false, error: 'En az bir geçerli mesaj yer imi gönderilmelidir.' });
      return;
    }

    const bookmarks = deps.bookmarksStore.upsertForUser(username, items);
    res.json({ ok: true, bookmarks });
  });

  app.delete('/api/bookmarks/:messageId', deps.requireAuth, (req, res: Response) => {
    const username = (req as AuthenticatedRequest).authUser?.username;
    if (!username) {
      res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
      return;
    }
    const messageId = String(req.params.messageId || '').trim();
    if (!messageId) {
      res.status(400).json({ ok: false, error: 'messageId zorunludur.' });
      return;
    }
    const bookmarks = deps.bookmarksStore.removeForUser(username, messageId);
    res.json({ ok: true, bookmarks });
  });

  app.get('/api/calls/missed', deps.requireAuth, (req, res: Response) => {
    const username = (req as AuthenticatedRequest).authUser?.username;
    if (!username) {
      res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
      return;
    }
    const calls = deps.missedCallsStore.listForUser(username);
    const unreadCount = calls.filter((c) => !c.acked).length;
    res.json({ ok: true, calls, unreadCount });
  });

  app.post('/api/calls/missed/ack', deps.requireAuth, validateBody(missedCallsAckBodySchema), (req, res: Response) => {
    const username = (req as AuthenticatedRequest).authUser?.username;
    if (!username) {
      res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
      return;
    }
    const body = (req.body || {}) as { ids?: string[] };
    const calls = deps.missedCallsStore.ackForUser(username, body.ids);
    const unreadCount = calls.filter((c) => !c.acked).length;
    res.json({ ok: true, calls, unreadCount });
  });
}
