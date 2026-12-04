import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { User } from '../types.js';

export type CollabPadLanguage = 'markdown' | 'typescript' | 'javascript' | 'python' | 'json' | 'sql';

export interface CollabPadState {
  channelId: string;
  content: string;
  language: CollabPadLanguage;
  revision: number;
  updatedBy: string;
  updatedAt: string;
}

export const COLLAB_PAD_MAX_BYTES = 32 * 1024;

const ALLOWED_LANGUAGES = new Set<CollabPadLanguage>([
  'markdown',
  'typescript',
  'javascript',
  'python',
  'json',
  'sql',
]);

export function sanitizeCollabPadLanguage(raw?: string): CollabPadLanguage {
  const clean = String(raw || '').trim().toLowerCase() as CollabPadLanguage;
  return ALLOWED_LANGUAGES.has(clean) ? clean : 'markdown';
}

export function clampCollabPadContent(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : '';
  if (Buffer.byteLength(text, 'utf-8') <= COLLAB_PAD_MAX_BYTES) return text;
  // Trim safely within 32 KB limit
  let sliceLen = Math.min(text.length, COLLAB_PAD_MAX_BYTES);
  let candidate = text.slice(0, sliceLen);
  while (Buffer.byteLength(candidate, 'utf-8') > COLLAB_PAD_MAX_BYTES && sliceLen > 0) {
    sliceLen = Math.floor(sliceLen * 0.9);
    candidate = text.slice(0, sliceLen);
  }
  return candidate;
}

export function applyCollabPadUpdate(
  current: CollabPadState,
  patch: { content?: unknown; language?: string },
  username: string,
  nowIso = new Date().toISOString()
): CollabPadState {
  const nextContent =
    patch.content !== undefined ? clampCollabPadContent(patch.content) : current.content;
  const nextLanguage =
    patch.language !== undefined ? sanitizeCollabPadLanguage(patch.language) : current.language;
  return {
    channelId: current.channelId,
    content: nextContent,
    language: nextLanguage,
    revision: current.revision + 1,
    updatedBy: username,
    updatedAt: nowIso,
  };
}

export function getOrCreateCollabPad(
  store: Map<string, CollabPadState>,
  channelId: string
): CollabPadState {
  let pad = store.get(channelId);
  if (!pad) {
    pad = {
      channelId,
      content: '',
      language: 'markdown',
      revision: 0,
      updatedBy: '',
      updatedAt: '',
    };
    store.set(channelId, pad);
  }
  return pad;
}

const sharedCollabPads = new Map<string, CollabPadState>();

export interface CollabPadDeps {
  io: Pick<SocketIOServer, 'to'>;
  activeUsers: Map<string, User>;
  pads?: Map<string, CollabPadState>;
  canUserAccessChannel?: (user: Pick<User, 'id' | 'accountId' | 'username' | 'role'>, channelId: string) => boolean;
  emitToChannelAudience?: (channelId: string, serverId: string | undefined, event: string, payload: unknown) => void;
}

export function registerCollabPadSocketHandlers(
  socket: Pick<Socket, 'id' | 'on' | 'emit'>,
  deps: CollabPadDeps
): void {
  const { io, activeUsers, canUserAccessChannel, emitToChannelAudience } = deps;
  const pads = deps.pads || sharedCollabPads;
  const broadcastPad = (channelId: string, state: CollabPadState) => {
    if (emitToChannelAudience) {
      emitToChannelAudience(channelId, undefined, 'collab_pad_state', state);
    } else {
      io.to(channelId).emit('collab_pad_state', state);
    }
  };

  const canAccess = (user: User | undefined, channelId: string): boolean => {
    if (!user || !channelId) return false;
    if (canUserAccessChannel) return canUserAccessChannel(user, channelId);
    return true;
  };

  socket.on('collab_pad_get', ({ channelId }: { channelId?: string } = {}) => {
    const user = activeUsers.get(socket.id);
    const cleanId = String(channelId || '').trim();
    if (!canAccess(user, cleanId)) return;
    socket.emit('collab_pad_state', getOrCreateCollabPad(pads, cleanId));
  });

  socket.on(
    'collab_pad_update',
    (payload: { channelId?: string; content?: unknown; language?: string } = {}) => {
      const user = activeUsers.get(socket.id);
      const cleanId = String(payload.channelId || '').trim();
      if (!user || !canAccess(user, cleanId)) return;
      const current = getOrCreateCollabPad(pads, cleanId);
      const next = applyCollabPadUpdate(current, payload, user.username);
      pads.set(cleanId, next);
      broadcastPad(cleanId, next);
    }
  );

  socket.on('collab_pad_clear', ({ channelId }: { channelId?: string } = {}) => {
    const user = activeUsers.get(socket.id);
    const cleanId = String(channelId || '').trim();
    if (!user || !canAccess(user, cleanId)) return;
    const current = getOrCreateCollabPad(pads, cleanId);
    const next = applyCollabPadUpdate(current, { content: '' }, user.username);
    pads.set(cleanId, next);
    broadcastPad(cleanId, next);
  });
}
