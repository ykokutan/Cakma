import type { Socket } from 'socket.io';
import type { Message } from '../types.js';
import {
  canUserAccessChannel,
  findServerByChannelId,
  isUserMemberOfGroupDm,
  isUserParticipantInDm,
} from '../utils/channelAccess.js';
import { resolveChannelPermissions } from '../utils/channelPermissions.js';
import { isUserMemberOfServer } from '../utils/serverDiscovery.js';
import { isServerOwner } from '../utils/serverIdentity.js';
import { validatePayload } from '../utils/socketGuard.js';
import { closeLfgData, createLfgData, toggleLfgParticipant } from '../utils/lfgHelper.js';
import { appendBoundedEditHistory, canExchangeReadReceipt } from '../utils/chatPrivacyAndScreening.js';
import type { ChatMessageHandlerDeps } from './chatMessageHandlers.js';

export function registerChatInteractionsAndReadHandlers(
  socket: Socket,
  deps: ChatMessageHandlerDeps,
  isMessageActive: (m: Message, nowMs?: number) => boolean,
  resolveMsg: (channelId: string, messageId: string) => Message | undefined
): void {
  const {
    io,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    groupDms,
    onMessageCreated,
    socketEventLimiter,
    sanitizeText,
    checkServerPermission,
    saveUserReadCursor,
    saveChannelMessageUpsert,
    saveChannelMessageDelete,
    saveChannelMessagesBulkDelete,
    recordServerAudit,
    getChannelMessagesPageSmart,
    getChannelMessageContextSmart,
    searchMessagesSmart,
    findMessageById,
    emitToChannelAudience,
    onAfterMessageBroadcast,
    onReactionAdded,
    onLfgCreated,
  } = deps;

  socket.on('request_older_messages', ({ channelId, beforeId, limit }: { channelId: string; beforeId?: string; limit?: number }) => {
    const requester = activeUsers.get(socket.id);
    if (!requester || !channelId) return;
    if (!canUserAccessChannel(requester, channelId, servers, undefined, messages[channelId], groupDms)) return;
    const page = getChannelMessagesPageSmart(messages, channelId, beforeId, limit || 50);
    const nowMs = Date.now();
    socket.emit('older_messages_loaded', {
      channelId,
      messages: page.messages.filter((m) => isMessageActive(m, nowMs)),
      hasMore: page.hasMore,
    });
  });

  socket.on('request_message_context', (rawPayload: unknown) => {
    const requester = activeUsers.get(socket.id);
    if (!requester || !socketEventLimiter.allow(socket.id, 'request_message_context', 20, 10_000)) return;
    const check = validatePayload<{ channelId: string; messageId: string; radius?: number }>(rawPayload, {
      channelId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      messageId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      radius: { type: 'number', required: false, min: 5, max: 60 },
    });
    if (!check.ok) return;
    const { channelId, messageId, radius } = check.data;
    if (!canUserAccessChannel(requester, channelId, servers, undefined, messages[channelId], groupDms)) {
      return socket.emit('message_context_response', {
        channelId,
        targetMessageId: messageId,
        messages: [],
        hasMoreBefore: false,
        hasMoreAfter: false,
        found: false,
      });
    }
    const ctx = getChannelMessageContextSmart(messages, channelId, messageId, radius ?? 25);
    const nowMs = Date.now();
    socket.emit('message_context_response', {
      channelId,
      targetMessageId: messageId,
      messages: ctx.messages.filter((m) => isMessageActive(m, nowMs)),
      hasMoreBefore: ctx.hasMoreBefore,
      hasMoreAfter: ctx.hasMoreAfter,
      found: ctx.found,
    });
  });

  socket.on('search_messages_server', (rawPayload: unknown) => {
    const requester = activeUsers.get(socket.id);
    if (!requester || !socketEventLimiter.allow(socket.id, 'search_messages_server', 20, 10_000)) return;
    const check = validatePayload<{ query: string; channelId?: string }>(rawPayload, {
      query: { type: 'string', required: true, minLen: 1, maxLen: 200 },
      channelId: { type: 'string', required: false, maxLen: 120 },
    });
    if (!check.ok) return;
    const { query, channelId } = check.data;
    const allowedChannels = new Set<string>();
    if (channelId) {
      if (!canUserAccessChannel(requester, channelId, servers, undefined, messages[channelId], groupDms)) {
        return socket.emit('server_search_results', { query, results: [] });
      }
      allowedChannels.add(channelId);
    } else {
      for (const s of servers) {
        if (requester.role === 'admin' || isUserMemberOfServer(requester, s)) {
          s.channels.forEach((c) => {
            if (resolveChannelPermissions(requester, s, c).view_channel) allowedChannels.add(c.id);
          });
        }
      }
      for (const key of Object.keys(messages)) {
        if (key.startsWith('dm-') && isUserParticipantInDm(requester, key, messages[key])) allowedChannels.add(key);
        if (key.startsWith('gdm-') && isUserMemberOfGroupDm(requester, key, groupDms)) allowedChannels.add(key);
      }
    }
    socket.emit('server_search_results', { query, results: searchMessagesSmart(messages, query, allowedChannels, 50) });
  });

  socket.on('add_reaction', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user || !socketEventLimiter.allow(socket.id, 'add_reaction', 30, 10_000)) return;
    const check = validatePayload<{ channelId: string; messageId: string; emoji: string }>(rawPayload, {
      channelId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      messageId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      emoji: { type: 'string', required: true, minLen: 1, maxLen: 64 },
    });
    if (!check.ok) return;
    const { channelId, messageId, emoji } = check.data;
    const channelMsgs = messages[channelId] || [];
    if (!canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const msg = resolveMsg(channelId, messageId);
    if (!msg) return;

    if (!msg.reactions) msg.reactions = {};
    if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
    const existingIdx = msg.reactions[emoji].indexOf(user.username);
    let added = false;
    if (existingIdx !== -1) {
      msg.reactions[emoji].splice(existingIdx, 1);
      if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
    } else {
      msg.reactions[emoji].push(user.username);
      added = true;
    }

    saveChannelMessageUpsert(channelId, channelMsgs, msg);
    emitToChannelAudience(channelId, msg.serverId, 'message_reaction_updated', { channelId, messageId, reactions: msg.reactions });
    if (added && msg.serverId) onReactionAdded?.({ user, serverId: msg.serverId, channelId, messageId, emoji });
  });

  socket.on('toggle_pin_message', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId || !messageId) return;
    const channelMsgs = messages[channelId] || [];
    if (!canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const msg = resolveMsg(channelId, messageId);
    if (!msg) return;
    const targetServer = servers.find((s) => s.id === msg.serverId || s.channels.some((c) => c.id === channelId));
    if (targetServer && !checkServerPermission(user, targetServer, 'manage_channels')) {
      return socket.emit('server_action_error', { message: 'Mesaj sabitlemek için Kanalları Yönet yetkiniz yok.' });
    }
    msg.isPinned = !msg.isPinned;
    saveChannelMessageUpsert(channelId, channelMsgs, msg);
    emitToChannelAudience(channelId, msg.serverId, 'message_pin_updated', { channelId, messageId, isPinned: msg.isPinned });
  });

  socket.on('edit_message', ({ channelId, messageId, newContent }: { channelId: string; messageId: string; newContent: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId || !messageId) return;
    const channelMsgs = messages[channelId] || [];
    if (!canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const msg = resolveMsg(channelId, messageId);
    if (!msg || msg.author.username.toLowerCase() !== user.username.toLowerCase()) return;

    const clean = sanitizeText((newContent || '').trim()).slice(0, 4000);
    if (!clean) return;
    if (clean !== msg.content) msg.editHistory = appendBoundedEditHistory(msg.editHistory, msg.content, new Date().toISOString(), 5);
    msg.content = clean;
    msg.isEdited = true;
    saveChannelMessageUpsert(channelId, channelMsgs, msg);
    emitToChannelAudience(channelId, msg.serverId, 'message_edited', {
      channelId,
      messageId,
      content: msg.content,
      isEdited: true,
      ...(msg.editHistory ? { editHistory: msg.editHistory } : {}),
    });
  });

  socket.on('delete_message', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId || !messageId) return;
    const channelMsgs = messages[channelId] || [];
    if (!canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const idx = channelMsgs.findIndex((m) => m.id === messageId);
    const msg = idx !== -1 ? channelMsgs[idx] : findMessageById?.(channelId, messageId);
    if (!msg) return;
    const targetServer = servers.find((s) => s.id === msg.serverId || s.channels.some((c) => c.id === channelId));
    const isAuthor = msg.author.username.toLowerCase() === user.username.toLowerCase();
    const canManage = targetServer ? checkServerPermission(user, targetServer, 'manage_channels') : false;
    if (!isAuthor && !canManage && user.role !== 'admin') {
      return socket.emit('server_action_error', { message: 'Bu mesajı silmek için yetkiniz yok.' });
    }
    if (idx !== -1) channelMsgs.splice(idx, 1);
    saveChannelMessageDelete(channelId, channelMsgs, messageId);
    emitToChannelAudience(channelId, msg.serverId, 'message_deleted', { channelId, messageId });
  });

  socket.on('typing_start', ({ channelId }: { channelId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId) return;
    if (!canUserAccessChannel(user, channelId, servers, undefined, messages[channelId], groupDms)) return;
    emitToChannelAudience(channelId, undefined, 'user_typing', { channelId, username: user.username, isTyping: true }, socket.id);
  });

  socket.on('typing_stop', ({ channelId }: { channelId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId) return;
    if (!canUserAccessChannel(user, channelId, servers, undefined, messages[channelId], groupDms)) return;
    emitToChannelAudience(channelId, undefined, 'user_typing', { channelId, username: user.username, isTyping: false }, socket.id);
  });

  socket.on('toggle_forum_solved', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user || !socketEventLimiter.allow(socket.id, 'toggle_forum_solved', 20, 10_000)) return;
    const check = validatePayload<{ channelId: string; messageId: string }>(rawPayload, {
      channelId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      messageId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
    });
    if (!check.ok) return;
    const { channelId, messageId } = check.data;
    const channelMsgs = messages[channelId] || [];
    if (!canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const msg = resolveMsg(channelId, messageId);
    if (!msg || !msg.forumPost) return;

    const targetServer = findServerByChannelId(servers, channelId, msg.serverId);
    const isAuthor = msg.author.username.toLowerCase() === user.username.toLowerCase();
    const isModerator =
      user.role === 'admin' ||
      (targetServer
        ? isServerOwner(user, targetServer) ||
          checkServerPermission(user, targetServer, 'manage_channels') ||
          checkServerPermission(user, targetServer, 'manage_server')
        : false);
    if (!isAuthor && !isModerator) {
      return socket.emit('server_action_error', { message: 'Bu forum konusunun çözüm durumunu yalnızca konu sahibi veya yetkililer değiştirebilir.' });
    }

    const nextSolved = !msg.forumPost.solved;
    msg.forumPost = {
      ...msg.forumPost,
      solved: nextSolved,
      solvedAt: nextSolved ? new Date().toISOString() : undefined,
      solvedBy: nextSolved ? user.username : undefined,
    };
    saveChannelMessageUpsert(channelId, channelMsgs, msg);
    emitToChannelAudience(channelId, msg.serverId, 'forum_post_updated', { channelId, messageId, forumPost: msg.forumPost });
  });

  socket.on('vote_poll', ({ channelId, messageId, optionId }: { channelId: string; messageId: string; optionId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId || !messageId) return;
    const channelMsgs = messages[channelId];
    if (!channelMsgs || !canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const msg = channelMsgs.find((m) => m.id === messageId);
    if (!msg || !msg.poll || msg.poll.closed) return;

    if (msg.poll.closesAt) {
      const closesMs = Date.parse(msg.poll.closesAt);
      if (Number.isFinite(closesMs) && Date.now() >= closesMs) {
        msg.poll.closed = true;
        saveChannelMessageUpsert(channelId, channelMsgs, msg);
        emitToChannelAudience(channelId, msg.serverId, 'poll_updated', { channelId, messageId, poll: msg.poll });
        return;
      }
    }

    const allowMultiple = Boolean(msg.poll.allowMultiple);
    msg.poll.options.forEach((opt) => {
      const voteIdx = opt.votes.indexOf(user.username);
      if (opt.id === optionId) {
        if (voteIdx !== -1) opt.votes.splice(voteIdx, 1);
        else opt.votes.push(user.username);
      } else if (!allowMultiple && voteIdx !== -1) {
        opt.votes.splice(voteIdx, 1);
      }
    });

    let total = 0;
    msg.poll.options.forEach((o) => {
      total += o.votes.length;
    });
    msg.poll.totalVotes = total;
    saveChannelMessageUpsert(channelId, channelMsgs, msg);
    emitToChannelAudience(channelId, msg.serverId, 'poll_updated', { channelId, messageId, poll: msg.poll });
  });

  socket.on('send_thread_message', ({ channelId, parentMessageId, content }: { channelId: string; parentMessageId: string; content: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId || !parentMessageId) return;
    const clean = sanitizeText(content).trim().slice(0, 2000);
    if (!clean) return;
    const channelMsgs = messages[channelId];
    if (!channelMsgs || !canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const parent = channelMsgs.find((m) => m.id === parentMessageId);
    if (!parent) return;
    if (!parent.threadMessages) parent.threadMessages = [];
    const threadMsg = {
      id: `thr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: { id: user.id, username: user.username, avatar: user.avatar },
      content: clean,
      timestamp: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
    };
    parent.threadMessages.push(threadMsg);
    saveChannelMessageUpsert(channelId, channelMsgs, parent);
    emitToChannelAudience(channelId, parent.serverId, 'thread_message_added', { channelId, parentMessageId, threadMessage: threadMsg });
  });

  socket.on('mark_dm_read', ({ partnerUsername }: { partnerUsername: string }) => {
    const reader = activeUsers.get(socket.id);
    if (!reader || typeof partnerUsername !== 'string') return;
    const readerAcc = registeredAccounts.get(reader.username.toLowerCase());
    const readerPref = readerAcc?.readReceiptsEnabled ?? reader.readReceiptsEnabled;
    if (readerPref === false) return;
    const targetLower = partnerUsername.trim().toLowerCase();
    const targetAcc = registeredAccounts.get(targetLower);
    const readAtMs = Date.now();
    for (const [sId, u] of activeUsers.entries()) {
      if (u.username.toLowerCase() === targetLower) {
        const targetPref = targetAcc?.readReceiptsEnabled ?? u.readReceiptsEnabled;
        if (!canExchangeReadReceipt(targetPref, readerPref)) continue;
        io.to(sId).emit('dm_read_receipt', { readerUsername: reader.username, readAt: readAtMs });
      }
    }
  });

  socket.on('mark_channel_read', (rawPayload: unknown) => {
    const reader = activeUsers.get(socket.id);
    if (!reader || !socketEventLimiter.allow(socket.id, 'mark_channel_read', 60, 10_000)) return;
    const check = validatePayload<{ channelId: string; lastMessageId: string }>(rawPayload, {
      channelId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
      lastMessageId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
    });
    if (!check.ok) return;
    const { channelId: cleanCh, lastMessageId: cleanMsgId } = check.data;
    if (!canUserAccessChannel(reader, cleanCh, servers, undefined, messages[cleanCh], groupDms)) return;

    const acc = registeredAccounts.get(reader.username.toLowerCase());
    if (!acc) return;
    const cursors = acc.readCursors || {};
    if (cursors[cleanCh] !== cleanMsgId) {
      cursors[cleanCh] = cleanMsgId;
      const keys = Object.keys(cursors);
      if (keys.length > 300) delete cursors[keys[0]];
      acc.readCursors = cursors;
      saveUserReadCursor(reader.username, cleanCh, cleanMsgId, registeredAccounts);
    }

    if (cleanCh.startsWith('gdm-')) {
      const readerPref = acc.readReceiptsEnabled ?? reader.readReceiptsEnabled;
      if (readerPref !== false) {
        const room = groupDms?.find((g) => g.id === cleanCh);
        if (room) {
          const memberSet = new Set(room.members.map((m) => m.toLowerCase()));
          const readerLower = reader.username.toLowerCase();
          const readAtMs = Date.now();
          for (const [sId, u] of activeUsers.entries()) {
            const uLower = u.username.toLowerCase();
            if (uLower === readerLower || !memberSet.has(uLower)) continue;
            const targetPref = registeredAccounts.get(uLower)?.readReceiptsEnabled ?? u.readReceiptsEnabled;
            if (!canExchangeReadReceipt(targetPref, readerPref)) continue;
            io.to(sId).emit('gdm_read_receipt', { channelId: cleanCh, readerUsername: reader.username, readAt: readAtMs });
          }
        }
      }
    }
  });

  socket.on('bulk_delete_messages', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    if (user.role !== 'admin' && !socketEventLimiter.allow(socket.id, 'bulk_delete_messages', 10, 30_000)) {
      return socket.emit('server_action_error', { message: 'Çok sık toplu silme işlemi yapıyorsunuz.' });
    }
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) return;
    const raw = rawPayload as { channelId?: unknown; messageIds?: unknown };
    const channelId = typeof raw.channelId === 'string' ? raw.channelId.trim() : '';
    if (!channelId || !Array.isArray(raw.messageIds)) return;

    const targetIds = Array.from(
      new Set(raw.messageIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0 && id.length <= 120).map((id) => id.trim()))
    ).slice(0, 100);
    if (targetIds.length === 0) return;

    const channelMsgs = messages[channelId];
    if (!channelMsgs || channelMsgs.length === 0 || !canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const srv = findServerByChannelId(servers, channelId);
    const isAllowed = user.role === 'admin' || (srv && (checkServerPermission(user, srv, 'manage_channels') || checkServerPermission(user, srv, 'manage_server')));
    if (!isAllowed) return socket.emit('server_action_error', { message: 'Toplu mesaj silme için Kanalı Yönet veya Yönetici yetkiniz yok.' });

    const idSet = new Set(targetIds);
    const deletedIds: string[] = [];
    for (let i = channelMsgs.length - 1; i >= 0; i--) {
      if (idSet.has(channelMsgs[i].id)) {
        deletedIds.push(channelMsgs[i].id);
        channelMsgs.splice(i, 1);
      }
    }
    if (deletedIds.length === 0) return;
    if (saveChannelMessagesBulkDelete) saveChannelMessagesBulkDelete(channelId, channelMsgs, deletedIds);
    else for (const delId of deletedIds) saveChannelMessageDelete(channelId, channelMsgs, delId);

    emitToChannelAudience(channelId, srv?.id, 'messages_bulk_deleted', { channelId, messageIds: deletedIds });
    if (srv && recordServerAudit) {
      const ch = srv.channels.find((c) => c.id === channelId);
      recordServerAudit(srv.id, user.username, 'TOPLU_MESAJ_SILINDI', `#${ch?.name || channelId} kanalından ${deletedIds.length} mesaj toplu silindi.`, `#${ch?.name || channelId}`);
    }
  });

  socket.on(
    'create_lfg_post',
    ({ serverId, channelId, game, title, rankOrNote, maxSlots, voiceChannelId }: {
      serverId: string;
      channelId: string;
      game: string;
      title: string;
      rankOrNote?: string;
      maxSlots?: number;
      voiceChannelId?: string | null;
    }) => {
      const sender = activeUsers.get(socket.id);
      if (!sender || !serverId || !channelId) return;
      if (!socketEventLimiter.allow(socket.id, 'create_lfg_post', 6, 30_000)) return;
      if (!canUserAccessChannel(sender, channelId, servers, undefined, messages[channelId], groupDms)) return;
      const targetSrv = servers.find((s) => s.id === serverId);
      if (!targetSrv) return;
      if (!checkServerPermission(sender, targetSrv, 'send_messages')) {
        return socket.emit('message_error', { message: 'Bu kanala LFG kartı gönderme yetkiniz yok.' });
      }
      const voiceCh = voiceChannelId
        ? targetSrv.channels.find((c) => c.id === voiceChannelId && (c.type === 'voice' || c.type === 'stage'))
        : undefined;
      const lfg = createLfgData({
        game: sanitizeText(game || ''),
        title: sanitizeText(title || ''),
        rankOrNote: rankOrNote ? sanitizeText(rankOrNote) : undefined,
        maxSlots,
        voiceChannelId: voiceCh ? voiceCh.id : null,
        voiceChannelName: voiceCh?.name,
        creatorUsername: sender.username,
        creatorAvatar: sender.avatar,
      });
      if (!lfg) return;
      const msg: Message = {
        id: `msg-lfg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        serverId,
        channelId,
        author: { id: sender.id, username: sender.username, avatar: sender.avatar },
        content: `🎮 **Takım Arama (${lfg.game}):** ${lfg.title}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
        isPinned: false,
        lfg,
      };
      if (!messages[channelId]) messages[channelId] = [];
      messages[channelId].push(msg);
      saveChannelMessageUpsert(channelId, messages[channelId], msg);
      onMessageCreated?.();
      emitToChannelAudience(channelId, serverId, 'new_message', msg);
      onAfterMessageBroadcast?.({ sender, server: targetSrv, message: msg });
      onLfgCreated?.({ sender, server: targetSrv, channelId, game: lfg.game, title: lfg.title });
    }
  );

  socket.on('toggle_lfg_slot', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId || !messageId) return;
    const channelMsgs = messages[channelId];
    if (!channelMsgs || !canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const msg = channelMsgs.find((m) => m.id === messageId);
    if (!msg || !msg.lfg) return;
    const result = toggleLfgParticipant(msg.lfg, user.username, user.avatar);
    if (!result.updated) {
      if (result.reason) socket.emit('message_error', { message: result.reason });
      return;
    }
    msg.lfg = result.lfg;
    saveChannelMessageUpsert(channelId, channelMsgs, msg);
    emitToChannelAudience(channelId, msg.serverId, 'lfg_updated', { channelId, messageId, lfg: msg.lfg });
  });

  socket.on('close_lfg_post', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !channelId || !messageId) return;
    const channelMsgs = messages[channelId];
    if (!channelMsgs || !canUserAccessChannel(user, channelId, servers, undefined, channelMsgs, groupDms)) return;
    const msg = channelMsgs.find((m) => m.id === messageId);
    if (!msg || !msg.lfg || msg.lfg.closed) return;
    const srv = findServerByChannelId(servers, channelId);
    const canManage =
      msg.author.username.toLowerCase() === user.username.toLowerCase() ||
      user.role === 'admin' ||
      (srv ? checkServerPermission(user, srv, 'manage_server') : false);
    if (!canManage) return;
    msg.lfg = closeLfgData(msg.lfg);
    saveChannelMessageUpsert(channelId, channelMsgs, msg);
    emitToChannelAudience(channelId, msg.serverId, 'lfg_updated', { channelId, messageId, lfg: msg.lfg });
  });
}
