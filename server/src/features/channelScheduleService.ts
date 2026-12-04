import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express, Request, RequestHandler } from 'express';
import type { Message, Server, ServerPermission, User } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import { getPersistentDir } from '../storage.js';

export interface ChannelScheduleRule {
  id: string;
  serverId: string;
  channelId: string;
  autoArchiveAfterHours?: number;
  slowmodeStartHour?: number;
  slowmodeEndHour?: number;
  slowmodeSeconds?: number;
  lockDuringWindow?: boolean;
  createdBy: string;
  createdAt: string;
}

export function isHourWithinWindow(currentHour: number, startHour?: number, endHour?: number): boolean {
  if (
    typeof startHour !== 'number' ||
    typeof endHour !== 'number' ||
    !Number.isFinite(startHour) ||
    !Number.isFinite(endHour)
  ) {
    return false;
  }
  const h = ((Math.floor(currentHour) % 24) + 24) % 24;
  const s = ((Math.floor(startHour) % 24) + 24) % 24;
  const e = ((Math.floor(endHour) % 24) + 24) % 24;
  if (s === e) return true;
  if (s < e) return h >= s && h < e;
  // Crosses midnight e.g. 23 -> 6
  return h >= s || h < e;
}

export function shouldAutoArchiveChannel(
  lastMessageEpochMs: number,
  autoArchiveAfterHours?: number,
  nowMs = Date.now()
): boolean {
  if (!autoArchiveAfterHours || autoArchiveAfterHours <= 0 || !Number.isFinite(lastMessageEpochMs)) {
    return false;
  }
  return nowMs - lastMessageEpochMs >= autoArchiveAfterHours * 3600 * 1000;
}

export class ChannelScheduleStore {
  private filePath: string;
  private rules: ChannelScheduleRule[] = [];

  constructor(filePath = path.join(getPersistentDir(), 'channel_schedules.json')) {
    this.filePath = filePath;
    this.load();
  }

  private load() {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      if (Array.isArray(parsed)) this.rules = parsed as ChannelScheduleRule[];
    } catch {
      this.rules = [];
    }
  }

  private persist() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      fs.writeFileSync(tmp, JSON.stringify(this.rules, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // ignore
    }
  }

  listByServer(serverId: string): ChannelScheduleRule[] {
    return this.rules.filter((r) => r.serverId === serverId);
  }

  listAll(): ChannelScheduleRule[] {
    return [...this.rules];
  }

  upsert(rule: Omit<ChannelScheduleRule, 'id' | 'createdAt'>): ChannelScheduleRule {
    this.rules = this.rules.filter(
      (r) => !(r.serverId === rule.serverId && r.channelId === rule.channelId)
    );
    const created: ChannelScheduleRule = {
      ...rule,
      id: `sched-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.rules.push(created);
    this.persist();
    return created;
  }

  remove(serverId: string, ruleId: string): boolean {
    const before = this.rules.length;
    this.rules = this.rules.filter((r) => !(r.serverId === serverId && r.id === ruleId));
    if (this.rules.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }
}

export interface ChannelScheduleDeps {
  requireAuth: RequestHandler;
  store: ChannelScheduleStore;
  servers: Server[];
  saveServers: (servers: Server[]) => void;
  messages: Record<string, Message[]>;
  emitServerUpdatedToMembers: (srv: Server) => void;
  checkServerPermission: (user: User, server: Server, perm: ServerPermission) => boolean;
  isUserServerOwner: (user: Pick<User, 'id' | 'accountId' | 'username' | 'role'>, server: Server) => boolean;
}

export function registerChannelScheduleRoutes(app: Express, deps: ChannelScheduleDeps): void {
  const canManage = (req: Request, srv: Server): boolean => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const userObj = {
      id: authUser.account.id,
      accountId: authUser.account.id,
      username: authUser.username,
      avatar: authUser.account.avatar,
      status: 'online' as const,
      role: authUser.role,
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
    };
    return (
      authUser.role === 'admin' ||
      deps.isUserServerOwner(userObj, srv) ||
      deps.checkServerPermission(userObj, srv, 'manage_channels')
    );
  };

  app.get('/api/servers/:serverId/channel-schedules', deps.requireAuth, (req: Request, res) => {
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManage(req, srv)) return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    res.json({ ok: true, schedules: deps.store.listByServer(srv.id) });
  });

  app.post('/api/servers/:serverId/channel-schedules', deps.requireAuth, (req: Request, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManage(req, srv)) return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });

    const channelId = String(req.body?.channelId || '').trim();
    if (!channelId || !srv.channels.some((c) => c.id === channelId)) {
      return res.status(400).json({ ok: false, error: 'Geçerli bir kanal seçin.' });
    }

    const autoArchiveAfterHours =
      req.body?.autoArchiveAfterHours !== undefined
        ? Math.max(0, Math.min(720, Math.floor(Number(req.body.autoArchiveAfterHours) || 0)))
        : undefined;
    const slowmodeSeconds =
      req.body?.slowmodeSeconds !== undefined
        ? Math.max(0, Math.min(3600, Math.floor(Number(req.body.slowmodeSeconds) || 0)))
        : undefined;
    const slowmodeStartHour =
      req.body?.slowmodeStartHour !== undefined
        ? Math.max(0, Math.min(23, Math.floor(Number(req.body.slowmodeStartHour) || 0)))
        : undefined;
    const slowmodeEndHour =
      req.body?.slowmodeEndHour !== undefined
        ? Math.max(0, Math.min(23, Math.floor(Number(req.body.slowmodeEndHour) || 0)))
        : undefined;

    const saved = deps.store.upsert({
      serverId: srv.id,
      channelId,
      autoArchiveAfterHours: autoArchiveAfterHours || undefined,
      slowmodeSeconds: slowmodeSeconds || undefined,
      slowmodeStartHour,
      slowmodeEndHour,
      lockDuringWindow: Boolean(req.body?.lockDuringWindow),
      createdBy: authUser.username,
    });
    return res.json({ ok: true, schedule: saved });
  });

  app.delete('/api/servers/:serverId/channel-schedules/:ruleId', deps.requireAuth, (req: Request, res) => {
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManage(req, srv)) return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    const removed = deps.store.remove(srv.id, req.params.ruleId);
    if (!removed) return res.status(404).json({ ok: false, error: 'Kural bulunamadı.' });
    return res.json({ ok: true });
  });
}

export function startChannelScheduleLoop(deps: {
  store: ChannelScheduleStore;
  servers: Server[];
  saveServers: (servers: Server[]) => void;
  messages: Record<string, Message[]>;
  emitServerUpdatedToMembers: (srv: Server) => void;
}): NodeJS.Timeout {
  const timer = setInterval(() => {
    try {
      const nowMs = Date.now();
      const hour = new Date(nowMs).getHours();
      const dirtyServers = new Set<Server>();

      for (const rule of deps.store.listAll()) {
        const srv = deps.servers.find((s) => s.id === rule.serverId);
        if (!srv) continue;
        const ch = srv.channels.find((c) => c.id === rule.channelId);
        if (!ch) continue;

        if (rule.slowmodeSeconds && typeof rule.slowmodeStartHour === 'number' && typeof rule.slowmodeEndHour === 'number') {
          const inWindow = isHourWithinWindow(hour, rule.slowmodeStartHour, rule.slowmodeEndHour);
          const targetSlowmode = inWindow ? rule.slowmodeSeconds : 0;
          if ((ch.slowmodeSeconds || 0) !== targetSlowmode) {
            ch.slowmodeSeconds = targetSlowmode;
            dirtyServers.add(srv);
          }
        }

        if (rule.autoArchiveAfterHours && rule.autoArchiveAfterHours > 0) {
          const list = deps.messages[ch.id] || [];
          const lastTs = list.length > 0 ? new Date(list[list.length - 1].timestamp).getTime() : 0;
          if (lastTs > 0 && shouldAutoArchiveChannel(lastTs, rule.autoArchiveAfterHours, nowMs)) {
            if (!ch.topic?.startsWith('[Arşivlendi]')) {
              ch.topic = `[Arşivlendi] ${ch.topic || ''}`.trim();
              dirtyServers.add(srv);
            }
          }
        }
      }

      if (dirtyServers.size > 0) {
        deps.saveServers(deps.servers);
        for (const srv of dirtyServers) {
          deps.emitServerUpdatedToMembers(srv);
        }
      }
    } catch {
      // ignore interval errors
    }
  }, 60_000);
  timer.unref?.();
  return timer;
}
