import type http from 'http';
import net from 'net';
import { AccessToken } from 'livekit-server-sdk';
import type { Server as SocketIOServer } from 'socket.io';
import { buildIceServersResponse } from '../features/rtcTurnService.js';
import { handleUserLeaveStage, ensureStageState } from '../features/stageAndMediaHandlers.js';
import { pruneEmptyTempVoiceRooms } from '../features/tempVoiceManager.js';
import type { MissedCallsStore } from '../features/userProductivityRoutes.js';
import type { SystemConfig } from '../storage.js';
import type { Message, Server, User } from '../types.js';
import { buildPersistentDmChannelId, findServerByChannelId } from '../utils/channelAccess.js';
import type { RedisRealtimeBus } from '../utils/redisRealtimeBus.js';
import { buildDirectCallLogContent, type DirectCallLogStatus } from '../utils/remoteAssistState.js';
import { buildIceServers, normalizeLiveKitHttpUrl } from '../utils/sfuLogic.js';

export interface LivekitAndVoiceContext {
  io: SocketIOServer;
  activeUsers: Map<string, User>;
  servers: Server[];
  messages: Record<string, Message[]>;
  userVoiceActivity: Map<string, number>;
  pendingDirectCallTimers: Map<string, ReturnType<typeof setTimeout>>;
  missedCallsStore: MissedCallsStore;
  getRedisBus: () => RedisRealtimeBus | null;
  getSystemConfig: () => SystemConfig;
  defaultLivekitUrl: string;
  defaultLivekitApiKey: string;
  defaultLivekitApiSecret: string;
  sfuThreshold: number;
  saveServers: (servers: Server[]) => void;
  saveChannelMessageUpsert: (channelId: string, channelMessages: Message[], msg: Message) => void;
  emitServersUpdatedForAll: () => void;
  emitToServerMembers: (srv: Server, event: string, payload: unknown) => void;
  emitToVoiceChannelAudience: (
    channelId: string | null | undefined,
    fallbackUser: User | undefined,
    event: string,
    payload: unknown
  ) => void;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  updateUserConnectionLocation: (socketId: string, serverName?: string, channelName?: string) => void;
}

export function attachLivekitUpgradeProxy(
  httpServer: http.Server,
  getConfig: () => { url: string }
): void {
  httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = req.url || '';
    if (!reqUrl.startsWith('/livekit')) return;
    try {
      const lkUrl = new URL(getConfig().url);
      const targetPort = Number(lkUrl.port) || 7880;
      const targetHost = lkUrl.hostname || '127.0.0.1';
      const upstream = net.connect(targetPort, targetHost, () => {
        const strippedPath = reqUrl.replace(/^\/livekit/, '') || '/';
        let headersRaw = `${req.method || 'GET'} ${strippedPath} HTTP/1.1\r\n`;
        for (const [k, v] of Object.entries(req.headers)) {
          if (v !== undefined) {
            headersRaw += `${k}: ${Array.isArray(v) ? v.join(', ') : v}\r\n`;
          }
        }
        headersRaw += '\r\n';
        upstream.write(headersRaw);
        if (head && head.length > 0) upstream.write(head);
        upstream.pipe(socket);
        socket.pipe(upstream);
      });
      upstream.on('error', () => {
        try {
          socket.destroy();
        } catch {}
      });
      socket.on('error', () => {
        try {
          upstream.destroy();
        } catch {}
      });
    } catch {
      try {
        socket.destroy();
      } catch {}
    }
  });
}

export function createLivekitAndVoiceHelpers(ctx: LivekitAndVoiceContext) {
  let livekitHealthyCache: { ok: boolean; checkedAt: number; reason?: string } = { ok: false, checkedAt: 0 };

  function resetLiveKitHealthyCache(): void {
    livekitHealthyCache.checkedAt = 0;
  }

  function getEffectiveLiveKitConfig() {
    const cfg = ctx.getSystemConfig();
    return {
      enabled: cfg?.sfuEnabled !== false,
      threshold: Math.max(2, Number(cfg?.sfuThreshold) || ctx.sfuThreshold),
      url: normalizeLiveKitHttpUrl(cfg?.livekitUrl || '', ctx.defaultLivekitUrl),
      apiKey: (cfg?.livekitApiKey || '').trim() || ctx.defaultLivekitApiKey,
      apiSecret: (cfg?.livekitApiSecret || '').trim() || ctx.defaultLivekitApiSecret,
    };
  }

  function getEffectiveIceServers() {
    const cfg = ctx.getSystemConfig();
    const dynamic = buildIceServersResponse(cfg || {}, process.env);
    if (dynamic.mode !== 'stun-only') {
      return dynamic.iceServers;
    }
    return buildIceServers({
      turnUrl: (cfg?.turnUrl || process.env.TURN_URL || '').trim(),
      turnUsername: (cfg?.turnUsername || process.env.TURN_USERNAME || '').trim(),
      turnCredential: (cfg?.turnCredential || process.env.TURN_CREDENTIAL || '').trim(),
    });
  }

  async function getLiveKitDiagnostics(): Promise<{
    enabled: boolean;
    configured: boolean;
    reachable: boolean;
    url: string;
    reason: string;
  }> {
    const cfg = getEffectiveLiveKitConfig();
    if (!cfg.enabled) {
      return {
        enabled: false,
        configured: Boolean(cfg.apiKey && cfg.apiSecret),
        reachable: false,
        url: cfg.url,
        reason: 'Sistem ayarlarında SFU devre dışı.',
      };
    }
    if (!cfg.apiKey || !cfg.apiSecret) {
      return {
        enabled: true,
        configured: false,
        reachable: false,
        url: cfg.url,
        reason: 'LIVEKIT_API_KEY veya LIVEKIT_API_SECRET tanımlı değil.',
      };
    }
    const now = Date.now();
    if (now - livekitHealthyCache.checkedAt >= 15000) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 800);
        const resp = await fetch(cfg.url, { signal: controller.signal });
        clearTimeout(t);
        const ok = resp.status < 500;
        livekitHealthyCache = {
          ok,
          checkedAt: now,
          reason: ok ? 'Aktif ve erişilebilir' : `HTTP ${resp.status} hatası`,
        };
      } catch {
        livekitHealthyCache = {
          ok: false,
          checkedAt: now,
          reason: `LiveKit sunucusuna ulaşılamıyor (${cfg.url})`,
        };
      }
    }
    return {
      enabled: true,
      configured: true,
      reachable: livekitHealthyCache.ok,
      url: cfg.url,
      reason:
        livekitHealthyCache.reason ||
        (livekitHealthyCache.ok ? 'Aktif ve erişilebilir' : `LiveKit sunucusuna ulaşılamıyor (${cfg.url})`),
    };
  }

  async function isLiveKitAvailable(): Promise<boolean> {
    const diag = await getLiveKitDiagnostics();
    return diag.enabled && diag.configured && diag.reachable;
  }

  async function createLiveKitRoomToken(roomName: string, username: string): Promise<string | null> {
    const cfg = getEffectiveLiveKitConfig();
    if (!cfg.apiKey || !cfg.apiSecret) return null;
    try {
      const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
        identity: username,
        name: username,
        ttl: '6h',
      });
      at.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      });
      return await at.toJwt();
    } catch {
      return null;
    }
  }

  function cleanupTemporaryChannels(): void {
    const occupiedChannelIds = new Set<string>();
    for (const u of ctx.activeUsers.values()) {
      if (u.currentVoiceChannelId) occupiedChannelIds.add(u.currentVoiceChannelId);
    }
    const changed = pruneEmptyTempVoiceRooms(ctx.servers, occupiedChannelIds);
    if (changed) {
      ctx.saveServers(ctx.servers);
      ctx.emitServersUpdatedForAll();
    }
  }

  function performVoiceMove(
    targetUserId: string,
    targetChannelId: string,
    movedByUsername: string,
    isSelf: boolean
  ): void {
    const targetUser = ctx.activeUsers.get(targetUserId);
    const targetChannel = ctx.servers.flatMap((s) => s.channels).find((c) => c.id === targetChannelId);
    const parentServer = ctx.servers.find((s) => s.channels.some((c) => c.id === targetChannelId));
    const targetSock = ctx.io.sockets.sockets.get(targetUserId);
    if (!targetUser || !targetChannel || !targetSock) return;
    if (targetUser.currentVoiceChannelId === targetChannelId) return;

    const oldChannelId = targetUser.currentVoiceChannelId;
    if (oldChannelId) {
      targetSock.leave(oldChannelId);
      ctx.io.to(oldChannelId).emit('user_left_voice', { userId: targetUserId, channelId: oldChannelId });
      handleUserLeaveStage(ctx.servers, targetUser.username, oldChannelId, ctx.emitToServerMembers, ctx.saveServers);
      cleanupTemporaryChannels();
    }

    targetUser.currentVoiceChannelId = targetChannelId;
    ctx.userVoiceActivity.set(targetUserId, Date.now());
    targetSock.join(targetChannelId);

    const peersInRoom: User[] = [];
    for (const [sId, u] of ctx.activeUsers.entries()) {
      if (u.currentVoiceChannelId === targetChannelId && sId !== targetUserId) {
        peersInRoom.push(u);
      }
    }

    targetSock.emit('moved_to_voice_channel', {
      channelId: targetChannelId,
      channelName: targetChannel.name,
      movedBy: movedByUsername,
      isSelf,
    });

    targetSock.emit('voice_room_users', {
      channelId: targetChannelId,
      peers: peersInRoom,
    });

    targetSock.to(targetChannelId).emit('user_joined_voice', {
      user: targetUser,
      channelId: targetChannelId,
    });

    if (targetChannel.type === 'stage' && parentServer) {
      const st = ensureStageState(targetChannel);
      targetSock.emit('stage_state_updated', {
        serverId: parentServer.id,
        channelId: targetChannel.id,
        stageState: st,
      });
    }

    const voicePayload = {
      userId: targetUserId,
      channelId: targetChannelId,
      isMuted: targetUser.isMuted,
      isDeafened: targetUser.isDeafened,
    };
    ctx.emitToVoiceChannelAudience(targetChannelId, targetUser, 'voice_state_update', voicePayload);
    if (oldChannelId) {
      const oldSrv = findServerByChannelId(ctx.servers, oldChannelId);
      if (oldSrv && oldSrv.id !== parentServer?.id) {
        ctx.emitToServerMembers(oldSrv, 'voice_state_update', voicePayload);
      }
    }

    if (!isSelf) {
      ctx.addAuditLog(
        'KULLANICI_TASINDI',
        `${movedByUsername}, ${targetUser.username} kullanıcısını #${targetChannel.name} odasına taşıdı.`,
        'voice'
      );
    }
    ctx.updateUserConnectionLocation(targetUserId, parentServer?.name || 'Ana Topluluk', `Ses: ${targetChannel.name}`);
  }

  function clearPendingDirectCallTimer(targetUsernameLower: string): void {
    const existing = ctx.pendingDirectCallTimers.get(targetUsernameLower);
    if (existing) {
      clearTimeout(existing);
      ctx.pendingDirectCallTimers.delete(targetUsernameLower);
    }
  }

  function persistAndEmitDirectCallLog(
    userA: User | undefined,
    userB: User | undefined,
    status: DirectCallLogStatus,
    durationSeconds: number,
    reason?: string
  ): void {
    if (!userA || !userB) return;
    const dmChannelId = buildPersistentDmChannelId(userA.username, userB.username);
    const content = buildDirectCallLogContent(status, durationSeconds, reason);
    const logMsg: Message = {
      id: `call-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      serverId: 'direct-messages',
      channelId: dmChannelId,
      author: {
        id: 'system-call',
        username: 'Görüşme Kaydı',
        avatar: status === 'ended' ? '📞' : status === 'dnd' ? '🌙' : '📵',
      },
      content,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      reactions: {},
      isPinned: false,
    };

    if (!ctx.messages[dmChannelId]) {
      ctx.messages[dmChannelId] = [];
    }
    ctx.messages[dmChannelId].push(logMsg);
    ctx.saveChannelMessageUpsert(dmChannelId, ctx.messages[dmChannelId], logMsg);

    const recipientSockets = new Set<string>([userA.id, userB.id]);
    const nameA = userA.username.toLowerCase();
    const nameB = userB.username.toLowerCase();
    for (const [sId, u] of ctx.activeUsers.entries()) {
      const uname = u.username.toLowerCase();
      if (uname === nameA || uname === nameB) {
        recipientSockets.add(sId);
      }
    }
    for (const sId of recipientSockets) {
      ctx.io.to(sId).emit('new_message', logMsg);
    }

    if (status === 'missed' || status === 'timeout') {
      const missedRec = ctx.missedCallsStore.recordMissedCall({
        callerUsername: userA.username,
        callerAvatar: userA.avatar,
        targetUsername: userB.username,
        reason: status,
      });
      if (missedRec) {
        const targetSockets = new Set<string>([userB.id]);
        for (const [sId, u] of ctx.activeUsers.entries()) {
          if (u.username.toLowerCase() === nameB) {
            targetSockets.add(sId);
          }
        }
        for (const sId of targetSockets) {
          ctx.io.to(sId).emit('missed_call_recorded', {
            call: missedRec,
            unreadCount: ctx.missedCallsStore.countUnread(userB.username),
          });
        }
        const redisBus = ctx.getRedisBus();
        if (redisBus?.isConnected()) {
          void redisBus.publish('cluster:missed_call', {
            targetUsername: userB.username,
            call: missedRec,
            unreadCount: ctx.missedCallsStore.countUnread(userB.username),
          });
        }
      }
    }
  }

  return {
    resetLiveKitHealthyCache,
    getEffectiveLiveKitConfig,
    getEffectiveIceServers,
    getLiveKitDiagnostics,
    isLiveKitAvailable,
    createLiveKitRoomToken,
    cleanupTemporaryChannels,
    performVoiceMove,
    clearPendingDirectCallTimer,
    persistAndEmitDirectCallLog,
  };
}
