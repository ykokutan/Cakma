import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { User } from '../types.js';

export interface DjQueueItem {
  id: string;
  mode: 'youtube' | 'radio';
  stationId?: string;
  youtubeId?: string;
  title: string;
  addedBy: string;
  upvotes: string[];
  createdAt: number;
}

export interface DjQueueRoomState {
  channelId: string;
  current: DjQueueItem | null;
  queue: DjQueueItem[];
  skipVotes: string[];
}

export const DJ_QUEUE_MAX_ITEMS = 30;

const RADIO_STATION_TITLES: Record<string, string> = {
  lofi: 'Lofi Chill & Downtempo',
  synthwave: 'Synthwave & Cyberpunk',
  ambient: 'Groove Salad Ambient',
  vaporwave: 'Vaporwave 90s Beats',
  metal: 'Heavy Metal & Gaming',
};

export function extractSafeYouTubeId(input: string): string | null {
  const clean = String(input || '').trim();
  if (!clean) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
  const match = clean.match(
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i
  );
  return match ? match[1] : null;
}

export function sanitizeDjTrackPayload(payload: {
  mode?: string;
  youtubeInput?: string;
  stationId?: string;
  title?: string;
}): { mode: 'youtube' | 'radio'; stationId?: string; youtubeId?: string; title: string } | null {
  const cleanTitle = String(payload.title || '').trim().slice(0, 90);
  if (payload.mode === 'radio') {
    const sid = String(payload.stationId || '').trim().toLowerCase();
    if (!RADIO_STATION_TITLES[sid]) return null;
    return {
      mode: 'radio',
      stationId: sid,
      title: cleanTitle || RADIO_STATION_TITLES[sid],
    };
  }
  const ytId = extractSafeYouTubeId(String(payload.youtubeInput || ''));
  if (!ytId) return null;
  return {
    mode: 'youtube',
    youtubeId: ytId,
    title: cleanTitle || `YouTube (${ytId})`,
  };
}

export function sortDjQueue(items: DjQueueItem[]): DjQueueItem[] {
  return [...items].sort((a, b) => {
    const diff = b.upvotes.length - a.upvotes.length;
    if (diff !== 0) return diff;
    return a.createdAt - b.createdAt;
  });
}

export function getOrCreateDjQueueRoom(
  rooms: Map<string, DjQueueRoomState>,
  channelId: string
): DjQueueRoomState {
  let room = rooms.get(channelId);
  if (!room) {
    room = { channelId, current: null, queue: [], skipVotes: [] };
    rooms.set(channelId, room);
  }
  return room;
}

export function enqueueDjTrack(
  room: DjQueueRoomState,
  track: { mode: 'youtube' | 'radio'; stationId?: string; youtubeId?: string; title: string },
  addedBy: string,
  now = Date.now()
): { state: DjQueueRoomState; startedImmediate: boolean; error?: string } {
  if (room.queue.length >= DJ_QUEUE_MAX_ITEMS) {
    return { state: room, startedImmediate: false, error: 'DJ kuyruğu dolu (en fazla 30 parça).' };
  }
  const item: DjQueueItem = {
    id: `dj-${now}-${Math.random().toString(36).slice(2, 7)}`,
    mode: track.mode,
    stationId: track.stationId,
    youtubeId: track.youtubeId,
    title: track.title,
    addedBy,
    upvotes: [addedBy],
    createdAt: now,
  };
  if (!room.current) {
    return {
      state: {
        channelId: room.channelId,
        current: item,
        queue: [...room.queue],
        skipVotes: [],
      },
      startedImmediate: true,
    };
  }
  return {
    state: {
      channelId: room.channelId,
      current: room.current,
      queue: sortDjQueue([...room.queue, item]),
      skipVotes: [...room.skipVotes],
    },
    startedImmediate: false,
  };
}

export function toggleDjTrackUpvote(
  room: DjQueueRoomState,
  itemId: string,
  username: string
): DjQueueRoomState {
  const nextQueue = room.queue.map((item) => {
    if (item.id !== itemId) return item;
    const exists = item.upvotes.includes(username);
    const upvotes = exists
      ? item.upvotes.filter((u) => u !== username)
      : [...item.upvotes, username];
    return { ...item, upvotes };
  });
  return {
    ...room,
    queue: sortDjQueue(nextQueue),
  };
}

export function toggleDjSkipVote(
  room: DjQueueRoomState,
  username: string,
  roomMemberCount: number,
  force = false
): { state: DjQueueRoomState; advanced: boolean } {
  if (!room.current) {
    return { state: room, advanced: false };
  }
  const nextSkipVotes = room.skipVotes.includes(username)
    ? room.skipVotes.filter((u) => u !== username)
    : [...room.skipVotes, username];

  const threshold = Math.max(1, Math.ceil(Math.max(1, roomMemberCount) / 2));
  if (force || nextSkipVotes.length >= threshold) {
    const [nextTrack, ...rest] = sortDjQueue(room.queue);
    return {
      state: {
        channelId: room.channelId,
        current: nextTrack || null,
        queue: rest,
        skipVotes: [],
      },
      advanced: true,
    };
  }
  return {
    state: {
      ...room,
      skipVotes: nextSkipVotes,
    },
    advanced: false,
  };
}

const sharedDjQueueRooms = new Map<string, DjQueueRoomState>();

export interface DjQueueDeps {
  io: Pick<SocketIOServer, 'to'>;
  activeUsers: Map<string, User>;
  djQueueRooms?: Map<string, DjQueueRoomState>;
}

export function registerDjQueueSocketHandlers(
  socket: Pick<Socket, 'id' | 'on' | 'emit'>,
  deps: DjQueueDeps
): void {
  const { io, activeUsers } = deps;
  const rooms = deps.djQueueRooms || sharedDjQueueRooms;

  socket.on('dj_queue_get', ({ channelId }: { channelId?: string } = {}) => {
    const cleanChannelId = String(channelId || '').trim();
    if (!cleanChannelId) return;
    socket.emit('dj_queue_state', getOrCreateDjQueueRoom(rooms, cleanChannelId));
  });

  socket.on(
    'dj_queue_add',
    (payload: { channelId?: string; mode?: string; youtubeInput?: string; stationId?: string; title?: string } = {}) => {
      const user = activeUsers.get(socket.id);
      const cleanChannelId = String(payload.channelId || '').trim();
      if (!user || !cleanChannelId || user.currentVoiceChannelId !== cleanChannelId) return;
      const sanitized = sanitizeDjTrackPayload(payload);
      if (!sanitized) return;
      const current = getOrCreateDjQueueRoom(rooms, cleanChannelId);
      const res = enqueueDjTrack(current, sanitized, user.username);
      if (res.error) {
        socket.emit('dj_queue_error', { error: res.error });
        return;
      }
      rooms.set(cleanChannelId, res.state);
      io.to(cleanChannelId).emit('dj_queue_state', res.state);
    }
  );

  socket.on('dj_queue_upvote', ({ channelId, itemId }: { channelId?: string; itemId?: string } = {}) => {
    const user = activeUsers.get(socket.id);
    const cleanChannelId = String(channelId || '').trim();
    const cleanItemId = String(itemId || '').trim();
    if (!user || !cleanChannelId || !cleanItemId || user.currentVoiceChannelId !== cleanChannelId) return;
    const room = getOrCreateDjQueueRoom(rooms, cleanChannelId);
    const next = toggleDjTrackUpvote(room, cleanItemId, user.username);
    rooms.set(cleanChannelId, next);
    io.to(cleanChannelId).emit('dj_queue_state', next);
  });

  socket.on('dj_queue_vote_skip', ({ channelId, force }: { channelId?: string; force?: boolean } = {}) => {
    const user = activeUsers.get(socket.id);
    const cleanChannelId = String(channelId || '').trim();
    if (!user || !cleanChannelId || user.currentVoiceChannelId !== cleanChannelId) return;
    const room = getOrCreateDjQueueRoom(rooms, cleanChannelId);
    const memberCount = Array.from(activeUsers.values()).filter(
      (u) => u.currentVoiceChannelId === cleanChannelId
    ).length;
    const canForce = Boolean(
      force && (user.role === 'admin' || room.current?.addedBy === user.username)
    );
    const outcome = toggleDjSkipVote(room, user.username, memberCount, canForce);
    rooms.set(cleanChannelId, outcome.state);
    io.to(cleanChannelId).emit('dj_queue_state', outcome.state);
  });

  socket.on('dj_queue_remove', ({ channelId, itemId }: { channelId?: string; itemId?: string } = {}) => {
    const user = activeUsers.get(socket.id);
    const cleanChannelId = String(channelId || '').trim();
    const cleanItemId = String(itemId || '').trim();
    if (!user || !cleanChannelId || !cleanItemId || user.currentVoiceChannelId !== cleanChannelId) return;
    const room = getOrCreateDjQueueRoom(rooms, cleanChannelId);
    const target = room.queue.find((i) => i.id === cleanItemId);
    if (!target) return;
    if (target.addedBy !== user.username && user.role !== 'admin') return;
    const next: DjQueueRoomState = {
      ...room,
      queue: room.queue.filter((i) => i.id !== cleanItemId),
    };
    rooms.set(cleanChannelId, next);
    io.to(cleanChannelId).emit('dj_queue_state', next);
  });
}
