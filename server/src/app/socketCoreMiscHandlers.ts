import type { Socket } from 'socket.io';
import { handleUserLeaveStage } from '../features/stageAndMediaHandlers.js';
import { handleVoiceChannelDeparture } from '../features/voicePresenceHandlers.js';
import { sqliteStore } from '../storage.js';
import type { ServerAnalyticsData } from '../types.js';
import { buildDiscoverableServerSummaries } from '../utils/serverDiscovery.js';
import { computeServerBoostSummary } from '../utils/serverBoosts.js';
import { isServerOwner } from '../utils/serverIdentity.js';
import { logger } from '../utils/logger.js';
import {
  adminServerMuteSocketSchema,
  blockUserSocketSchema,
  joinPublicServerSocketSchema,
  serverEmojiAddSocketSchema,
  serverEmojiDeleteSocketSchema,
  syncMessageDraftSocketSchema,
  updateUserStateSocketSchema,
  validateSocketPayload,
} from '../validation/index.js';
import type { SocketCoreHandlersDeps } from './socketVoiceHandlers.js';

export function registerSocketCoreMiscHandlers(socket: Socket, deps: SocketCoreHandlersDeps): void {
  const { io, activeUsers, registeredAccounts, servers, messages, serverLevels } = deps;

  socket.on('ping_check', (_ts: number, callback?: (serverTime: number) => void) => {
    if (typeof callback === 'function') {
      callback(Date.now());
    } else {
      socket.emit('pong_reply', { clientTimestamp: _ts, serverTime: Date.now() });
    }
  });

  socket.on('add_server_emoji', (rawPayload: unknown) => {
    const data = validateSocketPayload(serverEmojiAddSocketSchema, rawPayload);
    if (!data) return;
    const { serverId, name, url } = data;
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) return;
    if (user.role !== 'admin' && !isServerOwner(user, srv) && !deps.checkServerPermission(user, srv, 'manage_server')) return;
    if (url.length > 512 * 1024) return;
    if (!srv.customEmojis) srv.customEmojis = [];
    const boostSummary = computeServerBoostSummary(srv);
    const maxEmojis = user.role === 'admin' ? 150 : boostSummary.maxEmojis;
    if (srv.customEmojis.length >= maxEmojis) {
      return socket.emit('server_action_error', {
        message: `Bu sunucuda (Seviye ${boostSummary.tier}) en fazla ${maxEmojis} özel emoji eklenebilir.`,
      });
    }
    const cleanName = deps.sanitizeText(name).replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24) || 'emoji';
    srv.customEmojis.push({ id: `emj-${Date.now()}`, name: cleanName, url });
    deps.saveServers(servers);
    deps.emitServerUpdatedToMembers(srv);
  });

  socket.on('delete_server_emoji', (rawPayload: unknown) => {
    const data = validateSocketPayload(serverEmojiDeleteSocketSchema, rawPayload);
    if (!data) return;
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const srv = servers.find((s) => s.id === data.serverId);
    if (!srv || !srv.customEmojis) return;
    if (user.role !== 'admin' && !isServerOwner(user, srv) && !deps.checkServerPermission(user, srv, 'manage_server')) return;
    srv.customEmojis = srv.customEmojis.filter((e) => e.id !== data.emojiId);
    deps.saveServers(servers);
    deps.emitServerUpdatedToMembers(srv);
  });

  socket.on('block_user', (rawPayload: unknown) => {
    const data = validateSocketPayload(blockUserSocketSchema, rawPayload);
    if (!data) return;
    const user = activeUsers.get(socket.id);
    if (!user || data.targetUsername.toLowerCase() === user.username.toLowerCase()) return;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (!acc) return;
    if (!acc.blockedUsers) acc.blockedUsers = [];
    if (!acc.blockedUsers.includes(data.targetUsername.toLowerCase())) {
      acc.blockedUsers.push(data.targetUsername.toLowerCase());
      deps.saveAccounts(registeredAccounts);
    }
    user.blockedUsers = [...acc.blockedUsers];
    socket.emit('user_updated', user);
  });

  socket.on('unblock_user', (rawPayload: unknown) => {
    const data = validateSocketPayload(blockUserSocketSchema, rawPayload);
    if (!data) return;
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (!acc || !acc.blockedUsers) return;
    acc.blockedUsers = acc.blockedUsers.filter((u) => u !== data.targetUsername.toLowerCase());
    deps.saveAccounts(registeredAccounts);
    user.blockedUsers = [...acc.blockedUsers];
    socket.emit('user_updated', user);
  });

  socket.on('get_server_leaderboard', ({ serverId }: { serverId: string }) => {
    const sLevels = serverLevels[serverId] || {};
    const list = Object.values(sLevels).sort((a, b) => b.xp - a.xp).slice(0, 20);
    socket.emit('server_leaderboard_data', { serverId, list });
  });

  socket.on('get_server_analytics', ({ serverId }: { serverId: string }) => {
    const targetServer = servers.find((s) => s.id === serverId);
    if (!targetServer) return;

    const totalMembers = targetServer.members?.length || 0;
    const onlineMembers = targetServer.members
      ? targetServer.members.filter((m) =>
          Array.from(activeUsers.values()).some(
            (u) =>
              u.status !== 'offline' &&
              ((u.accountId || u.id) === m.userId ||
                (m.username && u.username.toLowerCase() === m.username.toLowerCase()))
          )
        ).length
      : 0;

    let totalMessages = 0;
    const channelMessageCounts: { channelName: string; count: number }[] = [];
    (targetServer.channels || []).forEach((ch) => {
      const count = sqliteStore.isActive()
        ? sqliteStore.getChannelMessageCount(ch.id)
        : (messages[ch.id] || []).length;
      totalMessages += count;
      if (ch.type === 'text' || ch.type === 'announcement' || ch.type === 'forum') {
        channelMessageCounts.push({ channelName: `#${ch.name}`, count });
      }
    });

    const popularVoiceChannels: { channelName: string; userCount: number }[] = [];
    (targetServer.channels || [])
      .filter((c) => c.type === 'voice')
      .forEach((ch) => {
        const uCount = Array.from(activeUsers.values()).filter((u) => u.currentVoiceChannelId === ch.id).length;
        popularVoiceChannels.push({ channelName: ch.name, userCount: uCount });
      });

    let totalVoiceMinutes = 0;
    const sLevels = serverLevels[serverId] || {};
    const tiers: Record<string, number> = { Bronz: 0, Gümüş: 0, Altın: 0, Elmas: 0, Efsane: 0 };
    Object.values(sLevels).forEach((m) => {
      totalVoiceMinutes += m.voiceMinutes || 0;
      if (m.level >= 50) tiers['Efsane']++;
      else if (m.level >= 30) tiers['Elmas']++;
      else if (m.level >= 15) tiers['Altın']++;
      else if (m.level >= 5) tiers['Gümüş']++;
      else tiers['Bronz']++;
    });

    const analyticsData: ServerAnalyticsData = {
      totalMembers,
      onlineMembers: Math.max(1, onlineMembers),
      totalMessages,
      totalVoiceMinutes,
      channelMessageCounts: channelMessageCounts.sort((a, b) => b.count - a.count).slice(0, 6),
      popularVoiceChannels: popularVoiceChannels.sort((a, b) => b.userCount - a.userCount).slice(0, 5),
      tierDistribution: Object.entries(tiers).map(([tier, count]) => ({ tier, count })),
    };

    socket.emit('server_analytics_data', { serverId, data: analyticsData });
  });

  socket.on('update_user_state', (rawPayload: unknown) => {
    const data = validateSocketPayload(updateUserStateSocketSchema, rawPayload);
    if (!data) return;
    const user = activeUsers.get(socket.id);
    if (!user) return;

    if (data.isMuted !== undefined) user.isMuted = user.isServerMuted ? true : data.isMuted;
    if (data.isDeafened !== undefined) user.isDeafened = user.isServerDeafened ? true : data.isDeafened;
    if (data.status !== undefined) user.status = data.status;
    if (data.avatar !== undefined) user.avatar = data.avatar;

    deps.emitUserUpdated(user);
  });

  socket.on('admin_server_mute_user', (rawPayload: unknown) => {
    const data = validateSocketPayload(adminServerMuteSocketSchema, rawPayload);
    if (!data) return;
    const requester = activeUsers.get(socket.id);
    const target = activeUsers.get(data.targetUserId);
    if (!requester || !target) return;

    const channelId = target.currentVoiceChannelId;
    const server = servers.find((s) => s.channels.some((c) => c.id === channelId)) || servers[0];
    const canModerate =
      requester.role === 'admin' ||
      (server && (isServerOwner(requester, server) || deps.checkServerPermission(requester, server, 'mute_members')));
    if (!canModerate) {
      return socket.emit('server_action_error', { message: 'Üyeleri sunucudan susturmak için yetkiniz yok.' });
    }

    if (data.muted !== undefined) {
      target.isServerMuted = data.muted;
      if (data.muted) target.isMuted = true;
    }
    if (data.deafened !== undefined) {
      target.isServerDeafened = data.deafened;
      if (data.deafened) target.isDeafened = true;
    }

    deps.emitUserUpdated(target);
    io.to(data.targetUserId).emit('server_moderation_voice', {
      isServerMuted: !!target.isServerMuted,
      isServerDeafened: !!target.isServerDeafened,
      byUsername: requester.username,
    });
    deps.addAuditLog(
      'SES_MODERASYON',
      `${requester.username}, ${target.username} için sunucu ses durumunu güncelledi (Sustur: ${!!target.isServerMuted}, Sağır: ${!!target.isServerDeafened}).`,
      'voice'
    );
  });

  socket.on('get_store_settings', () => {
    socket.emit('store_settings_response', deps.storeSettings);
  });

  socket.on('get_public_dedicated_servers', () => {
    const publicList = Array.from(deps.dedicatedServersRegistry.values())
      .filter((s) => s.status === 'online')
      .map((s) => ({
        id: s.id,
        serverName: s.serverName,
        host: s.host,
        port: s.port,
        onlineCount: s.onlineCount,
        maxSlots: s.maxSlots,
        tier: s.tier,
        status: s.status,
      }));
    socket.emit('public_dedicated_servers_list', publicList);
  });

  socket.on('get_discoverable_servers', () => {
    const requester = activeUsers.get(socket.id) || null;
    const list = buildDiscoverableServerSummaries(servers, activeUsers.values(), requester);
    socket.emit('discoverable_servers_list', list);
  });

  socket.on('join_public_server', (rawPayload: unknown) => {
    const parsed = validateSocketPayload(joinPublicServerSocketSchema, rawPayload);
    const user = activeUsers.get(socket.id);
    if (!user || !parsed) {
      return socket.emit('join_public_server_response', {
        success: false,
        error: 'Sunucuya katılmak için giriş yapmalısınız.',
      });
    }
    const srv = servers.find((s) => s.id === parsed.serverId);
    if (!srv) {
      return socket.emit('join_public_server_response', { success: false, error: 'Sunucu bulunamadı.' });
    }
    if (srv.isPublic === false) {
      return socket.emit('join_public_server_response', {
        success: false,
        error: 'Bu sunucu herkese açık değil. Yalnızca davet kodu ile katılabilirsiniz.',
      });
    }
    if (
      deps.antiRaidTracker.isServerLockedDown(srv) &&
      srv.antiRaidConfig?.pauseInvites !== false &&
      user.role !== 'admin'
    ) {
      return socket.emit('join_public_server_response', {
        success: false,
        error: 'Bu sunucuda Raid Kalkanı kilit modu aktif olduğu için yeni katılımlar geçici olarak durduruldu.',
      });
    }

    const added = deps.addUserToServer(user, srv);
    if (added) {
      deps.addAuditLog('SUNUCU_KATILIM', `${user.username}, "${srv.name}" sunucusuna keşfet üzerinden katıldı.`, 'info');
      const raidRes = deps.antiRaidTracker.recordJoinAndCheck(srv);
      if (raidRes.triggered) {
        deps.saveServers(servers);
        deps.governanceHelpers.recordServerAudit(
          srv.id,
          'Sistem',
          'RAID_KALKANI_AKTIF',
          `Ani katılım artışı tespit edildi; kilit modu ve ${raidRes.slowmodeApplied} kanalda otomatik yavaş mod devreye alındı.`
        );
      }
    }
    deps.emitServerUpdatedToMembers(srv);
    const srvMsgs = deps.getInitialMessagesForServers([srv], user.username, user.id, user.role);
    socket.emit('join_public_server_response', {
      success: true,
      server: srv,
      messages: srvMsgs.initialMessages,
      hasMoreMessages: srvMsgs.hasMoreMessages,
    });
  });

  socket.on('sync_message_draft', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const data = validateSocketPayload(syncMessageDraftSocketSchema, rawPayload);
    if (!data) return;
    const unameLower = user.username.toLowerCase();
    for (const [sId, peer] of activeUsers.entries()) {
      if (sId !== socket.id && peer.username.toLowerCase() === unameLower) {
        io.to(sId).emit('message_draft_synced', { channelId: data.channelId, text: data.text });
      }
    }
  });

  socket.on('disconnect', () => {
    const user = activeUsers.get(socket.id);
    deps.voiceStreamMetadataStore.clearUser(socket.id, io);
    if (user?.currentVoiceChannelId) {
      deps.voiceStreamMetadataStore.clearByUsernameInChannel(user.currentVoiceChannelId, user.username, io);
    }
    const paired = deps.activeDirectCallPairs.get(socket.id);
    const startedAt =
      deps.activeDirectCallStartTimes.get(socket.id) || (paired ? deps.activeDirectCallStartTimes.get(paired) : undefined);
    const durationSeconds = startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;
    const endedAssist = deps.remoteAssistManager.endSessionForSocket(socket.id);

    if (paired) {
      const partner = activeUsers.get(paired);
      deps.activeDirectCallPairs.delete(paired);
      deps.activeDirectCallPairs.delete(socket.id);
      deps.activeDirectCallStartTimes.delete(socket.id);
      deps.activeDirectCallStartTimes.delete(paired);
      if (endedAssist) {
        io.to(paired).emit('remote_assist_stopped', { stoppedBy: user?.username || 'Bağlantı kesildi' });
      }
      io.to(paired).emit('direct_call_ended');
      if (user && partner) {
        deps.persistAndEmitDirectCallLog(user, partner, 'ended', durationSeconds);
      }
    }

    for (const [targetKey, pending] of Array.from(deps.pendingDirectCalls.entries())) {
      if (pending.callerSocketId === socket.id) {
        deps.clearPendingDirectCallTimer(targetKey);
        deps.pendingDirectCalls.delete(targetKey);
        for (const [sId, u] of activeUsers.entries()) {
          if (u.username.toLowerCase() === targetKey) {
            io.to(sId).emit('direct_call_handled');
          }
        }
      }
    }

    deps.messageRateLimits.delete(socket.id);
    deps.socketEventLimiter.clearSocket(socket.id);

    deps.recordUserDisconnection(socket.id);
    if (user) {
      if (user.currentVoiceChannelId) {
        handleVoiceChannelDeparture({
          socket,
          io,
          user,
          servers,
          voiceStreamMetadataStore: deps.voiceStreamMetadataStore,
          handleUserLeaveStage,
          emitToServerMembers: deps.emitToServerMembers,
          saveServers: deps.saveServers,
          cleanupTemporaryChannels: deps.cleanupTemporaryChannels,
          leaveSocketRoom: false,
          deferTempCleanup: true,
        });
      }
      activeUsers.delete(socket.id);
      deps.emitToRelevantUsers(user, 'user_disconnected', socket.id);
      deps.cleanupTemporaryChannels();
      deps.activeSessions.delete(socket.id);
      deps.userVoiceActivity.delete(socket.id);
      logger.info(`[User Disconnected] ${user.username} (${socket.id})`);
    }
  });
}
