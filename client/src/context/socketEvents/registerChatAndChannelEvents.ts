import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  Channel,
  ForumPostMeta,
  GiveawayData,
  GroupDmRoom,
  LfgPostData,
  Message,
  PollData,
  Server,
  ThreadMessage,
  User,
} from '../../types';
import { setChannelTypingState } from '../PresenceStore';
import { cacheChannelMessages } from '../../utils/offlineCacheDb';
import { clearDraft, setDraft } from '../../utils/channelDrafts';
import { isE2eeCiphertext } from '../../utils/e2ee';
import { isGroupE2eeCiphertext } from '../../utils/groupE2ee';
import { getTargetNotificationPref, NotificationLevel, shouldNotifyForMessage, shouldShowUnreadForChannel } from '../../utils/notificationPrefs';
import { findMatchedKeywords } from '../../utils/keywordAlerts';
import { getStoredAuthToken, isCapacitorRuntime, resolveBackendBaseUrl } from '../../utils/authFetch';
import { showNativeAndroidChatNotification } from '../../utils/mobileVoiceBridge';
import { playTeamSpeakChime, sendDesktopNotification } from '../../utils/tsSoundEffects';
import { applyAudioBitrate } from '../../utils/voiceSoundAndBitrate';
import { appToast } from '../../utils/appDialogs';

export interface RegisterChatAndChannelEventsParams {
  newSocket: Socket;
  currentUserRef: MutableRefObject<User | null>;
  onlineUsersRef: MutableRefObject<User[]>;
  serversRef: MutableRefObject<Server[]>;
  activeChannelIdRef: MutableRefObject<string>;
  currentServerHostRef: MutableRefObject<string>;
  keywordAlertsRef: MutableRefObject<string[]>;
  notificationPrefsRef: MutableRefObject<Record<string, NotificationLevel>>;
  desktopNotificationsRef: MutableRefObject<boolean>;
  tsSoundEffectsRef: MutableRefObject<boolean>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  setGroupDms: Dispatch<SetStateAction<GroupDmRoom[]>>;
  setActiveGroupDmId: Dispatch<SetStateAction<string | null>>;
  setActiveDMUser: Dispatch<SetStateAction<User | null>>;
  setActiveServerId: Dispatch<SetStateAction<string>>;
  setActiveChannelId: Dispatch<SetStateAction<string>>;
  setIsLoadingOlderMessages: Dispatch<SetStateAction<boolean>>;
  setHasMoreMessages: Dispatch<SetStateAction<Record<string, boolean>>>;
  setMessagesMap: Dispatch<SetStateAction<Record<string, Message[]>>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setUnreadDMByUser: Dispatch<SetStateAction<Record<string, number>>>;
  setMentionCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setDmReadReceipts: Dispatch<SetStateAction<Record<string, number>>>;
  setGdmReadReceipts: Dispatch<SetStateAction<Record<string, Record<string, number>>>>;
  setServers: Dispatch<SetStateAction<Server[]>>;
}

export function registerChatAndChannelEvents({
  newSocket,
  currentUserRef,
  onlineUsersRef,
  serversRef,
  activeChannelIdRef,
  currentServerHostRef,
  keywordAlertsRef,
  notificationPrefsRef,
  desktopNotificationsRef,
  tsSoundEffectsRef,
  peerConnectionsRef,
  setGroupDms,
  setActiveGroupDmId,
  setActiveDMUser,
  setActiveServerId,
  setActiveChannelId,
  setIsLoadingOlderMessages,
  setHasMoreMessages,
  setMessagesMap,
  setUnreadCounts,
  setUnreadDMByUser,
  setMentionCounts,
  setDmReadReceipts,
  setGdmReadReceipts,
  setServers,
}: RegisterChatAndChannelEventsParams) {
  newSocket.on('group_dms_updated', (rooms: GroupDmRoom[]) => {
    if (!Array.isArray(rooms)) return;
    setGroupDms(rooms);
    setActiveGroupDmId((curr) => (curr && !rooms.some((r) => r.id === curr) ? null : curr));
  });

  newSocket.on('group_dm_created', ({ room }: { room?: GroupDmRoom }) => {
    if (!room) return;
    setGroupDms((prev) => (prev.some((g) => g.id === room.id) ? prev : [...prev, room]));
    setActiveDMUser(null);
    setActiveGroupDmId(room.id);
    setActiveServerId('direct-messages');
    setActiveChannelId(room.id);
  });

  newSocket.on(
    'older_messages_loaded',
    ({ channelId, messages: olderMsgs, hasMore }: { channelId: string; messages: Message[]; hasMore: boolean }) => {
      setIsLoadingOlderMessages(false);
      if (!channelId) return;
      setHasMoreMessages((prev) => ({ ...prev, [channelId]: Boolean(hasMore) }));
      if (!Array.isArray(olderMsgs) || olderMsgs.length === 0) return;
      setMessagesMap((prev) => {
        const existing = prev[channelId] || [];
        const existingIds = new Set(existing.map((m) => m.id));
        const uniqueOlder = olderMsgs.filter((m) => !existingIds.has(m.id));
        return {
          ...prev,
          [channelId]: [...uniqueOlder, ...existing],
        };
      });
    }
  );

  newSocket.on('new_message', (msg: Message) => {
    setMessagesMap((prev) => {
      const nextList = [...(prev[msg.channelId] || []), msg];
      void cacheChannelMessages(msg.channelId, nextList);
      return {
        ...prev,
        [msg.channelId]: nextList,
      };
    });

    const isMention = Boolean(
      currentUserRef.current &&
        msg.content &&
        msg.content.toLowerCase().includes('@' + currentUserRef.current.username.toLowerCase())
    );
    const isFromOther = msg.author?.username !== currentUserRef.current?.username;
    const matchedKws = isFromOther ? findMatchedKeywords(msg.content, keywordAlertsRef.current) : [];
    const isDM = msg.channelId.startsWith('dm-');
    const notifLevel = getTargetNotificationPref(notificationPrefsRef.current, msg.channelId, msg.serverId);

    if (matchedKws.length > 0 && currentUserRef.current?.status !== 'dnd') {
      appToast(`🔔 Anahtar kelime (${matchedKws[0]}): ${msg.author?.username || 'Üye'}`, 'info');
      if (tsSoundEffectsRef.current) {
        playTeamSpeakChime('levelup');
      }
    }

    if (
      msg.channelId !== activeChannelIdRef.current &&
      isFromOther &&
      shouldShowUnreadForChannel({ level: notifLevel, isMention: isMention || matchedKws.length > 0 })
    ) {
      setUnreadCounts((prev) => ({
        ...prev,
        [msg.channelId]: (prev[msg.channelId] || 0) + 1,
      }));
      if (isDM && msg.author?.username) {
        const uname = msg.author.username.toLowerCase();
        setUnreadDMByUser((prev) => ({
          ...prev,
          [uname]: (prev[uname] || 0) + 1,
        }));
      }
      if (isMention) {
        setMentionCounts((prev) => ({
          ...prev,
          [msg.channelId]: (prev[msg.channelId] || 0) + 1,
        }));
      }
    }

    if (
      desktopNotificationsRef.current &&
      currentUserRef.current &&
      currentUserRef.current.status !== 'dnd' &&
      msg.author?.id !== currentUserRef.current.id &&
      shouldNotifyForMessage({ level: notifLevel, isMention, isDM })
    ) {
      if (isMention || isDM) {
        const isEncryptedBody = isE2eeCiphertext(msg.content) || isGroupE2eeCiphertext(msg.content);
        const safeNotifTitle = isDM
          ? `Direkt Mesaj (@${msg.author.username})`
          : `@${msg.author.username} senden bahsetti`;
        const safeNotifBody = isEncryptedBody
          ? '🔒 Şifreli bir mesaj gönderdi'
          : msg.content || 'Yeni bir ek veya mesaj paylaşıldı';

        if (isCapacitorRuntime() && typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          const targetType: 'channel' | 'dm' | 'group_dm' = msg.channelId.startsWith('gdm-')
            ? 'group_dm'
            : isDM
            ? 'dm'
            : 'channel';
          showNativeAndroidChatNotification({
            title: safeNotifTitle,
            body: safeNotifBody,
            targetType,
            targetId: msg.channelId,
            serverId: msg.serverId,
            serverHost: resolveBackendBaseUrl(currentServerHostRef.current),
            sessionToken: getStoredAuthToken() || '',
            allowQuickReply: !isEncryptedBody,
          });
        }

        sendDesktopNotification(safeNotifTitle, safeNotifBody, '💬', () => {
          if (isDM) {
            const senderUser = onlineUsersRef.current.find(
              (u) => u.id === msg.author?.id || u.username.toLowerCase() === msg.author?.username?.toLowerCase()
            );
            if (senderUser) setActiveDMUser(senderUser);
            setActiveServerId('direct-messages');
          } else {
            const srv = serversRef.current.find(
              (s) => s.id === msg.serverId || s.channels.some((c) => c.id === msg.channelId)
            );
            if (srv) {
              setActiveDMUser(null);
              setActiveServerId(srv.id);
            }
          }
          setActiveChannelId(msg.channelId);
          setUnreadCounts((prev) => {
            if (!prev[msg.channelId]) return prev;
            const next = { ...prev };
            delete next[msg.channelId];
            return next;
          });
        });
      }
    }
  });

  newSocket.on('dm_read_receipt', ({ readerUsername, readAt }: { readerUsername: string; readAt: number | string }) => {
    if (!readerUsername) return;
    const readTs = typeof readAt === 'number' ? readAt : Date.parse(String(readAt)) || Date.now();
    setDmReadReceipts((prev) => ({
      ...prev,
      [readerUsername]: Math.max(prev[readerUsername] || 0, readTs),
    }));
  });

  newSocket.on(
    'gdm_read_receipt',
    ({ channelId, readerUsername, readAt }: { channelId: string; readerUsername: string; readAt: number | string }) => {
      if (!channelId || !readerUsername) return;
      const readTs = typeof readAt === 'number' ? readAt : Date.parse(String(readAt)) || Date.now();
      setGdmReadReceipts((prev) => ({
        ...prev,
        [channelId]: {
          ...(prev[channelId] || {}),
          [readerUsername]: Math.max(prev[channelId]?.[readerUsername] || 0, readTs),
        },
      }));
    }
  );

  newSocket.on(
    'message_edited',
    ({
      channelId,
      messageId,
      content,
      isEdited,
      editHistory,
    }: {
      channelId: string;
      messageId: string;
      content: string;
      isEdited: boolean;
      editHistory?: Array<{ content: string; editedAt: string }>;
    }) => {
      setMessagesMap((prev) => {
        const channelList = prev[channelId];
        if (!channelList) return prev;
        return {
          ...prev,
          [channelId]: channelList.map((m) =>
            m.id === messageId ? { ...m, content, isEdited, ...(editHistory ? { editHistory } : {}) } : m
          ),
        };
      });
    }
  );

  newSocket.on(
    'message_transcript_updated',
    ({ channelId, messageId, transcript }: { channelId: string; messageId: string; transcript: string }) => {
      setMessagesMap((prev) => {
        const channelList = prev[channelId];
        if (!channelList) return prev;
        return {
          ...prev,
          [channelId]: channelList.map((m) => (m.id === messageId ? { ...m, transcript } : m)),
        };
      });
    }
  );

  newSocket.on('giveaway_updated', (gw: GiveawayData) => {
    if (!gw || !gw.channelId || !gw.messageId) return;
    setMessagesMap((prev) => {
      const channelList = prev[gw.channelId];
      if (!channelList) return prev;
      return {
        ...prev,
        [gw.channelId]: channelList.map((m) => (m.id === gw.messageId ? { ...m, giveaway: gw } : m)),
      };
    });
  });

  newSocket.on('message_deleted', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    setMessagesMap((prev) => {
      const channelList = prev[channelId];
      if (!channelList) return prev;
      return {
        ...prev,
        [channelId]: channelList.filter((m) => m.id !== messageId),
      };
    });
  });

  newSocket.on('messages_bulk_deleted', ({ channelId, messageIds }: { channelId: string; messageIds: string[] }) => {
    const idSet = new Set(Array.isArray(messageIds) ? messageIds : []);
    if (idSet.size === 0) return;
    setMessagesMap((prev) => {
      const channelList = prev[channelId];
      if (!channelList) return prev;
      return {
        ...prev,
        [channelId]: channelList.filter((m) => !idSet.has(m.id)),
      };
    });
  });

  newSocket.on(
    'thread_message_added',
    ({ channelId, parentMessageId, threadMessage }: { channelId: string; parentMessageId: string; threadMessage: ThreadMessage }) => {
      setMessagesMap((prev) => {
        const channelList = prev[channelId];
        if (!channelList) return prev;
        return {
          ...prev,
          [channelId]: channelList.map((m) =>
            m.id === parentMessageId ? { ...m, threadMessages: [...(m.threadMessages || []), threadMessage] } : m
          ),
        };
      });
    }
  );

  newSocket.on('channel_messages_cleared', ({ channelId, messages: updatedMsgs }: { channelId: string; messages: Message[] }) => {
    setMessagesMap((prev) => ({
      ...prev,
      [channelId]: updatedMsgs,
    }));
  });

  newSocket.on(
    'channel_messages_purged',
    ({ channelId, remainingMessages }: { channelId: string; remainingMessages: Message[] }) => {
      setMessagesMap((prev) => ({
        ...prev,
        [channelId]: remainingMessages || [],
      }));
    }
  );

  newSocket.on('user_typing', ({ channelId, username, isTyping }: { channelId: string; username: string; isTyping: boolean }) => {
    setChannelTypingState(channelId, username, isTyping);
  });

  newSocket.on(
    'message_reaction_updated',
    ({ channelId, messageId, reactions }: { channelId: string; messageId: string; reactions: Record<string, string[]> }) => {
      setMessagesMap((prev) => {
        const channelList = prev[channelId];
        if (!channelList) return prev;
        return {
          ...prev,
          [channelId]: channelList.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
        };
      });
    }
  );

  newSocket.on(
    'message_pin_updated',
    ({ channelId, messageId, isPinned }: { channelId: string; messageId: string; isPinned: boolean }) => {
      setMessagesMap((prev) => {
        const channelList = prev[channelId];
        if (!channelList) return prev;
        return {
          ...prev,
          [channelId]: channelList.map((m) => (m.id === messageId ? { ...m, isPinned } : m)),
        };
      });
    }
  );

  newSocket.on('poll_updated', ({ channelId, messageId, poll }: { channelId: string; messageId: string; poll: PollData }) => {
    setMessagesMap((prev) => {
      const channelList = prev[channelId];
      if (!channelList) return prev;
      return {
        ...prev,
        [channelId]: channelList.map((m) => (m.id === messageId ? { ...m, poll } : m)),
      };
    });
  });

  newSocket.on('lfg_updated', ({ channelId, messageId, lfg }: { channelId: string; messageId: string; lfg: LfgPostData }) => {
    setMessagesMap((prev) => {
      const channelList = prev[channelId];
      if (!channelList) return prev;
      return {
        ...prev,
        [channelId]: channelList.map((m) => (m.id === messageId ? { ...m, lfg } : m)),
      };
    });
  });

  newSocket.on('boost_server_response', (res: { success: boolean; error?: string; tier?: number; activeBoostCount?: number }) => {
    if (res.success) {
      appToast(`Sunucu takviye edildi! (Seviye ${res.tier ?? 0} · ${res.activeBoostCount ?? 1} Boost)`, 'success');
    } else if (res.error) {
      appToast(res.error, 'error');
    }
  });

  newSocket.on('forum_post_updated', ({ channelId, messageId, forumPost }: { channelId: string; messageId: string; forumPost: ForumPostMeta }) => {
    setMessagesMap((prev) => {
      const channelList = prev[channelId];
      if (!channelList) return prev;
      return {
        ...prev,
        [channelId]: channelList.map((m) => (m.id === messageId ? { ...m, forumPost } : m)),
      };
    });
  });

  newSocket.on('channel_created', ({ serverId, channel }: { serverId: string; channel: Channel }) => {
    setServers((prev) =>
      prev.map((s) => (s.id === serverId ? { ...s, channels: [...s.channels, channel] } : s))
    );
  });

  newSocket.on('channel_updated', ({ serverId, channel }: { serverId: string; channel: Channel }) => {
    setServers((prev) =>
      prev.map((s) =>
        s.id === serverId ? { ...s, channels: s.channels.map((c) => (c.id === channel.id ? channel : c)) } : s
      )
    );
  });

  newSocket.on('channel_deleted', ({ serverId, channelId }: { serverId: string; channelId: string }) => {
    setServers((prev) =>
      prev.map((s) =>
        s.id === serverId ? { ...s, channels: s.channels.filter((c) => c.id !== channelId) } : s
      )
    );
  });

  newSocket.on('server_created', (newServer: Server) => {
    setServers((prev) => (prev.some((s) => s.id === newServer.id) ? prev : [...prev, newServer]));
    setActiveDMUser(null);
    setActiveGroupDmId(null);
    setActiveServerId(newServer.id);
    const firstText = newServer.channels.find((c) => c.type !== 'voice');
    if (firstText) setActiveChannelId(firstText.id);
  });

  newSocket.on('server_updated', (updatedServer: Server) => {
    setServers((prev) => prev.map((s) => (s.id === updatedServer.id ? updatedServer : s)));
    if (updatedServer.bitrateKbps) {
      peerConnectionsRef.current.forEach((pc) => {
        applyAudioBitrate(pc, updatedServer.bitrateKbps!);
      });
    }
  });

  const handleServerRemoval = (removedId: string) => {
    if (!removedId) return;
    setServers((prev) => {
      const remaining = prev.filter((s) => s.id !== removedId);
      serversRef.current = remaining;
      setActiveServerId((curr) => {
        if (curr !== removedId) return curr;
        if (remaining.length > 0) {
          const nextSrv = remaining[0];
          const firstText = nextSrv.channels.find((c) => c.type !== 'voice');
          setActiveChannelId(firstText?.id || '');
          return nextSrv.id;
        }
        setActiveChannelId('');
        return 'direct-messages';
      });
      return remaining;
    });
  };

  newSocket.on('server_deleted', (payload: { serverId: string } | string) => {
    handleServerRemoval(typeof payload === 'string' ? payload : payload?.serverId);
  });

  newSocket.on('server_removed', (payload: { serverId: string } | string) => {
    handleServerRemoval(typeof payload === 'string' ? payload : payload?.serverId);
  });

  newSocket.on('servers_updated', (updatedServers: Server[]) => {
    setServers(updatedServers);
  });

  newSocket.on('server_action_error', ({ message }: { message: string }) => {
    appToast(message, 'error');
  });

  newSocket.on('chat_flood_error', ({ message }: { message: string }) => {
    appToast(`⚠️ ${message}`, 'warning');
  });

  newSocket.on('file_security_error', ({ message }: { message: string }) => {
    appToast(`🛡️ ${message}`, 'error');
  });

  newSocket.on('message_draft_synced', (payload: { channelId?: string; text?: string }) => {
    if (!payload?.channelId) return;
    if (typeof payload.text === 'string' && payload.text.trim()) {
      setDraft(payload.channelId, payload.text, true);
    } else {
      clearDraft(payload.channelId, true);
    }
  });
}
