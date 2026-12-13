import crypto from 'crypto';
import type { Socket } from 'socket.io';
import { hashPasswordAsync, verifyPasswordAsync } from '../authCrypto.js';
import { logger } from '../utils/logger.js';
import {
  appendDedicatedEditHistory,
  clampDedicatedTtlSeconds,
  createDedicatedLfgData,
  searchDedicatedMessages,
  toggleDedicatedLfgParticipant,
} from '../parityHelpers.js';
import type { DedicatedStoredAccount } from '../storage.js';
import type {
  DedicatedFriendRequest,
  DedicatedMessage,
  DedicatedMessageAttachment,
  DedicatedPoll,
  DedicatedServerContext,
  DedicatedUser,
} from '../types.js';
import {
  dedicatedAuthLoginSchema,
  dedicatedAuthRegisterSchema,
  dedicatedBulkDeleteSchema,
  dedicatedDeleteMessageSchema,
  dedicatedEditMessageSchema,
  dedicatedSendMessageSchema,
  dedicatedUpdateProfileSchema,
  validateSocketPayload,
} from '../validation/index.js';

export function registerDedicatedAuthAndChatHandlers(
  socket: Socket,
  user: DedicatedUser,
  ctx: DedicatedServerContext
): void {
  const {
    io,
    registeredAccounts,
    connectedUsers,
    serverChannels,
    messages,
    serverNicknames,
    pendingDedicatedFriendRequests,
    antiRaidTracker,
  } = ctx;

  socket.on('auth_login', async (rawPayload: unknown) => {
    if (ctx.isLicenseRevoked() || ctx.isShuttingDown()) {
      return socket.emit('auth_response', {
        success: false,
        error: 'LİSANS İPTAL: Bu sunucunun lisansı feshedilmiştir. Giriş yapılamaz!',
      });
    }

    const parsed = validateSocketPayload(dedicatedAuthLoginSchema, rawPayload);
    if (!parsed) {
      return socket.emit('auth_response', { success: false, error: 'Kullanıcı adı ve şifre zorunludur.' });
    }
    const query = parsed.usernameOrEmail.toLowerCase();

    let foundAccount: DedicatedStoredAccount | undefined;
    for (const acc of registeredAccounts.values()) {
      if (acc.username.toLowerCase() === query || acc.email.toLowerCase() === query) {
        foundAccount = acc;
        break;
      }
    }

    if (!foundAccount || !(await verifyPasswordAsync(parsed.password, foundAccount.password))) {
      return socket.emit('auth_response', { success: false, error: 'Kullanıcı adı veya şifre hatalı!' });
    }

    user.username = foundAccount.username;
    user.email = foundAccount.email;
    user.role = foundAccount.role;
    user.avatar = foundAccount.avatar;

    connectedUsers.set(socket.id, user);
    logger.info(`[Giriş Başarılı] ${user.username} (${user.role}) yetkilendirildi.`);

    const token = ctx.generateDedicatedToken(user.username);
    socket.emit('auth_response', { success: true, user, token, mediaToken: token });
    socket.emit('init_data', {
      currentUser: user,
      servers: [ctx.buildDedicatedServerPayload()],
      onlineUsers: Array.from(connectedUsers.values()),
      messages: ctx.getActiveDedicatedMessagesSnapshot(),
    });

    io.emit('user_updated', user);
  });

  socket.on('auth_register', async (rawPayload: unknown) => {
    const raw = (rawPayload && typeof rawPayload === 'object' ? rawPayload : {}) as Record<string, unknown>;
    if (raw.acceptedTerms !== true) {
      return socket.emit('auth_response', {
        success: false,
        error: "Kayıt olabilmek için Kullanıcı Sözleşmesi, Gizlilik Politikası ve KVKK Aydınlatma Metni'ni kabul etmeniz zorunludur.",
      });
    }
    const nowMs = Date.now();
    const lockdownUntil = ctx.getRaidLockdownUntil();
    if (lockdownUntil && lockdownUntil > nowMs) {
      const remMin = Math.max(1, Math.ceil((lockdownUntil - nowMs) / 60_000));
      return socket.emit('auth_response', {
        success: false,
        error: `Raid Kalkanı aktif: Yeni kayıtlar güvenlik nedeniyle ${remMin} dakika boyunca kilitlendi.`,
      });
    }
    const raidEval = antiRaidTracker.recordJoinAndCheck(ctx.getAntiRaidConfig(), nowMs);
    if (raidEval.triggered && raidEval.lockdownUntil) {
      ctx.setRaidLockdownUntil(raidEval.lockdownUntil);
      ctx.persistDedicatedState();
      io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
      return socket.emit('auth_response', {
        success: false,
        error: 'Otomatik Raid Kalkanı tetiklendi: Ani katılım artışı nedeniyle yeni kayıtlar geçici olarak kilitlendi.',
      });
    }
    const parsed = validateSocketPayload(dedicatedAuthRegisterSchema, rawPayload);
    if (!parsed) {
      return socket.emit('auth_response', { success: false, error: 'Kullanıcı adı ve şifre zorunludur.' });
    }
    const cleanUsername = parsed.username;
    if (registeredAccounts.has(cleanUsername.toLowerCase())) {
      return socket.emit('auth_response', { success: false, error: 'Bu kullanıcı adı zaten alınmış.' });
    }

    const role = cleanUsername.toLowerCase() === 'admin' ? 'admin' : 'user';
    const newAcc: DedicatedStoredAccount = {
      username: cleanUsername,
      email: (parsed.email || '').trim() || `${cleanUsername.toLowerCase()}@dedicated.local`,
      password: await hashPasswordAsync(parsed.password),
      avatar: parsed.avatar || '🎮',
      role,
    };

    registeredAccounts.set(cleanUsername.toLowerCase(), newAcc);
    ctx.persistDedicatedState();
    user.username = newAcc.username;
    user.email = newAcc.email;
    user.role = newAcc.role;
    user.avatar = newAcc.avatar;

    connectedUsers.set(socket.id, user);
    logger.info(`[Yeni Kayıt] ${user.username} (${user.role}) kaydoldu.`);

    const token = ctx.generateDedicatedToken(user.username);
    socket.emit('auth_response', { success: true, user, token, mediaToken: token, isNewUser: true });
    socket.emit('init_data', {
      currentUser: user,
      servers: [ctx.buildDedicatedServerPayload()],
      onlineUsers: Array.from(connectedUsers.values()),
      messages: ctx.getActiveDedicatedMessagesSnapshot(),
    });

    io.emit('user_updated', user);
  });

  socket.on('auth_token_login', ({ token }: { token?: string }) => {
    const verifiedUsername = token ? ctx.verifyDedicatedToken(token) : null;
    if (!verifiedUsername) {
      return socket.emit('auth_response', {
        success: false,
        tokenExpired: true,
        error: 'Oturum süresi doldu, lütfen tekrar giriş yapın.',
      });
    }
    const foundAccount = registeredAccounts.get(verifiedUsername.toLowerCase());
    if (!foundAccount) {
      return socket.emit('auth_response', {
        success: false,
        tokenExpired: true,
        error: 'Hesap bulunamadı.',
      });
    }
    user.username = foundAccount.username;
    user.email = foundAccount.email;
    user.role = foundAccount.role;
    user.avatar = foundAccount.avatar;
    connectedUsers.set(socket.id, user);

    const refreshed = ctx.generateDedicatedToken(user.username);
    socket.emit('auth_response', { success: true, user, token: refreshed, mediaToken: refreshed });
    socket.emit('init_data', {
      currentUser: user,
      servers: [ctx.buildDedicatedServerPayload()],
      onlineUsers: Array.from(connectedUsers.values()),
      messages: ctx.getActiveDedicatedMessagesSnapshot(),
    });
    socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));
    io.emit('user_updated', user);
  });

  socket.on('send_message', (rawPayload: unknown) => {
    const parsed = validateSocketPayload(dedicatedSendMessageSchema, rawPayload);
    if (!parsed) return;
    const { channelId, content, attachments, forumPost, replyTo, poll, ttlSeconds } = parsed;
    const textContent = (content || '').trim();
    if (!textContent && (!attachments || attachments.length === 0) && !poll) return;
    const targetCh = serverChannels.find((c) => c.id === channelId);
    if (targetCh?.type === 'announcement' && user.role !== 'admin') {
      return socket.emit('server_action_error', {
        message: 'Bu duyuru kanalında yalnızca yöneticiler paylaşım yapabilir.',
      });
    }
    let cleanPoll: DedicatedPoll | undefined;
    if (poll && typeof poll.question === 'string' && Array.isArray(poll.options)) {
      const q = poll.question.trim().slice(0, 200);
      const opts = (poll.options as Array<{ id?: unknown; text?: unknown }>)
        .filter((o) => o && typeof o.text === 'string' && o.text.trim())
        .slice(0, 10)
        .map((o, idx) => ({
          id: typeof o.id === 'string' && o.id.trim() ? o.id.trim().slice(0, 64) : `opt-${idx + 1}-${Date.now()}`,
          text: String(o.text).trim().slice(0, 120),
          votes: [] as string[],
        }));
      if (q && opts.length >= 2) {
        cleanPoll = {
          question: q,
          options: opts,
          closed: false,
          totalVotes: 0,
          ...(poll.allowMultiple ? { allowMultiple: true } : {}),
          ...(poll.isAnonymous ? { isAnonymous: true } : {}),
          ...(typeof poll.closesAt === 'string' && poll.closesAt.trim() ? { closesAt: poll.closesAt.trim() } : {}),
        };
      }
    }
    const ttl = clampDedicatedTtlSeconds(ttlSeconds);
    const expiresAt = ttl ? new Date(Date.now() + ttl * 1000).toISOString() : undefined;
    const msg: DedicatedMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      serverId: 'dedicated-server-root',
      channelId,
      author: {
        id: user.id,
        username: user.username,
        avatar: user.avatar,
      },
      content: textContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      attachments: (attachments as DedicatedMessageAttachment[] | undefined) || [],
      ...(expiresAt ? { expiresAt } : {}),
      ...(cleanPoll ? { poll: cleanPoll } : {}),
      ...(forumPost ? { forumPost } : {}),
      ...(replyTo ? { replyTo } : {}),
    };

    if (!messages[channelId]) messages[channelId] = [];
    messages[channelId].push(msg);
    ctx.persistDedicatedState();
    io.emit('new_message', msg);
  });

  socket.on('edit_message', (rawPayload: unknown) => {
    const parsed = validateSocketPayload(dedicatedEditMessageSchema, rawPayload);
    if (!parsed) return;
    const { channelId, messageId, newContent } = parsed;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || msg.author?.username?.toLowerCase() !== user.username.toLowerCase()) return;
    const clean = newContent.trim().slice(0, 4000);
    if (!clean) return;
    if (clean !== msg.content) {
      msg.editHistory = appendDedicatedEditHistory(msg.editHistory, msg.content, new Date().toISOString(), 5);
    }
    msg.content = clean;
    msg.isEdited = true;
    ctx.persistDedicatedState();
    io.emit('message_edited', {
      channelId,
      messageId,
      content: msg.content,
      isEdited: true,
      ...(msg.editHistory ? { editHistory: msg.editHistory } : {}),
    });
  });

  socket.on('delete_message', (rawPayload: unknown) => {
    const parsed = validateSocketPayload(dedicatedDeleteMessageSchema, rawPayload);
    if (!parsed) return;
    const { channelId, messageId } = parsed;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const idx = list.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const msg = list[idx];
    const isAuthor = msg.author?.username?.toLowerCase() === user.username.toLowerCase();
    if (!isAuthor && user.role !== 'admin') return;
    list.splice(idx, 1);
    ctx.persistDedicatedState();
    io.emit('message_deleted', { channelId, messageId });
  });

  socket.on('search_messages_server', ({ query, channelId }: { query?: string; channelId?: string }) => {
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) return socket.emit('server_search_results', { query: '', results: [] });
    const allowed = channelId ? new Set([channelId]) : undefined;
    const results = searchDedicatedMessages(messages, cleanQuery, allowed, 50);
    socket.emit('server_search_results', { query: cleanQuery, results });
  });

  socket.on(
    'create_lfg_post',
    ({
      channelId,
      game,
      title,
      rankOrNote,
      maxSlots,
      voiceChannelId,
    }: {
      channelId?: string;
      game?: string;
      title?: string;
      rankOrNote?: string;
      maxSlots?: number;
      voiceChannelId?: string;
    }) => {
      if (!channelId) return;
      const voiceCh = voiceChannelId
        ? serverChannels.find((c) => c.id === voiceChannelId && (c.type === 'voice' || c.type === 'stage'))
        : undefined;
      const lfg = createDedicatedLfgData({
        game: String(game || ''),
        title: String(title || ''),
        rankOrNote: typeof rankOrNote === 'string' ? rankOrNote : undefined,
        maxSlots,
        voiceChannelId: voiceCh ? voiceCh.id : null,
        voiceChannelName: voiceCh?.name,
        creatorUsername: user.username,
        creatorAvatar: user.avatar,
      });
      if (!lfg) return;
      const msg: DedicatedMessage = {
        id: `msg-lfg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        serverId: 'dedicated-server-root',
        channelId,
        author: { id: user.id, username: user.username, avatar: user.avatar },
        content: `🎮 **Takım Arama (${lfg.game}):** ${lfg.title}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
        isPinned: false,
        lfg,
      };
      if (!messages[channelId]) messages[channelId] = [];
      messages[channelId].push(msg);
      ctx.persistDedicatedState();
      io.emit('new_message', msg);
    }
  );

  socket.on('toggle_lfg_slot', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !msg.lfg) return;
    const result = toggleDedicatedLfgParticipant(msg.lfg, user.username, user.avatar);
    if (!result.updated) {
      if (result.reason) socket.emit('message_error', { message: result.reason });
      return;
    }
    msg.lfg = result.lfg;
    ctx.persistDedicatedState();
    io.emit('lfg_updated', { channelId, messageId, lfg: msg.lfg });
  });

  socket.on('close_lfg_post', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !msg.lfg || msg.lfg.closed) return;
    const isAuthor = msg.author?.username?.toLowerCase() === user.username.toLowerCase();
    if (!isAuthor && user.role !== 'admin') return;
    msg.lfg = { ...msg.lfg, closed: true };
    ctx.persistDedicatedState();
    io.emit('lfg_updated', { channelId, messageId, lfg: msg.lfg });
  });

  socket.on('vote_poll', ({ channelId, messageId, optionId }: { channelId?: string; messageId?: string; optionId?: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !msg.poll || msg.poll.closed) return;
    if (msg.poll.closesAt) {
      const closesMs = Date.parse(msg.poll.closesAt);
      if (Number.isFinite(closesMs) && Date.now() >= closesMs) {
        msg.poll.closed = true;
        ctx.persistDedicatedState();
        io.emit('poll_updated', { channelId, messageId, poll: msg.poll });
        return;
      }
    }
    const allowMultiple = Boolean(msg.poll.allowMultiple);
    msg.poll.options.forEach((opt) => {
      const idx = Array.isArray(opt.votes) ? opt.votes.indexOf(user.username) : -1;
      if (opt.id === optionId) {
        if (idx !== -1) opt.votes.splice(idx, 1);
        else opt.votes.push(user.username);
      } else if (!allowMultiple && idx !== -1) {
        opt.votes.splice(idx, 1);
      }
    });
    msg.poll.totalVotes = msg.poll.options.reduce((s, o) => s + (o.votes?.length || 0), 0);
    ctx.persistDedicatedState();
    io.emit('poll_updated', { channelId, messageId, poll: msg.poll });
  });

  socket.on('update_server_nickname', ({ targetUsername, nickname }: { targetUsername?: string; nickname?: string }) => {
    const rawTarget = typeof targetUsername === 'string' && targetUsername.trim() ? targetUsername.trim() : user.username;
    const targetLower = rawTarget.toLowerCase();
    const isSelf = targetLower === user.username.toLowerCase();
    if (!isSelf && user.role !== 'admin') {
      return socket.emit('server_action_error', { message: 'Başkasının sunucu takma adını değiştirme yetkiniz yok.' });
    }
    if (!registeredAccounts.has(targetLower)) {
      return socket.emit('server_action_error', { message: 'Sunucu üyesi bulunamadı.' });
    }
    const cleanNick = typeof nickname === 'string' ? nickname.replace(/[<>]/g, '').trim().slice(0, 32) : '';
    if (cleanNick) serverNicknames[targetLower] = cleanNick;
    else delete serverNicknames[targetLower];
    ctx.persistDedicatedState();
    const updatedServer = ctx.buildDedicatedServerPayload();
    io.emit('server_updated', updatedServer);
    io.emit('servers_updated', [updatedServer]);
  });

  socket.on('bulk_delete_messages', (rawPayload: unknown, ack?: (res: unknown) => void) => {
    if (user.role !== 'admin') {
      ack?.({ ok: false, error: 'Toplu mesaj silmek için yönetici yetkisi gerekir.' });
      return socket.emit('server_action_error', { message: 'Toplu mesaj silmek için yönetici yetkisi gerekir.' });
    }
    const parsed = validateSocketPayload(dedicatedBulkDeleteSchema, rawPayload, ack);
    if (!parsed) return;
    const idSet = new Set(parsed.messageIds);
    const list = messages[parsed.channelId];
    if (!Array.isArray(list) || idSet.size === 0) {
      ack?.({ ok: true, deletedCount: 0 });
      return;
    }
    const removedIds: string[] = [];
    const remaining: DedicatedMessage[] = [];
    for (const m of list) {
      if (idSet.has(m.id)) removedIds.push(m.id);
      else remaining.push(m);
    }
    if (removedIds.length > 0) {
      messages[parsed.channelId] = remaining;
      ctx.persistDedicatedState();
      io.emit('messages_bulk_deleted', {
        serverId: 'dedicated-server-root',
        channelId: parsed.channelId,
        messageIds: removedIds,
      });
    }
    ack?.({ ok: true, deletedCount: removedIds.length });
  });

  socket.on('toggle_forum_solved', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !msg.forumPost) return;
    const isAuthor = msg.author?.username?.toLowerCase() === user.username.toLowerCase();
    if (!isAuthor && user.role !== 'admin') {
      return socket.emit('server_action_error', {
        message: 'Bu forum konusunun çözüm durumunu yalnızca konu sahibi veya yönetici değiştirebilir.',
      });
    }
    const nextSolved = !msg.forumPost.solved;
    msg.forumPost = {
      ...msg.forumPost,
      solved: nextSolved,
      solvedAt: nextSolved ? new Date().toISOString() : undefined,
      solvedBy: nextSolved ? user.username : undefined,
    };
    ctx.persistDedicatedState();
    io.emit('forum_post_updated', { channelId, messageId, forumPost: msg.forumPost });
  });

  socket.on('update_profile', (rawPayload: unknown) => {
    const parsed = validateSocketPayload(dedicatedUpdateProfileSchema, rawPayload);
    if (!parsed) return;
    if (parsed.statusMessage !== undefined) user.statusMessage = parsed.statusMessage;
    if (parsed.bio !== undefined) user.bio = parsed.bio;
    if (parsed.bannerColor !== undefined) user.bannerColor = parsed.bannerColor;
    if (parsed.avatar !== undefined) user.avatar = parsed.avatar;

    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (acc) {
      if (parsed.statusMessage !== undefined) acc.statusMessage = parsed.statusMessage;
      if (parsed.bio !== undefined) acc.bio = parsed.bio;
      if (parsed.bannerColor !== undefined) acc.bannerColor = parsed.bannerColor;
      if (parsed.avatar !== undefined) acc.avatar = parsed.avatar;
      ctx.persistDedicatedState();
    }

    io.emit('user_updated', user);
    socket.emit('profile_updated', user);
  });

  socket.on('direct_call_start', ({ targetUserId }: { targetUserId: string }) => {
    let targetSocketId: string | null = null;
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.id === targetUserId || u.username.toLowerCase() === targetUserId.toLowerCase()) {
        targetSocketId = sId;
        break;
      }
    }
    if (targetSocketId) io.to(targetSocketId).emit('direct_call_incoming', { callerUser: user });
    else socket.emit('direct_call_declined', { reason: 'Kullanıcı şu anda çevrimdışı.' });
  });

  socket.on('direct_call_accept', ({ callerUserId }: { callerUserId: string }) => {
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.id === callerUserId || u.username.toLowerCase() === callerUserId.toLowerCase()) {
        io.to(sId).emit('direct_call_accepted', { targetUser: user });
        break;
      }
    }
  });

  socket.on('direct_call_decline', ({ callerUserId }: { callerUserId: string }) => {
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.id === callerUserId || u.username.toLowerCase() === callerUserId.toLowerCase()) {
        io.to(sId).emit('direct_call_declined', { reason: 'Arama reddedildi.' });
        break;
      }
    }
  });

  socket.on('direct_call_end', ({ targetUserId }: { targetUserId: string }) => {
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.id === targetUserId || u.username.toLowerCase() === targetUserId.toLowerCase()) {
        io.to(sId).emit('direct_call_ended');
        break;
      }
    }
  });

  socket.on('get_friends_data', () => {
    socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));
  });

  socket.on('send_friend_request', ({ targetUsername }: { targetUsername: string }) => {
    const cleanTarget = targetUsername?.trim()?.toLowerCase();
    if (!cleanTarget) {
      return socket.emit('friend_request_response', { success: false, error: 'Lütfen bir kullanıcı adı girin.' });
    }
    if (cleanTarget === user.username.toLowerCase()) {
      return socket.emit('friend_request_response', { success: false, error: 'Kendinize arkadaşlık isteği gönderemezsiniz.' });
    }
    const targetAccount = registeredAccounts.get(cleanTarget);
    if (!targetAccount) {
      return socket.emit('friend_request_response', { success: false, error: `"${targetUsername}" adlı kullanıcı bulunamadı.` });
    }
    const senderAccount = registeredAccounts.get(user.username.toLowerCase());
    if (!senderAccount) return;

    if (senderAccount.friends?.map((f) => f.toLowerCase()).includes(targetAccount.username.toLowerCase())) {
      return socket.emit('friend_request_response', { success: false, error: `"${targetAccount.username}" ile zaten arkadaşsınız.` });
    }

    for (const req of pendingDedicatedFriendRequests.values()) {
      if (
        req.fromUsername.toLowerCase() === user.username.toLowerCase() &&
        req.toUsername.toLowerCase() === targetAccount.username.toLowerCase()
      ) {
        return socket.emit('friend_request_response', { success: false, error: 'Bu kullanıcıya zaten bekleyen bir istek gönderdiniz.' });
      }
      if (
        req.fromUsername.toLowerCase() === targetAccount.username.toLowerCase() &&
        req.toUsername.toLowerCase() === user.username.toLowerCase()
      ) {
        if (!senderAccount.friends) senderAccount.friends = [];
        if (!targetAccount.friends) targetAccount.friends = [];
        senderAccount.friends.push(targetAccount.username.toLowerCase());
        targetAccount.friends.push(user.username.toLowerCase());
        pendingDedicatedFriendRequests.delete(req.id);
        ctx.persistDedicatedState();

        socket.emit('friend_request_response', { success: true, message: `${targetAccount.username} ile arkadaş oldunuz!` });
        socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));

        for (const [sId, u] of connectedUsers.entries()) {
          if (u.username.toLowerCase() === targetAccount.username.toLowerCase()) {
            io.to(sId).emit('friends_data', ctx.getDedicatedFriendsData(targetAccount.username));
            io.to(sId).emit('friend_request_accepted', { friendUsername: user.username });
          }
        }
        return;
      }
    }

    const newReq: DedicatedFriendRequest = {
      id: `freq-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      fromUserId: socket.id,
      fromUsername: user.username,
      fromAvatar: user.avatar,
      toUserId: targetAccount.username,
      toUsername: targetAccount.username,
      createdAt: new Date().toLocaleDateString('tr-TR'),
    };

    pendingDedicatedFriendRequests.set(newReq.id, newReq);
    ctx.persistDedicatedState();
    socket.emit('friend_request_response', {
      success: true,
      message: `${targetAccount.username} adlı kullanıcıya arkadaşlık isteği gönderildi!`,
    });
    socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));

    for (const [sId, u] of connectedUsers.entries()) {
      if (u.username.toLowerCase() === targetAccount.username.toLowerCase()) {
        io.to(sId).emit('friend_request_received', newReq);
        io.to(sId).emit('friends_data', ctx.getDedicatedFriendsData(targetAccount.username));
      }
    }
  });

  socket.on('accept_friend_request', ({ requestId }: { requestId: string }) => {
    const req = pendingDedicatedFriendRequests.get(requestId);
    if (!req) return;
    const userAccount = registeredAccounts.get(user.username.toLowerCase());
    const senderAccount = registeredAccounts.get(req.fromUsername.toLowerCase());
    if (userAccount && senderAccount) {
      if (!userAccount.friends) userAccount.friends = [];
      if (!senderAccount.friends) senderAccount.friends = [];
      if (!userAccount.friends.map((f) => f.toLowerCase()).includes(senderAccount.username.toLowerCase())) {
        userAccount.friends.push(senderAccount.username.toLowerCase());
      }
      if (!senderAccount.friends.map((f) => f.toLowerCase()).includes(userAccount.username.toLowerCase())) {
        senderAccount.friends.push(userAccount.username.toLowerCase());
      }
      pendingDedicatedFriendRequests.delete(requestId);
      ctx.persistDedicatedState();
      socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));
      for (const [sId, u] of connectedUsers.entries()) {
        if (u.username.toLowerCase() === senderAccount.username.toLowerCase()) {
          io.to(sId).emit('friends_data', ctx.getDedicatedFriendsData(senderAccount.username));
          io.to(sId).emit('friend_request_accepted', { friendUsername: user.username });
        }
      }
    }
  });

  socket.on('decline_friend_request', ({ requestId }: { requestId: string }) => {
    const req = pendingDedicatedFriendRequests.get(requestId);
    if (req) {
      pendingDedicatedFriendRequests.delete(requestId);
      ctx.persistDedicatedState();
      socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));
      for (const [sId, u] of connectedUsers.entries()) {
        if (u.username.toLowerCase() === req.fromUsername.toLowerCase()) {
          io.to(sId).emit('friends_data', ctx.getDedicatedFriendsData(req.fromUsername));
        }
      }
    }
  });

  socket.on('cancel_friend_request', ({ requestId }: { requestId: string }) => {
    const req = pendingDedicatedFriendRequests.get(requestId);
    if (req) {
      pendingDedicatedFriendRequests.delete(requestId);
      ctx.persistDedicatedState();
      socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));
      for (const [sId, u] of connectedUsers.entries()) {
        if (u.username.toLowerCase() === req.toUsername.toLowerCase()) {
          io.to(sId).emit('friends_data', ctx.getDedicatedFriendsData(req.toUsername));
        }
      }
    }
  });

  socket.on('remove_friend', ({ targetUsername }: { targetUsername: string }) => {
    const userAccount = registeredAccounts.get(user.username.toLowerCase());
    const targetAccount = registeredAccounts.get(targetUsername.toLowerCase());
    if (userAccount && targetAccount) {
      userAccount.friends = (userAccount.friends || []).filter((f) => f.toLowerCase() !== targetUsername.toLowerCase());
      targetAccount.friends = (targetAccount.friends || []).filter((f) => f.toLowerCase() !== user.username.toLowerCase());
      ctx.persistDedicatedState();
      socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));
      for (const [sId, u] of connectedUsers.entries()) {
        if (u.username.toLowerCase() === targetAccount.username.toLowerCase()) {
          io.to(sId).emit('friends_data', ctx.getDedicatedFriendsData(targetAccount.username));
        }
      }
    }
  });
}
