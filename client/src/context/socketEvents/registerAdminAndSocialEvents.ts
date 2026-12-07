import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  AuditLog,
  DedicatedServerInfo,
  DirectCallState,
  FriendRequest,
  FriendUser,
  IssuedLicense,
  MemberLevelData,
  MiniGameState,
  ServerAnalyticsData,
  StoreSettings,
  User,
  WatchTogetherState,
} from '../../types';
import type { AdminDashboardData } from '../types/common';
import { playTeamSpeakChime, sendDesktopNotification } from '../../utils/tsSoundEffects';
import { appToast } from '../../utils/appDialogs';

export interface RegisterAdminAndSocialEventsParams {
  newSocket: Socket;
  currentUserRef: MutableRefObject<User | null>;
  tsSoundEffectsRef: MutableRefObject<boolean>;
  screenAudioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  setOnlineUsers: Dispatch<SetStateAction<User[]>>;
  setCurrentUser: Dispatch<SetStateAction<User | null>>;
  setDirectCall: Dispatch<SetStateAction<DirectCallState | null>>;
  setRemoteScreenStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  setRemoteCameraStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  setAdminData: Dispatch<SetStateAction<AdminDashboardData | null>>;
  setStoreSettings: Dispatch<SetStateAction<StoreSettings | null>>;
  setGeneratedLicense: Dispatch<SetStateAction<IssuedLicense | null>>;
  setMyLicenses: Dispatch<SetStateAction<IssuedLicense[]>>;
  setAdminFeedback: Dispatch<SetStateAction<{ type: 'success' | 'error'; message: string } | null>>;
  setSystemAnnouncement: Dispatch<
    SetStateAction<{ sender: string; message: string; timestamp: string } | null>
  >;
  setPinnedBanner: Dispatch<SetStateAction<{ message: string; sender: string; updatedAt: string } | null>>;
  setMaintenanceStatus: Dispatch<SetStateAction<{ active: boolean; message: string }>>;
  setFriends: Dispatch<SetStateAction<FriendUser[]>>;
  setIncomingFriendRequests: Dispatch<SetStateAction<FriendRequest[]>>;
  setOutgoingFriendRequests: Dispatch<SetStateAction<FriendRequest[]>>;
  setWatchTogetherState: Dispatch<SetStateAction<WatchTogetherState | null>>;
  setMiniGameState: Dispatch<SetStateAction<MiniGameState | null>>;
  setLeaderboardData: Dispatch<SetStateAction<Record<string, MemberLevelData[]>>>;
  setServerAnalyticsData: Dispatch<SetStateAction<ServerAnalyticsData | null>>;
  resetToMainServer: () => void;
  fireReminderNotification: (id: string, text: string) => void;
}

export function registerAdminAndSocialEvents({
  newSocket,
  currentUserRef,
  tsSoundEffectsRef,
  screenAudioElementsRef,
  peerConnectionsRef,
  audioElementsRef,
  setOnlineUsers,
  setCurrentUser,
  setDirectCall,
  setRemoteScreenStreams,
  setRemoteCameraStreams,
  setAdminData,
  setStoreSettings,
  setGeneratedLicense,
  setMyLicenses,
  setAdminFeedback,
  setSystemAnnouncement,
  setPinnedBanner,
  setMaintenanceStatus,
  setFriends,
  setIncomingFriendRequests,
  setOutgoingFriendRequests,
  setWatchTogetherState,
  setMiniGameState,
  setLeaderboardData,
  setServerAnalyticsData,
  resetToMainServer,
  fireReminderNotification,
}: RegisterAdminAndSocialEventsParams) {
  newSocket.on('user_connected', (newUser: User) => {
    setOnlineUsers((prev) => [...prev.filter((u) => u.id !== newUser.id), newUser]);
  });

  newSocket.on('user_updated', (updatedUser: User) => {
    setOnlineUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    if (updatedUser.id === newSocket.id) {
      setCurrentUser((prev) => (prev ? { ...prev, ...updatedUser } : updatedUser));
    }
  });

  newSocket.on('user_speaking_change', ({ userId, isSpeaking }: { userId: string; isSpeaking: boolean }) => {
    setOnlineUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, isSpeaking } : u)));
    setDirectCall((prev) =>
      prev && prev.partner.id === userId ? { ...prev, partner: { ...prev.partner, isSpeaking } } : prev
    );
  });

  newSocket.on('user_disconnected', (disconnectedId: string) => {
    setOnlineUsers((prev) => prev.filter((u) => u.id !== disconnectedId));
    setRemoteScreenStreams((prev) => {
      if (!prev.has(disconnectedId)) return prev;
      const next = new Map(prev);
      next.delete(disconnectedId);
      return next;
    });
    setRemoteCameraStreams((prev) => {
      if (!prev.has(disconnectedId)) return prev;
      const next = new Map(prev);
      next.delete(disconnectedId);
      return next;
    });
    if (screenAudioElementsRef.current.has(disconnectedId)) {
      screenAudioElementsRef.current.get(disconnectedId)?.remove();
      screenAudioElementsRef.current.delete(disconnectedId);
    }
    if (peerConnectionsRef.current.has(disconnectedId)) {
      peerConnectionsRef.current.get(disconnectedId)?.close();
      peerConnectionsRef.current.delete(disconnectedId);
    }
    if (audioElementsRef.current.has(disconnectedId)) {
      audioElementsRef.current.get(disconnectedId)?.remove();
      audioElementsRef.current.delete(disconnectedId);
    }
  });

  newSocket.on('event_reminder', (payload: { serverName?: string; title?: string; scheduledAt?: string }) => {
    const eventTitle = payload?.title || 'Yaklaşan Etkinlik';
    const serverLabel = payload?.serverName || 'Sunucu';
    appToast(`📅 Etkinlik Hatırlatıcısı: ${eventTitle} (${serverLabel}) ~10 dk içinde başlıyor!`, 'info');
    if (currentUserRef.current?.status !== 'dnd') {
      sendDesktopNotification(`Etkinlik Hatırlatıcısı (${serverLabel})`, `"${eventTitle}" ~10 dakika içinde başlıyor.`);
    }
  });

  newSocket.on('reminder_due', (payload: { id?: string; text?: string }) => {
    if (payload?.id && payload?.text) {
      fireReminderNotification(payload.id, payload.text);
    }
  });

  newSocket.on(
    'event_started',
    (payload: { serverName?: string; title?: string; stageTopic?: string }) => {
      const eventTitle = payload?.title || 'Etkinlik';
      const serverLabel = payload?.serverName || 'Sunucu';
      const topicSuffix = payload?.stageTopic ? ` • Sahne: ${payload.stageTopic}` : '';
      appToast(`🎙️ Etkinlik Başladı: ${eventTitle} (${serverLabel})${topicSuffix}`, 'success');
      if (currentUserRef.current?.status !== 'dnd') {
        sendDesktopNotification(`Etkinlik Başladı (${serverLabel})`, `"${eventTitle}" başladı.${topicSuffix}`);
      }
    }
  );

  newSocket.on('admin_data_response', (data: AdminDashboardData) => {
    setAdminData(data);
    if (data.storeSettings) {
      setStoreSettings(data.storeSettings);
    }
  });

  newSocket.on('store_settings_response', (settings: StoreSettings) => {
    setStoreSettings(settings);
  });

  newSocket.on('store_settings_updated', (settings: StoreSettings) => {
    setStoreSettings(settings);
    setAdminData((prev) => (prev ? { ...prev, storeSettings: settings } : null));
  });

  newSocket.on('dedicated_server_terminated', (data: { title: string; reason: string }) => {
    appToast(`⚠️ ${data.title || 'Sunucu Lisansı İptal Edildi'} — ${data.reason}`, 'error');
    resetToMainServer();
  });

  newSocket.on('admin_dedicated_updated', (updatedServer: DedicatedServerInfo) => {
    setAdminData((prev) => {
      if (!prev) return null;
      const currentList = prev.dedicatedServers || [];
      const exists = currentList.some((s) => s.id === updatedServer.id);
      const nextList = exists
        ? currentList.map((s) => (s.id === updatedServer.id ? updatedServer : s))
        : [...currentList, updatedServer];
      return { ...prev, dedicatedServers: nextList };
    });
  });

  newSocket.on('admin_dedicated_list', (servers: DedicatedServerInfo[]) => {
    setAdminData((prev) => (prev ? { ...prev, dedicatedServers: servers } : null));
  });

  newSocket.on('admin_license_generated', (data: IssuedLicense) => {
    setGeneratedLicense(data);
  });

  newSocket.on('admin_licenses_list', (licenses: IssuedLicense[]) => {
    setAdminData((prev) => (prev ? { ...prev, issuedLicenses: licenses } : null));
  });

  newSocket.on('my_licenses_response', (licenses: IssuedLicense[]) => {
    setMyLicenses(licenses);
  });

  newSocket.on('admin_new_log', (log: AuditLog) => {
    setAdminData((prev) => {
      if (!prev) return null;
      if (prev.auditLogs.some((l) => l.id === log.id)) return prev;
      return { ...prev, auditLogs: [log, ...prev.auditLogs].slice(0, 300) };
    });
  });

  newSocket.on('admin_live_log', (log: AuditLog) => {
    setAdminData((prev) => {
      if (!prev) return null;
      if (prev.auditLogs.some((l) => l.id === log.id)) return prev;
      return { ...prev, auditLogs: [log, ...prev.auditLogs].slice(0, 300) };
    });
  });

  newSocket.on('admin_system_config_rolled_back', () => {
    newSocket.emit('admin_request_data');
  });

  newSocket.on('admin_action_success', (msg: string) => {
    setAdminFeedback({ type: 'success', message: msg });
    newSocket.emit('admin_request_data');
    setTimeout(() => setAdminFeedback(null), 4000);
  });

  newSocket.on('admin_action_error', (msg: string) => {
    setAdminFeedback({ type: 'error', message: msg });
    setTimeout(() => setAdminFeedback(null), 5000);
  });

  newSocket.on(
    'system_announcement',
    (announcement: { sender: string; message: string; timestamp: string } | null) => {
      setSystemAnnouncement(announcement);
    }
  );

  newSocket.on(
    'pinned_banner_updated',
    (banner: { message: string; sender: string; updatedAt: string } | null) => {
      setPinnedBanner(banner || null);
    }
  );

  newSocket.on('system_maintenance_status', (status: { active: boolean; message: string }) => {
    setMaintenanceStatus(status || { active: false, message: '' });
  });

  newSocket.on('admin_full_backup_response', (bundle: unknown) => {
    try {
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cakma-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {}
  });

  newSocket.on('profile_updated', (updatedUser: User) => {
    setCurrentUser(updatedUser);
  });

  newSocket.on('wallet_balance_updated', (payload: { walletBalance?: number }) => {
    if (typeof payload?.walletBalance === 'number') {
      setCurrentUser((prev) => (prev ? { ...prev, walletBalance: payload.walletBalance } : prev));
    }
  });

  newSocket.on('user_server_folders_synced', (payload: { folders?: unknown[] }) => {
    if (Array.isArray(payload?.folders)) {
      try {
        localStorage.setItem('dc_server_folders_v1', JSON.stringify(payload.folders));
        window.dispatchEvent(new CustomEvent('cakma-server-folders-synced', { detail: payload.folders }));
      } catch {}
    }
  });

  newSocket.on(
    'friends_data',
    (data: { friends: FriendUser[]; incomingRequests: FriendRequest[]; outgoingRequests: FriendRequest[] }) => {
      setFriends(data.friends || []);
      setIncomingFriendRequests(data.incomingRequests || []);
      setOutgoingFriendRequests(data.outgoingRequests || []);
    }
  );

  newSocket.on('friend_request_received', (req: FriendRequest) => {
    setIncomingFriendRequests((prev) => [req, ...prev.filter((r) => r.id !== req.id)]);
  });

  newSocket.on('friend_request_accepted', () => {
    newSocket.emit('get_friends_data');
  });

  newSocket.on('watch_together_update', (state: WatchTogetherState) => {
    setWatchTogetherState(state);
  });
  newSocket.on('watch_together_sync', ({ isPlaying, currentTime }: { isPlaying: boolean; currentTime: number }) => {
    setWatchTogetherState((prev) => (prev ? { ...prev, isPlaying, currentTime } : null));
  });
  newSocket.on('watch_together_ended', () => {
    setWatchTogetherState(null);
  });

  newSocket.on('minigame_update', (state: MiniGameState) => {
    setMiniGameState(state);
  });
  newSocket.on('minigame_ended', () => {
    setMiniGameState(null);
  });

  newSocket.on('server_leaderboard_data', ({ serverId, list }: { serverId: string; list: MemberLevelData[] }) => {
    setLeaderboardData((prev) => ({ ...prev, [serverId]: list }));
  });

  newSocket.on('member_level_up', ({ username, level }: { username: string; level: number }) => {
    if (currentUserRef.current?.username === username) {
      if (currentUserRef.current?.status !== 'dnd') {
        if (tsSoundEffectsRef.current) {
          playTeamSpeakChime('levelup');
        }
        sendDesktopNotification('Tebrikler! 🎉', `Seviye ${level}'e yükseldiniz!`);
      }
    }
  });

  newSocket.on('server_analytics_data', ({ data }: { serverId: string; data: ServerAnalyticsData }) => {
    setServerAnalyticsData(data);
  });
}
