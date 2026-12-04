import crypto from 'crypto';
import type { Express, Request, RequestHandler } from 'express';
import type {
  Channel,
  ChannelCategory,
  Server,
  ServerPermission,
  ServerRole,
  User,
} from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';

export interface ServerSnapshotBundle {
  version: 1;
  exportedAt: string;
  serverName: string;
  icon: string;
  description?: string;
  bitrateKbps?: number;
  categories: Array<{ id: string; name: string; position: number }>;
  channels: Array<{
    name: string;
    type: Channel['type'];
    categoryId?: string;
    topic?: string;
    slowmodeSeconds?: number;
    userLimit?: number;
    bitrateKbps?: number;
  }>;
  roles: Array<{
    oldId: string;
    name: string;
    color: string;
    position: number;
    permissions: ServerPermission[];
    icon?: string;
    isDefault?: boolean;
  }>;
  autoModConfig?: Server['autoModConfig'];
  onboarding?: Server['onboarding'];
}

export function buildSanitizedServerSnapshot(
  srv: Server,
  nowIso = new Date().toISOString()
): ServerSnapshotBundle {
  return {
    version: 1,
    exportedAt: nowIso,
    serverName: String(srv.name || 'Yedek Sunucu').slice(0, 80),
    icon: String(srv.icon || '🎮').slice(0, 32),
    description: srv.description ? String(srv.description).slice(0, 400) : undefined,
    bitrateKbps: srv.bitrateKbps,
    categories: (srv.categories || []).map((c) => ({
      id: c.id,
      name: c.name,
      position: c.position,
    })),
    channels: (srv.channels || [])
      .filter((ch) => !ch.isTemporary)
      .map((ch) => ({
        name: String(ch.name || 'kanal').slice(0, 64),
        type: ch.type,
        categoryId: ch.categoryId ? String(ch.categoryId) : undefined,
        topic: ch.topic ? String(ch.topic).slice(0, 280) : undefined,
        slowmodeSeconds: ch.slowmodeSeconds,
        userLimit: ch.userLimit,
        bitrateKbps: ch.bitrateKbps,
      })),
    roles: (srv.roles || []).map((r) => ({
      oldId: r.id,
      name: r.name,
      color: r.color,
      position: r.position,
      permissions: Array.isArray(r.permissions) ? [...r.permissions] : [],
      icon: r.icon,
      isDefault: r.isDefault,
    })),
    autoModConfig: srv.autoModConfig
      ? {
          blockLinks: Boolean(srv.autoModConfig.blockLinks),
          antiSpam: Boolean(srv.autoModConfig.antiSpam),
          bannedWords: Array.isArray(srv.autoModConfig.bannedWords)
            ? [...srv.autoModConfig.bannedWords]
            : [],
        }
      : undefined,
    onboarding: srv.onboarding
      ? {
          enabled: Boolean(srv.onboarding.enabled),
          welcomePrompt: srv.onboarding.welcomePrompt,
          requireRulesAccept: Boolean(srv.onboarding.requireRulesAccept),
          minAccountAgeMinutes: srv.onboarding.minAccountAgeMinutes,
          blockLinksForNewMembersMinutes: srv.onboarding.blockLinksForNewMembersMinutes,
          selfAssignableRoleIds: [],
        }
      : undefined,
  };
}

export function createServerFromSnapshot(
  rawSnapshot: unknown,
  owner: { id: string; username: string; avatar?: string }
): { server?: Server; error?: string } {
  if (!rawSnapshot || typeof rawSnapshot !== 'object') {
    return { error: 'Geçersiz yedek JSON formatı.' };
  }
  const snap = rawSnapshot as Partial<ServerSnapshotBundle>;
  const name = String(snap.serverName || '').trim().slice(0, 80);
  if (name.length < 2) {
    return { error: 'Yedek içinde geçerli bir sunucu adı (serverName) bulunmalıdır.' };
  }
  if (!Array.isArray(snap.channels) || snap.channels.length === 0 || snap.channels.length > 80) {
    return { error: 'Yedek en az 1, en fazla 80 kanal içermelidir.' };
  }

  const now = Date.now();
  const serverId = `srv-snap-${now}-${crypto.randomBytes(3).toString('hex')}`;
  const catMap = new Map<string, string>();
  const categories: ChannelCategory[] = (Array.isArray(snap.categories) ? snap.categories : [])
    .slice(0, 25)
    .map((c, idx) => {
      const newCatId = `cat-${now}-${idx}-${crypto.randomBytes(2).toString('hex')}`;
      if (c.id) catMap.set(c.id, newCatId);
      return {
        id: newCatId,
        name: String(c.name || `Kategori ${idx + 1}`).slice(0, 48),
        position: Number.isFinite(c.position) ? Number(c.position) : idx,
      };
    });

  const allowedTypes = new Set<Channel['type']>(['text', 'voice', 'announcement', 'forum', 'stage', 'wiki', 'kanban']);
  const channels: Channel[] = snap.channels.map((ch, idx) => {
    const type = allowedTypes.has(ch.type) ? ch.type : 'text';
    return {
      id: `ch-${now}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
      serverId,
      name: String(ch.name || `kanal-${idx + 1}`).slice(0, 64),
      type,
      categoryId: ch.categoryId ? catMap.get(ch.categoryId) : undefined,
      topic: ch.topic ? String(ch.topic).slice(0, 280) : undefined,
      slowmodeSeconds: typeof ch.slowmodeSeconds === 'number' ? ch.slowmodeSeconds : undefined,
      userLimit: typeof ch.userLimit === 'number' ? ch.userLimit : undefined,
      bitrateKbps: typeof ch.bitrateKbps === 'number' ? ch.bitrateKbps : undefined,
    };
  });

  const roles: ServerRole[] = (Array.isArray(snap.roles) ? snap.roles : [])
    .slice(0, 30)
    .map((r, idx) => ({
      id: r.oldId === 'role-owner' ? 'role-owner' : `role-${now}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
      name: String(r.name || `Rol ${idx + 1}`).slice(0, 40),
      color: typeof r.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color : '#94a3b8',
      position: Number.isFinite(r.position) ? Number(r.position) : idx,
      permissions: Array.isArray(r.permissions) ? r.permissions : [],
      icon: r.icon,
      isDefault: Boolean(r.isDefault),
    }));

  const server: Server = {
    id: serverId,
    name,
    icon: String(snap.icon || '🎮').slice(0, 32),
    ownerId: owner.id,
    description: snap.description ? String(snap.description).slice(0, 400) : undefined,
    bitrateKbps: typeof snap.bitrateKbps === 'number' ? snap.bitrateKbps : 128,
    categories,
    channels,
    roles,
    members: [
      {
        userId: owner.id,
        username: owner.username,
        avatar: owner.avatar || '🎮',
        roleIds: roles.some((r) => r.id === 'role-owner') ? ['role-owner'] : [],
        joinedAt: new Date(now).toISOString(),
      },
    ],
    autoModConfig: snap.autoModConfig,
    onboarding: snap.onboarding,
  };

  return { server };
}

export interface ServerAutomationRoutesDeps {
  requireAuth: RequestHandler;
  servers: Server[];
  saveServers: (servers: Server[]) => void;
  checkServerPermission: (user: User, server: Server, perm: ServerPermission) => boolean;
  isUserServerOwner: (user: Pick<User, 'id' | 'accountId' | 'username' | 'role'>, server: Server) => boolean;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  addAuditLog: (action: string, details: string, type?: 'auth' | 'info' | 'warn' | 'voice') => void;
}

export function registerServerSnapshotRoutes(app: Express, deps: ServerAutomationRoutesDeps): void {
  app.get('/api/servers/:serverId/snapshot', deps.requireAuth, (req: Request, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });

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
    const allowed =
      authUser.role === 'admin' ||
      deps.isUserServerOwner(userObj, srv) ||
      deps.checkServerPermission(userObj, srv, 'manage_server');
    if (!allowed) {
      return res.status(403).json({ ok: false, error: 'Sunucu yedeğini dışa aktarma yetkiniz yok.' });
    }

    const snapshot = buildSanitizedServerSnapshot(srv);
    return res.json({ ok: true, snapshot });
  });

  app.post('/api/servers/import-snapshot', deps.requireAuth, (req: Request, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const rawBody = req.body?.snapshot ?? req.body;
    const result = createServerFromSnapshot(rawBody, {
      id: authUser.account.id,
      username: authUser.username,
      avatar: authUser.account.avatar,
    });
    if (!result.server) {
      return res.status(400).json({ ok: false, error: result.error || 'Yedek içe aktarılamadı.' });
    }

    deps.servers.push(result.server);
    deps.saveServers(deps.servers);
    deps.addAuditLog(
      'SNAPSHOT_IMPORT',
      `${authUser.username} JSON yedeğinden yeni sunucu oluşturdu: ${result.server.name}`
    );
    deps.emitToUserSockets(authUser.username, 'server_created', result.server);
    return res.json({ ok: true, server: result.server });
  });
}
