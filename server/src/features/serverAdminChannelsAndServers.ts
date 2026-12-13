import type { Socket } from 'socket.io';
import { z } from 'zod';
import type {
  Channel,
  ChannelCategory,
  ChannelPermissionOverride,
  KanbanCard,
  ServerCategory,
  ServerMember,
  ServerPermission,
  StageChannelState,
  WikiPage,
} from '../types.js';
import { SERVER_TEMPLATES } from './webhooksAndTemplatesRoutes.js';
import { getPersistentUserId, isServerOwner } from '../utils/serverIdentity.js';
import { isUserMemberOfServer } from '../utils/serverDiscovery.js';
import { validatePayload } from '../utils/socketGuard.js';
import {
  deleteServerSocketSchema,
  leaveServerSocketSchema,
  validateSocketPayload,
} from '../validation/index.js';
import type { ServerAdminHandlerDeps } from './serverAdminSocketHandlers.js';

interface BackupCategoryInput {
  id?: string;
  name?: string;
  position?: number;
  collapsedByDefault?: boolean;
}

interface BackupChannelInput {
  id?: string;
  name?: string;
  type?: string;
  categoryId?: string | null;
  position?: number;
  topic?: string;
  bitrateKbps?: number;
  userLimit?: number;
  isTempCreatorChannel?: boolean;
  slowmodeSeconds?: number;
  isLocked?: boolean;
  permissionOverrides?: ChannelPermissionOverride[];
  stageState?: StageChannelState;
  collabMode?: string;
  wikiPages?: WikiPage[];
  kanbanCards?: KanbanCard[];
}

interface BackupRoleInput {
  id?: string;
  name?: string;
  color?: string;
  position?: number;
  permissions?: ServerPermission[];
  isDefault?: boolean;
}

interface ServerBackupData {
  name?: string;
  icon?: string;
  bannerGradient?: string;
  description?: string;
  bitrateKbps?: number;
  voiceRegion?: string;
  verificationLevel?: 'none' | 'low' | 'medium' | 'high';
  autoModEnabled?: boolean;
  categories?: BackupCategoryInput[];
  channels?: BackupChannelInput[];
  roles?: BackupRoleInput[];
}

const restoreBackupPayloadSchema = z.object({
  serverId: z.string().trim().min(1).max(160),
  backupData: z.custom<ServerBackupData>((v) => Boolean(v && typeof v === 'object')),
});

export function registerServerAdminChannelsAndServers(socket: Socket, deps: ServerAdminHandlerDeps): void {
  const {
    io,
    activeUsers,
    servers,
    messages,
    socketEventLimiter,
    sanitizeText,
    isSafeImageMedia,
    isSafeEmojiOrShortIcon,
    checkServerPermission,
    saveServers,
    saveChannelMessageBulkReplace,
    purgeLastNChannelMessages,
    deleteChannelMessagesCompletely,
    emitToServerMembers,
    emitServerUpdatedToMembers,
    emitServersUpdatedForAll,
    emitToUserSockets,
    emitToChannelAudience,
    emitUserUpdated,
    cleanupTemporaryChannels,
    addAuditLog,
  } = deps;

  socket.on('create_channel', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    if (!socketEventLimiter.allow(socket.id, 'create_channel', 10, 30_000)) {
      return socket.emit('server_action_error', { message: 'Çok sık kanal oluşturuyorsunuz. Lütfen bekleyin.' });
    }
    const check = validatePayload<{
      serverId: string;
      name: string;
      type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban';
      categoryId?: string | null;
      isLocked?: boolean;
      password?: string;
      topic?: string;
      bitrateKbps?: number;
      userLimit?: number;
      isTempCreatorChannel?: boolean;
      collabMode?: 'members' | 'admins_only';
    }>(rawPayload, {
      serverId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      name: { type: 'string', required: true, minLen: 1, maxLen: 48 },
      type: { type: 'string', required: true, enum: ['text', 'voice', 'announcement', 'forum', 'stage', 'wiki', 'kanban'] },
      categoryId: { type: 'string', required: false, maxLen: 120 },
      isLocked: { type: 'boolean', required: false },
      password: { type: 'string', required: false, maxLen: 64 },
      topic: { type: 'string', required: false, maxLen: 120 },
      bitrateKbps: { type: 'number', required: false, min: 32, max: 320 },
      userLimit: { type: 'number', required: false, min: 0, max: 99 },
      isTempCreatorChannel: { type: 'boolean', required: false },
      collabMode: { type: 'string', required: false, enum: ['members', 'admins_only'] },
    });
    if (!check.ok) return socket.emit('server_action_error', { message: check.error });
    const { serverId, name, type, categoryId, isLocked, password, topic, bitrateKbps, userLimit, isTempCreatorChannel, collabMode } = check.data;
    const targetServer = servers.find((s) => s.id === serverId);
    if (!targetServer) return;
    if (!checkServerPermission(user, targetServer, 'manage_channels')) {
      return socket.emit('server_action_error', { message: 'Kanal oluşturmak için Kanalları Yönet yetkiniz yok.' });
    }

    const cleanName = sanitizeText(name).toLowerCase().replace(/\s+/g, '-').slice(0, 32);
    if (!cleanName) return socket.emit('server_action_error', { message: 'Geçerli bir kanal adı girin.' });
    const cleanTopic = topic ? sanitizeText(topic.trim()).slice(0, 100) : undefined;
    const validCatId = categoryId && targetServer.categories?.some((c) => c.id === categoryId) ? categoryId : null;
    const isVoiceOrStage = type === 'voice' || type === 'stage';
    const newChannel: Channel = {
      id: `ch-${type}-${Date.now()}`,
      name: cleanName,
      type,
      serverId,
      categoryId: validCatId,
      position: targetServer.channels.length,
      isLocked: !!isLocked,
      password: password?.trim() || undefined,
      topic: cleanTopic,
      ...(isVoiceOrStage && bitrateKbps ? { bitrateKbps: Math.min(320, Math.max(32, Number(bitrateKbps))) } : {}),
      ...(isVoiceOrStage && userLimit !== undefined ? { userLimit: Math.min(99, Math.max(0, Number(userLimit) || 0)) } : {}),
      ...(type === 'voice' && isTempCreatorChannel ? { isTempCreatorChannel: true } : {}),
      ...(type === 'stage' ? { stageState: { topic: cleanTopic || '', speakerUsernames: [user.username], raisedHands: [] } } : {}),
      ...(type === 'wiki' || type === 'kanban'
        ? {
            collabMode: collabMode === 'admins_only' ? 'admins_only' : 'members',
            ...(type === 'wiki' ? { wikiPages: [] } : { kanbanCards: [] }),
          }
        : {}),
    };

    targetServer.channels.push(newChannel);
    saveServers(servers);
    addAuditLog('KANAL_OLUSTURULDU', `${targetServer.name} sunucusunda #${newChannel.name} (${type}${newChannel.password ? ' - Şifreli' : ''}) oluşturuldu.`);
    emitToServerMembers(targetServer, 'channel_created', { serverId, channel: newChannel });
    emitServersUpdatedForAll();
  });

  socket.on(
    'update_channel_settings',
    ({ serverId, channelId, bitrateKbps, userLimit, topic }: { serverId: string; channelId: string; bitrateKbps?: number; userLimit?: number; topic?: string }) => {
      const user = activeUsers.get(socket.id);
      if (!user) return;
      const targetServer = servers.find((s) => s.id === serverId);
      if (!targetServer) return;
      if (!checkServerPermission(user, targetServer, 'manage_channels')) {
        return socket.emit('server_action_error', { message: 'Kanal ayarlarını düzenlemek için Kanalları Yönet yetkiniz yok.' });
      }
      const ch = targetServer.channels.find((c) => c.id === channelId);
      if (!ch) return;
      if (bitrateKbps !== undefined && (ch.type === 'voice' || ch.type === 'stage')) {
        ch.bitrateKbps = Math.min(320, Math.max(32, Number(bitrateKbps) || 128));
      }
      if (userLimit !== undefined && (ch.type === 'voice' || ch.type === 'stage')) {
        ch.userLimit = Math.min(99, Math.max(0, Number(userLimit) || 0));
      }
      if (topic !== undefined) ch.topic = topic.trim() ? sanitizeText(topic.trim()).slice(0, 100) : undefined;
      saveServers(servers);
      emitServersUpdatedForAll();
      addAuditLog('KANAL_GUNCELLENDI', `${targetServer.name} / #${ch.name} ayarları güncellendi (${user.username}).`);
    }
  );

  socket.on(
    'update_channel_notice',
    ({ serverId, channelId, notice, topic }: { serverId: string; channelId: string; notice?: string | null; topic?: string }) => {
      const user = activeUsers.get(socket.id);
      if (!user) return;
      const targetServer = servers.find((s) => s.id === serverId);
      if (!targetServer) return;
      if (!checkServerPermission(user, targetServer, 'manage_channels')) {
        return socket.emit('server_action_error', { message: 'Kanal duyurusunu düzenlemek için yetkiniz yok.' });
      }
      const ch = targetServer.channels.find((c) => c.id === channelId);
      if (!ch) return;
      if (notice !== undefined) {
        ch.stickyNotice = notice
          ? {
              text: sanitizeText(notice.trim()).slice(0, 300),
              author: user.username,
              updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            }
          : null;
      }
      if (topic !== undefined) ch.topic = sanitizeText(topic.trim()).slice(0, 100);
      saveServers(servers);
      emitToServerMembers(targetServer, 'channel_updated', { serverId, channel: ch });
      emitServersUpdatedForAll();
    }
  );

  socket.on('create_server', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    if (!socketEventLimiter.allow(socket.id, 'create_server', 5, 60_000)) {
      return socket.emit('server_action_error', { message: 'Çok sık sunucu oluşturuyorsunuz. Lütfen bekleyin.' });
    }
    const check = validatePayload<{
      name: string;
      icon?: string;
      template?: 'empty' | 'gaming' | 'friends' | 'work' | 'community' | 'study';
      isPublic?: boolean;
      category?: ServerCategory;
      description?: string;
      bannerGradient?: string;
      tags?: unknown[];
    }>(rawPayload, {
      name: { type: 'string', required: true, minLen: 1, maxLen: 64 },
      icon: { type: 'string', required: false },
      template: { type: 'string', required: false, enum: ['empty', 'gaming', 'friends', 'work', 'community', 'study'] },
      isPublic: { type: 'boolean', required: false },
      category: { type: 'string', required: false, maxLen: 32 },
      description: { type: 'string', required: false, maxLen: 240 },
      bannerGradient: { type: 'string', required: false, maxLen: 120 },
      tags: { type: 'array', required: false, maxItems: 12 },
    });
    if (!check.ok) return socket.emit('server_action_error', { message: check.error });
    const { name, icon, template, isPublic, category, description, bannerGradient, tags } = check.data;
    const ownerId = getPersistentUserId(user);
    const newServerId = `server-${Date.now()}`;
    const roles = deps.getDefaultRoles();
    const members: ServerMember[] = [
      {
        userId: ownerId,
        username: user.username,
        avatar: user.avatar,
        roleIds: ['role-owner', 'role-admin'],
        joinedAt: new Date().toLocaleDateString('tr-TR'),
        isOwner: true,
      },
    ];

    const now = Date.now();
    const tplDef = template && template !== 'empty' ? SERVER_TEMPLATES.find((t) => t.id === template) : undefined;
    const categories: ChannelCategory[] = [];
    let channels: Channel[];
    if (tplDef) {
      const keyToId = new Map<string, string>();
      tplDef.categories.forEach((cat, idx) => {
        const cid = `cat-${now}-${idx}`;
        keyToId.set(cat.key, cid);
        categories.push({ id: cid, name: cat.name, position: cat.position });
      });
      channels = tplDef.channels.map((ch, idx) => ({
        id: `ch-${ch.type}-${now}-${idx}`,
        name: ch.name,
        type: ch.type,
        serverId: newServerId,
        categoryId: ch.categoryKey ? keyToId.get(ch.categoryKey) ?? null : null,
        position: idx,
        topic: ch.topic,
        ...(ch.isTempCreatorChannel ? { isTempCreatorChannel: true } : {}),
      }));
    } else {
      channels = [
        { id: `ch-text-${now}-1`, name: 'genel', type: 'text', serverId: newServerId, position: 0 },
        { id: `ch-voice-${now}-2`, name: 'Genel Ses', type: 'voice', serverId: newServerId, position: 1 },
      ];
    }

    const validCategories: ServerCategory[] = ['gaming', 'community', 'tech', 'music', 'education', 'other'];
    const inferredCategory: ServerCategory = category && validCategories.includes(category) ? category : tplDef?.category || 'community';
    const trimmedIcon = typeof icon === 'string' ? icon.trim() : '';
    const resolvedIcon =
      trimmedIcon && (isSafeImageMedia(trimmedIcon) || isSafeEmojiOrShortIcon(trimmedIcon))
        ? trimmedIcon
        : tplDef?.icon || '⚡';
    const resolvedDescription =
      typeof description === 'string' && description.trim() ? sanitizeText(description).trim().slice(0, 240) : tplDef?.description || '';
    const resolvedBannerGradient =
      typeof bannerGradient === 'string' && /^[a-z0-9\-\s/:[\]%().]+$/i.test(bannerGradient.trim())
        ? bannerGradient.trim().slice(0, 120)
        : undefined;
    const resolvedTags = Array.isArray(tags)
      ? Array.from(new Set(tags.map((t) => sanitizeText(String(t ?? '')).trim().toLowerCase().slice(0, 24)).filter(Boolean))).slice(0, 6)
      : [];

    const newServer = {
      id: newServerId,
      name,
      icon: resolvedIcon,
      ...(resolvedBannerGradient ? { bannerGradient: resolvedBannerGradient } : {}),
      description: resolvedDescription,
      isPublic: isPublic !== false,
      category: inferredCategory,
      tags: resolvedTags,
      ownerId,
      bitrateKbps: 128,
      roles,
      members,
      categories,
      channels,
      ...(tplDef?.rules?.length ? { rules: tplDef.rules } : {}),
    };

    servers.push(newServer);
    saveServers(servers);
    addAuditLog('SUNUCU_OLUSTURULDU', `Yeni sunucu olusturuldu: ${name} (Sahip: ${user.username})`);
    emitToUserSockets(user.username, 'server_created', newServer);
  });

  socket.on(
    'update_server_settings',
    (data: {
      serverId: string;
      name?: string;
      icon?: string;
      bannerGradient?: string;
      bannerImage?: string;
      description?: string;
      afkChannelId?: string | null;
      afkTimeoutMinutes?: number;
      bitrateKbps?: number;
      voiceRegion?: string;
      sfuMode?: 'auto' | 'p2p' | 'sfu';
      systemChannelId?: string | null;
      verificationLevel?: 'none' | 'low' | 'medium' | 'high';
      defaultNotification?: 'all' | 'mentions';
      autoModEnabled?: boolean;
      vanityCode?: string;
      welcomeChannelId?: string | null;
      welcomeMessage?: string;
      welcomeEnabled?: boolean;
      autoRoleId?: string | null;
      isPublic?: boolean;
      category?: ServerCategory;
      tags?: string[];
    }) => {
      const user = activeUsers.get(socket.id);
      if (!user || !data) return;
      const s = servers.find((srv) => srv.id === data.serverId);
      if (!s) return;
      if (!checkServerPermission(user, s, 'manage_server')) {
        return socket.emit('server_action_error', { message: 'Bu ayarları değiştirmek için Sunucu Yönetimi yetkiniz yok.' });
      }

      if (data.name) s.name = sanitizeText(data.name).trim().slice(0, 80);
      if (data.icon !== undefined && typeof data.icon === 'string') {
        const trimmedIcon = data.icon.trim();
        if (isSafeImageMedia(trimmedIcon) || isSafeEmojiOrShortIcon(trimmedIcon)) s.icon = trimmedIcon;
      }
      if (data.bannerGradient !== undefined) s.bannerGradient = data.bannerGradient;
      if (data.bannerImage !== undefined && typeof data.bannerImage === 'string') {
        if (data.bannerImage === '' || isSafeImageMedia(data.bannerImage)) s.bannerImage = data.bannerImage;
      }
      if (data.description !== undefined) s.description = sanitizeText(data.description).trim().slice(0, 500);
      if (data.afkChannelId !== undefined) s.afkChannelId = data.afkChannelId;
      if (data.afkTimeoutMinutes !== undefined) s.afkTimeoutMinutes = data.afkTimeoutMinutes;
      const boostSummary = deps.computeServerBoostSummary(s);
      if (data.bitrateKbps !== undefined) {
        const cap = user.role === 'admin' ? 384 : boostSummary.maxBitrateKbps;
        s.bitrateKbps = Math.max(64, Math.min(cap, Number(data.bitrateKbps) || 128));
      }
      if (data.voiceRegion !== undefined) s.voiceRegion = data.voiceRegion;
      if (data.systemChannelId !== undefined) s.systemChannelId = data.systemChannelId;
      if (data.verificationLevel !== undefined) s.verificationLevel = data.verificationLevel;
      if (data.defaultNotification !== undefined) s.defaultNotification = data.defaultNotification;
      if (data.autoModEnabled !== undefined) s.autoModEnabled = data.autoModEnabled;
      if (data.vanityCode !== undefined) {
        const nextVanity = data.vanityCode.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
        if (nextVanity) {
          if (user.role !== 'admin' && !boostSummary.vanityUnlocked) {
            return socket.emit('server_action_error', {
              message: 'Özel davet bağlantısı (Vanity URL) için Sunucu Takviyesi Seviye 2 (5+ Boost) gereklidir.',
            });
          }
          const collision = servers.find(
            (other) => other.id !== s.id && (other.vanityCode || '').toLowerCase() === nextVanity.toLowerCase()
          );
          if (collision) {
            return socket.emit('server_action_error', {
              message: `"/c/${nextVanity}" özel adresi başka bir sunucu tarafından kullanılıyor.`,
            });
          }
        }
        s.vanityCode = nextVanity;
      }
      if (data.welcomeChannelId !== undefined) s.welcomeChannelId = data.welcomeChannelId;
      if (data.welcomeMessage !== undefined) s.welcomeMessage = sanitizeText(data.welcomeMessage).trim().slice(0, 500);
      if (data.welcomeEnabled !== undefined) s.welcomeEnabled = data.welcomeEnabled;
      if (data.autoRoleId !== undefined) s.autoRoleId = data.autoRoleId;
      if (data.sfuMode && ['auto', 'p2p', 'sfu'].includes(data.sfuMode)) s.sfuMode = data.sfuMode;
      if (typeof data.isPublic === 'boolean') s.isPublic = data.isPublic;
      if (data.category && ['gaming', 'community', 'tech', 'music', 'education', 'other'].includes(data.category)) {
        s.category = data.category;
      }
      if (Array.isArray(data.tags)) {
        s.tags = data.tags.map((t) => sanitizeText(String(t)).trim().slice(0, 24)).filter(Boolean).slice(0, 6);
      }

      saveServers(servers);
      addAuditLog('SUNUCU_GUNCELLENDI', `${s.name} sunucu ayarları güncellendi (Bitrate: ${s.bitrateKbps || 128}kbps, Yetkili: ${user.username})`);
      emitServerUpdatedToMembers(s);
    }
  );

  socket.on('restore_server_backup', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const parsed = validateSocketPayload(restoreBackupPayloadSchema, rawPayload, undefined, (err) =>
      socket.emit('server_action_error', { message: err.error })
    );
    if (!parsed) return;
    const { serverId, backupData } = parsed;
    const s = servers.find((srv) => srv.id === serverId);
    if (!s) return;
    if (!checkServerPermission(user, s, 'manage_server')) {
      return socket.emit('server_action_error', { message: 'Sunucu yedeğini yüklemek için Sunucu Yönetimi yetkiniz yok.' });
    }

    if (backupData.name) s.name = backupData.name.trim();
    if (backupData.icon) s.icon = backupData.icon;
    if (backupData.bannerGradient) s.bannerGradient = backupData.bannerGradient;
    if (backupData.description !== undefined) s.description = backupData.description;
    if (backupData.bitrateKbps) s.bitrateKbps = backupData.bitrateKbps;
    if (backupData.voiceRegion) s.voiceRegion = backupData.voiceRegion;
    if (backupData.verificationLevel) s.verificationLevel = backupData.verificationLevel;
    if (backupData.autoModEnabled !== undefined) s.autoModEnabled = backupData.autoModEnabled;

    if (Array.isArray(backupData.categories)) {
      s.categories = backupData.categories.slice(0, 20).map((cat, idx) => ({
        id: cat.id || `cat-${Date.now()}-${idx}`,
        name: sanitizeText(String(cat.name || 'Kategori')).trim().slice(0, 48) || 'Kategori',
        position: typeof cat.position === 'number' ? cat.position : idx,
        collapsedByDefault: Boolean(cat.collapsedByDefault),
      }));
    }

    if (Array.isArray(backupData.channels) && backupData.channels.length > 0) {
      const validTypes = ['text', 'voice', 'announcement', 'forum', 'stage', 'wiki', 'kanban'] as const;
      s.channels = backupData.channels.map((ch, idx) => {
        const chType: Channel['type'] = (validTypes as readonly string[]).includes(ch.type || '')
          ? (ch.type as Channel['type'])
          : 'text';
        const isVoiceOrStage = chType === 'voice' || chType === 'stage';
        return {
          id: ch.id || `ch-${chType}-${Date.now() + idx}`,
          name: ch.name || 'kanal',
          type: chType,
          serverId: s.id,
          categoryId: ch.categoryId || null,
          position: typeof ch.position === 'number' ? ch.position : idx,
          topic: ch.topic || '',
          ...(isVoiceOrStage ? { bitrateKbps: ch.bitrateKbps || s.bitrateKbps || 128, userLimit: ch.userLimit || 0 } : {}),
          ...(chType === 'voice' ? { isTempCreatorChannel: !!ch.isTempCreatorChannel } : {}),
          ...(typeof ch.slowmodeSeconds === 'number' ? { slowmodeSeconds: ch.slowmodeSeconds } : {}),
          ...(ch.isLocked !== undefined ? { isLocked: !!ch.isLocked } : {}),
          ...(Array.isArray(ch.permissionOverrides) ? { permissionOverrides: ch.permissionOverrides } : {}),
          ...(chType === 'stage'
            ? {
                stageState:
                  ch.stageState && typeof ch.stageState === 'object'
                    ? ch.stageState
                    : { topic: ch.topic || '', speakerUsernames: [user.username], raisedHands: [] },
              }
            : {}),
          ...(chType === 'wiki' || chType === 'kanban'
            ? {
                collabMode: ch.collabMode === 'admins_only' ? ('admins_only' as const) : ('members' as const),
                ...(chType === 'wiki'
                  ? { wikiPages: Array.isArray(ch.wikiPages) ? ch.wikiPages : [] }
                  : { kanbanCards: Array.isArray(ch.kanbanCards) ? ch.kanbanCards : [] }),
              }
            : {}),
        };
      });
    }

    if (Array.isArray(backupData.roles) && backupData.roles.length > 0) {
      s.roles = backupData.roles.map((r, idx) => ({
        id: r.id || `role-${Date.now() + idx}`,
        name: r.name || 'Yeni Rol',
        color: r.color || '#3b82f6',
        position: typeof r.position === 'number' ? r.position : idx,
        permissions: Array.isArray(r.permissions) ? r.permissions : [],
        isDefault: !!r.isDefault,
      }));
    }

    saveServers(servers);
    addAuditLog('SUNUCU_YEDEKTEN_YUKLENDI', `${s.name} sunucusu şablondan/yedekten yüklendi (Yetkili: ${user.username})`);
    emitServerUpdatedToMembers(s);
    socket.emit('server_restore_success', { message: 'Sunucu şablonu/yedeği başarıyla geri yüklendi!' });
  });

  socket.on('create_category', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user || !socketEventLimiter.allow(socket.id, 'create_category', 15, 30_000)) return;
    const check = validatePayload<{ serverId: string; name: string }>(rawPayload, {
      serverId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      name: { type: 'string', required: true, minLen: 1, maxLen: 48 },
    });
    if (!check.ok) return socket.emit('server_action_error', { message: check.error });
    const s = servers.find((srv) => srv.id === check.data.serverId);
    if (!s || !checkServerPermission(user, s, 'manage_channels')) {
      return socket.emit('server_action_error', { message: 'Kategori oluşturmak için Kanalları Yönet yetkiniz yok.' });
    }
    const cleanName = sanitizeText(check.data.name).trim().slice(0, 40);
    if (!cleanName) return;
    if (!s.categories) s.categories = [];
    if (s.categories.length >= 25) return socket.emit('server_action_error', { message: 'Sunucu başına en fazla 25 kategori eklenebilir.' });
    s.categories.push({ id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, name: cleanName, position: s.categories.length });
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });

  socket.on('rename_category', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const check = validatePayload<{ serverId: string; categoryId: string; name: string }>(rawPayload, {
      serverId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      categoryId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      name: { type: 'string', required: true, minLen: 1, maxLen: 48 },
    });
    if (!check.ok) return;
    const s = servers.find((srv) => srv.id === check.data.serverId);
    if (!s || !checkServerPermission(user, s, 'manage_channels')) return;
    const cat = s.categories?.find((c) => c.id === check.data.categoryId);
    if (!cat) return;
    const cleanName = sanitizeText(check.data.name).trim().slice(0, 40);
    if (!cleanName) return;
    cat.name = cleanName;
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });

  socket.on('delete_category', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const check = validatePayload<{ serverId: string; categoryId: string }>(rawPayload, {
      serverId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      categoryId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
    });
    if (!check.ok) return;
    const s = servers.find((srv) => srv.id === check.data.serverId);
    if (!s || !checkServerPermission(user, s, 'manage_channels')) return;
    if (!s.categories) return;
    s.categories = s.categories.filter((c) => c.id !== check.data.categoryId);
    s.channels.forEach((ch) => {
      if (ch.categoryId === check.data.categoryId) ch.categoryId = null;
    });
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });

  socket.on('reorder_channels', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user || !rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) return;
    const payload = rawPayload as {
      serverId?: string;
      channelId?: string;
      direction?: 'up' | 'down';
      updates?: Array<{ channelId: string; categoryId?: string | null; position: number }>;
      categoryOrder?: string[];
    };
    if (!payload.serverId) return;
    const s = servers.find((srv) => srv.id === payload.serverId);
    if (!s || !checkServerPermission(user, s, 'manage_channels')) return;

    if (Array.isArray(payload.updates)) {
      const validCatSet = new Set((s.categories || []).map((c) => c.id));
      for (const upd of payload.updates) {
        if (!upd || typeof upd.channelId !== 'string') continue;
        const ch = s.channels.find((c) => c.id === upd.channelId);
        if (!ch) continue;
        if (upd.categoryId === null || upd.categoryId === '') ch.categoryId = null;
        else if (typeof upd.categoryId === 'string' && validCatSet.has(upd.categoryId)) ch.categoryId = upd.categoryId;
        if (typeof upd.position === 'number' && Number.isFinite(upd.position)) ch.position = Math.max(0, Math.floor(upd.position));
      }
      s.channels.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      if (Array.isArray(payload.categoryOrder) && Array.isArray(s.categories)) {
        const orderMap = new Map<string, number>();
        payload.categoryOrder.forEach((cid, i) => orderMap.set(cid, i));
        s.categories.forEach((cat) => {
          if (orderMap.has(cat.id)) cat.position = orderMap.get(cat.id)!;
        });
        s.categories.sort((a, b) => a.position - b.position);
      }
      saveServers(servers);
      emitServerUpdatedToMembers(s);
      return;
    }

    if (!payload.channelId || !payload.direction) return;
    const idx = s.channels.findIndex((c) => c.id === payload.channelId);
    if (idx === -1) return;
    const targetType = s.channels[idx].type;
    const sameTypeIndices: number[] = [];
    s.channels.forEach((ch, i) => {
      if (ch.type === targetType) sameTypeIndices.push(i);
    });
    const posInType = sameTypeIndices.indexOf(idx);
    if (posInType === -1) return;
    const swapPosInType = payload.direction === 'up' ? posInType - 1 : posInType + 1;
    if (swapPosInType < 0 || swapPosInType >= sameTypeIndices.length) return;
    const swapIdx = sameTypeIndices[swapPosInType];
    const temp = s.channels[idx];
    s.channels[idx] = s.channels[swapIdx];
    s.channels[swapIdx] = temp;
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });

  socket.on('clear_channel_messages', ({ serverId, channelId, count }: { serverId: string; channelId: string; count: number }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !serverId || !channelId) return;
    const s = servers.find((srv) => srv.id === serverId);
    if (!s || !checkServerPermission(user, s, 'manage_channels')) {
      return socket.emit('server_action_error', { message: 'Mesaj temizlemek için Kanal/Sunucu Yönetimi yetkiniz yok.' });
    }
    const safeCount = Math.min(Math.max(Number(count) || 10, 1), 100);
    if (purgeLastNChannelMessages) {
      const res = purgeLastNChannelMessages(channelId, messages, safeCount);
      if (res.deletedCount === 0 && (messages[channelId] || []).length === 0) return;
      emitToChannelAudience(channelId, serverId, 'channel_messages_cleared', { channelId, messages: res.remaining });
      return;
    }
    const list = messages[channelId] || [];
    if (list.length === 0) return;
    messages[channelId] = list.slice(0, Math.max(0, list.length - safeCount));
    saveChannelMessageBulkReplace(channelId, messages[channelId]);
    emitToChannelAudience(channelId, serverId, 'channel_messages_cleared', { channelId, messages: messages[channelId] });
  });

  socket.on('delete_server', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const parsed = validateSocketPayload(deleteServerSocketSchema, rawPayload, undefined, (err) => {
      socket.emit('server_action_error', { message: err.error });
    });
    if (!parsed) return;
    const { serverId } = parsed;
    const sIdx = servers.findIndex((srv) => srv.id === serverId);
    if (sIdx === -1) return;
    const s = servers[sIdx];
    if (!isServerOwner(user, s) && user.role !== 'admin') {
      return socket.emit('server_action_error', { message: 'Yalnızca sunucu sahibi veya Sistem Yöneticisi sunucuyu silebilir!' });
    }
    const sName = s.name;
    const recipientSocketIds = new Set<string>();
    for (const [sId, u] of activeUsers.entries()) {
      if (u.role === 'admin' || isUserMemberOfServer(u, s)) recipientSocketIds.add(sId);
    }
    servers.splice(sIdx, 1);
    for (const ch of s.channels || []) {
      delete messages[ch.id];
      deleteChannelMessagesCompletely?.(ch.id, messages);
    }
    saveServers(servers);
    addAuditLog('SUNUCU_SILINDI', `${sName} sunucusu silindi (Silen: ${user.username})`, 'warn');
    for (const sId of recipientSocketIds) io.to(sId).emit('server_deleted', { serverId });
  });

  socket.on('leave_server', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return socket.emit('leave_server_response', { success: false, error: 'Geçersiz istek.' });
    const parsed = validateSocketPayload(leaveServerSocketSchema, rawPayload, undefined, (err) => {
      socket.emit('leave_server_response', { success: false, error: err.error });
    });
    if (!parsed) return;
    const { serverId } = parsed;
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) return socket.emit('leave_server_response', { success: false, error: 'Sunucu bulunamadı.' });
    if (isServerOwner(user, srv)) {
      return socket.emit('leave_server_response', {
        success: false,
        error: 'Sunucu sahibi kendi sunucusundan ayrılamaz. Sunucuyu silebilirsiniz.',
      });
    }
    if (srv.members) {
      srv.members = srv.members.filter(
        (m) =>
          m.userId !== user.id &&
          (!user.accountId || m.userId !== user.accountId) &&
          m.username.toLowerCase() !== user.username.toLowerCase()
      );
    }
    if (user.currentVoiceChannelId && srv.channels.some((c) => c.id === user.currentVoiceChannelId)) {
      const prevCh = user.currentVoiceChannelId;
      socket.leave(prevCh);
      user.currentVoiceChannelId = undefined;
      io.to(prevCh).emit('user_left_voice', { userId: socket.id, channelId: prevCh });
      emitUserUpdated(user);
      cleanupTemporaryChannels();
    }
    saveServers(servers);
    emitServerUpdatedToMembers(srv);
    emitToUserSockets(user.username, 'server_removed', { serverId });
    addAuditLog('SUNUCUDAN_AYRILDI', `${user.username}, "${srv.name}" sunucusundan ayrıldı.`, 'info');
    socket.emit('leave_server_response', { success: true, serverId });
  });
}
