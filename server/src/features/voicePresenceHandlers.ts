import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { Server, User } from '../types.js';
import type { VoiceStreamMetadataStore } from './voiceStreamThumbnails.js';

export interface VoiceDepartureParams {
  socket: Pick<Socket, 'id' | 'leave' | 'to'>;
  io: Pick<SocketIOServer, 'to'>;
  user: User;
  servers: Server[];
  voiceStreamMetadataStore: VoiceStreamMetadataStore;
  handleUserLeaveStage: (
    servers: Server[],
    username: string,
    channelId: string,
    emitToServerMembers: (srv: Server, event: string, payload: unknown) => void,
    saveServers: (servers: Server[]) => void
  ) => void;
  emitToServerMembers: (srv: Server, event: string, payload: unknown) => void;
  saveServers: (servers: Server[]) => void;
  cleanupTemporaryChannels: () => void;
  leaveSocketRoom?: boolean;
  emitVoiceStateUpdate?: (channelId: string, user: User) => void;
  onAuditAndLocation?: (oldChannelId: string, user: User) => void;
  deferTempCleanup?: boolean;
}

/**
 * Shared departure cleanup for explicit voice channel leave and abrupt socket disconnects.
 */
export function handleVoiceChannelDeparture(params: VoiceDepartureParams): string | null {
  const {
    socket,
    io,
    user,
    servers,
    voiceStreamMetadataStore,
    handleUserLeaveStage,
    emitToServerMembers,
    saveServers,
    cleanupTemporaryChannels,
    leaveSocketRoom = true,
    emitVoiceStateUpdate,
    onAuditAndLocation,
    deferTempCleanup = false,
  } = params;

  if (!user.currentVoiceChannelId) return null;
  const oldChannelId = user.currentVoiceChannelId;

  if (leaveSocketRoom) {
    socket.leave(oldChannelId);
    user.currentVoiceChannelId = undefined;
    user.isSpeaking = false;
    user.isScreenSharing = false;
  }

  voiceStreamMetadataStore.clearUser(socket.id, io);
  voiceStreamMetadataStore.clearByUsernameInChannel(oldChannelId, user.username, io);

  socket.to(oldChannelId).emit('user_left_voice', {
    userId: socket.id,
    channelId: oldChannelId,
  });

  if (emitVoiceStateUpdate) {
    emitVoiceStateUpdate(oldChannelId, user);
  }
  if (onAuditAndLocation) {
    onAuditAndLocation(oldChannelId, user);
  }

  handleUserLeaveStage(servers, user.username, oldChannelId, emitToServerMembers, saveServers);
  if (!deferTempCleanup) {
    cleanupTemporaryChannels();
  }

  return oldChannelId;
}
