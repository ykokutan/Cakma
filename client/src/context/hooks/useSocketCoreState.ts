import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  AuditLog,
  Channel,
  DedicatedServerInfo,
  ForumPostMeta,
  IssuedLicense,
  Message,
  MessageAttachment,
  ScreenShareLaserPoint,
  Server,
  ServerAnalyticsData,
  StoreSettings,
  SystemStats,
  User,
  UserConnectionRecord,
} from '../../types';
import type { RadioBotState } from '../types/common';
import type { NotificationLevel } from '../../utils/notificationPrefs';
import type { NoiseDspProfile } from '../../utils/noiseDspProfiles';
import { buildPersistentDmChannelId } from '../../utils/dmChannel';
import { IceRecoveryController } from '../../utils/webrtcIceRecovery';
import { setNetworkConnectionState } from '../NetworkMetricsContext';
import { useOfflineMessageQueue } from './useOfflineMessageQueue';
import { useAudioDspPipeline } from './useAudioDspPipeline';
import { useDirectCallState } from './useDirectCallState';
import { useDynamicIceServers } from './useDynamicIceServers';
import { useBookmarkAndSyncState } from './useBookmarkAndSyncState';
import { useUserWorkspacePrefs } from './useUserWorkspacePrefs';
import { useVoiceTelemetryReporter } from './useVoiceTelemetryReporter';
import { useSocialAndFriendsState } from './useSocialAndFriendsState';
import { useVoiceChannelLifecycle } from './useVoiceChannelLifecycle';
import { useAppearancePrefs } from './useAppearancePrefs';
import { useServerGovernanceAndStage } from '../../hooks/useServerGovernanceAndStage';

export type LiveKitRoomHandle = {
  localParticipant: {
    publishTrack: (track: MediaStreamTrack, opts?: Record<string, unknown>) => Promise<unknown>;
    unpublishTrack: (track: MediaStreamTrack) => void;
  };
  disconnect: () => void;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
  connect: (url: string, token: string) => Promise<void>;
  setE2EEEnabled: (enabled: boolean) => Promise<void>;
};

export function useSocketCoreState(defaultIceServers: RTCIceServer[]) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const socketRef = useRef<Socket | null>(null);
  socketRef.current = socket;

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const currentUserRef = useRef<User | null>(null);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [servers, setServers] = useState<Server[]>([]);
  const [shouldAutoOpenExplore, setShouldAutoOpenExplore] = useState<boolean>(false);
  const consumeAutoOpenExplore = useCallback(() => setShouldAutoOpenExplore(false), []);
  const serversRef = useRef<Server[]>([]);
  useEffect(() => {
    serversRef.current = servers;
  }, [servers]);

  const [activeServerId, setActiveServerId] = useState<string>('');
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const activeChannelIdRef = useRef<string>('');
  useEffect(() => {
    activeChannelIdRef.current = activeChannelId;
  }, [activeChannelId]);

  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [mentionCounts, setMentionCounts] = useState<Record<string, number>>({});
  const [readCursors, setReadCursors] = useState<Record<string, string>>({});
  const readCursorsRef = useRef<Record<string, string>>({});
  readCursorsRef.current = readCursors;
  const [hasMoreMessages, setHasMoreMessages] = useState<Record<string, boolean>>({});
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] = useState<boolean>(false);
  const [pendingJumpTarget, setPendingJumpTarget] = useState<{ channelId: string; messageId: string } | null>(null);
  const clearPendingJumpTarget = useCallback(() => setPendingJumpTarget(null), []);

  const emitQueuedMessagePayload = useCallback(
    (payload: {
      serverId: string;
      channelId: string;
      content: string;
      replyTo?: { id: string; username: string; content: string };
    }) => {
      const s = socketRef.current;
      if (!s || !s.connected) return false;
      s.emit('send_message', payload);
      return true;
    },
    []
  );

  const [connectionState, setConnectionStateState] = useState<'connected' | 'reconnecting' | 'disconnected'>(
    'reconnecting'
  );
  const setConnectionState = useCallback((next: 'connected' | 'reconnecting' | 'disconnected') => {
    setConnectionStateState(next);
    setNetworkConnectionState(next);
  }, []);

  const { offlineQueue, enqueueMessage: enqueueOfflineMessage, retryQueuedMessage, cancelQueuedMessage } =
    useOfflineMessageQueue({
      isConnectedAndAuthed: Boolean(socket?.connected && isAuthenticated && connectionState === 'connected'),
      emitMessage: emitQueuedMessagePayload,
    });

  const lastVoiceChannelIdRef = useRef<string | null>(null);
  const [notificationPrefs, setNotificationPrefsState] = useState<Record<string, NotificationLevel>>(() => {
    try {
      const raw = localStorage.getItem('dc_notification_prefs');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const notificationPrefsRef = useRef<Record<string, NotificationLevel>>(notificationPrefs);
  notificationPrefsRef.current = notificationPrefs;
  const setTargetNotificationPref = useCallback((targetId: string, level: NotificationLevel) => {
    if (!targetId) return;
    setNotificationPrefsState((prev) => {
      const next = { ...prev };
      if (level === 'all') {
        delete next[targetId];
      } else {
        next[targetId] = level;
      }
      try {
        localStorage.setItem('dc_notification_prefs', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const [voiceTransportMode, setVoiceTransportMode] = useState<'p2p' | 'sfu'>('p2p');
  const livekitRoomRef = useRef<LiveKitRoomHandle | null>(null);
  const livekitScreenTracksRef = useRef<Array<{ track?: MediaStreamTrack }>>([]);
  const livekitRemoteVideoPubsRef = useRef<Map<string, { setVideoQuality?: (q: number) => void }>>(new Map());
  const [newIpAlert, setNewIpAlert] = useState<{ ip: string; timestamp: string } | null>(null);
  const dismissNewIpAlert = useCallback(() => setNewIpAlert(null), []);
  const [dmReadReceipts, setDmReadReceipts] = useState<Record<string, number>>({});
  const [gdmReadReceipts, setGdmReadReceipts] = useState<Record<string, Record<string, number>>>({});
  const [laserPoints, setLaserPoints] = useState<ScreenShareLaserPoint[]>([]);
  const screenShareStatsPrevRef = useRef<{ bytes: number; ts: number } | null>(null);
  const pendingMessageQueueRef = useRef<
    Array<{
      serverId: string;
      channelId: string;
      content: string;
      attachments?: MessageAttachment[];
      replyTo?: { id: string; username: string; content: string };
      forumPost?: ForumPostMeta;
      ttlSeconds?: number;
    }>
  >([]);
  const [adminFeedback, setAdminFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const appearance = useAppearancePrefs();
  const { setChatFontSizeState } = appearance;
  const setChatFontSize = (size: 'sm' | 'base' | 'lg') => {
    setChatFontSizeState(size);
    try {
      localStorage.setItem('dc_chat_font_size', size);
    } catch {}
  };

  const workspacePrefs = useUserWorkspacePrefs();
  const [messagesMap, setMessagesMap] = useState<Record<string, Message[]>>({});
  const messagesMapRef = useRef<Record<string, Message[]>>(messagesMap);
  useEffect(() => {
    messagesMapRef.current = messagesMap;
  }, [messagesMap]);

  const cloudSyncLoadedUserRef = useRef<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<User[]>([]);
  const onlineUsersRef = useRef<User[]>([]);
  useEffect(() => {
    onlineUsersRef.current = onlineUsers;
  }, [onlineUsers]);

  const voiceLifecycle = useVoiceChannelLifecycle();
  const [voicePullInvite, setVoicePullInvite] = useState<{
    requestId: string;
    fromUserId: string;
    fromUsername: string;
    fromAvatar?: string;
    targetChannelId: string;
    channelName: string;
    serverName: string;
  } | null>(null);
  const [voicePullNotice, setVoicePullNotice] = useState<{
    status: 'sent' | 'accepted' | 'rejected';
    message: string;
  } | null>(null);
  const [systemAnnouncement, setSystemAnnouncement] = useState<{
    sender: string;
    message: string;
    timestamp: string;
  } | null>(null);
  const [pinnedBanner, setPinnedBanner] = useState<{
    message: string;
    sender: string;
    updatedAt: string;
  } | null>(null);
  const [maintenanceStatus, setMaintenanceStatus] = useState<{ active: boolean; message: string }>({
    active: false,
    message: '',
  });
  const [currentServerHost, setCurrentServerHost] = useState<string>('localhost:4000');
  const currentServerHostRef = useRef<string>(currentServerHost);
  useEffect(() => {
    currentServerHostRef.current = currentServerHost;
  }, [currentServerHost]);

  const bookmarksAndSync = useBookmarkAndSyncState({
    isAuthenticated,
    currentServerHost,
    username: currentUser?.username,
  });
  const handleIncomingMissedCallEventRef = useRef(bookmarksAndSync.handleIncomingMissedCallEvent);
  handleIncomingMissedCallEventRef.current = bookmarksAndSync.handleIncomingMissedCallEvent;

  const [adminData, setAdminData] = useState<{
    stats: SystemStats;
    registeredUsers: User[];
    servers: Server[];
    auditLogs: AuditLog[];
    dedicatedServers?: DedicatedServerInfo[];
    issuedLicenses?: IssuedLicense[];
    storeSettings?: StoreSettings;
    connectionLogs?: UserConnectionRecord[];
  } | null>(null);
  const [generatedLicense, setGeneratedLicense] = useState<IssuedLicense | null>(null);
  const [myLicenses, setMyLicenses] = useState<IssuedLicense[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);
  const [activeSoundboardEffect, setActiveSoundboardEffect] = useState<{ soundId: string; username: string } | null>(
    null
  );
  const [radioBotState, setRadioBotState] = useState<RadioBotState>({
    isPlaying: false,
    mode: 'radio',
    stationId: 'lofi',
    volume: 0.5,
  });

  const [inputMode, setInputModeState] = useState<'vad' | 'ptt'>(() => {
    return (typeof window !== 'undefined' && (localStorage.getItem('dsp_inputMode') as 'vad' | 'ptt')) || 'vad';
  });
  const [pttKey, setPttKeyState] = useState<string>(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('dsp_pttKey')) || 'Control';
  });
  const [pttReleaseDelayMs, setPttReleaseDelayMsState] = useState<number>(() => {
    const raw = typeof window !== 'undefined' ? Number(localStorage.getItem('dc_ptt_release_delay_ms')) : 120;
    return Number.isFinite(raw) ? Math.max(0, Math.min(1500, Math.round(raw))) : 120;
  });
  const [autoGameDnd, setAutoGameDndState] = useState<boolean>(() => {
    return typeof window !== 'undefined' && localStorage.getItem('dc_auto_game_dnd') === 'true';
  });
  const autoGameDndRef = useRef(autoGameDnd);
  autoGameDndRef.current = autoGameDnd;
  const preGameStatusRef = useRef<'online' | 'idle' | null>(null);
  const inputModeRef = useRef(inputMode);
  inputModeRef.current = inputMode;
  const preGameAudioProfileRef = useRef<{ inputMode: 'vad' | 'ptt'; noiseProfile: NoiseDspProfile } | null>(null);
  const [isPttActive, setIsPttActive] = useState<boolean>(false);

  const setInputMode = (mode: 'vad' | 'ptt') => {
    setInputModeState(mode);
    try {
      localStorage.setItem('dsp_inputMode', mode);
    } catch {}
  };
  const setPttKey = (key: string) => {
    setPttKeyState(key);
    try {
      localStorage.setItem('dsp_pttKey', key);
    } catch {}
  };
  const setPttReleaseDelayMs = useCallback((ms: number) => {
    const clamped = Math.max(0, Math.min(1500, Math.round(Number(ms) || 0)));
    setPttReleaseDelayMsState(clamped);
    try {
      localStorage.setItem('dc_ptt_release_delay_ms', String(clamped));
    } catch {}
  }, []);
  const setAutoGameDnd = useCallback((enabled: boolean) => {
    setAutoGameDndState(Boolean(enabled));
    try {
      localStorage.setItem('dc_auto_game_dnd', enabled ? 'true' : 'false');
    } catch {}
  }, []);

  const [outputVolume, setOutputVolumeState] = useState<number>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_outputVolume') : null;
    return val !== null ? Number(val) : 100;
  });

  const audioPipeline = useAudioDspPipeline();
  const selectedOutputDeviceIdRef = useRef(audioPipeline.selectedOutputDeviceId);
  selectedOutputDeviceIdRef.current = audioPipeline.selectedOutputDeviceId;

  const [serverAnalyticsData, setServerAnalyticsData] = useState<ServerAnalyticsData | null>(null);
  const [voicePasswordError, setVoicePasswordError] = useState<string | null>(null);
  const [unlockedChannelIds, setUnlockedChannelIds] = useState<string[]>([]);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const peerIceRecoveryRef = useRef<Map<string, IceRecoveryController>>(new Map());
  const pendingIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const tauriInvokeRef = useRef<((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null>(null);

  useVoiceTelemetryReporter({
    isAuthenticated,
    connectedVoiceChannelId: voiceLifecycle.connectedVoiceChannelId,
    currentServerHost,
    voiceTransportMode,
    peerConnectionsRef,
  });

  const directCallState = useDirectCallState(defaultIceServers);
  const { iceServers: dynamicIceServers } = useDynamicIceServers({
    defaultIceServers,
    isAuthenticated: Boolean(currentUser),
  });
  useEffect(() => {
    if (Array.isArray(dynamicIceServers) && dynamicIceServers.length > 0) {
      directCallState.iceServersRef.current = dynamicIceServers;
    }
  }, [dynamicIceServers, directCallState.iceServersRef]);

  const isDMMode = activeServerId === 'direct-messages';
  const activeGroupDm = useMemo(
    () =>
      directCallState.activeGroupDmId
        ? directCallState.groupDms.find((g) => g.id === directCallState.activeGroupDmId) || null
        : null,
    [directCallState.groupDms, directCallState.activeGroupDmId]
  );
  const dmChannelId = activeGroupDm
    ? activeGroupDm.id
    : directCallState.activeDMUser && currentUser
    ? buildPersistentDmChannelId(currentUser.username, directCallState.activeDMUser.username)
    : 'dm-general';
  const virtualDMServer: Server | null = isDMMode
    ? {
        id: 'direct-messages',
        name: 'Direkt Mesajlar',
        icon: '💬',
        ownerId: 'system',
        roles: [],
        members: [],
        channels: [
          {
            id: dmChannelId,
            name: activeGroupDm
              ? activeGroupDm.name
              : directCallState.activeDMUser
              ? directCallState.activeDMUser.username
              : 'Sohbet',
            type: 'text',
            serverId: 'direct-messages',
            ...(activeGroupDm ? { topic: `${activeGroupDm.members.length} üye: ${activeGroupDm.members.join(', ')}` } : {}),
          },
        ],
      }
    : null;
  const activeServer = isDMMode
    ? virtualDMServer
    : servers.find((s) => s.id === activeServerId) || servers[0] || null;
  const activeServerRef = useRef<Server | null>(null);
  useEffect(() => {
    activeServerRef.current = activeServer;
  }, [activeServer]);
  const activeChannel: Channel | null = isDMMode
    ? virtualDMServer?.channels[0] || null
    : activeServer?.channels.find((c) => c.id === activeChannelId) ||
      activeServer?.channels.find((c) => c.type !== 'voice' && c.type !== 'stage') ||
      null;
  const activeChannelRef = useRef<Channel | null>(null);
  useEffect(() => {
    activeChannelRef.current = activeChannel;
  }, [activeChannel]);
  const messages = activeChannel ? messagesMap[activeChannel.id] || [] : [];

  const governance = useServerGovernanceAndStage({
    socket,
    currentUser,
    currentServerHost,
    setServers,
    groupDms: directCallState.groupDms,
    onlineUsers,
  });

  const socialState = useSocialAndFriendsState(socket);

  return {
    socket,
    setSocket,
    socketRef,
    currentUser,
    setCurrentUser,
    currentUserRef,
    isAuthenticated,
    setIsAuthenticated,
    servers,
    setServers,
    serversRef,
    shouldAutoOpenExplore,
    setShouldAutoOpenExplore,
    consumeAutoOpenExplore,
    activeServerId,
    setActiveServerId,
    activeChannelId,
    setActiveChannelId,
    activeChannelIdRef,
    unreadCounts,
    setUnreadCounts,
    mentionCounts,
    setMentionCounts,
    readCursors,
    setReadCursors,
    readCursorsRef,
    hasMoreMessages,
    setHasMoreMessages,
    isLoadingOlderMessages,
    setIsLoadingOlderMessages,
    pendingJumpTarget,
    setPendingJumpTarget,
    clearPendingJumpTarget,
    connectionState,
    setConnectionState,
    offlineQueue,
    enqueueOfflineMessage,
    retryQueuedMessage,
    cancelQueuedMessage,
    lastVoiceChannelIdRef,
    notificationPrefs,
    setNotificationPrefsState,
    notificationPrefsRef,
    setTargetNotificationPref,
    voiceTransportMode,
    setVoiceTransportMode,
    livekitRoomRef,
    livekitScreenTracksRef,
    livekitRemoteVideoPubsRef,
    newIpAlert,
    setNewIpAlert,
    dismissNewIpAlert,
    dmReadReceipts,
    setDmReadReceipts,
    gdmReadReceipts,
    setGdmReadReceipts,
    laserPoints,
    setLaserPoints,
    screenShareStatsPrevRef,
    pendingMessageQueueRef,
    adminFeedback,
    setAdminFeedback,
    appearance,
    setChatFontSize,
    workspacePrefs,
    messagesMap,
    setMessagesMap,
    messagesMapRef,
    cloudSyncLoadedUserRef,
    onlineUsers,
    setOnlineUsers,
    onlineUsersRef,
    voiceLifecycle,
    voicePullInvite,
    setVoicePullInvite,
    voicePullNotice,
    setVoicePullNotice,
    systemAnnouncement,
    setSystemAnnouncement,
    pinnedBanner,
    setPinnedBanner,
    maintenanceStatus,
    setMaintenanceStatus,
    currentServerHost,
    setCurrentServerHost,
    currentServerHostRef,
    bookmarksAndSync,
    handleIncomingMissedCallEventRef,
    adminData,
    setAdminData,
    generatedLicense,
    setGeneratedLicense,
    myLicenses,
    setMyLicenses,
    storeSettings,
    setStoreSettings,
    activeSoundboardEffect,
    setActiveSoundboardEffect,
    radioBotState,
    setRadioBotState,
    inputMode,
    setInputMode,
    pttKey,
    setPttKey,
    pttReleaseDelayMs,
    setPttReleaseDelayMs,
    autoGameDnd,
    setAutoGameDnd,
    autoGameDndRef,
    preGameStatusRef,
    inputModeRef,
    preGameAudioProfileRef,
    isPttActive,
    setIsPttActive,
    outputVolume,
    setOutputVolumeState,
    audioPipeline,
    selectedOutputDeviceIdRef,
    serverAnalyticsData,
    setServerAnalyticsData,
    voicePasswordError,
    setVoicePasswordError,
    unlockedChannelIds,
    setUnlockedChannelIds,
    localStreamRef,
    screenStreamRef,
    peerConnectionsRef,
    peerIceRecoveryRef,
    pendingIceCandidatesRef,
    tauriInvokeRef,
    directCallState,
    activeGroupDm,
    activeServer,
    activeServerRef,
    activeChannel,
    activeChannelRef,
    messages,
    governance,
    socialState,
  };
}
