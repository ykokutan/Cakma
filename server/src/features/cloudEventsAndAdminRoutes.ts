import express, { type Express, type Request, type RequestHandler, type Response } from 'express';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { getStorageEngineInfo, sqliteStore } from '../storage.js';
import { scanAndCleanOrphanUploads, collectReferencedMediaUrls } from '../utils/uploadCleaner.js';
import { isServerOwner } from '../utils/serverIdentity.js';
import { AuthenticatedRequest, validateExternalWebhookUrl } from '../utils/adminAuth.js';
import type { Server } from '../types.js';
import type { CloudSyncContext, ServerEventItem } from './cloudSyncAndEvents.js';
import { logger } from '../utils/logger.js';
import {
  createServerEventBodySchema,
  rsvpServerEventBodySchema,
  userPrefsPatchBodySchema,
  validateBody,
} from '../validation/index.js';

interface SocketIdentityData {
  data?: { username?: unknown };
  handshake: {
    auth?: Record<string, unknown>;
    address?: string;
    headers?: Record<string, unknown>;
    time?: string;
  };
}

function getSocketUsername(sock: Socket, activeUsers: Map<string, { username: string }>): string | undefined {
  const active = activeUsers.get(sock.id)?.username;
  if (active) return active;
  const typed = sock as unknown as SocketIdentityData;
  const dataName = typed.data?.username;
  if (typeof dataName === 'string' && dataName) return dataName;
  const authName = typed.handshake?.auth?.username;
  return typeof authName === 'string' && authName ? authName : undefined;
}

export function findDueEventReminders(
  eventsByServer: Record<string, ServerEventItem[]>,
  nowMs: number,
  leadWindowMs = 15 * 60_000
): ServerEventItem[] {
  const due: ServerEventItem[] = [];
  for (const list of Object.values(eventsByServer || {})) {
    if (!Array.isArray(list)) continue;
    for (const ev of list) {
      if (!ev || ev.remindedAt) continue;
      const scheduledMs = Date.parse(ev.scheduledAt);
      if (!Number.isFinite(scheduledMs)) continue;
      if (scheduledMs > nowMs && scheduledMs - nowMs <= leadWindowMs) due.push(ev);
    }
  }
  return due;
}

export function findDueEventAutoStarts(
  eventsByServer: Record<string, ServerEventItem[]>,
  nowMs: number,
  maxLateMs = 5 * 60_000
): ServerEventItem[] {
  const due: ServerEventItem[] = [];
  for (const list of Object.values(eventsByServer || {})) {
    if (!Array.isArray(list)) continue;
    for (const ev of list) {
      if (!ev || ev.startedAt) continue;
      if (!ev.autoStartStage && !ev.channelId) continue;
      const scheduledMs = Date.parse(ev.scheduledAt);
      if (!Number.isFinite(scheduledMs)) continue;
      if (scheduledMs <= nowMs && nowMs - scheduledMs <= maxLateMs) due.push(ev);
    }
  }
  return due;
}

function toHttpUrlFromLiveKit(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('wss://')) return `https://${trimmed.slice(6)}`;
  if (trimmed.startsWith('ws://')) return `http://${trimmed.slice(5)}`;
  return trimmed;
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

function sanitizeUserPrefsPatch(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  if (raw.userNotes && typeof raw.userNotes === 'object' && !Array.isArray(raw.userNotes)) {
    const notes: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.userNotes).slice(0, 200)) {
      const cleanKey = String(k || '').trim().toLowerCase().slice(0, 64);
      const cleanVal = String(v ?? '').trim().slice(0, 280);
      if (cleanKey && cleanVal) notes[cleanKey] = cleanVal;
    }
    out.userNotes = notes;
  }
  if (Array.isArray(raw.showcaseBadges)) {
    out.showcaseBadges = raw.showcaseBadges
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map((x) => x.trim().slice(0, 64))
      .slice(0, 3);
  }
  if (raw.bookmarkMeta && typeof raw.bookmarkMeta === 'object' && !Array.isArray(raw.bookmarkMeta)) {
    const meta: Record<string, { note?: string; tag?: string }> = {};
    for (const [id, entry] of Object.entries(raw.bookmarkMeta).slice(0, 300)) {
      if (!entry || typeof entry !== 'object') continue;
      const cleanId = String(id || '').trim().slice(0, 80);
      if (!cleanId) continue;
      const eObj = entry as Record<string, unknown>;
      meta[cleanId] = {
        note: typeof eObj.note === 'string' ? eObj.note.trim().slice(0, 240) : '',
        tag: typeof eObj.tag === 'string' ? eObj.tag.trim().slice(0, 32) : '',
      };
    }
    out.bookmarkMeta = meta;
  }
  if (Array.isArray(raw.personalNotes)) {
    out.personalNotes = raw.personalNotes
      .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
      .slice(0, 100)
      .map((n) => ({
        id: String(n.id || '').slice(0, 64),
        text: String(n.text || '').trim().slice(0, 1000),
        pinned: Boolean(n.pinned),
        createdAt: typeof n.createdAt === 'string' ? n.createdAt : new Date().toISOString(),
      }))
      .filter((n) => n.id && n.text);
  }
  if (Array.isArray(raw.keywordAlerts)) {
    out.keywordAlerts = Array.from(
      new Set(
        raw.keywordAlerts
          .filter((k): k is string => typeof k === 'string')
          .map((k) => k.trim().slice(0, 48))
          .filter((k) => k.length >= 2)
      )
    ).slice(0, 30);
  }
  const sanitizeGifList = (arr: unknown, limit: number) => {
    if (!Array.isArray(arr)) return undefined;
    const seen = new Set<string>();
    const items: Array<{ id: string; title: string; url: string; previewUrl?: string; addedAt: string }> = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
      if (!rawUrl || rawUrl.length > 1024) continue;
      if (!rawUrl.startsWith('https://') && !rawUrl.startsWith('http://') && !rawUrl.startsWith('/uploads/')) continue;
      if (seen.has(rawUrl)) continue;
      seen.add(rawUrl);
      const rawPreview = typeof obj.previewUrl === 'string' ? obj.previewUrl.trim() : '';
      items.push({
        id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : `gif-${seen.size}`,
        title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 80) : 'GIF',
        url: rawUrl,
        ...(rawPreview && rawPreview.length <= 1024 ? { previewUrl: rawPreview } : {}),
        addedAt: typeof obj.addedAt === 'string' ? obj.addedAt.slice(0, 40) : new Date().toISOString(),
      });
      if (items.length >= limit) break;
    }
    return items;
  };
  if (raw.favoriteGifs !== undefined) {
    out.favoriteGifs = sanitizeGifList(raw.favoriteGifs, 60) || [];
  }
  if (raw.recentGifs !== undefined) {
    out.recentGifs = sanitizeGifList(raw.recentGifs, 30) || [];
  }
  if (raw.settingsSnapshot && typeof raw.settingsSnapshot === 'object' && !Array.isArray(raw.settingsSnapshot)) {
    const stripForbiddenKeys = (obj: Record<string, unknown>, depth = 0): Record<string, unknown> => {
      if (depth > 4) return {};
      const clean: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (/(token|password|secret|privatekey|apikey)/i.test(k)) continue;
        if (typeof v === 'string') clean[k] = v.slice(0, 4000);
        else if (typeof v === 'number' || typeof v === 'boolean' || v === null) clean[k] = v;
        else if (Array.isArray(v)) clean[k] = v.slice(0, 60);
        else if (v && typeof v === 'object') clean[k] = stripForbiddenKeys(v as Record<string, unknown>, depth + 1);
      }
      return clean;
    };
    const cleanedSnapshot = stripForbiddenKeys(raw.settingsSnapshot as Record<string, unknown>);
    try {
      if (JSON.stringify(cleanedSnapshot).length <= 32768) out.settingsSnapshot = cleanedSnapshot;
      else delete out.settingsSnapshot;
    } catch {
      delete out.settingsSnapshot;
    }
  }
  return out;
}

export interface CloudEventsRouteDeps {
  app: Express;
  io: SocketIOServer;
  activeUsers: Map<string, { username: string }>;
  context?: CloudSyncContext;
  dataDir: string;
  soundsDir: string;
  prefsFile: string;
  eventsFile: string;
  ensureDirs: () => void;
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
  requireSelfOrAdmin: (param: string) => RequestHandler;
}

export function registerCloudEventsAndAdminRoutes(deps: CloudEventsRouteDeps): void {
  const { app, io, activeUsers, context, dataDir, soundsDir, prefsFile, eventsFile, ensureDirs, requireAuth, requireAdmin, requireSelfOrAdmin } = deps;

  const writeJson = (filePath: string, data: unknown) => {
    ensureDirs();
    const tempPath = `${filePath}.tmp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, filePath);
  };

  const runOrphanScan = (dryRun: boolean, minAgeMs: number) => {
    const extraReferencedUrls = context?.getExtraReferencedUrls
      ? context.getExtraReferencedUrls()
      : sqliteStore.getAllReferencedAttachmentUrls();
    const referencedUrls = collectReferencedMediaUrls({
      dataDir,
      messagesMap: context?.getMessagesMap?.(),
      accounts: context?.getAccounts?.(),
      servers: context?.getServers?.(),
      extraReferencedUrls,
    });
    return scanAndCleanOrphanUploads({ dataDir, referencedUrls, minAgeMs, dryRun });
  };

  const broadcastServerEvents = (targetServer: Server, events: ServerEventItem[]) => {
    const payload = { serverId: targetServer.id, events };
    if (context?.emitToServerMembers) context.emitToServerMembers(targetServer, 'server_events_updated', payload);
    else io.to('admins').emit('server_events_updated', payload);
  };

  if (context) {
    const gcTimer = setInterval(() => {
      try {
        const res = runOrphanScan(false, 24 * 3600 * 1000);
        if (res.deletedFiles > 0) {
          logger.info(`[GarbageCollector] ${res.deletedFiles} artık dosya temizlendi (${res.freedBytes} bayt).`);
        }
      } catch {}
    }, 6 * 3600 * 1000);
    gcTimer.unref?.();

    const eventReminderTimer = setInterval(() => {
      try {
        const all = readJson<Record<string, ServerEventItem[]>>(eventsFile, {});
        const nowMs = Date.now();
        const due = findDueEventReminders(all, nowMs, 10 * 60_000);
        const dueStarts = findDueEventAutoStarts(all, nowMs, 5 * 60_000);
        if (due.length === 0 && dueStarts.length === 0) return;

        const nowIso = new Date(nowMs).toISOString();
        const dueIds = new Set(due.map((e) => e.id));
        const startedIds = new Set(dueStarts.map((e) => e.id));
        for (const list of Object.values(all)) {
          if (!Array.isArray(list)) continue;
          for (const item of list) {
            if (dueIds.has(item.id)) item.remindedAt = nowIso;
            if (startedIds.has(item.id)) item.startedAt = nowIso;
          }
        }
        writeJson(eventsFile, all);

        const allServers = context.getServers?.() || [];
        let serversDirty = false;

        for (const ev of due) {
          const targetServer = allServers.find((s) => s.id === ev.serverId);
          for (const [sockId, u] of activeUsers.entries()) {
            const isAttendee = ev.attendees.some((a) => a.toLowerCase() === u.username.toLowerCase());
            const isMember = targetServer && context.isUserMemberOfServer?.(u, targetServer);
            if (isAttendee || (ev.attendees.length === 0 && isMember)) {
              io.to(sockId).emit('event_reminder', {
                serverId: ev.serverId,
                serverName: targetServer?.name || 'Sunucu',
                eventId: ev.id,
                title: ev.title,
                scheduledAt: ev.scheduledAt,
                channelId: ev.channelId,
              });
            }
          }
          if (context.sendWebPushToUsername) {
            const targets = ev.attendees.length > 0 ? ev.attendees : (targetServer?.members || []).map((m) => m.username).filter(Boolean);
            const sentPush = new Set<string>();
            for (const uname of targets) {
              const key = String(uname).toLowerCase();
              if (sentPush.has(key)) continue;
              sentPush.add(key);
              void context.sendWebPushToUsername(uname, {
                title: `📅 Etkinlik Hatırlatıcısı (${targetServer?.name || 'Sunucu'})`,
                body: `"${ev.title}" ~10 dakika içinde başlıyor.`,
                channelId: ev.channelId,
              });
            }
          }
        }

        for (const ev of dueStarts) {
          const targetServer = allServers.find((s) => s.id === ev.serverId);
          if (targetServer && ev.autoStartStage && ev.channelId) {
            const targetChannel = targetServer.channels.find((ch) => ch.id === ev.channelId);
            if (targetChannel) {
              targetChannel.topic = (ev.stageTopic || ev.title).slice(0, 140);
              serversDirty = true;
            }
          }
          if (targetServer) {
            if (ev.autoStartStage && ev.channelId && serversDirty) context.emitToServerMembers?.(targetServer, 'server_updated', targetServer);
            broadcastServerEvents(targetServer, all[ev.serverId] || []);
          }
          for (const [sockId, u] of activeUsers.entries()) {
            const isAttendee = ev.attendees.some((a) => a.toLowerCase() === u.username.toLowerCase());
            const isMember = targetServer && context.isUserMemberOfServer?.(u, targetServer);
            if (isAttendee || (ev.attendees.length === 0 && isMember)) {
              io.to(sockId).emit('event_started', {
                serverId: ev.serverId,
                serverName: targetServer?.name || 'Sunucu',
                eventId: ev.id,
                title: ev.title,
                scheduledAt: ev.scheduledAt,
                channelId: ev.channelId,
                stageTopic: ev.stageTopic,
              });
            }
          }
          if (context.sendWebPushToUsername) {
            const targets = ev.attendees.length > 0 ? ev.attendees : (targetServer?.members || []).map((m) => m.username).filter(Boolean);
            const sentPush = new Set<string>();
            for (const uname of targets) {
              const key = String(uname).toLowerCase();
              if (sentPush.has(key)) continue;
              sentPush.add(key);
              void context.sendWebPushToUsername(uname, {
                title: `🎙️ Etkinlik Başladı (${targetServer?.name || 'Sunucu'})`,
                body: `"${ev.title}" etkinliği şu anda başladı.`,
                channelId: ev.channelId,
              });
            }
          }
        }
        if (serversDirty) context.saveServers?.(allServers);
      } catch {}
    }, 60_000);
    eventReminderTimer.unref?.();
  }

  app.get('/api/user-prefs/:username', requireSelfOrAdmin('username'), (req, res) => {
    const uname = String(req.params.username || '').trim().toLowerCase();
    if (!uname) return res.status(400).json({ error: 'Username required' });
    const all = readJson<Record<string, Record<string, unknown>>>(prefsFile, {});
    res.json({ ok: true, prefs: all[uname] || null });
  });

  app.post('/api/user-prefs/:username', requireSelfOrAdmin('username'), express.json({ limit: '1mb' }), validateBody(userPrefsPatchBodySchema), (req, res) => {
    const uname = String(req.params.username || '').trim().toLowerCase();
    if (!uname) return res.status(400).json({ error: 'Username required' });
    const all = readJson<Record<string, Record<string, unknown>>>(prefsFile, {});
    const safePatch = sanitizeUserPrefsPatch(
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}
    );
    all[uname] = { ...(all[uname] || {}), ...safePatch, updatedAt: new Date().toISOString() };
    writeJson(prefsFile, all);
    res.json({ ok: true, prefs: all[uname] });
  });

  const resolveAuthorizedServer = (req: Request, res: Response, rawServerId: string): Server | null => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const targetServer = context?.getServers?.()?.find((s) => s.id === String(rawServerId || '').trim());
    if (!targetServer) {
      res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
      return null;
    }
    const isMember =
      authUser.role === 'admin' ||
      Boolean(
        context?.isUserMemberOfServer?.(
          { id: authUser.account.id, accountId: authUser.account.id, username: authUser.username, role: authUser.role },
          targetServer
        )
      );
    if (!isMember) {
      res.status(403).json({ ok: false, error: 'Bu sunucunun etkinliklerine erişim yetkiniz yok.' });
      return null;
    }
    return targetServer;
  };

  app.get('/api/events/:serverId', requireAuth, (req, res) => {
    const targetServer = resolveAuthorizedServer(req, res, req.params.serverId);
    if (!targetServer) return;
    const all = readJson<Record<string, ServerEventItem[]>>(eventsFile, {});
    res.json({ ok: true, events: all[targetServer.id] || [] });
  });

  app.post('/api/events/:serverId', requireAuth, express.json({ limit: '256kb' }), validateBody(createServerEventBodySchema), (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const targetServer = resolveAuthorizedServer(req, res, req.params.serverId);
    if (!targetServer) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const { title, description, scheduledAt, createdBy, channelId, stageTopic, autoStartStage } = body;
    if (!title || !scheduledAt) return res.status(400).json({ error: 'Missing required fields' });
    const creator =
      authUser.role === 'admin' && typeof createdBy === 'string' && createdBy.trim()
        ? createdBy.trim().slice(0, 48)
        : authUser.username;
    const cleanChannelId = typeof channelId === 'string' ? channelId.trim() : '';
    const linkedChannel = cleanChannelId ? targetServer.channels.find((ch) => ch.id === cleanChannelId && ch.type === 'voice') : undefined;

    const all = readJson<Record<string, ServerEventItem[]>>(eventsFile, {});
    const item: ServerEventItem = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      serverId: targetServer.id,
      title: String(title).slice(0, 80),
      description: String(description || '').slice(0, 400),
      scheduledAt: String(scheduledAt),
      createdBy: creator,
      attendees: creator ? [creator] : [],
      createdAt: new Date().toISOString(),
      ...(linkedChannel ? { channelId: linkedChannel.id } : {}),
      ...(linkedChannel && typeof stageTopic === 'string' && stageTopic.trim() ? { stageTopic: stageTopic.trim().slice(0, 140) } : {}),
      ...(linkedChannel && Boolean(autoStartStage) ? { autoStartStage: true } : {}),
    };
    all[targetServer.id] = [item, ...(all[targetServer.id] || [])].slice(0, 50);
    writeJson(eventsFile, all);
    broadcastServerEvents(targetServer, all[targetServer.id]);
    res.json({ ok: true, event: item, events: all[targetServer.id] });
  });

  app.post('/api/events/:serverId/:eventId/rsvp', requireAuth, express.json({ limit: '64kb' }), validateBody(rsvpServerEventBodySchema), (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const targetServer = resolveAuthorizedServer(req, res, req.params.serverId);
    if (!targetServer) return;
    const requestedName = String((req.body as { username?: unknown } | undefined)?.username || '').trim();
    const username = authUser.role === 'admin' && requestedName ? requestedName : authUser.username;
    const all = readJson<Record<string, ServerEventItem[]>>(eventsFile, {});
    const list = all[targetServer.id] || [];
    const target = list.find((e) => e.id === req.params.eventId);
    if (!target) return res.status(404).json({ error: 'Event not found' });
    if (target.attendees.includes(username)) target.attendees = target.attendees.filter((u) => u !== username);
    else target.attendees.push(username);
    writeJson(eventsFile, all);
    broadcastServerEvents(targetServer, list);
    res.json({ ok: true, events: list });
  });

  app.delete('/api/events/:serverId/:eventId', requireAuth, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const targetServer = resolveAuthorizedServer(req, res, req.params.serverId);
    if (!targetServer) return;
    const all = readJson<Record<string, ServerEventItem[]>>(eventsFile, {});
    const list = all[targetServer.id] || [];
    const target = list.find((e) => e.id === req.params.eventId);
    if (!target) return res.status(404).json({ ok: false, error: 'Etkinlik bulunamadı.' });
    const ownerCheck = isServerOwner(
      { id: authUser.account.id, accountId: authUser.account.id, username: authUser.username },
      targetServer
    );
    if (authUser.role !== 'admin' && target.createdBy.toLowerCase() !== authUser.username.toLowerCase() && !ownerCheck) {
      return res.status(403).json({ ok: false, error: 'Bu etkinliği silme yetkiniz yok.' });
    }
    all[targetServer.id] = list.filter((e) => e.id !== req.params.eventId);
    writeJson(eventsFile, all);
    broadcastServerEvents(targetServer, all[targetServer.id]);
    res.json({ ok: true, events: all[targetServer.id] });
  });

  app.post('/api/sounds/upload', requireAuth, express.json({ limit: '2mb' }), (req, res) => {
    const { name, dataUrl } = (req.body || {}) as { name?: unknown; dataUrl?: unknown };
    if (!name || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:audio/')) {
      return res.status(400).json({ error: 'Geçersiz ses verisi' });
    }
    const match = dataUrl.match(/^data:audio\/([a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return res.status(400).json({ error: 'Base64 formatı geçersiz' });
    const ext = match[1].includes('mpeg') ? 'mp3' : match[1].includes('ogg') ? 'ogg' : match[1].includes('wav') ? 'wav' : 'webm';
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 1024 * 1024) return res.status(413).json({ error: 'Ses dosyası 1MB sınırını aşıyor' });
    ensureDirs();
    const safeId = `snd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
    fs.writeFileSync(path.join(soundsDir, safeId), buf);
    res.json({ ok: true, id: safeId, name: String(name).slice(0, 32), url: `/api/sounds/${safeId}` });
  });

  app.get('/api/sounds/:filename', (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) return res.status(400).json({ error: 'Geçersiz dosya adı' });
    const fullPath = path.join(soundsDir, safeName);
    if (!fs.existsSync(fullPath)) return res.status(404).end();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(fullPath);
  });

  app.get('/api/sessions/:username', requireSelfOrAdmin('username'), (req, res) => {
    const uname = String(req.params.username || '').trim().toLowerCase();
    const sessions: Array<{ id: string; ip: string; userAgent: string; connectedAt: string }> = [];
    for (const [id, sock] of io.sockets.sockets) {
      const sUser = getSocketUsername(sock, activeUsers);
      if (sUser && sUser.toLowerCase() === uname) {
        sessions.push({
          id,
          ip: String(sock.handshake.address || 'Bilinmiyor'),
          userAgent: String(sock.handshake.headers['user-agent'] || 'İstemci').slice(0, 90),
          connectedAt: String(sock.handshake.time || ''),
        });
      }
    }
    res.json({ ok: true, sessions });
  });

  app.post('/api/sessions/:username/revoke-others', requireSelfOrAdmin('username'), express.json({ limit: '32kb' }), (req, res) => {
    const uname = String(req.params.username || '').trim().toLowerCase();
    const keepSocketId = String((req.body as { keepSocketId?: unknown } | undefined)?.keepSocketId || '');
    let revoked = 0;
    for (const [id, sock] of io.sockets.sockets) {
      const sUser = getSocketUsername(sock, activeUsers);
      if (sUser && sUser.toLowerCase() === uname && id !== keepSocketId) {
        sock.emit('force_logout', { reason: 'Başka bir cihazdan tüm diğer oturumlar sonlandırıldı.' });
        sock.disconnect(true);
        revoked++;
      }
    }
    res.json({ ok: true, revoked });
  });

  app.get('/api/admin/disk-usage', requireAdmin, (_req, res) => {
    ensureDirs();
    const getDirStats = (dir: string) => {
      let totalBytes = 0;
      let fileCount = 0;
      const files: Array<{ name: string; sizeBytes: number; mtime: string }> = [];
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isFile()) {
            const st = fs.statSync(full);
            totalBytes += st.size;
            fileCount++;
            files.push({ name: entry.name, sizeBytes: st.size, mtime: st.mtime.toISOString() });
          } else if (entry.isDirectory()) {
            for (const sub of fs.readdirSync(full, { withFileTypes: true })) {
              if (sub.isFile()) {
                totalBytes += fs.statSync(path.join(full, sub.name)).size;
                fileCount++;
              }
            }
          }
        }
      } catch {}
      return { totalBytes, fileCount, files };
    };
    const dataStats = getDirStats(dataDir);
    const soundsStats = getDirStats(soundsDir);
    const orphanStats = context ? runOrphanScan(true, 15 * 60_000) : null;
    res.json({
      ok: true,
      storageEngine: getStorageEngineInfo(),
      orphanStats,
      dataBytes: dataStats.totalBytes,
      dataFiles: dataStats.fileCount,
      soundsBytes: soundsStats.totalBytes,
      sounds: soundsStats.files.map((f) => ({ name: f.name, sizeBytes: f.sizeBytes, mtime: f.mtime, url: `/api/sounds/${f.name}` })),
    });
  });

  app.post('/api/admin/cleanup-orphans', requireAdmin, express.json({ limit: '16kb' }), (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const minAgeMs = Math.max(0, Number((req.body as { minAgeMs?: unknown } | undefined)?.minAgeMs ?? 0) || 0);
    const result = runOrphanScan(false, minAgeMs);
    context?.addAuditLog?.('ARTIK_DOSYA_TEMIZLIGI', `${authUser.username}, ${result.deletedFiles} artık dosyayı temizledi (${result.freedBytes} bayt).`, 'info');
    res.json({ ok: true, result });
  });

  app.delete('/api/admin/sounds/:filename', requireAdmin, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const safeName = path.basename(String(req.params.filename || ''));
    const fullPath = path.join(soundsDir, safeName);
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'Dosya bulunamadı' });
    fs.unlinkSync(fullPath);
    context?.addAuditLog?.('SOUNDBOARD_SILINDI', `${authUser.username}, "${safeName}" ses dosyasını sildi.`, 'info');
    res.json({ ok: true });
  });

  app.get('/api/admin/all-events', requireAdmin, (_req, res) => {
    const all = readJson<Record<string, ServerEventItem[]>>(eventsFile, {});
    const flat: ServerEventItem[] = [];
    for (const list of Object.values(all)) if (Array.isArray(list)) flat.push(...list);
    res.json({ ok: true, events: flat });
  });

  app.post('/api/admin/webhook-test', requireAdmin, express.json({ limit: '32kb' }), async (req, res) => {
    const webhookUrl = String((req.body as { webhookUrl?: unknown } | undefined)?.webhookUrl || '').trim();
    const validation = await validateExternalWebhookUrl(webhookUrl);
    if (!validation.ok || !validation.normalizedUrl) {
      return res.status(400).json({ ok: false, error: validation.error || 'Geçerli bir harici http/https Webhook URL girin.' });
    }
    try {
      const resp = await fetch(validation.normalizedUrl, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '✅ **Çakma Sistem Yönetim Paneli:** Webhook test bildirimi başarıyla ulaştı!', username: 'Çakma Sistem Botu' }),
      });
      res.json({ ok: resp.ok, status: resp.status });
    } catch (err: unknown) {
      res.json({ ok: false, error: err instanceof Error ? err.message : 'Bağlantı hatası' });
    }
  });

  app.post('/api/admin/users/:username/force-logout', requireAdmin, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const uname = String(req.params.username || '').trim().toLowerCase();
    let count = 0;
    for (const [, sock] of io.sockets.sockets) {
      const sUser = getSocketUsername(sock, activeUsers);
      if (sUser && sUser.toLowerCase() === uname) {
        sock.emit('force_logout', { reason: 'Sistem yöneticisi tarafından oturumunuz sonlandırıldı.' });
        sock.disconnect(true);
        count++;
      }
    }
    context?.addAuditLog?.('ZORUNLU_CIKIS', `${authUser.username}, "${req.params.username}" kullanıcısının ${count} aktif oturumunu sonlandırdı.`, 'auth');
    res.json({ ok: true, disconnected: count });
  });

  app.post('/api/admin/sessions/:socketId/revoke', requireAdmin, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const socketId = String(req.params.socketId || '').trim();
    if (!socketId) return res.status(400).json({ ok: false, error: 'Geçerli socketId gereklidir.' });
    const targetSocket = io.sockets.sockets.get(socketId);
    if (!targetSocket) return res.json({ ok: true, revoked: false });
    const targetUsername = getSocketUsername(targetSocket, activeUsers) || socketId;
    targetSocket.emit('force_logout', { reason: 'Sistem yöneticisi tarafından oturumunuz sonlandırıldı.' });
    targetSocket.disconnect(true);
    context?.addAuditLog?.('OTURUM_IPTAL', `${authUser.username}, "${targetUsername}" kullanıcısının oturumunu (${socketId}) kapattı.`, 'auth');
    res.json({ ok: true, revoked: true });
  });

  app.post('/api/admin/livekit-test', requireAdmin, express.json({ limit: '32kb' }), async (req, res) => {
    const current = context?.getEffectiveLiveKitConfig?.();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawUrl = String(body.livekitUrl ?? '').trim() || current?.url || 'http://127.0.0.1:7880';
    const livekitUrl = toHttpUrlFromLiveKit(rawUrl);
    const livekitApiKey = String(body.livekitApiKey ?? '').trim() || current?.apiKey || '';
    const livekitApiSecret = String(body.livekitApiSecret ?? '').trim() || current?.apiSecret || '';
    const turnUrl = String(body.turnUrl ?? '').trim() || current?.turnUrl || '';
    const turnUsername = String(body.turnUsername ?? '').trim() || current?.turnUsername || '';
    const turnCredential = String(body.turnCredential ?? '').trim() || current?.turnCredential || '';

    const configured = Boolean(livekitApiKey && livekitApiSecret);
    let livekitReachable = false;
    let status = 0;
    let latencyMs = 0;
    let livekitMessage: string;

    let parsedLk: URL | null;
    try {
      parsedLk = new URL(livekitUrl);
    } catch {
      parsedLk = null;
    }

    if (!parsedLk || (parsedLk.protocol !== 'http:' && parsedLk.protocol !== 'https:')) {
      livekitMessage = 'LiveKit URL yalnızca http://, https://, ws:// veya wss:// olmalıdır.';
    } else {
      const started = Date.now();
      try {
        const resp = await fetch(parsedLk.toString(), { method: 'GET', signal: AbortSignal.timeout(2500) });
        latencyMs = Date.now() - started;
        status = resp.status;
        livekitReachable = resp.status < 500;
        livekitMessage = livekitReachable
          ? `Bağlantı başarılı (${latencyMs} ms)${configured ? '' : ' — Uyarı: API Key/Secret eksik'}`
          : `LiveKit HTTP ${resp.status} hatası döndü.`;
      } catch (err: unknown) {
        latencyMs = Date.now() - started;
        livekitMessage = `LiveKit sunucusuna ulaşılamadı: ${err instanceof Error ? err.message : 'Bağlantı zaman aşımı'}`;
      }
    }

    let turnValid = true;
    let turnMessage = 'Özel TURN tanımlanmamış (varsayılan STUN/LiveKit ICE kullanılacak).';
    if (turnUrl) {
      const turnPattern = /^(turns?|stuns?):(\[[0-9a-fA-F:]+\]|[a-zA-Z0-9.-]+)(:\d{1,5})?(\?.*)?$/i;
      if (!turnPattern.test(turnUrl)) {
        turnValid = false;
        turnMessage = 'TURN/STUN URL formatı geçersiz (örn: turn:turn.alanadiniz.com:3478).';
      } else if (/^turns?:/i.test(turnUrl) && (!turnUsername || !turnCredential)) {
        turnMessage = 'TURN URI sözdizimi geçerli ancak kullanıcı adı veya şifre boş bırakılmış.';
      } else {
        turnMessage = 'TURN sunucu adresi ve kimlik bilgileri geçerli görünüyor.';
      }
    }

    res.json({
      ok: livekitReachable && turnValid,
      livekit: { url: livekitUrl, configured, reachable: livekitReachable, status, latencyMs, message: livekitMessage },
      turn: { configured: Boolean(turnUrl), valid: turnValid, message: turnMessage },
    });
  });
}
