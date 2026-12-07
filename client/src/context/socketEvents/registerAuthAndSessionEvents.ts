import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type { ForumPostMeta, GroupDmRoom, Message, MessageAttachment, Server, User } from '../../types';
import { cacheChannelMessages } from '../../utils/offlineCacheDb';
import { appToast } from '../../utils/appDialogs';

interface PendingQueuedMessage {
  serverId: string;
  channelId: string;
  content: string;
  attachments?: MessageAttachment[];
  replyTo?: { id: string; username: string; content: string };
  forumPost?: ForumPostMeta;
  ttlSeconds?: number;
}

export interface RegisterAuthAndSessionEventsParams {
  newSocket: Socket;
  backendUrl: string;
  isNativeApp: boolean;
  savedAuth: string | null;
  currentUserRef: MutableRefObject<User | null>;
  lastVoiceChannelIdRef: MutableRefObject<string | null>;
  pendingMessageQueueRef: MutableRefObject<PendingQueuedMessage[]>;
  readCursorsRef: MutableRefObject<Record<string, string>>;
  setConnectionState: (next: 'connected' | 'reconnecting' | 'disconnected') => void;
  setIsAuthenticated: Dispatch<SetStateAction<boolean>>;
  setCurrentUser: Dispatch<SetStateAction<User | null>>;
  setShouldAutoOpenExplore: Dispatch<SetStateAction<boolean>>;
  setConnectedVoiceChannelId: Dispatch<SetStateAction<string | null>>;
  setNewIpAlert: Dispatch<SetStateAction<{ ip: string; timestamp: string } | null>>;
  setServers: Dispatch<SetStateAction<Server[]>>;
  setGroupDms: Dispatch<SetStateAction<GroupDmRoom[]>>;
  setOnlineUsers: Dispatch<SetStateAction<User[]>>;
  setMessagesMap: Dispatch<SetStateAction<Record<string, Message[]>>>;
  setHasMoreMessages: Dispatch<SetStateAction<Record<string, boolean>>>;
  setReadCursors: Dispatch<SetStateAction<Record<string, string>>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setActiveServerId: Dispatch<SetStateAction<string>>;
  setActiveChannelId: Dispatch<SetStateAction<string>>;
  resetToMainServer: () => void;
}

export function registerAuthAndSessionEvents({
  newSocket,
  backendUrl,
  isNativeApp,
  savedAuth,
  lastVoiceChannelIdRef,
  pendingMessageQueueRef,
  readCursorsRef,
  setConnectionState,
  setIsAuthenticated,
  setCurrentUser,
  setShouldAutoOpenExplore,
  setConnectedVoiceChannelId,
  setNewIpAlert,
  setServers,
  setGroupDms,
  setOnlineUsers,
  setMessagesMap,
  setHasMoreMessages,
  setReadCursors,
  setUnreadCounts,
  setActiveServerId,
  setActiveChannelId,
  resetToMainServer,
}: RegisterAuthAndSessionEventsParams) {
  newSocket.on('connect_error', (err: Error) => {
    setConnectionState('reconnecting');
    console.warn('Socket bağlantı hatası:', err?.message);
    const errMsg = err?.message || '';
    if (
      errMsg.includes('LİSANS_İPTAL') ||
      errMsg.includes('LISANS_IPTAL') ||
      errMsg.includes('YETKISIZ') ||
      errMsg.includes('YETKİSİZ')
    ) {
      appToast(
        `⛔ Bağlantı Reddedildi: ${errMsg}. Özel sunucunun lisansı iptal edildiği için ana sunucuya yönlendiriliyorsunuz.`,
        'error'
      );
      resetToMainServer();
    }
  });

  newSocket.on('disconnect', () => {
    setConnectionState('reconnecting');
  });

  newSocket.io.on('reconnect_attempt', () => {
    setConnectionState('reconnecting');
  });

  newSocket.io.on('reconnect_failed', () => {
    setConnectionState('disconnected');
  });

  newSocket.on('connect', () => {
    setConnectionState('connected');
    console.log('Connected to backend:', newSocket.id);
    newSocket.emit('get_store_settings');
    newSocket.emit('get_my_licenses');
    const currentSavedAuth = localStorage.getItem('dc_clone_auth');
    if (currentSavedAuth) {
      try {
        const creds = JSON.parse(currentSavedAuth) as {
          token?: string;
          cookieSession?: boolean;
          username?: string;
          password?: string;
        };
        if (creds.token || creds.cookieSession) {
          newSocket.emit('auth_token_login', { token: creds.token || '__cookie__' });
        } else if (creds.username && creds.password) {
          newSocket.emit('auth_login', { usernameOrEmail: creds.username, password: creds.password });
        } else {
          setIsAuthenticated(false);
        }
      } catch {
        setIsAuthenticated(false);
      }
    } else {
      setIsAuthenticated(false);
    }
  });

  newSocket.on(
    'auth_response',
    (res: {
      success: boolean;
      user?: User;
      token?: string;
      mediaToken?: string;
      tokenExpired?: boolean;
      isNewUser?: boolean;
      error?: string;
    }) => {
      if (res.success && res.user) {
        if (Array.isArray(res.user.serverFolders) && res.user.serverFolders.length > 0) {
          try {
            localStorage.setItem('dc_server_folders_v1', JSON.stringify(res.user.serverFolders));
            window.dispatchEvent(new CustomEvent('cakma-server-folders-synced', { detail: res.user.serverFolders }));
          } catch {}
        }
        if (res.isNewUser) {
          setShouldAutoOpenExplore(true);
        }
        if (res.token || res.mediaToken) {
          const isSameOriginWeb =
            !isNativeApp && typeof window !== 'undefined' && backendUrl.startsWith(window.location.origin);
          if (isSameOriginWeb && res.token) {
            fetch(`${backendUrl}/api/auth/set-cookie`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: res.token }),
            }).catch(() => {});
            localStorage.setItem(
              'dc_clone_auth',
              JSON.stringify({
                cookieSession: true,
                ...(res.token ? { token: res.token } : {}),
                mediaToken: res.mediaToken,
                username: res.user.username,
                avatar: res.user.avatar,
              })
            );
          } else {
            localStorage.setItem(
              'dc_clone_auth',
              JSON.stringify({
                token: res.token,
                mediaToken: res.mediaToken,
                username: res.user.username,
                avatar: res.user.avatar,
              })
            );
          }
        }
        setCurrentUser(res.user);
        setIsAuthenticated(true);
        if (lastVoiceChannelIdRef.current) {
          newSocket.emit('join_voice', { channelId: lastVoiceChannelIdRef.current });
          setConnectedVoiceChannelId(lastVoiceChannelIdRef.current);
        }
        if (pendingMessageQueueRef.current.length > 0) {
          const queued = [...pendingMessageQueueRef.current];
          pendingMessageQueueRef.current = [];
          queued.forEach((payload) => {
            newSocket.emit('send_message', payload);
          });
        }
      } else if (res.tokenExpired) {
        localStorage.removeItem('dc_clone_auth');
        setIsAuthenticated(false);
        setCurrentUser(null);
      } else if (res.error && (res.error.includes('LİSANS') || res.error.includes('LISANS'))) {
        appToast(`⛔ Giriş Engellendi: ${res.error}. Ana sunucuya yönlendiriliyorsunuz.`, 'error');
        resetToMainServer();
      }
    }
  );

  newSocket.on('security_new_ip_alert', (payload: { ip: string; timestamp: string }) => {
    setNewIpAlert(payload);
  });

  newSocket.on('force_logout', (payload: { reason?: string }) => {
    try {
      localStorage.removeItem('dc_clone_auth');
    } catch {}
    setIsAuthenticated(false);
    setCurrentUser(null);
    if (payload?.reason) {
      appToast(payload.reason, 'error');
    }
  });

  newSocket.on('kicked_by_admin', ({ reason }: { reason?: string }) => {
    appToast(`Sunucudan atıldınız! Sebep: ${reason || ''}`, 'error');
    localStorage.removeItem('dc_clone_auth');
    setIsAuthenticated(false);
    window.location.reload();
  });

  newSocket.on(
    'init_data',
    (data: {
      currentUser: User;
      servers: Server[];
      onlineUsers: User[];
      messages: Record<string, Message[]>;
      hasMoreMessages?: Record<string, boolean>;
      readCursors?: Record<string, string>;
      groupDms?: GroupDmRoom[];
    }) => {
      setCurrentUser(data.currentUser);
      setIsAuthenticated(data.currentUser.role === 'admin' || !!data.currentUser.email || !!savedAuth);
      setServers(data.servers);
      if (Array.isArray(data.groupDms)) {
        setGroupDms(data.groupDms);
      }
      setOnlineUsers(data.onlineUsers);
      setMessagesMap(data.messages);
      for (const [chId, list] of Object.entries(data.messages || {})) {
        if (Array.isArray(list) && list.length > 0) {
          void cacheChannelMessages(chId, list);
        }
      }
      if (data.hasMoreMessages) {
        setHasMoreMessages(data.hasMoreMessages);
      }
      const nextCursors = data.readCursors || {};
      setReadCursors(nextCursors);
      readCursorsRef.current = nextCursors;

      const initialUnread: Record<string, number> = {};
      const myNameLower = (data.currentUser.username || '').toLowerCase();
      for (const [chId, list] of Object.entries(data.messages || {})) {
        if (!Array.isArray(list) || list.length === 0) continue;
        const cursorId = nextCursors[chId];
        if (!cursorId) continue;
        const idx = list.findIndex((m) => m.id === cursorId);
        if (idx !== -1 && idx < list.length - 1) {
          const unreadAfter = list
            .slice(idx + 1)
            .filter((m) => (m.author?.username || '').toLowerCase() !== myNameLower).length;
          if (unreadAfter > 0) initialUnread[chId] = unreadAfter;
        }
      }
      setUnreadCounts(initialUnread);

      if (data.servers.length > 0) {
        setActiveServerId(data.servers[0].id);
        const firstTextCh = data.servers[0].channels.find((c) => c.type !== 'voice' && c.type !== 'stage');
        if (firstTextCh) setActiveChannelId(firstTextCh.id);
      } else {
        setActiveServerId('direct-messages');
        setActiveChannelId('');
      }
    }
  );
}
