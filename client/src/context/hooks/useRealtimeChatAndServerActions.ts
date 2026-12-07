import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  Channel,
  ForumPostMeta,
  GroupDmRoom,
  Message,
  MessageAttachment,
  PollData,
  Server,
  User,
} from '../../types';
import type { MessageContextResponse, MessageSearchHit } from '../../sharedContracts';
import { parseDmChannelParticipants } from '../../utils/dmChannel';
import { encryptGroupDmMessage, getCachedGroupSenderKey } from '../../utils/groupE2ee';

interface PendingMessagePayload {
  serverId: string;
  channelId: string;
  content: string;
  attachments?: MessageAttachment[];
  replyTo?: { id: string; username: string; content: string };
  forumPost?: ForumPostMeta;
  ttlSeconds?: number;
}

interface UseRealtimeChatAndServerActionsParams {
  socket: Socket | null;
  isAuthenticated: boolean;
  currentUserRef: MutableRefObject<User | null>;
  servers: Server[];
  serversRef: MutableRefObject<Server[]>;
  activeServer: Server | null;
  activeChannel: Channel | null;
  activeChannelId: string;
  activeGroupDm: GroupDmRoom | null;
  onlineUsersRef: MutableRefObject<User[]>;
  messagesMapRef: MutableRefObject<Record<string, Message[]>>;
  pendingMessageQueueRef: MutableRefObject<PendingMessagePayload[]>;
  setActiveDMUser: Dispatch<SetStateAction<User | null>>;
  setActiveGroupDmId: Dispatch<SetStateAction<string | null>>;
  setActiveServerId: Dispatch<SetStateAction<string>>;
  setActiveChannelId: Dispatch<SetStateAction<string>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setMentionCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setMessagesMap: Dispatch<SetStateAction<Record<string, Message[]>>>;
  setHasMoreMessages: Dispatch<SetStateAction<Record<string, boolean>>>;
  setIsLoadingOlderMessages: Dispatch<SetStateAction<boolean>>;
  setPendingJumpTarget: Dispatch<SetStateAction<{ channelId: string; messageId: string } | null>>;
  openDirectMessage: (user: User) => void;
  enqueueOfflineMessage: (
    serverId: string,
    channelId: string,
    content: string,
    replyTo?: { id: string; username: string; content: string }
  ) => void;
  requestGroupE2eeKeys: (groupId: string) => void;
}

export function useRealtimeChatAndServerActions({
  socket,
  isAuthenticated,
  currentUserRef,
  servers,
  serversRef,
  activeServer,
  activeChannel,
  activeChannelId,
  activeGroupDm,
  onlineUsersRef,
  messagesMapRef,
  pendingMessageQueueRef,
  setActiveDMUser,
  setActiveGroupDmId,
  setActiveServerId,
  setActiveChannelId,
  setUnreadCounts,
  setMentionCounts,
  setMessagesMap,
  setHasMoreMessages,
  setIsLoadingOlderMessages,
  setPendingJumpTarget,
  openDirectMessage,
  enqueueOfflineMessage,
  requestGroupE2eeKeys,
}: UseRealtimeChatAndServerActionsParams) {
  const selectServer = (serverId: string) => {
    if (serverId !== 'direct-messages') {
      setActiveDMUser(null);
      setActiveGroupDmId(null);
    }
    setActiveServerId(serverId);
    const server = servers.find((s) => s.id === serverId) || serversRef.current.find((s) => s.id === serverId);
    if (server) {
      const firstTextCh = server.channels.find((c) => c.type !== 'voice');
      if (firstTextCh) setActiveChannelId(firstTextCh.id);
    }
  };

  const selectChannel = (channelId: string) => {
    setActiveChannelId(channelId);
    setUnreadCounts((prev) => {
      if (!prev[channelId]) return prev;
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
    setMentionCounts((prev) => {
      if (!prev[channelId]) return prev;
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
  };

  const sendMessage = (
    content: string,
    attachments?: MessageAttachment[],
    replyTo?: { id: string; username: string; content: string },
    options?: { forumPost?: ForumPostMeta; ttlSeconds?: number }
  ) => {
    if (!activeServer || !activeChannel) return;
    const basePayload: PendingMessagePayload = {
      serverId: activeServer.id,
      channelId: activeChannel.id,
      content,
      attachments,
      replyTo,
      ...(options?.forumPost ? { forumPost: options.forumPost } : {}),
      ...(options?.ttlSeconds && options.ttlSeconds > 0 ? { ttlSeconds: options.ttlSeconds } : {}),
    };
    if (!socket || !socket.connected || !isAuthenticated) {
      if (attachments && attachments.length > 0) {
        pendingMessageQueueRef.current.push(basePayload);
      } else if (content.trim()) {
        enqueueOfflineMessage(activeServer.id, activeChannel.id, content, replyTo);
      }
      return;
    }

    if (activeChannel.id.startsWith('gdm-') && activeGroupDm?.e2eeEnabled && content.trim()) {
      const epoch = activeGroupDm.e2eeEpoch || 1;
      const groupKey = getCachedGroupSenderKey(activeGroupDm.id, epoch);
      if (groupKey) {
        void encryptGroupDmMessage(content, epoch, groupKey).then((cipher) => {
          socket.emit('send_message', {
            ...basePayload,
            content: cipher || content,
          });
        });
        return;
      }
      requestGroupE2eeKeys(activeGroupDm.id);
    }

    socket.emit('send_message', basePayload);
  };

  const forwardMessage = useCallback(
    (sourceChannelId: string, messageId: string, targetChannelId: string, targetServerId?: string) => {
      if (!socket || !sourceChannelId || !messageId || !targetChannelId) return;
      socket.emit('forward_message', { sourceChannelId, messageId, targetChannelId, targetServerId });
    },
    [socket]
  );

  const markDmRead = useCallback(
    (partnerUsername: string) => {
      if (!socket || !socket.connected || !partnerUsername) return;
      socket.emit('mark_dm_read', { partnerUsername });
    },
    [socket]
  );

  const requestOlderMessages = useCallback(
    (channelId: string) => {
      if (!socket || !socket.connected || !channelId) return;
      const list = messagesMapRef.current[channelId] || [];
      const beforeId = list.length > 0 ? list[0].id : undefined;
      setIsLoadingOlderMessages(true);
      socket.emit('request_older_messages', { channelId, beforeId, limit: 50 });
    },
    [socket, messagesMapRef, setIsLoadingOlderMessages]
  );

  const searchServerMessages = useCallback(
    (query: string, channelId?: string) => {
      return new Promise<MessageSearchHit[]>((resolve) => {
        const cleanQuery = query.trim();
        if (!socket || !socket.connected || !cleanQuery) {
          resolve([]);
          return;
        }
        let settled = false;
        const done = (results: MessageSearchHit[]) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          socket.off('server_search_results', handler);
          resolve(results);
        };
        const handler = (res: { query?: string; results?: MessageSearchHit[] }) => {
          if (res?.query && res.query !== cleanQuery) return;
          done(Array.isArray(res?.results) ? res.results : []);
        };
        const timer = window.setTimeout(() => done([]), 6000);
        socket.on('server_search_results', handler);
        socket.emit('search_messages_server', { query: cleanQuery, ...(channelId ? { channelId } : {}) });
      });
    },
    [socket]
  );

  const requestMessageContext = useCallback(
    (channelId: string, messageId: string, radius = 25) => {
      return new Promise<MessageContextResponse>((resolve) => {
        const emptyRes: MessageContextResponse = {
          channelId,
          targetMessageId: messageId,
          messages: [],
          hasMoreBefore: false,
          hasMoreAfter: false,
          found: false,
        };
        if (!socket || !socket.connected || !channelId || !messageId) {
          resolve(emptyRes);
          return;
        }
        let settled = false;
        const done = (res: MessageContextResponse) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          socket.off('message_context_response', handler);
          if (res.found && Array.isArray(res.messages) && res.messages.length > 0) {
            setMessagesMap((prev) => {
              const existing = prev[channelId] || [];
              const byId = new Map<string, Message>();
              for (const m of existing) byId.set(m.id, m);
              for (const m of res.messages as unknown as Message[]) byId.set(m.id, m);
              const merged = Array.from(byId.values()).sort((a, b) => {
                const orderTs = (m: Message) => {
                  const match = /^msg-(\d+)/.exec(m.id);
                  if (match) return Number(match[1]);
                  const parsed = Date.parse(m.timestamp);
                  return Number.isFinite(parsed) ? parsed : 0;
                };
                return orderTs(a) - orderTs(b);
              });
              return { ...prev, [channelId]: merged };
            });
            setHasMoreMessages((prev) => ({ ...prev, [channelId]: Boolean(res.hasMoreBefore) }));
          }
          resolve(res);
        };
        const handler = (res: MessageContextResponse) => {
          if (res?.channelId === channelId && res?.targetMessageId === messageId) {
            done(res);
          }
        };
        const timer = window.setTimeout(() => done(emptyRes), 6000);
        socket.on('message_context_response', handler);
        socket.emit('request_message_context', { channelId, messageId, radius });
      });
    },
    [socket, setMessagesMap, setHasMoreMessages]
  );

  const jumpToMessage = useCallback(
    async (channelId: string, messageId: string): Promise<boolean> => {
      if (!channelId || !messageId) return false;
      const me = currentUserRef.current;

      if (channelId.startsWith('dm-')) {
        const pair = parseDmChannelParticipants(channelId);
        const partnerName = pair?.find((p) => p !== me?.username.toLowerCase()) || pair?.[0];
        if (partnerName) {
          const onlinePartner = onlineUsersRef.current.find((u) => u.username.toLowerCase() === partnerName);
          if (onlinePartner) {
            openDirectMessage(onlinePartner);
          } else {
            setActiveDMUser({
              id: partnerName,
              username: partnerName,
              role: 'user',
              avatar: '👤',
              status: 'offline',
              isMuted: false,
              isDeafened: false,
              isSpeaking: false,
            });
            setActiveServerId('direct-messages');
            setActiveChannelId(channelId);
          }
        } else {
          setActiveServerId('direct-messages');
          setActiveChannelId(channelId);
        }
      } else {
        const srv = serversRef.current.find((s) => s.channels.some((c) => c.id === channelId));
        if (srv) {
          setActiveDMUser(null);
          setActiveServerId(srv.id);
          setActiveChannelId(channelId);
        }
      }

      const loadedAlready = (messagesMapRef.current[channelId] || []).some((m) => m.id === messageId);
      if (!loadedAlready) {
        await requestMessageContext(channelId, messageId, 25);
      }
      setPendingJumpTarget({ channelId, messageId });
      return true;
    },
    [
      currentUserRef,
      onlineUsersRef,
      openDirectMessage,
      setActiveDMUser,
      setActiveServerId,
      setActiveChannelId,
      serversRef,
      messagesMapRef,
      requestMessageContext,
      setPendingJumpTarget,
    ]
  );

  const editMessage = useCallback(
    (messageId: string, newContent: string) => {
      if (!socket || !activeChannelId) return;
      socket.emit('edit_message', { channelId: activeChannelId, messageId, newContent });
    },
    [socket, activeChannelId]
  );

  const deleteMessage = useCallback(
    (messageId: string) => {
      if (!socket || !activeChannelId) return;
      socket.emit('delete_message', { channelId: activeChannelId, messageId });
    },
    [socket, activeChannelId]
  );

  const bulkDeleteMessages = useCallback(
    (channelId: string, messageIds: string[]) => {
      if (!socket || !channelId || !Array.isArray(messageIds) || messageIds.length === 0) return;
      socket.emit('bulk_delete_messages', { channelId, messageIds });
    },
    [socket]
  );

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      if (!socket || !activeChannelId) return;
      socket.emit(isTyping ? 'typing_start' : 'typing_stop', { channelId: activeChannelId });
    },
    [socket, activeChannelId]
  );

  const addReaction = useCallback(
    (messageId: string, emoji: string) => {
      if (!socket || !activeChannel) return;
      socket.emit('add_reaction', { channelId: activeChannel.id, messageId, emoji });
    },
    [socket, activeChannel]
  );

  const togglePinMessage = useCallback(
    (messageId: string) => {
      if (!socket || !activeChannel) return;
      socket.emit('toggle_pin_message', { channelId: activeChannel.id, messageId });
    },
    [socket, activeChannel]
  );

  const toggleForumSolved = useCallback(
    (channelId: string, messageId: string) => {
      if (!socket || !channelId || !messageId) return;
      socket.emit('toggle_forum_solved', { channelId, messageId });
    },
    [socket]
  );

  const createPoll = useCallback(
    (
      question: string,
      options: string[],
      config?: { allowMultiple?: boolean; isAnonymous?: boolean; durationMinutes?: number }
    ) => {
      if (!socket || !activeServer || !activeChannel) return;
      const closesAt =
        config?.durationMinutes && config.durationMinutes > 0
          ? new Date(Date.now() + config.durationMinutes * 60_000).toISOString()
          : undefined;
      const poll: PollData = {
        question,
        options: options.map((opt, i) => ({
          id: `opt-${i + 1}-${Date.now()}`,
          text: opt,
          votes: [],
        })),
        closed: false,
        totalVotes: 0,
        ...(config?.allowMultiple ? { allowMultiple: true } : {}),
        ...(config?.isAnonymous ? { isAnonymous: true } : {}),
        ...(closesAt ? { closesAt } : {}),
      };
      socket.emit('send_message', {
        serverId: activeServer.id,
        channelId: activeChannel.id,
        content: `📊 **Anket:** ${question}`,
        attachments: [],
        poll,
      });
    },
    [socket, activeServer, activeChannel]
  );

  const votePoll = useCallback(
    (messageId: string, optionId: string) => {
      if (!socket || !activeChannel) return;
      socket.emit('vote_poll', { channelId: activeChannel.id, messageId, optionId });
    },
    [socket, activeChannel]
  );

  const createLfgPost = useCallback(
    (payload: {
      game: string;
      title: string;
      rankOrNote?: string;
      maxSlots?: number;
      voiceChannelId?: string | null;
    }) => {
      if (!socket || !activeServer || !activeChannel) return;
      socket.emit('create_lfg_post', {
        serverId: activeServer.id,
        channelId: activeChannel.id,
        ...payload,
      });
    },
    [socket, activeServer, activeChannel]
  );

  const toggleLfgSlot = useCallback(
    (messageId: string) => {
      if (!socket || !activeChannel) return;
      socket.emit('toggle_lfg_slot', { channelId: activeChannel.id, messageId });
    },
    [socket, activeChannel]
  );

  const closeLfgPost = useCallback(
    (messageId: string) => {
      if (!socket || !activeChannel) return;
      socket.emit('close_lfg_post', { channelId: activeChannel.id, messageId });
    },
    [socket, activeChannel]
  );

  const createGiveaway = useCallback(
    (prize: string, durationMs: number, winnerCount = 1) => {
      if (!socket || !activeChannel) return;
      socket.emit('giveaway_create', {
        channelId: activeChannel.id,
        prize,
        durationMs,
        winnerCount,
      });
    },
    [socket, activeChannel]
  );

  const toggleGiveawayEntry = useCallback(
    (giveawayId: string) => {
      socket?.emit('giveaway_toggle_entry', { giveawayId });
    },
    [socket]
  );

  const rerollGiveaway = useCallback(
    (giveawayId: string) => {
      socket?.emit('giveaway_reroll', { giveawayId });
    },
    [socket]
  );

  const boostServer = useCallback(
    (serverId: string) => {
      if (!socket || !serverId) return;
      socket.emit('boost_server', { serverId });
    },
    [socket]
  );

  const sendThreadMessage = useCallback(
    (channelId: string, parentMessageId: string, content: string) => {
      socket?.emit('send_thread_message', { channelId, parentMessageId, content });
    },
    [socket]
  );

  const clearChannelMessages = useCallback(
    (serverId: string, channelId: string, count: number) => {
      socket?.emit('clear_channel_messages', { serverId, channelId, count });
    },
    [socket]
  );

  const createServerEvent = useCallback(
    (
      serverId: string,
      data: { title: string; description?: string; startTime: string; voiceChannelId?: string | null }
    ) => {
      socket?.emit('create_server_event', { serverId, ...data });
    },
    [socket]
  );

  const rsvpServerEvent = useCallback(
    (serverId: string, eventId: string) => {
      socket?.emit('rsvp_server_event', { serverId, eventId });
    },
    [socket]
  );

  const deleteServerEvent = useCallback(
    (serverId: string, eventId: string) => {
      socket?.emit('delete_server_event', { serverId, eventId });
    },
    [socket]
  );

  return {
    selectServer,
    selectChannel,
    sendMessage,
    forwardMessage,
    markDmRead,
    requestOlderMessages,
    searchServerMessages,
    requestMessageContext,
    jumpToMessage,
    editMessage,
    deleteMessage,
    bulkDeleteMessages,
    sendTyping,
    addReaction,
    togglePinMessage,
    toggleForumSolved,
    createPoll,
    votePoll,
    createLfgPost,
    toggleLfgSlot,
    closeLfgPost,
    createGiveaway,
    toggleGiveawayEntry,
    rerollGiveaway,
    boostServer,
    sendThreadMessage,
    clearChannelMessages,
    createServerEvent,
    rsvpServerEvent,
    deleteServerEvent,
  };
}
