import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { User } from '../types.js';

export interface RedisBusLike {
  isConnected(): boolean;
  publish(channel: string, payload: unknown): unknown;
}

export interface VoiceRoomSocketDeps {
  io: SocketIOServer;
  activeUsers: Map<string, User>;
  activeDirectCallPairs: Map<string, string>;
  soundboardCooldowns: Map<string, number>;
  userVoiceActivity: Map<string, number>;
  voiceThumbnails: Map<string, unknown>;
  redisBus: RedisBusLike | null;
  emitUserUpdated: (user: User) => void;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
}

export function registerVoiceRoomSocketHandlers(
  socket: Socket,
  deps: VoiceRoomSocketDeps
): void {
  const {
    io,
    activeUsers,
    activeDirectCallPairs,
    soundboardCooldowns,
    userVoiceActivity,
    voiceThumbnails,
    redisBus,
    emitUserUpdated,
    addAuditLog,
  } = deps;

  socket.on('toggle_raise_hand', () => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    user.isHandRaised = !user.isHandRaised;
    emitUserUpdated(user);
  });

  socket.on('voice_activity', () => {
    if (activeUsers.has(socket.id)) {
      userVoiceActivity.set(socket.id, Date.now());
    }
  });

  socket.on('voice_soundboard_play', ({ channelId, soundId }: { channelId: string; soundId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || user.currentVoiceChannelId !== channelId) return;

    const now = Date.now();
    const lastPlayed = soundboardCooldowns.get(user.id) || 0;
    if (now - lastPlayed < 2000) return;
    soundboardCooldowns.set(user.id, now);

    io.to(channelId).emit('voice_soundboard_played', {
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
      soundId,
      channelId,
    });
  });

  socket.on('voice_room_reaction', ({ channelId, emoji }: { channelId: string; emoji: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId || user.currentVoiceChannelId !== channelId) return;
    const allowed = ['🔥', '👏', '😂', '❤️', '🎉', '👀'];
    const cleanEmoji = String(emoji || '').trim();
    if (!allowed.includes(cleanEmoji)) return;
    const now = Date.now();
    const lastReacted = soundboardCooldowns.get(`rx:${user.id}`) || 0;
    if (now - lastReacted < 750) return;
    soundboardCooldowns.set(`rx:${user.id}`, now);

    const payload = {
      id: `vr-${now}-${Math.random().toString(36).slice(2, 6)}`,
      channelId,
      userId: user.id,
      username: user.username,
      emoji: cleanEmoji,
      ts: now,
    };
    io.to(channelId).emit('voice_room_reaction_burst', payload);
    if (redisBus?.isConnected()) {
      void redisBus.publish('cluster:voice_reaction', payload);
    }
  });

  socket.on('voice_radio_state', (payload: Record<string, unknown> & { channelId?: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !payload?.channelId || user.currentVoiceChannelId !== payload.channelId) return;
    io.to(payload.channelId).emit('voice_radio_synced', {
      ...payload,
      initiatedBy: user.username,
    });
  });

  socket.on('priority_speaker_toggle', ({ active }: { active: boolean }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !user.currentVoiceChannelId) return;
    io.to(user.currentVoiceChannelId).emit('priority_speaker_active', {
      userId: socket.id,
      username: user.username,
      active,
    });
  });

  socket.on('webcam_state_update', ({ active }: { active: boolean }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    if (user.currentVoiceChannelId) {
      io.to(user.currentVoiceChannelId).emit('user_webcam_update', { userId: socket.id, active });
      return;
    }
    socket.emit('user_webcam_update', { userId: socket.id, active });
    const pairedId = activeDirectCallPairs.get(socket.id);
    if (pairedId) {
      io.to(pairedId).emit('user_webcam_update', { userId: socket.id, active });
    }
  });

  socket.on('whiteboard_draw', (data: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user || !user.currentVoiceChannelId) return;
    socket.to(user.currentVoiceChannelId).emit('whiteboard_draw', data);
  });

  socket.on('whiteboard_clear', () => {
    const user = activeUsers.get(socket.id);
    if (!user || !user.currentVoiceChannelId) return;
    socket.to(user.currentVoiceChannelId).emit('whiteboard_clear');
  });

  socket.on('whisper_send', ({ targetUserId, active }: { targetUserId: string; active: boolean }) => {
    const sender = activeUsers.get(socket.id);
    if (!sender) return;
    io.to(targetUserId).emit('whisper_receive', {
      senderId: socket.id,
      senderUsername: sender.username,
      active,
    });
  });

  socket.on(
    'webrtc_signal',
    ({ targetUserId, signal, type }: { targetUserId: string; signal: unknown; type: 'offer' | 'answer' | 'candidate' }) => {
      const sender = activeUsers.get(socket.id);
      const target = activeUsers.get(targetUserId);
      if (!sender || !target) return;

      const inSameVoiceRoom = Boolean(
        sender.currentVoiceChannelId && sender.currentVoiceChannelId === target.currentVoiceChannelId
      );
      const inDirectCall = activeDirectCallPairs.get(socket.id) === targetUserId;

      if (!inSameVoiceRoom && !inDirectCall) return;

      io.to(targetUserId).emit('webrtc_signal', {
        senderUserId: socket.id,
        signal,
        type,
      });
    }
  );

  socket.on('user_speaking', ({ isSpeaking }: { isSpeaking: boolean }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;

    user.isSpeaking = isSpeaking;
    if (isSpeaking && user.currentVoiceChannelId) {
      userVoiceActivity.set(socket.id, Date.now());
    }
    if (user.currentVoiceChannelId) {
      io.to(user.currentVoiceChannelId).emit('user_speaking_change', {
        userId: socket.id,
        isSpeaking,
      });
    }
    const directPartnerSocketId = activeDirectCallPairs.get(socket.id);
    if (directPartnerSocketId) {
      io.to(directPartnerSocketId).emit('user_speaking_change', {
        userId: socket.id,
        isSpeaking,
      });
    }
  });

  socket.on(
    'voice_caption_emit',
    (payload: {
      channelId?: string;
      id?: string;
      source?: string;
      sourceLabel?: string;
      text?: string;
      translatedText?: string;
      sourceLang?: string;
      targetLang?: string | null;
      time?: string;
    }) => {
      const user = activeUsers.get(socket.id);
      if (!user || !user.currentVoiceChannelId) return;
      const channelId = String(payload?.channelId || '').trim();
      if (!channelId || user.currentVoiceChannelId !== channelId) return;

      const text = String(payload?.text || '').trim().slice(0, 400);
      if (!text) return;

      const translatedText =
        typeof payload?.translatedText === 'string' && payload.translatedText.trim()
          ? payload.translatedText.trim().slice(0, 500)
          : undefined;
      const source = payload?.source === 'stream' ? 'stream' : 'user';
      const sourceLabel =
        source === 'stream' && typeof payload?.sourceLabel === 'string'
          ? payload.sourceLabel.trim().slice(0, 64)
          : undefined;

      socket.to(channelId).emit('voice_caption_received', {
        id: String(payload?.id || `cap-${Date.now()}`).slice(0, 64),
        channelId,
        author: user.username,
        source,
        sourceLabel,
        text,
        translatedText,
        sourceLang: String(payload?.sourceLang || 'tr').slice(0, 8),
        targetLang: payload?.targetLang ? String(payload.targetLang).slice(0, 8) : null,
        time:
          typeof payload?.time === 'string' && payload.time.trim()
            ? payload.time.trim().slice(0, 16)
            : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    }
  );

  socket.on('screen_share_status', ({ isSharing, settings }: { isSharing: boolean; settings?: Record<string, unknown> }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;

    user.isScreenSharing = isSharing;
    if (!isSharing) {
      voiceThumbnails.delete(socket.id);
    }
    if (user.currentVoiceChannelId) {
      io.to(user.currentVoiceChannelId).emit('screen_share_change', {
        userId: socket.id,
        isSharing,
        settings: isSharing ? settings : undefined,
      });
    }

    addAuditLog(
      isSharing ? 'EKRAN_YAYINI_BASLADI' : 'EKRAN_YAYINI_DURDU',
      `${user.username} ekran yayinini ${isSharing ? 'baslatti' : 'durdurdu'}.`,
      'voice'
    );
  });

  socket.on('screen_share_quality_request', ({ targetUserId, quality }: { targetUserId: string; quality: string }) => {
    if (!targetUserId || !['auto', '360', '480', '720', '1080', 'source'].includes(quality)) return;
    const senderUser = activeUsers.get(socket.id);
    const targetUser = activeUsers.get(targetUserId);
    if (!senderUser || !targetUser) return;
    io.to(targetUserId).emit('screen_share_quality_request', {
      fromUserId: socket.id,
      quality,
    });
  });

  socket.on(
    'screen_share_laser',
    ({ channelId, presenterId, x, y, color }: { channelId: string; presenterId: string; x: number; y: number; color?: string }) => {
      const user = activeUsers.get(socket.id);
      if (!user || !channelId || !presenterId) return;
      if (typeof x !== 'number' || typeof y !== 'number' || x < 0 || x > 1 || y < 0 || y > 1) return;
      io.to(channelId).emit('screen_share_laser', {
        id: `${socket.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromUsername: user.username,
        presenterId,
        x,
        y,
        color: color || '#f43f5e',
      });
    }
  );
}
