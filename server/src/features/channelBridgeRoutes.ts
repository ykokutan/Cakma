import crypto from 'node:crypto';
import express, { type Express, type Request } from 'express';
import type { BridgeDirection, BridgePlatform, ChannelBridge, MessageAttachment, Server, User } from '../types.js';
import { createAuthMiddlewares, validateExternalWebhookUrl, type AuthenticatedRequest } from '../utils/adminAuth.js';
import { isServerOwner } from '../utils/serverIdentity.js';
import {
  isEligibleBridgeChannel,
  toPublicBridgeView,
  type ChannelBridgeDeps,
  type ChannelBridgeService,
} from './channelBridgeService.js';
import { createChannelBridgeBodySchema, validateBody } from '../validation/index.js';

export function registerChannelBridgeRoutes(
  app: Express,
  service: ChannelBridgeService,
  deps: ChannelBridgeDeps
): void {
  const { requireAuth } = createAuthMiddlewares({
    verifySessionTokenWithMeta: deps.verifySessionTokenWithMeta,
    getAccount: (usernameLower) => deps.getAccount(usernameLower),
  });

  const toUserForPerm = (req: AuthenticatedRequest): User => {
    const acc = req.authUser!.account;
    for (const u of deps.activeUsers.values()) {
      if (u.username.toLowerCase() === acc.username.toLowerCase()) return u;
    }
    return {
      id: acc.id,
      accountId: acc.id,
      username: acc.username,
      role: acc.role,
      avatar: acc.avatar,
      status: 'online',
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
    };
  };

  const canManageServer = (req: AuthenticatedRequest, srv: Server): boolean => {
    const u = toUserForPerm(req);
    return (
      u.role === 'admin' ||
      isServerOwner(u, srv) ||
      deps.checkServerPermission(u, srv, 'manage_server') ||
      deps.checkServerPermission(u, srv, 'manage_channels')
    );
  };

  app.get('/api/servers/:serverId/bridges', requireAuth, (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManageServer(authReq, srv)) {
      return res.status(403).json({ ok: false, error: 'Köprüleri görüntülemek için yetkiniz yok.' });
    }
    const list = deps.bridges.filter((b) => b.serverId === srv.id).map(toPublicBridgeView);
    return res.json({ ok: true, bridges: list });
  });

  app.post('/api/servers/:serverId/bridges', requireAuth, express.json({ limit: '32kb' }), validateBody(createChannelBridgeBodySchema), async (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManageServer(authReq, srv)) {
      return res.status(403).json({ ok: false, error: 'Köprü oluşturmak için yetkiniz yok.' });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const platform: BridgePlatform = body.platform === 'telegram' ? 'telegram' : 'discord';
    const direction: BridgeDirection =
      body.direction === 'inbound' || body.direction === 'outbound' ? body.direction : 'both';
    const channelId = String(body.channelId || '').trim();
    const targetCh = srv.channels.find((c) => c.id === channelId);
    if (!isEligibleBridgeChannel(targetCh)) {
      return res.status(400).json({ ok: false, error: 'Köprü yalnızca metin veya duyuru kanallarına bağlanabilir.' });
    }

    const name = deps.sanitizeText(String(body.name || `${platform.toUpperCase()} Köprüsü`)).trim().slice(0, 48);
    if (platform === 'discord' && body.discordWebhookUrl) {
      const check = await validateExternalWebhookUrl(String(body.discordWebhookUrl).trim());
      if (!check.ok) {
        return res.status(400).json({ ok: false, error: check.error || 'Discord Webhook URL güvenli değil.' });
      }
    }

    const bridge: ChannelBridge = {
      id: `br-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      serverId: srv.id,
      channelId,
      platform,
      name: name || `${platform.toUpperCase()} Köprüsü`,
      enabled: body.enabled !== false,
      direction,
      inboundSecret: crypto.randomBytes(18).toString('hex'),
      telegramBotToken: typeof body.telegramBotToken === 'string' ? body.telegramBotToken.trim().slice(0, 140) : undefined,
      telegramChatId: typeof body.telegramChatId === 'string' ? body.telegramChatId.trim().slice(0, 64) : undefined,
      telegramMode: body.telegramMode === 'webhook' ? 'webhook' : 'polling',
      discordWebhookUrl: typeof body.discordWebhookUrl === 'string' ? body.discordWebhookUrl.trim().slice(0, 320) : undefined,
      discordBotToken: typeof body.discordBotToken === 'string' ? body.discordBotToken.trim().slice(0, 140) : undefined,
      discordChannelId: typeof body.discordChannelId === 'string' ? body.discordChannelId.trim().slice(0, 40) : undefined,
      createdBy: authReq.authUser!.username,
      createdAt: new Date().toISOString(),
    };

    deps.bridges.push(bridge);
    deps.saveBridges(deps.bridges);
    deps.addAuditLog(
      'KANAL_KOPRUSU_OLUSTURULDU',
      `${authReq.authUser!.username}, ${srv.name}/#${targetCh!.name} için ${platform.toUpperCase()} köprüsü kurdu.`,
      'info'
    );
    return res.json({ ok: true, bridge: toPublicBridgeView(bridge) });
  });

  app.patch('/api/servers/:serverId/bridges/:bridgeId', requireAuth, express.json({ limit: '32kb' }), (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManageServer(authReq, srv)) {
      return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    }
    const bridge = deps.bridges.find((b) => b.id === req.params.bridgeId && b.serverId === srv.id);
    if (!bridge) return res.status(404).json({ ok: false, error: 'Köprü bulunamadı.' });

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (typeof body.enabled === 'boolean') bridge.enabled = body.enabled;
    if (body.direction === 'both' || body.direction === 'inbound' || body.direction === 'outbound') {
      bridge.direction = body.direction;
    }
    if (typeof body.name === 'string' && body.name.trim()) {
      bridge.name = deps.sanitizeText(body.name.trim()).slice(0, 48);
    }
    deps.saveBridges(deps.bridges);
    return res.json({ ok: true, bridge: toPublicBridgeView(bridge) });
  });

  app.delete('/api/servers/:serverId/bridges/:bridgeId', requireAuth, (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManageServer(authReq, srv)) {
      return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    }
    const idx = deps.bridges.findIndex((b) => b.id === req.params.bridgeId && b.serverId === srv.id);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Köprü bulunamadı.' });
    const [removed] = deps.bridges.splice(idx, 1);
    deps.saveBridges(deps.bridges);
    deps.addAuditLog(
      'KANAL_KOPRUSU_SILINDI',
      `${authReq.authUser!.username}, "${removed.name}" köprüsünü sildi.`,
      'info'
    );
    return res.json({ ok: true });
  });

  app.post('/api/servers/:serverId/bridges/:bridgeId/test', requireAuth, async (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManageServer(authReq, srv)) {
      return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    }
    const bridge = deps.bridges.find((b) => b.id === req.params.bridgeId && b.serverId === srv.id);
    if (!bridge) return res.status(404).json({ ok: false, error: 'Köprü bulunamadı.' });

    const ch = srv.channels.find((c) => c.id === bridge.channelId);
    const result = await service.sendOutboundToBridge(
      bridge,
      ch?.name || bridge.channelId,
      authReq.authUser!.username,
      '✅ Çakma köprü bağlantısı test edildi!'
    );
    if (!result.ok) {
      return res.status(400).json({ ok: false, error: result.error || 'Köprü testi başarısız.' });
    }
    return res.json({ ok: true, bridge: toPublicBridgeView(bridge) });
  });

  // Inbound Webhook endpoints (Telegram setWebhook & Discord external relay)
  app.post('/api/bridges/telegram/:bridgeId/:secret', express.json({ limit: '64kb' }), (req, res) => {
    const bridge = deps.bridges.find(
      (b) =>
        b.id === req.params.bridgeId &&
        b.platform === 'telegram' &&
        b.enabled &&
        (b.direction === 'both' || b.direction === 'inbound')
    );
    if (!bridge || bridge.inboundSecret !== req.params.secret) {
      return res.status(403).json({ ok: false, error: 'Geçersiz köprü anahtarı.' });
    }
    const upd = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      message?: Record<string, unknown>;
      channel_post?: Record<string, unknown>;
    } & Record<string, unknown>;
    const m = (upd.message || upd.channel_post || upd) as {
      from?: { is_bot?: boolean; username?: string; first_name?: string; last_name?: string };
      photo?: unknown[];
      video?: unknown;
      voice?: unknown;
      audio?: unknown;
      document?: { file_name?: string };
      text?: string;
      caption?: string;
      content?: string;
      username?: string;
    };
    if (m && !m.from?.is_bot) {
      const tags: string[] = [];
      if (Array.isArray(m?.photo) && m.photo.length > 0) tags.push('[📷 Telegram Fotoğraf]');
      if (m?.video) tags.push('[🎬 Telegram Video]');
      if (m?.voice || m?.audio) tags.push('[🎙️ Telegram Sesli Mesaj]');
      if (m?.document) tags.push(`[📎 ${m.document.file_name || 'Telegram Belgesi'}]`);
      const baseText = String(m.text || m.caption || m.content || '').trim();
      const text = [baseText, ...tags].filter(Boolean).join('\n').trim();
      const sender =
        m.from?.username ||
        [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') ||
        m.username ||
        'Telegram';
      if (text) {
        service.deliverInboundMessage(bridge, sender, text, 'Telegram');
      }
    }
    return res.json({ ok: true });
  });

  app.post('/api/bridges/discord/:bridgeId/:secret', express.json({ limit: '64kb' }), (req, res) => {
    const bridge = deps.bridges.find(
      (b) =>
        b.id === req.params.bridgeId &&
        b.platform === 'discord' &&
        b.enabled &&
        (b.direction === 'both' || b.direction === 'inbound')
    );
    if (!bridge || bridge.inboundSecret !== req.params.secret) {
      return res.status(403).json({ ok: false, error: 'Geçersiz köprü anahtarı.' });
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      author?: { bot?: boolean; global_name?: string; username?: string };
      isBot?: boolean;
      content?: string;
      text?: string;
      username?: string;
      attachments?: Array<{
        id?: unknown;
        url?: unknown;
        filename?: unknown;
        name?: unknown;
        size?: unknown;
        content_type?: unknown;
        type?: unknown;
      }>;
    };
    if (body.author?.bot || body.isBot) {
      return res.json({ ok: true, skipped: true });
    }
    const text = String(body.content || body.text || '').trim();
    const attachments: MessageAttachment[] = Array.isArray(body.attachments)
      ? body.attachments
          .filter((a): a is NonNullable<typeof body.attachments>[number] & { url: string } =>
            Boolean(a && typeof a.url === 'string' && /^https?:\/\//i.test(a.url))
          )
          .slice(0, 6)
          .map((a, idx) => ({
            id: String(a.id || `dc-att-${Date.now()}-${idx}`).slice(0, 64),
            name: String(a.filename || a.name || `dosya-${idx + 1}`).slice(0, 120),
            size: typeof a.size === 'number' && Number.isFinite(a.size) ? Math.max(0, Math.round(a.size)) : 0,
            type: String(a.content_type || a.type || 'application/octet-stream').slice(0, 100),
            url: String(a.url).slice(0, 1024),
          }))
      : [];
    const sender = String(body.author?.global_name || body.author?.username || body.username || 'Discord');
    if (text || attachments.length > 0) {
      service.deliverInboundMessage(bridge, sender, text, 'Discord', attachments);
    }
    return res.json({ ok: true });
  });
}
