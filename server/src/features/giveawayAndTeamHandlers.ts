import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express, Request, RequestHandler } from 'express';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { GiveawayData, Message, Server, User } from '../types.js';
import { getPersistentDir } from '../storage.js';
import type { SqliteKvBackend } from '../sqliteStore.js';

export function pickGiveawayWinners(
  entries: string[],
  winnerCount = 1,
  rng: () => number = Math.random
): string[] {
  const unique = Array.from(new Set(entries.map((e) => String(e || '').trim()).filter(Boolean)));
  if (unique.length === 0) return [];
  const targetCount = Math.max(1, Math.min(unique.length, Math.floor(winnerCount || 1)));
  const pool = [...unique];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, targetCount);
}

const GIVEAWAYS_KV_KEY = 'store:giveaways';

export class GiveawayStore {
  private filePath: string;
  private kvBackend?: SqliteKvBackend;
  private giveaways = new Map<string, GiveawayData>();

  constructor(filePath = path.join(getPersistentDir(), 'giveaways.json'), kvBackend?: SqliteKvBackend) {
    this.filePath = filePath;
    this.kvBackend = kvBackend;
    this.load();
  }

  attachKvBackend(kvBackend: SqliteKvBackend): void {
    this.kvBackend = kvBackend;
    if (!kvBackend.isActive()) return;
    const fromSql =
      kvBackend.get<GiveawayData[]>(GIVEAWAYS_KV_KEY) ??
      kvBackend.importLegacy?.<GiveawayData[]>(GIVEAWAYS_KV_KEY, this.filePath);
    if (Array.isArray(fromSql)) {
      this.giveaways.clear();
      for (const item of fromSql) {
        if (item && typeof item.id === 'string') {
          this.giveaways.set(item.id, item);
        }
      }
    } else {
      kvBackend.set(GIVEAWAYS_KV_KEY, Array.from(this.giveaways.values()));
    }
  }

  private load() {
    if (this.kvBackend?.isActive()) {
      const fromSql =
        this.kvBackend.get<GiveawayData[]>(GIVEAWAYS_KV_KEY) ??
        this.kvBackend.importLegacy?.<GiveawayData[]>(GIVEAWAYS_KV_KEY, this.filePath);
      if (Array.isArray(fromSql)) {
        for (const item of fromSql) {
          if (item && typeof item.id === 'string') {
            this.giveaways.set(item.id, item);
          }
        }
        return;
      }
    }
    try {
      if (!fs.existsSync(this.filePath)) return;
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.id === 'string') {
            this.giveaways.set(item.id, item as GiveawayData);
          }
        }
      }
    } catch {
      // ignore corrupted store
    }
  }

  private persist() {
    if (this.kvBackend?.isActive()) {
      this.kvBackend.set(GIVEAWAYS_KV_KEY, Array.from(this.giveaways.values()));
      return;
    }
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      fs.writeFileSync(tmp, JSON.stringify(Array.from(this.giveaways.values()), null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // ignore disk write failures
    }
  }

  create(params: {
    serverId: string;
    channelId: string;
    messageId: string;
    prize: string;
    hostUsername: string;
    durationMs: number;
    winnerCount?: number;
    now?: number;
  }): GiveawayData {
    const now = params.now ?? Date.now();
    const safeDuration = Math.max(5000, Math.min(30 * 24 * 3600 * 1000, Math.floor(params.durationMs)));
    const record: GiveawayData = {
      id: `gw-${now}-${crypto.randomBytes(3).toString('hex')}`,
      serverId: params.serverId,
      channelId: params.channelId,
      messageId: params.messageId,
      prize: String(params.prize || 'Sürpriz Ödül').trim().slice(0, 140),
      hostUsername: params.hostUsername,
      winnerCount: Math.max(1, Math.min(10, Math.floor(params.winnerCount || 1))),
      entries: [],
      endsAt: now + safeDuration,
      ended: false,
      winners: [],
      createdAt: now,
    };
    this.giveaways.set(record.id, record);
    this.persist();
    return record;
  }

  get(id: string): GiveawayData | undefined {
    return this.giveaways.get(id);
  }

  listByChannel(channelId: string): GiveawayData[] {
    return Array.from(this.giveaways.values())
      .filter((g) => g.channelId === channelId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  toggleEntry(id: string, username: string, now = Date.now()): GiveawayData | null {
    const gw = this.giveaways.get(id);
    if (!gw || gw.ended || gw.endsAt <= now) return null;
    const cleanUser = String(username || '').trim();
    if (!cleanUser) return null;
    const exists = gw.entries.includes(cleanUser);
    gw.entries = exists ? gw.entries.filter((u) => u !== cleanUser) : [...gw.entries, cleanUser];
    this.giveaways.set(id, gw);
    this.persist();
    return { ...gw, entries: [...gw.entries], winners: [...gw.winners] };
  }

  reroll(id: string, rng: () => number = Math.random): GiveawayData | null {
    const gw = this.giveaways.get(id);
    if (!gw || !gw.ended) return null;
    gw.winners = pickGiveawayWinners(gw.entries, gw.winnerCount, rng);
    this.giveaways.set(id, gw);
    this.persist();
    return { ...gw, entries: [...gw.entries], winners: [...gw.winners] };
  }

  collectDueAndFinalize(now = Date.now(), rng: () => number = Math.random): GiveawayData[] {
    const finalized: GiveawayData[] = [];
    for (const gw of this.giveaways.values()) {
      if (!gw.ended && gw.endsAt <= now) {
        gw.ended = true;
        gw.winners = pickGiveawayWinners(gw.entries, gw.winnerCount, rng);
        this.giveaways.set(gw.id, gw);
        finalized.push({ ...gw, entries: [...gw.entries], winners: [...gw.winners] });
      }
    }
    if (finalized.length > 0) this.persist();
    return finalized;
  }
}

export interface GiveawayDeps {
  io: Pick<SocketIOServer, 'to'>;
  activeUsers: Map<string, User>;
  store: GiveawayStore;
  appendChannelMessage: (serverId: string, channelId: string, msg: Message) => void;
  updateStoredGiveawayMessage?: (channelId: string, messageId: string, giveaway: GiveawayData) => void;
  emitToChannelAudience?: (channelId: string, serverId: string | undefined, event: string, payload: unknown) => void;
  findServerByChannelId: (channelId: string) => Server | undefined;
  canUserAccessChannel: (user: Pick<User, 'id' | 'accountId' | 'username' | 'role'>, channelId: string) => boolean;
}

export function registerGiveawayRoutes(
  app: Express,
  deps: { store: GiveawayStore; requireAuth: RequestHandler; canUserAccessChannel: GiveawayDeps['canUserAccessChannel'] }
): void {
  app.get('/api/giveaways/:channelId', deps.requireAuth, (req, res) => {
    const authUser = (req as Request & {
      authUser?: { username: string; role: 'admin' | 'user'; account: { id: string } };
    }).authUser;
    const channelId = String(req.params.channelId || '').trim();
    if (!channelId || !authUser) {
      return res.status(400).json({ ok: false, error: 'Geçersiz kanal.' });
    }
    if (
      !deps.canUserAccessChannel(
        { id: authUser.account.id, accountId: authUser.account.id, username: authUser.username, role: authUser.role },
        channelId
      )
    ) {
      return res.status(403).json({ ok: false, error: 'Bu kanala erişim yetkiniz yok.' });
    }
    res.json({ ok: true, giveaways: deps.store.listByChannel(channelId) });
  });
}

export function registerGiveawaySocketHandlers(
  socket: Pick<Socket, 'id' | 'on' | 'emit'>,
  deps: GiveawayDeps
): void {
  const { io, activeUsers, store, appendChannelMessage, updateStoredGiveawayMessage, emitToChannelAudience, findServerByChannelId, canUserAccessChannel } = deps;
  const emitGiveawayUpdated = (gw: GiveawayData) => {
    if (emitToChannelAudience) {
      emitToChannelAudience(gw.channelId, gw.serverId, 'giveaway_updated', gw);
    } else {
      io.to(gw.channelId).emit('giveaway_updated', gw);
    }
  };

  socket.on(
    'giveaway_create',
    (payload: { channelId?: string; prize?: string; durationMs?: number; winnerCount?: number } = {}) => {
      const user = activeUsers.get(socket.id);
      const channelId = String(payload.channelId || '').trim();
      if (!user || !channelId || !canUserAccessChannel(user, channelId)) return;
      const srv = findServerByChannelId(channelId);
      if (!srv) return;
      const prize = String(payload.prize || '').trim();
      const durationMs = Number(payload.durationMs || 60_000);
      if (!prize || !Number.isFinite(durationMs) || durationMs < 5000) return;

      const msgId = `msg-gw-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const gw = store.create({
        serverId: srv.id,
        channelId,
        messageId: msgId,
        prize,
        hostUsername: user.username,
        durationMs,
        winnerCount: Number(payload.winnerCount || 1),
      });

      const msg: Message = {
        id: msgId,
        serverId: srv.id,
        channelId,
        author: {
          id: user.id,
          username: user.username,
          avatar: user.avatar || '🎁',
        },
        content: `🎁 **Çekiliş Başladı:** ${gw.prize}`,
        timestamp: new Date(gw.createdAt).toISOString(),
        giveaway: gw,
      };
      appendChannelMessage(srv.id, channelId, msg);
    }
  );

  socket.on('giveaway_toggle_entry', ({ giveawayId }: { giveawayId?: string } = {}) => {
    const user = activeUsers.get(socket.id);
    const id = String(giveawayId || '').trim();
    if (!user || !id) return;
    const existing = store.get(id);
    if (!existing || !canUserAccessChannel(user, existing.channelId)) return;
    const updated = store.toggleEntry(id, user.username);
    if (!updated) return;
    updateStoredGiveawayMessage?.(updated.channelId, updated.messageId, updated);
    emitGiveawayUpdated(updated);
  });

  socket.on('giveaway_reroll', ({ giveawayId }: { giveawayId?: string } = {}) => {
    const user = activeUsers.get(socket.id);
    const id = String(giveawayId || '').trim();
    if (!user || !id) return;
    const existing = store.get(id);
    if (!existing || !canUserAccessChannel(user, existing.channelId)) return;
    if (existing.hostUsername !== user.username && user.role !== 'admin') return;
    const updated = store.reroll(id);
    if (!updated) return;
    updateStoredGiveawayMessage?.(updated.channelId, updated.messageId, updated);
    emitGiveawayUpdated(updated);
  });
}

export function startGiveawayPoller(deps: {
  io: Pick<SocketIOServer, 'to'>;
  store: GiveawayStore;
  appendChannelMessage: (serverId: string, channelId: string, msg: Message) => void;
  updateStoredGiveawayMessage?: (channelId: string, messageId: string, giveaway: GiveawayData) => void;
  emitToChannelAudience?: (channelId: string, serverId: string | undefined, event: string, payload: unknown) => void;
}): NodeJS.Timeout {
  const timer = setInterval(() => {
    try {
      const done = deps.store.collectDueAndFinalize();
      for (const gw of done) {
        deps.updateStoredGiveawayMessage?.(gw.channelId, gw.messageId, gw);
        if (deps.emitToChannelAudience) {
          deps.emitToChannelAudience(gw.channelId, gw.serverId, 'giveaway_updated', gw);
        } else {
          deps.io.to(gw.channelId).emit('giveaway_updated', gw);
        }
        const winnerLine =
          gw.winners.length > 0
            ? `🎉 **Çekiliş Sonuçlandı (${gw.prize})!** Tebrikler: ${gw.winners.map((w) => `@${w}`).join(', ')}`
            : `🎁 **Çekiliş Sona Erdi (${gw.prize}):** Katılımcı olmadığı için kazanan belirlenemedi.`;
        deps.appendChannelMessage(gw.serverId, gw.channelId, {
          id: `msg-gwend-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          serverId: gw.serverId,
          channelId: gw.channelId,
          author: { id: 'system-giveaway', username: 'Çekiliş Botu', avatar: '🎁' },
          content: winnerLine,
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      // ignore interval errors
    }
  }, 10_000);
  timer.unref?.();
  return timer;
}
