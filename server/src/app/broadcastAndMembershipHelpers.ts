import crypto from 'crypto';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import {
  dispatchBotEvent,
  evaluateAutomationRules,
  type AutomationEvaluationResult,
} from '../features/botsAndAutomationRoutes.js';
import { getGroupDmsForUser } from '../features/groupDmSocketHandlers.js';
import type { ServerGovernanceHelpers } from '../features/serverGovernanceHandlers.js';
import { getDefaultRoles } from '../mockData.js';
import type { PushSubscriptionRecord, SystemConfig } from '../storage.js';
import {
  getInitialMessagesSlice,
  indexChannelMessage,
  saveChannelMessageUpsert,
  savePushSubscriptions,
  saveServerLevels,
  saveServers,
} from '../storage.js';
import type {
  FriendRequest,
  FriendUser,
  GiveawayData,
  GroupDmRoom,
  MemberLevelData,
  Message,
  RegisteredAccount,
  Server,
  ServerAutomationRule,
  ServerBot,
  ServerPermission,
  User,
} from '../types.js';
import { validateExternalWebhookUrl } from '../utils/adminAuth.js';
import {
  findServerByChannelId,
  isUserMemberOfGroupDm,
  isUserParticipantInDm,
} from '../utils/channelAccess.js';
import { resolveChannelPermissions } from '../utils/channelPermissions.js';
import { logger } from '../utils/logger.js';
import { toPublicUser } from '../utils/publicUser.js';
import { RedisRealtimeBus } from '../utils/redisRealtimeBus.js';
import { isUserMemberOfServer } from '../utils/serverDiscovery.js';
import { findServerMember, getPersistentUserId, isServerOwner, resolveServerLevelRecord } from '../utils/serverIdentity.js';
import { sendWebPush, type BrowserPushSubscription, type VapidKeys } from '../utils/webPush.js';
import { buildDmChannelKey } from './appDefaults.js';

export interface BroadcastAndMembershipContext {
  io: SocketIOServer;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  pendingFriendRequests: Map<string, FriendRequest>;
  servers: Server[];
  messages: Record<string, Message[]>;
  groupDms: GroupDmRoom[];
  serverLevels: Record<string, Record<string, MemberLevelData>>;
  serverAutomations: ServerAutomationRule[];
  serverBots: ServerBot[];
  automationSpamTracker: Map<string, number[]>;
  governanceHelpers: ServerGovernanceHelpers;
  vapidKeys: VapidKeys;
  getSystemConfig: () => SystemConfig;
  getPushSubscriptions: () => PushSubscriptionRecord[];
  setPushSubscriptions: (next: PushSubscriptionRecord[]) => void;
  getRedisBus: () => RedisRealtimeBus | null;
}

function toBrowserPushSubscription(raw: Record<string, unknown>): BrowserPushSubscription | null {
  const endpoint = typeof raw.endpoint === 'string' ? raw.endpoint : '';
  const keysRaw = raw.keys && typeof raw.keys === 'object' ? (raw.keys as Record<string, unknown>) : null;
  const p256dh = keysRaw && typeof keysRaw.p256dh === 'string' ? keysRaw.p256dh : '';
  const auth = keysRaw && typeof keysRaw.auth === 'string' ? keysRaw.auth : '';
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

export function createBroadcastAndMembershipHelpers(ctx: BroadcastAndMembershipContext) {
  function emitToUserSockets(username: string, event: string, payload: unknown): void {
    const targetLower = username.trim().toLowerCase();
    for (const [sId, u] of ctx.activeUsers.entries()) {
      if (u.username.toLowerCase() === targetLower) {
        ctx.io.to(sId).emit(event, payload);
      }
    }
  }

  function emitToServerMembers(srv: Server, event: string, payload: unknown): void {
    for (const [sId, u] of ctx.activeUsers.entries()) {
      if (isUserMemberOfServer(u, srv)) {
        ctx.io.to(sId).emit(event, payload);
      }
    }
  }

  function emitToVoiceChannelAudience(
    channelId: string | null | undefined,
    fallbackUser: User | undefined,
    event: string,
    payload: unknown
  ): void {
    if (channelId && channelId.startsWith('voice-gdm-')) {
      const room = ctx.groupDms.find((g) => g.voiceChannelId === channelId || g.id === channelId);
      if (room) {
        room.members.forEach((m) => emitToUserSockets(m, event, payload));
        return;
      }
    }
    const srv = channelId ? findServerByChannelId(ctx.servers, channelId) : undefined;
    if (srv) {
      emitToServerMembers(srv, event, payload);
      return;
    }
    if (fallbackUser) {
      emitToUserSockets(fallbackUser.username, event, payload);
    }
  }

  function emitServerUpdatedToMembers(srv: Server): void {
    emitToServerMembers(srv, 'server_updated', srv);
    const redisBus = ctx.getRedisBus();
    if (redisBus?.isConnected()) {
      void redisBus.publish('cluster:server_updated', srv);
    }
  }

  function emitServersUpdatedForAll(): void {
    for (const [sId, u] of ctx.activeUsers.entries()) {
      ctx.io.to(sId).emit('servers_updated', ctx.servers.filter((s) => isUserMemberOfServer(u, s)));
    }
  }

  function emitToAdmins(event: string, payload: unknown): void {
    for (const [sId, u] of ctx.activeUsers.entries()) {
      if (u.role === 'admin') {
        ctx.io.to(sId).emit(event, payload);
      }
    }
  }

  function emitToRelevantUsers(subjectUser: User, event: string, payload: unknown): void {
    const subjectLower = subjectUser.username.toLowerCase();
    const subjectServers = ctx.servers.filter((s) => isUserMemberOfServer(subjectUser, s));
    const subjectAcc = ctx.registeredAccounts.get(subjectLower);
    const friendSet = new Set((subjectAcc?.friends || []).map((f) => f.toLowerCase()));

    for (const [sId, u] of ctx.activeUsers.entries()) {
      const uLower = u.username.toLowerCase();
      const sharesServer = subjectServers.some((srv) => isUserMemberOfServer(u, srv));
      if (
        u.id === subjectUser.id ||
        uLower === subjectLower ||
        u.role === 'admin' ||
        friendSet.has(uLower) ||
        sharesServer
      ) {
        ctx.io.to(sId).emit(event, payload);
      }
    }
  }

  function emitToChannelAudience(
    channelId: string,
    serverId: string | undefined,
    event: string,
    payload: unknown,
    excludeSocketId?: string
  ): void {
    if (!channelId) return;
    if (channelId.startsWith('gdm-')) {
      for (const [sId, u] of ctx.activeUsers.entries()) {
        if (excludeSocketId && sId === excludeSocketId) continue;
        if (isUserMemberOfGroupDm(u, channelId, ctx.groupDms)) {
          ctx.io.to(sId).emit(event, payload);
        }
      }
      return;
    }
    if (channelId.startsWith('dm-') || serverId === 'direct-messages') {
      const channelMsgs = ctx.messages[channelId];
      for (const [sId, u] of ctx.activeUsers.entries()) {
        if (excludeSocketId && sId === excludeSocketId) continue;
        if (isUserParticipantInDm(u, channelId, channelMsgs)) {
          ctx.io.to(sId).emit(event, payload);
        }
      }
      return;
    }
    const srv = findServerByChannelId(ctx.servers, channelId, serverId);
    if (!srv) return;
    for (const [sId, u] of ctx.activeUsers.entries()) {
      if (excludeSocketId && sId === excludeSocketId) continue;
      if (isUserMemberOfServer(u, srv)) {
        ctx.io.to(sId).emit(event, payload);
      }
    }
  }

  function getFriendsData(username: string): {
    friends: FriendUser[];
    incomingRequests: FriendRequest[];
    outgoingRequests: FriendRequest[];
  } {
    const account = ctx.registeredAccounts.get(username.toLowerCase());
    const friendUsernames = account?.friends || [];

    const friends: FriendUser[] = friendUsernames.map((fName) => {
      const fAcc = ctx.registeredAccounts.get(fName.toLowerCase());
      let onlineUser: User | undefined;
      for (const u of ctx.activeUsers.values()) {
        if (u.username.toLowerCase() === fName.toLowerCase()) {
          onlineUser = u;
          break;
        }
      }

      return {
        id: onlineUser ? onlineUser.id : fAcc?.id || fName,
        username: fAcc?.username || fName,
        avatar: fAcc?.avatar || '👤',
        status: onlineUser ? onlineUser.status : 'offline',
        statusMessage: onlineUser?.statusMessage || fAcc?.statusMessage,
        role: fAcc?.role || 'user',
        currentVoiceChannelId: onlineUser?.currentVoiceChannelId,
        addedAt: 'Arkadaş',
        e2eePublicKey: onlineUser?.e2eePublicKey || fAcc?.e2eePublicKey,
      };
    });

    const incomingRequests: FriendRequest[] = [];
    const outgoingRequests: FriendRequest[] = [];

    for (const req of ctx.pendingFriendRequests.values()) {
      if (req.toUsername.toLowerCase() === username.toLowerCase()) {
        incomingRequests.push(req);
      }
      if (req.fromUsername.toLowerCase() === username.toLowerCase()) {
        outgoingRequests.push(req);
      }
    }

    return { friends, incomingRequests, outgoingRequests };
  }

  function addMemberXP(serverId: string, user: User, amount: number, isMessage = false): void {
    if (!serverId || !user) return;
    const targetServer = ctx.servers.find((s) => s.id === serverId);
    if (!ctx.serverLevels[serverId]) ctx.serverLevels[serverId] = {};
    const userLevels = ctx.serverLevels[serverId];
    const { key: persistentKey, record: data } = resolveServerLevelRecord(userLevels, user);
    data.xp += amount;
    if (isMessage) data.messageCount += 1;
    const newLevel = Math.max(1, Math.floor(0.2 * Math.sqrt(data.xp)));
    if (newLevel > data.level) {
      data.level = newLevel;
      const payload = {
        serverId,
        userId: persistentKey,
        username: user.username,
        level: newLevel,
        xp: data.xp,
      };
      if (targetServer) {
        emitToServerMembers(targetServer, 'member_level_up', payload);
      } else {
        emitToUserSockets(user.username, 'member_level_up', payload);
      }
    }
    saveServerLevels(ctx.serverLevels);
  }

  function getInitialMessagesForServers(userServers: Server[], username: string, userId?: string, role?: string) {
    const { initialMessages, hasMoreMessages } = getInitialMessagesSlice(ctx.messages, 60);
    const allowedChannelIds = new Set<string>();
    const effectiveRole = role ?? ctx.registeredAccounts.get(username.toLowerCase())?.role;
    const userIdentity = { id: userId, username, role: effectiveRole };
    userServers.forEach((s) =>
      s.channels.forEach((c) => {
        if (resolveChannelPermissions(userIdentity, s, c).view_channel) {
          allowedChannelIds.add(c.id);
        }
      })
    );
    const scopedMessages: Record<string, Message[]> = {};
    const scopedHasMore: Record<string, boolean> = {};
    const nowMs = Date.now();
    for (const [chId, msgs] of Object.entries(initialMessages)) {
      const isAllowedServerCh = allowedChannelIds.has(chId);
      const isAllowedDmCh =
        chId.startsWith('dm-') && isUserParticipantInDm({ id: userId, username }, chId, msgs);
      const isAllowedGroupDmCh =
        chId.startsWith('gdm-') && isUserMemberOfGroupDm({ username }, chId, ctx.groupDms);
      if (isAllowedServerCh || isAllowedDmCh || isAllowedGroupDmCh) {
        scopedMessages[chId] = msgs.filter((m) => {
          if (!m.expiresAt) return true;
          const expMs = Date.parse(m.expiresAt);
          return !Number.isFinite(expMs) || expMs > nowMs;
        });
        if (hasMoreMessages[chId]) scopedHasMore[chId] = true;
      }
    }
    return { initialMessages: scopedMessages, hasMoreMessages: scopedHasMore };
  }

  function syncUserMembershipProfiles(user: User): void {
    const persistentId = getPersistentUserId(user);
    if (!persistentId) return;
    let changed = false;
    ctx.servers.forEach((srv) => {
      if (!srv.members) {
        srv.members = [];
        changed = true;
      }
      if (!srv.roles) {
        srv.roles = getDefaultRoles();
        changed = true;
      }
      const existing = findServerMember(srv, user);
      if (existing) {
        if (existing.userId !== persistentId || existing.avatar !== user.avatar || existing.username !== user.username) {
          existing.userId = persistentId;
          existing.avatar = user.avatar;
          existing.username = user.username;
          changed = true;
        }
        if (existing.isOwner && srv.ownerId !== persistentId) {
          srv.ownerId = persistentId;
          changed = true;
        }
      } else if (user.role === 'admin' && srv.ownerId === 'usr-admin-system' && srv.members.length === 0) {
        srv.ownerId = persistentId;
        srv.members.push({
          userId: persistentId,
          username: user.username,
          avatar: user.avatar,
          roleIds: ['role-owner', 'role-admin'],
          joinedAt: new Date().toLocaleDateString('tr-TR'),
          isOwner: true,
        });
        changed = true;
      }
    });
    if (changed) {
      saveServers(ctx.servers);
    }
  }

  function applyAutomationOutcome(
    evalRes: AutomationEvaluationResult,
    targetSrv: Server,
    actorUsername: string,
    options?: { skipModerationActions?: boolean }
  ): void {
    if (evalRes.matchedRules.length === 0) return;

    if (!options?.skipModerationActions) {
      if (evalRes.timeoutMinutes) {
        if (!targetSrv.timeouts) targetSrv.timeouts = {};
        targetSrv.timeouts[actorUsername.toLowerCase()] = Date.now() + evalRes.timeoutMinutes * 60_000;
        saveServers(ctx.servers);
        emitServerUpdatedToMembers(targetSrv);
        const modCase = ctx.governanceHelpers.recordModerationCase({
          serverId: targetSrv.id,
          targetUsername: actorUsername,
          moderatorUsername: 'Otomasyon ⚙️',
          action: 'timeout',
          reason: evalRes.blockReason || 'Otomatik zaman aşımı kuralı tetiklendi',
          durationMinutes: evalRes.timeoutMinutes,
        });
        emitToUserSockets(actorUsername, 'moderation_notice', {
          serverId: targetSrv.id,
          serverName: targetSrv.name,
          caseItem: modCase,
        });
      } else if (evalRes.warnReason) {
        const modCase = ctx.governanceHelpers.recordModerationCase({
          serverId: targetSrv.id,
          targetUsername: actorUsername,
          moderatorUsername: 'Otomasyon ⚙️',
          action: 'warn',
          reason: evalRes.warnReason,
        });
        emitToUserSockets(actorUsername, 'moderation_notice', {
          serverId: targetSrv.id,
          serverName: targetSrv.name,
          caseItem: modCase,
        });
      }
    }

    if (evalRes.assignRoleIds.length > 0) {
      const member = targetSrv.members?.find(
        (m) => m.username.toLowerCase() === actorUsername.toLowerCase()
      );
      if (member) {
        let dirtyRole = false;
        for (const rId of evalRes.assignRoleIds) {
          if (!member.roleIds.includes(rId)) {
            member.roleIds.push(rId);
            dirtyRole = true;
          }
        }
        if (dirtyRole) {
          saveServers(ctx.servers);
          emitServerUpdatedToMembers(targetSrv);
        }
      }
    }

    for (const notice of evalRes.notices) {
      const noticeMsg: Message = {
        id: `msg-auto-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        serverId: targetSrv.id,
        channelId: notice.channelId,
        author: { id: 'system-automod', username: 'Otomasyon Botu ⚙️', avatar: '🤖' },
        content: notice.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
      };
      if (!ctx.messages[notice.channelId]) ctx.messages[notice.channelId] = [];
      ctx.messages[notice.channelId].push(noticeMsg);
      saveChannelMessageUpsert(notice.channelId, ctx.messages[notice.channelId], noticeMsg);
      emitToChannelAudience(notice.channelId, targetSrv.id, 'new_message', noticeMsg);
    }

    for (const dm of evalRes.dmNotices) {
      const dmCh = buildDmChannelKey('otomasyon', dm.username);
      const dmMsg: Message = {
        id: `msg-autodm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        serverId: 'direct-messages',
        channelId: dmCh,
        author: { id: 'system-automod', username: 'Otomasyon Botu ⚙️', avatar: '🤖' },
        content: dm.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
      };
      if (!ctx.messages[dmCh]) ctx.messages[dmCh] = [];
      ctx.messages[dmCh].push(dmMsg);
      saveChannelMessageUpsert(dmCh, ctx.messages[dmCh], dmMsg);
      emitToUserSockets(dm.username, 'new_message', dmMsg);
    }

    for (const hook of evalRes.webhookDispatches) {
      void (async () => {
        try {
          const urlCheck = await validateExternalWebhookUrl(hook.url);
          if (!urlCheck.ok || !urlCheck.normalizedUrl) return;
          await fetch(urlCheck.normalizedUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Cakma-Automation-Rule': encodeURIComponent(hook.ruleName),
              'X-Cakma-Event': hook.event,
            },
            body: JSON.stringify(hook.payload),
            signal: AbortSignal.timeout(4000),
          });
        } catch {
          // Non-blocking outbound automation webhook
        }
      })();
    }

    ctx.governanceHelpers.recordServerAudit(
      targetSrv.id,
      'Otomasyon',
      'OTOMASYON_TETIKLENDI',
      `${actorUsername} için ${evalRes.matchedRules.map((r) => r.name).join(', ')} kural(lar)ı tetiklendi.`,
      actorUsername
    );
  }

  function addUserToServer(user: User, srv: Server, invitedBy?: string): boolean {
    if (!srv.members) srv.members = [];
    if (!srv.roles) srv.roles = getDefaultRoles();
    if (isUserMemberOfServer(user, srv)) {
      return false;
    }
    const persistentId = getPersistentUserId(user);
    const initialRoles = ['role-everyone'];
    if (srv.autoRoleId && !initialRoles.includes(srv.autoRoleId)) {
      initialRoles.push(srv.autoRoleId);
    }
    srv.members.push({
      userId: persistentId,
      username: user.username,
      avatar: user.avatar,
      roleIds: initialRoles,
      joinedAt: new Date().toLocaleDateString('tr-TR'),
      isOwner: false,
    });

    if (srv.welcomeEnabled && srv.welcomeChannelId) {
      const targetChannel = srv.channels.find((c) => c.id === srv.welcomeChannelId);
      if (targetChannel) {
        const welcomeText = srv.welcomeMessage
          ? srv.welcomeMessage
              .replace(/{user}/g, user.username)
              .replace(/{server}/g, srv.name)
              .replace(/{inviter}/g, invitedBy || '')
          : invitedBy
            ? `🎉 **${user.username}** sunucumuza katıldı! (Davet eden: **${invitedBy}**) Hoş geldin! 🚀`
            : `🎉 **${user.username}** sunucumuza katıldı! Hoş geldin! 🚀`;

        const welcomeMsg: Message = {
          id: `msg-welcome-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          serverId: srv.id,
          channelId: srv.welcomeChannelId,
          author: {
            id: 'system-bot',
            username: 'Karşılama Botu 🤖',
            avatar: '👋',
          },
          content: welcomeText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          reactions: { '🎉': [user.username] },
        };
        if (!ctx.messages[srv.welcomeChannelId]) ctx.messages[srv.welcomeChannelId] = [];
        ctx.messages[srv.welcomeChannelId].push(welcomeMsg);
        saveChannelMessageUpsert(srv.welcomeChannelId, ctx.messages[srv.welcomeChannelId], welcomeMsg);
        emitToServerMembers(srv, 'new_message', welcomeMsg);
      }
    }

    const autoRes = evaluateAutomationRules(
      {
        type: 'member_join',
        server: srv,
        username: user.username,
        userRole: user.role,
        accountCreatedAtIso: ctx.registeredAccounts.get(user.username.toLowerCase())?.createdAt,
      },
      ctx.serverAutomations,
      ctx.automationSpamTracker
    );
    applyAutomationOutcome(autoRes, srv, user.username, { skipModerationActions: true });
    void dispatchBotEvent('member_join', srv.id, { userId: user.id, username: user.username }, ctx.serverBots);

    saveServers(ctx.servers);
    return true;
  }

  async function sendAdminWebhook(
    eventType: 'security' | 'bans' | 'dedicated' | 'backups' | 'test',
    title: string,
    details: string
  ): Promise<boolean> {
    const cfg = ctx.getSystemConfig();
    const url = (cfg.webhookUrl || '').trim();
    if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) return false;
    if (eventType !== 'test') {
      const enabled = cfg.webhookEvents?.[eventType];
      if (!enabled) return false;
    }
    const validation = await validateExternalWebhookUrl(url);
    if (!validation.ok || !validation.normalizedUrl) return false;
    try {
      const res = await fetch(validation.normalizedUrl, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          content: `🛡️ **[Sistem Uyarı — ${eventType.toUpperCase()}] ${title}**\n${details}`,
          event: eventType,
          title,
          details,
          timestamp: new Date().toISOString(),
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function sendWebPushToUsername(
    username: string,
    payload: { title: string; body: string; url?: string; channelId?: string; dmUsername?: string }
  ): Promise<void> {
    const targetLower = String(username || '').trim().toLowerCase();
    if (!targetLower) return;
    const allSubs = ctx.getPushSubscriptions();
    const targets = allSubs.filter((s) => s.username.toLowerCase() === targetLower);
    if (targets.length === 0) return;

    const goneEndpoints = new Set<string>();
    await Promise.allSettled(
      targets.map(async (rec) => {
        const sub = toBrowserPushSubscription(rec.subscription);
        if (!sub) return;
        const res = await sendWebPush(sub, payload, ctx.vapidKeys);
        if (res.gone) {
          goneEndpoints.add(rec.endpoint);
        }
      })
    );

    if (goneEndpoints.size > 0) {
      const remaining = allSubs.filter((s) => !goneEndpoints.has(s.endpoint));
      ctx.setPushSubscriptions(remaining);
      savePushSubscriptions(remaining);
    }
  }

  function appendGiveawayChannelMessage(serverId: string, channelId: string, msg: Message): void {
    if (!ctx.messages[channelId]) ctx.messages[channelId] = [];
    ctx.messages[channelId].push(msg);
    saveChannelMessageUpsert(channelId, ctx.messages[channelId], msg);
    indexChannelMessage(channelId, msg);
    emitToChannelAudience(channelId, serverId, 'new_message', msg);
  }

  function updateStoredGiveawayMessage(channelId: string, messageId: string, giveaway: GiveawayData): void {
    const list = ctx.messages[channelId];
    if (!Array.isArray(list)) return;
    const target = list.find((m) => m.id === messageId);
    if (target) {
      target.giveaway = giveaway;
      saveChannelMessageUpsert(channelId, list, target);
    }
  }

  function emitUserUpdated(user: User): void {
    ctx.io.to(user.id).emit('user_updated', user);
    ctx.io.except(user.id).emit('user_updated', toPublicUser(user));
  }

  function emitInitData(targetSocket: Socket, currentUser: User): void {
    const userServers = ctx.servers.filter((s) => isUserMemberOfServer(currentUser, s));
    const { initialMessages, hasMoreMessages } = getInitialMessagesForServers(
      userServers,
      currentUser.username,
      currentUser.id,
      currentUser.role
    );
    const foundAcc = ctx.registeredAccounts.get(currentUser.username.toLowerCase());
    const userGroupDms = getGroupDmsForUser(ctx.groupDms, currentUser.username);
    targetSocket.emit('init_data', {
      currentUser,
      servers: userServers,
      onlineUsers: Array.from(ctx.activeUsers.values()).map((u) => (u.id === currentUser.id ? u : toPublicUser(u))),
      messages: initialMessages,
      hasMoreMessages,
      readCursors: foundAcc?.readCursors || {},
      groupDms: userGroupDms,
    });
    targetSocket.emit('group_dms_updated', userGroupDms);
  }

  function checkServerPermission(user: User, server: Server, permission: ServerPermission): boolean {
    if (isServerOwner(user, server)) return true;
    if (user.role === 'admin') return true;
    const member = findServerMember(server, user);
    if (!member) return false;
    if (member.isOwner) return true;

    for (const rId of member.roleIds) {
      const role = server.roles.find((r) => r.id === rId);
      if (role && role.permissions.includes(permission)) return true;
    }
    const defaultRole = server.roles.find((r) => r.isDefault);
    if (defaultRole && defaultRole.permissions.includes(permission)) return true;
    return false;
  }

  function createConfiguredRedisBus(): RedisRealtimeBus | null {
    const configuredRedisUrl = String(process.env.REDIS_URL || '').trim();
    if (!configuredRedisUrl) return null;
    return new RedisRealtimeBus({
      redisUrl: configuredRedisUrl,
      onEvent: (env) => {
        if (env.event === 'cluster:new_message' && env.payload && typeof env.payload === 'object') {
          const p = env.payload as { channelId?: string; serverId?: string; message?: Message };
          if (p.channelId && p.message) {
            emitToChannelAudience(p.channelId, p.serverId, 'new_message', p.message);
          }
        } else if (env.event === 'cluster:server_updated' && env.payload && typeof env.payload === 'object') {
          const remoteSrv = env.payload as Server;
          if (remoteSrv.id) {
            emitToServerMembers(remoteSrv, 'server_updated', remoteSrv);
          }
        } else if (env.event === 'cluster:system_announcement' && env.payload) {
          ctx.io.emit('system_announcement', env.payload);
        } else if (env.event === 'cluster:missed_call' && env.payload && typeof env.payload === 'object') {
          const p = env.payload as { targetUsername?: string; call?: unknown; unreadCount?: number };
          if (p.targetUsername && p.call) {
            emitToUserSockets(p.targetUsername, 'missed_call_recorded', {
              call: p.call,
              unreadCount: p.unreadCount ?? 1,
            });
          }
        } else if (env.event === 'cluster:voice_reaction' && env.payload && typeof env.payload === 'object') {
          const p = env.payload as { channelId?: string; emoji?: string; username?: string; id?: string };
          if (p.channelId && p.emoji) {
            ctx.io.to(p.channelId).emit('voice_room_reaction_burst', p);
          }
        }
      },
      onError: (err) => {
        logger.warn('REDIS_CLUSTER_BUS_ERROR', { error: err.message });
      },
    });
  }

  return {
    emitToUserSockets,
    emitToServerMembers,
    emitToVoiceChannelAudience,
    emitServerUpdatedToMembers,
    emitServersUpdatedForAll,
    emitToAdmins,
    emitToRelevantUsers,
    emitToChannelAudience,
    getFriendsData,
    addMemberXP,
    getInitialMessagesForServers,
    syncUserMembershipProfiles,
    applyAutomationOutcome,
    addUserToServer,
    sendAdminWebhook,
    sendWebPushToUsername,
    appendGiveawayChannelMessage,
    updateStoredGiveawayMessage,
    emitUserUpdated,
    emitInitData,
    checkServerPermission,
    createConfiguredRedisBus,
  };
}
