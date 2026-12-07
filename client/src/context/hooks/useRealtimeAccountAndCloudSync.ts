import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type { DirectCallState, GroupDmRoom, Message, Server, User } from '../../types';
import { authFetch } from '../../utils/authFetch';
import { buildPersistentDmChannelId } from '../../utils/dmChannel';
import { clearAllTypingUsers, setDirectCallQualitySnapshot } from '../PresenceStore';
import { loadAllCachedChannels } from '../../utils/offlineCacheDb';
import {
  dismissNativeIncomingCallNotification,
  setupBluetoothVoiceMediaSession,
  startNativeVoiceForegroundService,
  stopNativeVoiceForegroundService,
  subscribeNativeCallActions,
  subscribeNativeVoiceActions,
} from '../../utils/mobileVoiceBridge';

interface UseRealtimeAccountAndCloudSyncParams {
  socket: Socket | null;
  isAuthenticated: boolean;
  currentServerHost: string;
  currentUser: User | null;
  currentUserRef: MutableRefObject<User | null>;
  setCurrentUser: Dispatch<SetStateAction<User | null>>;
  setIsAuthenticated: Dispatch<SetStateAction<boolean>>;
  servers: Server[];
  serversRef: MutableRefObject<Server[]>;
  groupDms: GroupDmRoom[];
  onlineUsers: User[];
  onlineUsersRef: MutableRefObject<User[]>;
  readCursorsRef: MutableRefObject<Record<string, string>>;
  setReadCursors: Dispatch<SetStateAction<Record<string, string>>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setUnreadDMByUser: Dispatch<SetStateAction<Record<string, number>>>;
  setActiveDMUser: Dispatch<SetStateAction<User | null>>;
  setActiveServerId: Dispatch<SetStateAction<string>>;
  setActiveChannelId: Dispatch<SetStateAction<string>>;
  setMessagesMap: Dispatch<SetStateAction<Record<string, Message[]>>>;
  openDirectMessage: (user: User) => void;
  cleanupWebRTC: () => void;
  connectedVoiceChannelId: string | null;
  isMuted: boolean;
  isDeafened: boolean;
  isSpeaking: boolean;
  directCall: DirectCallState | null;
  toggleMuteRef: MutableRefObject<() => void>;
  toggleDeafenRef: MutableRefObject<() => void>;
  leaveVoiceChannelRef: MutableRefObject<() => void>;
  acceptDirectCall: () => Promise<void>;
  declineDirectCall: (replyMessage?: string) => void;
  joinServerByInvite: (code: string) => Promise<{ success: boolean; serverId?: string; serverName?: string; error?: string }>;
}

export function useRealtimeAccountAndCloudSync({
  socket,
  isAuthenticated,
  currentServerHost,
  currentUser,
  currentUserRef,
  setCurrentUser,
  setIsAuthenticated,
  servers,
  serversRef,
  groupDms,
  onlineUsers,
  onlineUsersRef,
  readCursorsRef,
  setReadCursors,
  setUnreadCounts,
  setUnreadDMByUser,
  setActiveDMUser,
  setActiveServerId,
  setActiveChannelId,
  setMessagesMap,
  openDirectMessage,
  cleanupWebRTC,
  connectedVoiceChannelId,
  isMuted,
  isDeafened,
  isSpeaking,
  directCall,
  toggleMuteRef,
  toggleDeafenRef,
  leaveVoiceChannelRef,
  acceptDirectCall,
  declineDirectCall,
  joinServerByInvite,
}: UseRealtimeAccountAndCloudSyncParams) {
  const changePassword = useCallback(
    (currentPassword: string, newPassword: string) => {
      return new Promise<{ success: boolean; message?: string; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        const handler = (res: { success: boolean; message?: string; error?: string }) => {
          socket.off('change_password_response', handler);
          resolve(res);
        };
        socket.on('change_password_response', handler);
        socket.emit('change_password', { currentPassword, newPassword });
        setTimeout(() => {
          socket.off('change_password_response', handler);
          resolve({ success: false, error: 'İstek zaman aşımına uğradı.' });
        }, 10000);
      });
    },
    [socket]
  );

  const requestPasswordResetCode = useCallback(
    (email: string) => {
      return new Promise<{ success: boolean; message?: string; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        let settled = false;
        const cleanup = (res: { success: boolean; message?: string; error?: string }) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          socket.off('password_reset_code_result', handler);
          resolve(res);
        };
        const handler = (res: { success: boolean; message?: string; error?: string }) => cleanup(res);
        const timer = window.setTimeout(
          () => cleanup({ success: false, error: 'Şifre sıfırlama kodu isteği zaman aşımına uğradı.' }),
          20000
        );
        socket.on('password_reset_code_result', handler);
        socket.emit('request_password_reset_code', { email });
      });
    },
    [socket]
  );

  const confirmPasswordReset = useCallback(
    (email: string, code: string, newPassword: string) => {
      return new Promise<{ success: boolean; message?: string; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        let settled = false;
        const cleanup = (res: { success: boolean; message?: string; error?: string }) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          socket.off('password_reset_result', handler);
          resolve(res);
        };
        const handler = (res: { success: boolean; message?: string; error?: string }) => cleanup(res);
        const timer = window.setTimeout(
          () => cleanup({ success: false, error: 'Şifre sıfırlama isteği zaman aşımına uğradı.' }),
          10000
        );
        socket.on('password_reset_result', handler);
        socket.emit('confirm_password_reset', { email, code, newPassword });
      });
    },
    [socket]
  );

  const requestEmailChangeCode = useCallback(
    (currentPassword: string, newEmail: string) => {
      return new Promise<{ success: boolean; message?: string; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        let settled = false;
        const cleanup = (res: { success: boolean; message?: string; error?: string }) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          socket.off('email_change_code_result', handler);
          resolve(res);
        };
        const handler = (res: { success: boolean; message?: string; error?: string }) => cleanup(res);
        const timer = window.setTimeout(
          () => cleanup({ success: false, error: 'Doğrulama kodu isteği zaman aşımına uğradı.' }),
          20000
        );
        socket.on('email_change_code_result', handler);
        socket.emit('request_email_change_code', { currentPassword, newEmail });
      });
    },
    [socket]
  );

  const confirmEmailChange = useCallback(
    (code: string) => {
      return new Promise<{ success: boolean; message?: string; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        let settled = false;
        const cleanup = (res: { success: boolean; message?: string; error?: string }) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          socket.off('email_change_confirm_result', handler);
          resolve(res);
        };
        const handler = (res: { success: boolean; message?: string; error?: string }) => cleanup(res);
        const timer = window.setTimeout(
          () => cleanup({ success: false, error: 'E-posta onay isteği zaman aşımına uğradı.' }),
          10000
        );
        socket.on('email_change_confirm_result', handler);
        socket.emit('confirm_email_change', { code });
      });
    },
    [socket]
  );

  const revokeSingleSession = useCallback(
    (targetSocketId: string) => {
      return new Promise<{ success: boolean; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        let settled = false;
        const cleanup = (res: { success: boolean; error?: string }) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          socket.off('revoke_single_session_result', handler);
          resolve(res);
        };
        const handler = (res: { success: boolean; error?: string }) => cleanup(res);
        const timer = window.setTimeout(
          () => cleanup({ success: false, error: 'Oturum sonlandırma isteği zaman aşımına uğradı.' }),
          8000
        );
        socket.on('revoke_single_session_result', handler);
        socket.emit('revoke_single_session', { targetSocketId });
      });
    },
    [socket]
  );

  const deleteMyAccount = useCallback(
    (currentPassword: string, confirmText: string, totpCode?: string) => {
      return new Promise<{ success: boolean; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        let settled = false;
        const cleanup = (res: { success: boolean; error?: string }) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          socket.off('delete_account_result', handler);
          if (res.success) {
            void authFetch(currentServerHost, '/api/auth/logout', { method: 'POST' }).catch(() => {});
            localStorage.removeItem('dc_clone_auth');
            clearAllTypingUsers();
            setDirectCallQualitySnapshot(null);
            setIsAuthenticated(false);
            setCurrentUser(null);
            cleanupWebRTC();
          }
          resolve(res);
        };
        const handler = (res: { success: boolean; error?: string }) => cleanup(res);
        const timer = window.setTimeout(
          () => cleanup({ success: false, error: 'Hesap silme isteği zaman aşımına uğradı.' }),
          10000
        );
        socket.on('delete_account_result', handler);
        socket.emit('delete_my_account', { currentPassword, confirmText, totpCode });
      });
    },
    [socket, currentServerHost, setIsAuthenticated, setCurrentUser, cleanupWebRTC]
  );

  const acceptLatestTerms = useCallback(
    async (version = '1.1.0'): Promise<{ success: boolean; error?: string }> => {
      try {
        const res = await authFetch(currentServerHost, '/api/account/accept-terms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          acceptedTermsVersion?: string;
          acceptedTermsAt?: string;
          error?: string;
        };
        if (!res.ok || !json.ok) {
          return { success: false, error: json.error || 'Sözleşme onayı kaydedilemedi.' };
        }
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                acceptedTermsVersion: json.acceptedTermsVersion || version,
                acceptedTermsAt: json.acceptedTermsAt || new Date().toISOString(),
              }
            : prev
        );
        return { success: true };
      } catch {
        return { success: false, error: 'Sunucuya bağlanılamadı.' };
      }
    },
    [currentServerHost, setCurrentUser]
  );

  const markChannelRead = useCallback(
    (channelId: string, lastMessageId: string) => {
      if (!channelId || !lastMessageId) return;
      if (readCursorsRef.current[channelId] === lastMessageId) return;
      const next = { ...readCursorsRef.current, [channelId]: lastMessageId };
      readCursorsRef.current = next;
      setReadCursors(next);
      setUnreadCounts((prev) => {
        if (!prev[channelId]) return prev;
        const copy = { ...prev };
        delete copy[channelId];
        return copy;
      });
      if (socket?.connected && currentUserRef.current) {
        socket.emit('mark_channel_read', { channelId, lastMessageId });
      }
    },
    [socket, readCursorsRef, setReadCursors, setUnreadCounts, currentUserRef]
  );

  const navigateToTarget = useCallback(
    (target: { channelId?: string; dmUsername?: string }) => {
      const me = currentUserRef.current;
      if (!me) return;
      if (target.dmUsername) {
        const dmName = target.dmUsername.trim();
        const dmUser = onlineUsersRef.current.find((u) => u.username.toLowerCase() === dmName.toLowerCase());
        if (dmUser) {
          openDirectMessage(dmUser);
          return;
        }
        const dmChannelId = target.channelId || buildPersistentDmChannelId(me.username, dmName);
        setActiveDMUser({
          id: dmName.toLowerCase(),
          username: dmName,
          role: 'user',
          avatar: '👤',
          status: 'offline',
          isMuted: false,
          isDeafened: false,
          isSpeaking: false,
        });
        setActiveServerId('direct-messages');
        setActiveChannelId(dmChannelId);
        setUnreadCounts((prev) => {
          if (!prev[dmChannelId]) return prev;
          const copy = { ...prev };
          delete copy[dmChannelId];
          return copy;
        });
        setUnreadDMByUser((prev) => {
          const next = { ...prev };
          for (const k of Object.keys(next)) {
            if (k.toLowerCase() === dmName.toLowerCase()) delete next[k];
          }
          return next;
        });
        return;
      }

      if (target.channelId) {
        const srv = serversRef.current.find((s) => s.channels.some((c) => c.id === target.channelId));
        if (srv) {
          setActiveDMUser(null);
          setActiveServerId(srv.id);
          setActiveChannelId(target.channelId);
          setUnreadCounts((prev) => {
            if (!prev[target.channelId!]) return prev;
            const copy = { ...prev };
            delete copy[target.channelId!];
            return copy;
          });
        } else if (target.channelId.startsWith('dm_')) {
          setActiveServerId('direct-messages');
          setActiveChannelId(target.channelId);
        }
      }
    },
    [
      currentUserRef,
      onlineUsersRef,
      openDirectMessage,
      setActiveDMUser,
      setActiveServerId,
      setActiveChannelId,
      setUnreadCounts,
      setUnreadDMByUser,
      serversRef,
    ]
  );

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== 'CAKMA_NOTIFICATION_NAVIGATE') return;
      navigateToTarget({ channelId: data.channelId, dmUsername: data.dmUsername });
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [navigateToTarget]);

  const consumedUrlDeepLinkRef = useRef(false);
  useEffect(() => {
    if (!isAuthenticated || consumedUrlDeepLinkRef.current) return;
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const dmParam = url.searchParams.get('dm') || undefined;
    const channelParam = url.searchParams.get('channel') || undefined;
    if (!dmParam && !channelParam) {
      consumedUrlDeepLinkRef.current = true;
      return;
    }
    if (servers.length === 0 && onlineUsers.length === 0) {
      const fallbackTimer = window.setTimeout(() => {
        if (consumedUrlDeepLinkRef.current) return;
        consumedUrlDeepLinkRef.current = true;
        navigateToTarget({ dmUsername: dmParam, channelId: channelParam });
        url.searchParams.delete('dm');
        url.searchParams.delete('channel');
        window.history.replaceState(null, '', url.toString());
      }, 450);
      return () => window.clearTimeout(fallbackTimer);
    }
    consumedUrlDeepLinkRef.current = true;
    navigateToTarget({ dmUsername: dmParam, channelId: channelParam });
    url.searchParams.delete('dm');
    url.searchParams.delete('channel');
    window.history.replaceState(null, '', url.toString());
  }, [isAuthenticated, servers.length, onlineUsers.length, navigateToTarget]);

  useEffect(() => {
    if (!socket || !currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('invite');
    if (inviteCode) {
      joinServerByInvite(inviteCode).then(() => {
        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
      });
    }
  }, [socket, currentUser, joinServerByInvite]);

  useEffect(() => {
    if (!connectedVoiceChannelId) {
      stopNativeVoiceForegroundService();
      return;
    }
    const chName =
      servers.flatMap((s) => s.channels).find((c) => c.id === connectedVoiceChannelId)?.name ||
      groupDms.find((g) => g.voiceChannelId === connectedVoiceChannelId || g.id === connectedVoiceChannelId)?.name ||
      'Ses Odası';
    const uname = currentUser?.username || 'Kullanıcı';
    startNativeVoiceForegroundService(chName, uname);
    const cleanupSession = setupBluetoothVoiceMediaSession({
      roomName: chName,
      username: uname,
      isMuted,
      isDeafened,
      onToggleMute: () => toggleMuteRef.current(),
      onDisconnect: () => leaveVoiceChannelRef.current(),
    });
    const cleanupNativeActions = subscribeNativeVoiceActions({
      onToggleMute: () => toggleMuteRef.current(),
      onToggleDeafen: () => toggleDeafenRef.current(),
      onDisconnect: () => leaveVoiceChannelRef.current(),
    });
    return () => {
      cleanupSession();
      cleanupNativeActions();
    };
  }, [connectedVoiceChannelId, isMuted, isDeafened, currentUser?.username, servers, groupDms, toggleMuteRef, toggleDeafenRef, leaveVoiceChannelRef]);

  useEffect(() => {
    let mounted = true;
    void loadAllCachedChannels().then((cached) => {
      if (!mounted || !cached || Object.keys(cached).length === 0) return;
      setMessagesMap((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [chId, list] of Object.entries(cached)) {
          if (!next[chId] || next[chId].length === 0) {
            next[chId] = list;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });
    return () => {
      mounted = false;
    };
  }, [setMessagesMap]);

  const acceptDirectCallRef = useRef(acceptDirectCall);
  acceptDirectCallRef.current = acceptDirectCall;
  const declineDirectCallRef = useRef(declineDirectCall);
  declineDirectCallRef.current = declineDirectCall;

  useEffect(() => {
    if (directCall?.status !== 'incoming') {
      dismissNativeIncomingCallNotification();
    }
  }, [directCall?.status]);

  useEffect(() => {
    return subscribeNativeCallActions({
      onAccept: () => {
        void acceptDirectCallRef.current();
      },
      onDecline: () => {
        declineDirectCallRef.current();
      },
    });
  }, []);

  const lastActivityPingRef = useRef<number>(0);
  useEffect(() => {
    if (!socket || !connectedVoiceChannelId || !isSpeaking) return;
    const now = Date.now();
    if (now - lastActivityPingRef.current > 15000) {
      lastActivityPingRef.current = now;
      socket.emit('voice_activity');
    }
  }, [socket, connectedVoiceChannelId, isSpeaking]);

  return {
    changePassword,
    requestPasswordResetCode,
    confirmPasswordReset,
    requestEmailChangeCode,
    confirmEmailChange,
    revokeSingleSession,
    deleteMyAccount,
    acceptLatestTerms,
    markChannelRead,
  };
}
