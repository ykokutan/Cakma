import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { GroupDmRoom, Message, Server, User } from '../types.js';
import { canUserAccessChannel } from '../utils/channelAccess.js';
import type { SocketEventRateLimiter } from '../utils/socketGuard.js';

export interface StreamThumbnailEntry {
  userId: string;
  username: string;
  channelId: string;
  serverId?: string;
  dataUrl: string;
  updatedAt: number;
}

export interface MeetingNotesBannerState {
  channelId: string;
  active: boolean;
  startedBy: string;
  startedAt: string;
}

export const STREAM_THUMBNAIL_TTL_MS = 25_000;
export const STREAM_THUMBNAIL_MAX_LEN = 48_000;

export function pruneAndListChannelThumbnails(
  store: Map<string, StreamThumbnailEntry>,
  channelId: string,
  nowMs = Date.now()
): Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }> {
  const results: Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }> = [];
  for (const [key, entry] of store.entries()) {
    if (nowMs - entry.updatedAt > STREAM_THUMBNAIL_TTL_MS) {
      store.delete(key);
      continue;
    }
    if (entry.channelId === channelId) {
      results.push({
        userId: entry.userId,
        username: entry.username,
        dataUrl: entry.dataUrl,
        updatedAt: entry.updatedAt,
      });
    }
  }
  return results;
}

export class VoiceStreamMetadataStore {
  readonly thumbnails = new Map<string, StreamThumbnailEntry>();
  readonly activeMeetingRecorders = new Map<string, MeetingNotesBannerState>();

  clearUser(socketId: string, io?: Pick<SocketIOServer, 'to'>): void {
    this.thumbnails.delete(socketId);
    for (const [chId, state] of this.activeMeetingRecorders.entries()) {
      if (state.startedBy === socketId) {
        this.activeMeetingRecorders.delete(chId);
        io?.to(chId).emit('voice_meeting_notes_banner', {
          channelId: chId,
          active: false,
          startedBy: state.startedBy,
          startedAt: new Date().toISOString(),
        });
      }
    }
  }

  clearByUsernameInChannel(channelId: string, username: string, io?: Pick<SocketIOServer, 'to'>): void {
    const state = this.activeMeetingRecorders.get(channelId);
    if (state && state.startedBy.toLowerCase() === username.toLowerCase()) {
      this.activeMeetingRecorders.delete(channelId);
      io?.to(channelId).emit('voice_meeting_notes_banner', {
        channelId,
        active: false,
        startedBy: state.startedBy,
        startedAt: new Date().toISOString(),
      });
    }
  }
}

export function registerVoiceMediaMetadataHandlers(
  socket: Socket,
  deps: {
    io: Pick<SocketIOServer, 'to'>;
    activeUsers: Map<string, User>;
    servers: Server[];
    messages: Record<string, Message[]>;
    groupDms?: GroupDmRoom[];
    socketEventLimiter: SocketEventRateLimiter;
    store: VoiceStreamMetadataStore;
  }
): void {
  const { io, activeUsers, servers, messages, groupDms, socketEventLimiter, store } = deps;

  socket.on('publish_stream_thumbnail', (rawPayload: unknown) => {
    const sender = activeUsers.get(socket.id);
    if (!sender || !sender.currentVoiceChannelId) return;
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) return;
    if (!socketEventLimiter.allow(socket.id, 'publish_stream_thumbnail', 4, 12_000)) return;

    const { channelId, dataUrl } = rawPayload as { channelId?: unknown; dataUrl?: unknown };
    if (typeof channelId !== 'string' || channelId !== sender.currentVoiceChannelId) return;
    if (
      typeof dataUrl !== 'string' ||
      !dataUrl.startsWith('data:image/jpeg;base64,') ||
      dataUrl.length > STREAM_THUMBNAIL_MAX_LEN
    ) {
      return;
    }
    if (!sender.isScreenSharing) return;

    store.thumbnails.set(socket.id, {
      userId: sender.id,
      username: sender.username,
      channelId,
      dataUrl,
      updatedAt: Date.now(),
    });
  });

  socket.on('clear_stream_thumbnail', () => {
    store.thumbnails.delete(socket.id);
  });

  socket.on(
    'get_channel_stream_thumbnails',
    (
      rawPayload: unknown,
      ack?: (res: { channelId: string; items: Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }> }) => void
    ) => {
      const requester = activeUsers.get(socket.id);
      if (!requester || !rawPayload || typeof rawPayload !== 'object') {
        ack?.({ channelId: '', items: [] });
        return;
      }
      if (!socketEventLimiter.allow(socket.id, 'get_channel_stream_thumbnails', 30, 10_000)) {
        ack?.({ channelId: '', items: [] });
        return;
      }
      const { channelId } = rawPayload as { channelId?: unknown };
      if (typeof channelId !== 'string' || !channelId.trim()) {
        ack?.({ channelId: '', items: [] });
        return;
      }
      if (!canUserAccessChannel(requester, channelId, servers, undefined, messages[channelId], groupDms)) {
        ack?.({ channelId, items: [] });
        return;
      }
      const items = pruneAndListChannelThumbnails(store.thumbnails, channelId);
      const response = { channelId, items };
      ack?.(response);
      socket.emit('channel_stream_thumbnails', response);
    }
  );

  socket.on('voice_meeting_notes_state', (rawPayload: unknown) => {
    const actor = activeUsers.get(socket.id);
    if (!actor || !actor.currentVoiceChannelId) return;
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) return;
    if (!socketEventLimiter.allow(socket.id, 'voice_meeting_notes_state', 10, 20_000)) return;

    const { channelId, active } = rawPayload as { channelId?: unknown; active?: unknown };
    if (typeof channelId !== 'string' || channelId !== actor.currentVoiceChannelId) return;

    const nextActive = Boolean(active);
    const payload: MeetingNotesBannerState = {
      channelId,
      active: nextActive,
      startedBy: actor.username,
      startedAt: new Date().toISOString(),
    };
    if (nextActive) {
      store.activeMeetingRecorders.set(channelId, payload);
    } else {
      store.activeMeetingRecorders.delete(channelId);
    }
    io.to(channelId).emit('voice_meeting_notes_banner', payload);
  });
}
