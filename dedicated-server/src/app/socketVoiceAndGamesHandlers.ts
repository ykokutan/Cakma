import type { Socket } from 'socket.io';
import type {
  DedicatedServerContext,
  DedicatedTournamentState,
  DedicatedUser,
} from '../types.js';
import { dedicatedJoinVoiceSchema, validateSocketPayload } from '../validation/index.js';
import {
  clearDedicatedUserThumbnails,
  DEDICATED_DRAW_WORDS,
  maskDrawGuessWord,
  normDrawGuess,
  pruneAndListDedicatedThumbnails,
} from './stateAndAuth.js';

const DED_TRIVIA_QUESTIONS = [
  { category: 'Oyun', question: 'CS serisindeki meşhur bomba haritası hangisidir?', options: ['de_dust2', 'de_portal', 'gm_construct', 'fy_snow'], correctIndex: 0 },
  { category: 'Teknoloji', question: 'Opus kodeği ne için kullanılır?', options: ['Yüksek kaliteli düşük gecikmeli ses', '3D Model', 'SQL Sorgu', 'Görsel Sıkıştırma'], correctIndex: 0 },
  { category: 'Bilim', question: 'Güneş sistemindeki en büyük gezegen hangisidir?', options: ['Satürn', 'Jüpiter', 'Mars', 'Neptün'], correctIndex: 1 },
  { category: 'Genel', question: 'Satranç tahtasında kaç kare vardır?', options: ['48', '56', '64', '72'], correctIndex: 2 },
];

export function registerDedicatedVoiceAndGamesHandlers(
  socket: Socket,
  user: DedicatedUser,
  ctx: DedicatedServerContext
): void {
  const {
    io,
    connectedUsers,
    serverChannels,
    dedicatedWatchRooms,
    dedicatedStreamThumbnails,
    dedicatedMiniGames,
    dedicatedDrawGuessRooms,
    dedicatedTriviaRooms,
    dedicatedWordChainRooms,
    dedicatedTournaments,
  } = ctx;

  const getOrCreateTournament = (cid: string): DedicatedTournamentState => {
    let t = dedicatedTournaments.get(cid);
    if (!t) {
      t = { channelId: cid, scoreboard: {}, bracket: [], champion: null };
      dedicatedTournaments.set(cid, t);
    }
    return t;
  };

  socket.on('join_voice', (rawPayload: unknown) => {
    const parsed = validateSocketPayload(dedicatedJoinVoiceSchema, rawPayload);
    if (!parsed) return;
    const { channelId } = parsed;
    if (user.currentVoiceChannelId && user.currentVoiceChannelId !== channelId) {
      socket.leave(user.currentVoiceChannelId);
      io.to(user.currentVoiceChannelId).emit('user_left_voice', { userId: socket.id, channelId: user.currentVoiceChannelId });
    }

    user.currentVoiceChannelId = channelId;
    socket.join(channelId);

    const peersInRoom: DedicatedUser[] = [];
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.currentVoiceChannelId === channelId && sId !== socket.id) {
        peersInRoom.push(u);
      }
    }

    socket.emit('voice_room_users', { channelId, peers: peersInRoom });
    socket.to(channelId).emit('user_joined_voice', { user, channelId });
    io.emit('voice_state_update', {
      userId: socket.id,
      channelId,
      isMuted: user.isMuted,
      isDeafened: user.isDeafened,
    });
  });

  socket.on('move_voice_user', ({ targetUserId, targetChannelId }: { targetUserId: string; targetChannelId: string }) => {
    const targetUser = connectedUsers.get(targetUserId);
    if (!targetUser) return;
    const targetChannel = serverChannels.find((c) => c.id === targetChannelId);
    if (!targetChannel || (targetChannel.type !== 'voice' && targetChannel.type !== 'stage')) return;

    const isSelf = targetUserId === socket.id;
    const isAdmin = user.role === 'admin';
    if (!isSelf && !isAdmin) return;
    if (targetUser.currentVoiceChannelId === targetChannelId) return;

    const targetSock = io.sockets.sockets.get(targetUserId);
    if (!targetSock) return;

    if (targetUser.currentVoiceChannelId) {
      const oldCh = targetUser.currentVoiceChannelId;
      targetSock.leave(oldCh);
      io.to(oldCh).emit('user_left_voice', { userId: targetUserId, channelId: oldCh });
    }

    targetUser.currentVoiceChannelId = targetChannelId;
    targetSock.join(targetChannelId);

    const peersInRoom: DedicatedUser[] = [];
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.currentVoiceChannelId === targetChannelId && sId !== targetUserId) {
        peersInRoom.push(u);
      }
    }

    targetSock.emit('moved_to_voice_channel', {
      channelId: targetChannelId,
      channelName: targetChannel.name,
      movedBy: user.username,
      isSelf,
    });
    targetSock.emit('voice_room_users', { channelId: targetChannelId, peers: peersInRoom });
    targetSock.to(targetChannelId).emit('user_joined_voice', { user: targetUser, channelId: targetChannelId });

    io.emit('voice_state_update', {
      userId: targetUserId,
      channelId: targetChannelId,
      isMuted: targetUser.isMuted,
      isDeafened: targetUser.isDeafened,
    });
  });

  socket.on('leave_voice', () => {
    if (!user.currentVoiceChannelId) return;
    const oldCh = user.currentVoiceChannelId;
    socket.leave(oldCh);
    user.currentVoiceChannelId = undefined;
    user.isScreenSharing = false;
    clearDedicatedUserThumbnails(dedicatedStreamThumbnails, socket.id);

    socket.to(oldCh).emit('user_left_voice', { userId: socket.id, channelId: oldCh });
    io.emit('voice_state_update', { userId: socket.id, channelId: null, isMuted: user.isMuted, isDeafened: user.isDeafened });
  });

  socket.on('webrtc_signal', ({ targetUserId, signal, type }: { targetUserId: string; signal: unknown; type: string }) => {
    io.to(targetUserId).emit('webrtc_signal', { senderUserId: socket.id, signal, type });
  });

  socket.on('user_speaking', ({ isSpeaking }: { isSpeaking: boolean }) => {
    user.isSpeaking = isSpeaking;
    if (user.currentVoiceChannelId) {
      io.to(user.currentVoiceChannelId).emit('user_speaking_change', { userId: socket.id, isSpeaking });
    }
  });

  socket.on('screen_share_status', ({ isSharing }: { isSharing: boolean }) => {
    user.isScreenSharing = isSharing;
    if (!isSharing) clearDedicatedUserThumbnails(dedicatedStreamThumbnails, socket.id);
    if (user.currentVoiceChannelId) {
      io.to(user.currentVoiceChannelId).emit('screen_share_change', { userId: socket.id, isSharing });
    }
  });

  socket.on('publish_stream_thumbnail', (payload: { channelId?: string; dataUrl?: string }) => {
    const channelId = String(payload?.channelId || user.currentVoiceChannelId || '').trim();
    const dataUrl = typeof payload?.dataUrl === 'string' ? payload.dataUrl.trim() : '';
    if (!channelId || !user.isScreenSharing) return;
    if (!/^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 220_000) return;
    if (dedicatedStreamThumbnails.size >= 60) {
      const firstKey = dedicatedStreamThumbnails.keys().next().value;
      if (firstKey) dedicatedStreamThumbnails.delete(firstKey);
    }
    dedicatedStreamThumbnails.set(`${channelId}:${socket.id}`, {
      channelId,
      userId: socket.id,
      username: user.username,
      dataUrl,
      updatedAt: Date.now(),
    });
  });

  socket.on('clear_stream_thumbnail', (payload: { channelId?: string }) => {
    const channelId = typeof payload?.channelId === 'string' ? payload.channelId.trim() : '';
    if (channelId) dedicatedStreamThumbnails.delete(`${channelId}:${socket.id}`);
    else clearDedicatedUserThumbnails(dedicatedStreamThumbnails, socket.id);
  });

  socket.on('get_channel_stream_thumbnails', (payload: { channelId?: string }, ack?: (res: Record<string, unknown>) => void) => {
    const channelId = String(payload?.channelId || '').trim();
    const thumbnails = channelId ? pruneAndListDedicatedThumbnails(dedicatedStreamThumbnails, channelId) : [];
    if (typeof ack === 'function') ack({ ok: true, channelId, thumbnails });
  });

  socket.on('voice_meeting_notes_state', (payload: { channelId?: string; active?: boolean }) => {
    if (!user.currentVoiceChannelId) return;
    const channelId = String(payload?.channelId || user.currentVoiceChannelId).trim();
    if (!channelId || channelId !== user.currentVoiceChannelId) return;
    io.to(channelId).emit('voice_meeting_notes_state', {
      channelId,
      active: Boolean(payload?.active),
      startedBy: user.username,
      updatedAt: new Date().toISOString(),
    });
  });

  socket.on('priority_speaker_toggle', ({ active }: { active: boolean }) => {
    if (!user.currentVoiceChannelId) return;
    io.to(user.currentVoiceChannelId).emit('priority_speaker_active', {
      userId: socket.id,
      username: user.username,
      active: Boolean(active),
    });
  });

  socket.on('voice_caption_emit', (payload: Record<string, unknown>) => {
    if (!user.currentVoiceChannelId) return;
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
      typeof payload?.sourceLabel === 'string' && payload.sourceLabel.trim()
        ? payload.sourceLabel.trim().slice(0, 80)
        : undefined;
    socket.to(channelId).emit('voice_caption_received', {
      id: String(payload?.id || `cap-${Date.now()}`),
      channelId,
      author: user.username,
      source,
      sourceLabel,
      text,
      translatedText,
      sourceLang: typeof payload?.sourceLang === 'string' ? payload.sourceLang : 'auto',
      targetLang: typeof payload?.targetLang === 'string' ? payload.targetLang : null,
      time: typeof payload?.time === 'string' ? payload.time : new Date().toLocaleTimeString(),
    });
  });

  socket.on('whiteboard_draw', (data: unknown) => {
    if (!user.currentVoiceChannelId) return;
    socket.to(user.currentVoiceChannelId).emit('whiteboard_draw', data);
  });

  socket.on('whiteboard_clear', () => {
    if (!user.currentVoiceChannelId) return;
    socket.to(user.currentVoiceChannelId).emit('whiteboard_clear');
  });

  socket.on('watch_together_start', ({ channelId, videoId, title }: { channelId: string; videoId: string; title: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = {
      channelId,
      active: true,
      videoId,
      title: title || 'YouTube Video',
      isPlaying: true,
      currentTime: 0,
      startedBy: user.username,
      queue: [],
      skipVotes: [],
    };
    dedicatedWatchRooms.set(channelId, roomState);
    io.to(channelId).emit('watch_together_update', roomState);
  });

  socket.on('watch_together_enqueue', ({ channelId, videoId, title }: { channelId: string; videoId: string; title?: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = dedicatedWatchRooms.get(channelId);
    if (!roomState || !roomState.active) return;
    const queue = roomState.queue;
    const lastVideoId = queue.length > 0 ? queue[queue.length - 1]?.videoId : roomState.videoId;
    if (queue.length < 25 && lastVideoId !== videoId) {
      roomState.queue = [
        ...queue,
        {
          id: `wtq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          videoId,
          title: title || 'Sıradaki Video',
          addedBy: user.username,
        },
      ];
      io.to(channelId).emit('watch_together_update', roomState);
    }
  });

  socket.on('watch_together_skip_vote', ({ channelId }: { channelId: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = dedicatedWatchRooms.get(channelId);
    if (!roomState || !roomState.active) return;
    const existingVotes = roomState.skipVotes;
    const nextVotes = existingVotes.includes(user.username)
      ? existingVotes.filter((v) => v !== user.username)
      : [...existingVotes, user.username];
    roomState.skipVotes = nextVotes;
    const participantCount = Array.from(connectedUsers.values()).filter((u) => u.currentVoiceChannelId === channelId).length;
    const threshold = Math.max(1, Math.ceil(participantCount / 2));
    if (nextVotes.length >= threshold) {
      const [nextItem, ...restQueue] = roomState.queue;
      if (!nextItem) {
        dedicatedWatchRooms.delete(channelId);
        io.to(channelId).emit('watch_together_ended');
        return;
      }
      roomState.videoId = nextItem.videoId;
      roomState.title = nextItem.title;
      roomState.currentTime = 0;
      roomState.isPlaying = true;
      roomState.queue = restQueue;
      roomState.skipVotes = [];
    }
    io.to(channelId).emit('watch_together_update', roomState);
  });

  socket.on('watch_together_next', ({ channelId }: { channelId: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = dedicatedWatchRooms.get(channelId);
    if (!roomState || !roomState.active) return;
    const [nextItem, ...restQueue] = roomState.queue;
    if (!nextItem) {
      dedicatedWatchRooms.delete(channelId);
      io.to(channelId).emit('watch_together_ended');
      return;
    }
    roomState.videoId = nextItem.videoId;
    roomState.title = nextItem.title;
    roomState.currentTime = 0;
    roomState.isPlaying = true;
    roomState.queue = restQueue;
    roomState.skipVotes = [];
    io.to(channelId).emit('watch_together_update', roomState);
  });

  socket.on('watch_together_action', ({ channelId, action, currentTime }: { channelId: string; action: 'play' | 'pause' | 'seek'; currentTime: number }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = dedicatedWatchRooms.get(channelId);
    if (!roomState) return;
    if (action === 'play') roomState.isPlaying = true;
    if (action === 'pause') roomState.isPlaying = false;
    roomState.currentTime = currentTime;
    socket.to(channelId).emit('watch_together_sync', { action, currentTime, isPlaying: roomState.isPlaying });
  });

  socket.on('watch_together_stop', ({ channelId }: { channelId: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    dedicatedWatchRooms.delete(channelId);
    io.to(channelId).emit('watch_together_ended');
  });

  socket.on('watch_together_get', ({ channelId }: { channelId: string }) => {
    const roomState = dedicatedWatchRooms.get(channelId);
    if (roomState) socket.emit('watch_together_update', roomState);
  });

  socket.on('minigame_start', ({ channelId, game }: { channelId: string; game: 'xox' | 'typeracer' }) => {
    const state = {
      channelId,
      game,
      board: Array<string | null>(9).fill(null),
      turn: 'X' as const,
      winner: null as string | null,
      players: { X: socket.id, O: '' },
      playerNames: { X: user.username || 'Oyuncu 1', O: 'Bekleniyor...' },
    };
    dedicatedMiniGames.set(channelId, state);
    io.to(channelId).emit('minigame_update', state);
  });

  socket.on('minigame_join', ({ channelId }: { channelId: string }) => {
    const state = dedicatedMiniGames.get(channelId);
    if (state && !state.players.O && state.players.X !== socket.id) {
      state.players.O = socket.id;
      state.playerNames.O = user.username || 'Oyuncu 2';
      io.to(channelId).emit('minigame_update', state);
    }
  });

  socket.on('minigame_move', ({ channelId, index }: { channelId: string; index: number }) => {
    const state = dedicatedMiniGames.get(channelId);
    if (!state || state.winner || !state.board) return;
    const currentSymbol = state.turn || 'X';
    if (state.board[index] !== null) return;
    state.board[index] = currentSymbol;
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    let won = false;
    for (const [a, b, c] of lines) {
      if (state.board[a] && state.board[a] === state.board[b] && state.board[a] === state.board[c]) {
        state.winner = currentSymbol;
        won = true;
        break;
      }
    }
    if (!won && state.board.every((cell) => cell !== null)) state.winner = 'draw';
    else if (!won) state.turn = currentSymbol === 'X' ? 'O' : 'X';
    io.to(channelId).emit('minigame_update', state);
  });

  socket.on('minigame_reset', ({ channelId }: { channelId: string }) => {
    const state = dedicatedMiniGames.get(channelId);
    if (!state) return;
    state.board = Array<string | null>(9).fill(null);
    state.turn = 'X';
    state.winner = null;
    io.to(channelId).emit('minigame_update', state);
  });

  socket.on('minigame_stop', ({ channelId }: { channelId: string }) => {
    dedicatedMiniGames.delete(channelId);
    io.to(channelId).emit('minigame_ended');
  });

  socket.on('drawguess_start', ({ channelId }: { channelId: string }) => {
    const cleanChannelId = String(channelId || '').trim();
    if (!cleanChannelId) return;
    const secretWord = DEDICATED_DRAW_WORDS[Math.floor(Math.random() * DEDICATED_DRAW_WORDS.length)];
    const room = {
      channelId: cleanChannelId,
      drawerSocketId: socket.id,
      drawerName: user.username || 'Oyuncu',
      secretWord,
      maskedWord: maskDrawGuessWord(secretWord, false),
      revealedWord: undefined,
      round: 1,
      scores: {},
      guesses: [],
      winnerName: null,
    };
    dedicatedDrawGuessRooms.set(cleanChannelId, room);
    const { secretWord: _s, ...pub } = room;
    io.to(cleanChannelId).emit('drawguess_clear', { channelId: cleanChannelId });
    io.to(cleanChannelId).emit('drawguess_state', pub);
    socket.emit('drawguess_secret', { channelId: cleanChannelId, word: secretWord });
  });

  socket.on('drawguess_get', ({ channelId }: { channelId: string }) => {
    const room = dedicatedDrawGuessRooms.get(String(channelId || '').trim());
    if (!room) return;
    const { secretWord, ...pub } = room;
    socket.emit('drawguess_state', pub);
    if (room.drawerSocketId === socket.id) {
      socket.emit('drawguess_secret', { channelId: room.channelId, word: secretWord });
    }
  });

  socket.on('drawguess_stroke', ({ channelId, stroke }: { channelId: string; stroke: unknown }) => {
    const cleanChannelId = String(channelId || '').trim();
    const room = dedicatedDrawGuessRooms.get(cleanChannelId);
    if (!room || room.drawerSocketId !== socket.id || room.winnerName) return;
    socket.to(cleanChannelId).emit('drawguess_stroke', { channelId: cleanChannelId, stroke });
  });

  socket.on('drawguess_clear', ({ channelId }: { channelId: string }) => {
    const cleanChannelId = String(channelId || '').trim();
    const room = dedicatedDrawGuessRooms.get(cleanChannelId);
    if (!room || room.drawerSocketId !== socket.id) return;
    io.to(cleanChannelId).emit('drawguess_clear', { channelId: cleanChannelId });
  });

  socket.on('drawguess_guess', ({ channelId, text }: { channelId: string; text: string }) => {
    const cleanChannelId = String(channelId || '').trim();
    const room = dedicatedDrawGuessRooms.get(cleanChannelId);
    const cleanText = String(text || '').trim();
    if (!room || !cleanText || room.winnerName) return;
    const authorName = user.username || 'Oyuncu';
    const correct = socket.id !== room.drawerSocketId && normDrawGuess(cleanText) === normDrawGuess(room.secretWord);
    if (correct) {
      room.scores[authorName] = (room.scores[authorName] || 0) + 15;
      room.scores[room.drawerName] = (room.scores[room.drawerName] || 0) + 10;
      room.winnerName = authorName;
      room.revealedWord = room.secretWord;
      room.guesses = [...room.guesses.slice(-19), { author: authorName, text: '🎯 Doğru bildi!', correct: true }];
    } else {
      room.guesses = [...room.guesses.slice(-19), { author: authorName, text: cleanText.slice(0, 80), correct: false }];
    }
    const { secretWord: _s, ...pub } = room;
    io.to(cleanChannelId).emit('drawguess_state', pub);
  });

  socket.on('drawguess_next_round', ({ channelId }: { channelId: string }) => {
    const cleanChannelId = String(channelId || '').trim();
    const room = dedicatedDrawGuessRooms.get(cleanChannelId);
    if (!room) return;
    const participants = Array.from(connectedUsers.entries())
      .filter(([, u]) => u.currentVoiceChannelId === cleanChannelId)
      .map(([sid, u]) => ({ sid, username: u.username }));
    let nextSid = socket.id;
    let nextName = user.username || room.drawerName;
    if (participants.length > 0) {
      const curIdx = participants.findIndex((p) => p.sid === room.drawerSocketId);
      const nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % participants.length;
      nextSid = participants[nextIdx].sid;
      nextName = participants[nextIdx].username;
    }
    const nextRound = room.round + 1;
    const nextWord = DEDICATED_DRAW_WORDS[Math.floor(Math.random() * DEDICATED_DRAW_WORDS.length)];
    room.drawerSocketId = nextSid;
    room.drawerName = nextName;
    room.secretWord = nextWord;
    room.round = nextRound;
    room.maskedWord = maskDrawGuessWord(nextWord, nextRound % 2 === 0);
    room.revealedWord = undefined;
    room.winnerName = null;
    room.guesses = [];
    const { secretWord: _s, ...pub } = room;
    io.to(cleanChannelId).emit('drawguess_clear', { channelId: cleanChannelId });
    io.to(cleanChannelId).emit('drawguess_state', pub);
    io.to(nextSid).emit('drawguess_secret', { channelId: cleanChannelId, word: nextWord });
  });

  socket.on('trivia_start', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    if (!cid) return;
    const room = {
      channelId: cid,
      round: 1,
      totalRounds: DED_TRIVIA_QUESTIONS.length,
      questions: [...DED_TRIVIA_QUESTIONS],
      answers: {},
      revealed: false,
      scores: {},
      finished: false,
      winnerName: null,
    };
    dedicatedTriviaRooms.set(cid, room);
    const q = room.questions[0];
    io.to(cid).emit('trivia_state', {
      channelId: cid, round: 1, totalRounds: room.totalRounds, category: q.category, question: q.question, options: q.options, revealed: false, answeredUsers: [], scores: {}, finished: false, winnerName: null,
    });
  });

  socket.on('trivia_get', ({ channelId }: { channelId: string }) => {
    const r = dedicatedTriviaRooms.get(String(channelId || '').trim());
    if (!r) return;
    const q = r.questions[r.round - 1];
    socket.emit('trivia_state', {
      channelId: r.channelId, round: r.round, totalRounds: r.totalRounds, category: q.category, question: q.question, options: q.options, revealed: r.revealed, ...(r.revealed ? { correctIndex: q.correctIndex } : {}), answeredUsers: Object.keys(r.answers), scores: r.scores, finished: r.finished, winnerName: r.winnerName,
    });
  });

  socket.on('trivia_answer', ({ channelId, optionIndex }: { channelId: string; optionIndex: number }) => {
    const cid = String(channelId || '').trim();
    const r = dedicatedTriviaRooms.get(cid);
    if (!r || r.finished || r.revealed || user.username in r.answers) return;
    const q = r.questions[r.round - 1];
    r.answers[user.username] = Number(optionIndex);
    if (Number(optionIndex) === q.correctIndex) {
      r.scores[user.username] = (r.scores[user.username] || 0) + 10;
      const t = getOrCreateTournament(cid);
      const cur = t.scoreboard[user.username] || { points: 0, wins: 0 };
      cur.points += 10;
      t.scoreboard[user.username] = cur;
      io.to(cid).emit('tournament_state', t);
    } else if (!(user.username in r.scores)) {
      r.scores[user.username] = 0;
    }
    io.to(cid).emit('trivia_state', {
      channelId: cid, round: r.round, totalRounds: r.totalRounds, category: q.category, question: q.question, options: q.options, revealed: r.revealed, answeredUsers: Object.keys(r.answers), scores: r.scores, finished: r.finished, winnerName: r.winnerName,
    });
  });

  socket.on('trivia_next', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    const r = dedicatedTriviaRooms.get(cid);
    if (!r) return;
    if (!r.revealed) r.revealed = true;
    else if (r.round >= r.totalRounds) {
      r.finished = true;
      const sorted = Object.entries(r.scores).sort((a, b) => b[1] - a[1]);
      r.winnerName = sorted.length > 0 && sorted[0][1] > 0 ? sorted[0][0] : null;
    } else {
      r.round += 1;
      r.answers = {};
      r.revealed = false;
    }
    const q = r.questions[r.round - 1];
    io.to(cid).emit('trivia_state', {
      channelId: cid, round: r.round, totalRounds: r.totalRounds, category: q.category, question: q.question, options: q.options, revealed: r.revealed, ...(r.revealed ? { correctIndex: q.correctIndex } : {}), answeredUsers: Object.keys(r.answers), scores: r.scores, finished: r.finished, winnerName: r.winnerName,
    });
  });

  socket.on('wordchain_start', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    if (!cid) return;
    const st = { channelId: cid, currentWord: 'elma', requiredChar: 'a', lastAuthor: user.username, usedWords: ['elma'], scores: { [user.username]: 0 } };
    dedicatedWordChainRooms.set(cid, st);
    io.to(cid).emit('wordchain_state', st);
  });

  socket.on('wordchain_get', ({ channelId }: { channelId: string }) => {
    const st = dedicatedWordChainRooms.get(String(channelId || '').trim());
    if (st) socket.emit('wordchain_state', st);
  });

  socket.on('wordchain_submit', ({ channelId, word }: { channelId: string; word: string }) => {
    const cid = String(channelId || '').trim();
    const st = dedicatedWordChainRooms.get(cid);
    if (!st) return;
    const clean = String(word || '').trim().toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü]/g, '');
    if (clean.length < 2) return socket.emit('wordchain_error', { channelId: cid, error: 'En az 2 harf girin.' });
    if (!clean.startsWith(st.requiredChar)) return socket.emit('wordchain_error', { channelId: cid, error: `"${st.requiredChar}" ile başlamalı!` });
    if (st.usedWords.includes(clean)) return socket.emit('wordchain_error', { channelId: cid, error: 'Bu kelime kullanıldı!' });
    const lastCh = clean[clean.length - 1];
    st.currentWord = clean;
    st.requiredChar = lastCh === 'ğ' ? 'g' : lastCh;
    st.lastAuthor = user.username;
    st.usedWords.push(clean);
    st.scores[user.username] = (st.scores[user.username] || 0) + clean.length;
    io.to(cid).emit('wordchain_state', st);
  });

  socket.on('tournament_get', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    if (cid) socket.emit('tournament_state', getOrCreateTournament(cid));
  });

  socket.on('tournament_create_bracket', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    if (!cid) return;
    const t = getOrCreateTournament(cid);
    const list = Array.from(connectedUsers.values()).filter((u) => u.currentVoiceChannelId === cid).map((u) => u.username);
    const bracket = [];
    for (let i = 0; i < list.length; i += 2) {
      bracket.push({
        id: `m-r1-${i / 2 + 1}`,
        round: 1,
        playerA: list[i] || null,
        playerB: list[i + 1] || null,
        winner: list[i] && !list[i + 1] ? list[i] : null,
      });
    }
    t.bracket = bracket;
    t.champion = null;
    io.to(cid).emit('tournament_state', t);
  });

  socket.on('tournament_report_winner', ({ channelId, matchId, winner }: { channelId: string; matchId: string; winner: string }) => {
    const cid = String(channelId || '').trim();
    if (!cid) return;
    const t = getOrCreateTournament(cid);
    const m = t.bracket.find((x) => x.id === matchId);
    if (m) m.winner = winner;
    io.to(cid).emit('tournament_state', t);
  });
}
