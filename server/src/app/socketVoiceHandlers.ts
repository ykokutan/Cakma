import crypto from 'crypto';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { ServerGovernanceHelpers } from '../features/serverGovernanceHandlers.js';
import { ensureStageState, handleUserLeaveStage } from '../features/stageAndMediaHandlers.js';
import { createTempVoiceRoomForUser, updateTempVoiceRoomByOwner } from '../features/tempVoiceManager.js';
import { handleVoiceChannelDeparture } from '../features/voicePresenceHandlers.js';
import type { VoiceStreamMetadataStore } from '../features/voiceStreamThumbnails.js';
import type {
  DedicatedServerInfo,
  GroupDmRoom,
  MemberLevelData,
  Message,
  RegisteredAccount,
  Server,
  ServerPermission,
  StoreSettings,
  User,
} from '../types.js';
import type { AntiRaidTracker } from '../utils/antiRaidShield.js';
import { findServerByChannelId, isUserMemberOfGroupDm } from '../utils/channelAccess.js';
import { resolveChannelPermissions } from '../utils/channelPermissions.js';
import type { RemoteAssistManager } from '../utils/remoteAssistState.js';
import { isServerOwner } from '../utils/serverIdentity.js';
import { shouldRoomUseSfu } from '../utils/sfuLogic.js';
import type { SocketEventRateLimiter } from '../utils/socketGuard.js';
import {
  joinVoiceSocketSchema,
  moveVoiceUserSocketSchema,
  respondVoicePullInviteSocketSchema,
  updateTempVoiceRoomSocketSchema,
  validateSocketPayload,
} from '../validation/index.js';

export interface VoicePullInvite {
  fromUserId: string;
  fromUsername: string;
  targetUserId: string;
  targetChannelId: string;
  channelName: string;
  expiresAt: number;
}

export interface DirectCallPendingEntry {
  callerSocketId: string;
  callerUserId: string;
  callerUsername: string;
  targetUserId?: string;
  targetUsername?: string;
}

export interface SocketCoreHandlersDeps {
  io: SocketIOServer;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  servers: Server[];
  messages: Record<string, Message[]>;
  groupDms: GroupDmRoom[];
  serverLevels: Record<string, Record<string, MemberLevelData>>;
  storeSettings: StoreSettings;
  dedicatedServersRegistry: Map<string, DedicatedServerInfo>;
  activeSessions: Map<string, { socketId: string; username: string; ip: string; userAgent: string; connectedAt: string }>;
  userVoiceActivity: Map<string, number>;
  activeDirectCallPairs: Map<string, string>;
  activeDirectCallStartTimes: Map<string, number>;
  pendingDirectCalls: Map<string, DirectCallPendingEntry>;
  pendingVoicePullInvites: Map<string, VoicePullInvite>;
  messageRateLimits: Map<string, number[]>;
  socketEventLimiter: SocketEventRateLimiter;
  antiRaidTracker: AntiRaidTracker;
  governanceHelpers: ServerGovernanceHelpers;
  voiceStreamMetadataStore: VoiceStreamMetadataStore;
  remoteAssistManager: RemoteAssistManager;
  sanitizeText: (input: string) => string;
  checkServerPermission: (user: User, server: Server, permission: ServerPermission) => boolean;
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  saveServers: (servers: Server[]) => void;
  emitUserUpdated: (user: User) => void;
  emitServerUpdatedToMembers: (srv: Server) => void;
  emitServersUpdatedForAll: () => void;
  emitToServerMembers: (srv: Server, event: string, payload: unknown) => void;
  emitToVoiceChannelAudience: (
    channelId: string | null | undefined,
    fallbackUser: User | undefined,
    event: string,
    payload: unknown
  ) => void;
  emitToRelevantUsers: (subjectUser: User, event: string, payload: unknown) => void;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  updateUserConnectionLocation: (socketId: string, serverName?: string, channelName?: string) => void;
  recordUserDisconnection: (socketId: string) => void;
  cleanupTemporaryChannels: () => void;
  performVoiceMove: (targetUserId: string, targetChannelId: string, movedByUsername: string, isSelf: boolean) => void;
  clearPendingDirectCallTimer: (targetUsernameLower: string) => void;
  persistAndEmitDirectCallLog: (
    userA: User | undefined,
    userB: User | undefined,
    status: 'ended' | 'missed' | 'declined' | 'timeout' | 'dnd',
    durationSeconds: number,
    reason?: string
  ) => void;
  getEffectiveLiveKitConfig: () => { enabled: boolean; threshold: number; url: string; apiKey: string; apiSecret: string };
  getLiveKitDiagnostics: () => Promise<{ enabled: boolean; configured: boolean; reachable: boolean; url: string; reason: string }>;
  createLiveKitRoomToken: (roomName: string, username: string) => Promise<string | null>;
  addUserToServer: (user: User, srv: Server, invitedBy?: string) => boolean;
  getInitialMessagesForServers: (userServers: Server[], username: string, userId?: string, role?: string) => {
    initialMessages: Record<string, Message[]>;
    hasMoreMessages: Record<string, boolean>;
  };
}

export function registerSocketVoiceHandlers(socket: Socket, deps: SocketCoreHandlersDeps): void {
  const { io, activeUsers, servers, groupDms } = deps;

  socket.on('join_voice', (rawPayload: unknown) => {
    const data = validateSocketPayload(joinVoiceSocketSchema, rawPayload);
    if (!data) return;
    const { channelId, password } = data;
    const user = activeUsers.get(socket.id);
    if (!user) return;

    if (channelId.startsWith('voice-gdm-') && !isUserMemberOfGroupDm(user, channelId, groupDms)) {
      return socket.emit('server_action_error', {
        message: 'Bu grup ses odasına erişim yetkiniz yok.',
      });
    }

    let targetChannelId = channelId;
    const targetChannel = servers.flatMap((s) => s.channels).find((c) => c.id === channelId);
    const parentServer = servers.find((s) => s.channels.some((c) => c.id === channelId));
    if (targetChannel && parentServer) {
      const chPerms = resolveChannelPermissions(user, parentServer, targetChannel);
      if (!chPerms.view_channel || !chPerms.connect_voice) {
        return socket.emit('server_action_error', {
          message: 'Bu ses kanalına katılma yetkiniz yok.',
        });
      }
    }
    const voiceTimeoutUntil = parentServer?.timeouts?.[user.username.toLowerCase()];
    if (voiceTimeoutUntil && voiceTimeoutUntil > Date.now()) {
      const minsLeft = Math.ceil((voiceTimeoutUntil - Date.now()) / 60000);
      return socket.emit('server_action_error', {
        message: `Bu sunucuda geçici olarak susturuldunuz (~${minsLeft} dk). Ses kanallarına katılamazsınız.`,
      });
    }

    if (targetChannel && targetChannel.password && user.role !== 'admin') {
      const server = servers.find((s) => s.id === targetChannel.serverId);
      const isOwner = isServerOwner(user, server);
      if (!isOwner && password !== targetChannel.password) {
        return socket.emit('voice_password_error', {
          channelId,
          channelName: targetChannel.name,
          message: 'Bu oda şifrelidir. Hatalı şifre girdiniz.',
        });
      }
    }

    if (targetChannel && targetChannel.userLimit && targetChannel.userLimit > 0 && user.role !== 'admin') {
      const server = servers.find((s) => s.id === targetChannel.serverId);
      const isOwner = isServerOwner(user, server);
      const currentOccupancy = Array.from(activeUsers.values()).filter(
        (u) => u.currentVoiceChannelId === targetChannel.id && u.id !== socket.id
      ).length;
      if (!isOwner && currentOccupancy >= targetChannel.userLimit) {
        return socket.emit('server_action_error', {
          message: `Bu ses odası dolu (Maksimum ${targetChannel.userLimit} kişi).`,
        });
      }
    }

    if (targetChannel && (targetChannel.isTempCreatorChannel || targetChannel.name.includes('➕ Oda Kur'))) {
      const server = servers.find((s) => s.id === targetChannel.serverId);
      if (server) {
        const tempChannel = createTempVoiceRoomForUser(server, targetChannel, {
          id: user.id,
          username: user.username,
        });
        deps.saveServers(servers);
        deps.emitServersUpdatedForAll();
        targetChannelId = tempChannel.id;
      }
    }

    if (user.currentVoiceChannelId && user.currentVoiceChannelId !== targetChannelId) {
      const oldVoiceChannelId = user.currentVoiceChannelId;
      socket.leave(oldVoiceChannelId);
      io.to(oldVoiceChannelId).emit('user_left_voice', { userId: socket.id, channelId: oldVoiceChannelId });
      handleUserLeaveStage(servers, user.username, oldVoiceChannelId, deps.emitToServerMembers, deps.saveServers);
      deps.cleanupTemporaryChannels();
      const oldSrv = findServerByChannelId(servers, oldVoiceChannelId);
      const newSrv = findServerByChannelId(servers, targetChannelId);
      if (oldSrv && oldSrv.id !== newSrv?.id) {
        deps.emitToServerMembers(oldSrv, 'voice_state_update', {
          userId: socket.id,
          channelId: targetChannelId,
          isMuted: user.isMuted,
          isDeafened: user.isDeafened,
        });
      }
    }

    user.currentVoiceChannelId = targetChannelId;
    deps.userVoiceActivity.set(socket.id, Date.now());
    socket.join(targetChannelId);

    const peersInRoom: User[] = [];
    for (const [sId, u] of activeUsers.entries()) {
      if (u.currentVoiceChannelId === targetChannelId && sId !== socket.id) {
        peersInRoom.push(u);
      }
    }

    socket.emit('voice_room_users', {
      channelId: targetChannelId,
      peers: peersInRoom,
    });

    socket.to(targetChannelId).emit('user_joined_voice', {
      user,
      channelId: targetChannelId,
    });

    if (targetChannel?.type === 'stage' && parentServer) {
      const st = ensureStageState(targetChannel);
      const isStageMod =
        isServerOwner(user, parentServer) ||
        deps.checkServerPermission(user, parentServer, 'mute_members') ||
        deps.checkServerPermission(user, parentServer, 'manage_channels');
      if (isStageMod && !st.speakerUsernames.some((u) => u.toLowerCase() === user.username.toLowerCase())) {
        st.speakerUsernames.push(user.username);
        deps.saveServers(servers);
        deps.emitToServerMembers(parentServer, 'stage_state_updated', {
          serverId: parentServer.id,
          channelId: targetChannel.id,
          stageState: st,
        });
      } else {
        socket.emit('stage_state_updated', {
          serverId: parentServer.id,
          channelId: targetChannel.id,
          stageState: st,
        });
      }
    }

    const lkCfg = deps.getEffectiveLiveKitConfig();
    const roomServer = servers.find((s) => s.channels.some((c) => c.id === targetChannelId));
    const srvSfuMode = roomServer?.sfuMode || 'auto';
    const shouldUseSfu = shouldRoomUseSfu({
      sfuEnabled: lkCfg.enabled,
      serverMode: srvSfuMode,
      participantCount: peersInRoom.length + 1,
      threshold: lkCfg.threshold,
    });

    if (shouldUseSfu) {
      deps
        .getLiveKitDiagnostics()
        .then(async (diag) => {
          if (!diag.enabled || !diag.configured || !diag.reachable) {
            if (srvSfuMode === 'sfu') {
              socket.emit('voice_sfu_unavailable', { reason: diag.reason, url: diag.url });
            }
            return;
          }
          const token = await deps.createLiveKitRoomToken(targetChannelId, user.username);
          if (token) {
            socket.emit('voice_sfu_token', { token, roomName: targetChannelId, path: '/livekit' });
          }
          if (srvSfuMode === 'sfu' || peersInRoom.length + 1 === lkCfg.threshold) {
            for (const p of peersInRoom) {
              const pToken = await deps.createLiveKitRoomToken(targetChannelId, p.username);
              if (pToken) {
                io.to(p.id).emit('voice_sfu_token', { token: pToken, roomName: targetChannelId, path: '/livekit' });
              }
            }
          }
        })
        .catch(() => {});
    }

    deps.emitToVoiceChannelAudience(targetChannelId, user, 'voice_state_update', {
      userId: socket.id,
      channelId: targetChannelId,
      isMuted: user.isMuted,
      isDeafened: user.isDeafened,
    });

    deps.addAuditLog('SESE_KATILDI', `${user.username} ses kanalina baglandi (${targetChannelId})`, 'voice');

    let channelName = targetChannelId;
    let sName = 'Ana Topluluk';
    for (const s of servers) {
      const ch = s.channels.find((c) => c.id === targetChannelId);
      if (ch) {
        channelName = ch.name;
        sName = s.name;
        break;
      }
    }
    deps.updateUserConnectionLocation(socket.id, sName, `Ses: ${channelName}`);
  });

  socket.on('move_voice_user', (rawPayload: unknown) => {
    const data = validateSocketPayload(moveVoiceUserSocketSchema, rawPayload);
    if (!data) return;
    const { targetUserId, targetChannelId } = data;
    const requester = activeUsers.get(socket.id);
    const targetUser = activeUsers.get(targetUserId);
    if (!requester || !targetUser) return;

    const targetChannel = servers.flatMap((s) => s.channels).find((c) => c.id === targetChannelId);
    const parentServer = servers.find((s) => s.channels.some((c) => c.id === targetChannelId));
    if (!targetChannel || (targetChannel.type !== 'voice' && targetChannel.type !== 'stage')) return;
    if (parentServer && !resolveChannelPermissions(targetUser, parentServer, targetChannel).connect_voice) return;
    if (targetChannel.isTempCreatorChannel || targetChannel.name.includes('➕ Oda Kur')) return;

    const isSelf = targetUserId === socket.id;
    const isAdmin = requester.role === 'admin';
    const isOwner = isServerOwner(requester, parentServer);

    if (!isSelf && !isAdmin && !isOwner) {
      return socket.emit('server_action_error', { message: 'Kullanıcıları başka odaya taşıma yetkiniz yok.' });
    }

    if (targetUser.currentVoiceChannelId === targetChannelId) return;

    const targetSock = io.sockets.sockets.get(targetUserId);
    if (!targetSock) return;

    if (isSelf || Boolean(targetUser.currentVoiceChannelId)) {
      deps.performVoiceMove(targetUserId, targetChannelId, requester.username, isSelf);
      return;
    }

    const requestId = crypto.randomUUID();
    deps.pendingVoicePullInvites.set(requestId, {
      fromUserId: requester.id,
      fromUsername: requester.username,
      targetUserId,
      targetChannelId,
      channelName: targetChannel.name,
      expiresAt: Date.now() + 2 * 60 * 1000,
    });

    targetSock.emit('voice_pull_invite', {
      requestId,
      fromUserId: requester.id,
      fromUsername: requester.username,
      fromAvatar: requester.avatar,
      targetChannelId,
      channelName: targetChannel.name,
      serverName: parentServer?.name || 'Ana Topluluk',
    });

    socket.emit('voice_pull_status', {
      status: 'sent',
      targetUsername: targetUser.username,
      message: `${targetUser.username} ses odasında olmadığı için odaya katılım izni istendi.`,
    });
  });

  socket.on('respond_voice_pull_invite', (rawPayload: unknown) => {
    const data = validateSocketPayload(respondVoicePullInviteSocketSchema, rawPayload);
    if (!data) return;
    const inv = deps.pendingVoicePullInvites.get(data.requestId);
    if (!inv || inv.targetUserId !== socket.id) return;
    deps.pendingVoicePullInvites.delete(data.requestId);
    if (Date.now() > inv.expiresAt) return;

    const targetUser = activeUsers.get(socket.id);
    const fromSock = io.sockets.sockets.get(inv.fromUserId);

    if (!data.accepted) {
      if (fromSock) {
        fromSock.emit('voice_pull_status', {
          status: 'rejected',
          targetUsername: targetUser?.username || 'Kullanıcı',
          message: `${targetUser?.username || 'Kullanıcı'} #${inv.channelName} odasına çekilme isteğinizi reddetti.`,
        });
      }
      deps.addAuditLog(
        'ODA_CEKME_REDDEDILDI',
        `${targetUser?.username || socket.id}, ${inv.fromUsername} tarafından #${inv.channelName} odasına çekilme isteğini reddetti.`,
        'voice'
      );
      return;
    }

    deps.performVoiceMove(socket.id, inv.targetChannelId, inv.fromUsername, false);
    if (fromSock) {
      fromSock.emit('voice_pull_status', {
        status: 'accepted',
        targetUsername: targetUser?.username || 'Kullanıcı',
        message: `${targetUser?.username || 'Kullanıcı'} #${inv.channelName} odasına katılım isteğini kabul etti.`,
      });
    }
  });

  socket.on('leave_voice', () => {
    const user = activeUsers.get(socket.id);
    if (!user || !user.currentVoiceChannelId) return;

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
      leaveSocketRoom: true,
      emitVoiceStateUpdate: (oldChannelId, departedUser) => {
        deps.emitToVoiceChannelAudience(oldChannelId, departedUser, 'voice_state_update', {
          userId: socket.id,
          channelId: null,
          isMuted: departedUser.isMuted,
          isDeafened: departedUser.isDeafened,
        });
      },
      onAuditAndLocation: (_oldChannelId, departedUser) => {
        deps.addAuditLog('SESTEN_AYRILDI', `${departedUser.username} ses kanalindan ayrildi`, 'voice');
        deps.updateUserConnectionLocation(socket.id, undefined, '#genel-sohbet');
      },
    });
  });

  socket.on('update_temp_voice_room', (rawPayload: unknown) => {
    const data = validateSocketPayload(updateTempVoiceRoomSocketSchema, rawPayload);
    if (!data) return;
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const srv = servers.find((s) => s.id === data.serverId);
    if (!srv) return;
    const outcome = updateTempVoiceRoomByOwner(
      srv,
      data.channelId,
      { id: user.id, username: user.username },
      user.role === 'admin' || isServerOwner(user, srv),
      {
        name: data.name,
        userLimit: data.userLimit,
        password: data.password,
      }
    );
    if (!outcome.ok) {
      return socket.emit('server_action_error', { message: outcome.error });
    }
    deps.saveServers(servers);
    deps.emitServerUpdatedToMembers(srv);
  });
}
