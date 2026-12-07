import { useEffect } from 'react';
import type { MutableRefObject } from 'react';
import { io, Socket } from 'socket.io-client';
import { isNativeAppRuntime } from '../../utils/authFetch';
import type { useSocketCoreState } from './useSocketCoreState';
import type { useDirectCallAndRemoteAssistBridge } from './useDirectCallAndRemoteAssistBridge';
import type { useVoiceRecordingWebcamAndEq } from './useVoiceRecordingWebcamAndEq';
import type { useSessionHealthAndIdle } from './useSessionHealthAndIdle';
import type { useAudioStreamAndDspControls } from './useAudioStreamAndDspControls';
import type { useRealtimeAuthAndAdminActions } from './useRealtimeAuthAndAdminActions';
import { registerAuthAndSessionEvents } from '../socketEvents/registerAuthAndSessionEvents';
import { registerLiveKitAndVoiceSfuEvents } from '../socketEvents/registerLiveKitAndVoiceSfuEvents';
import { registerChatAndChannelEvents } from '../socketEvents/registerChatAndChannelEvents';
import { registerDirectCallAndRemoteAssistEvents } from '../socketEvents/registerDirectCallAndRemoteAssistEvents';
import { registerAdminAndSocialEvents } from '../socketEvents/registerAdminAndSocialEvents';

export interface UseSocketIoConnectionLifecycleParams {
  core: ReturnType<typeof useSocketCoreState>;
  remoteBridge: ReturnType<typeof useDirectCallAndRemoteAssistBridge>;
  voiceWebcamEq: ReturnType<typeof useVoiceRecordingWebcamAndEq>;
  sessionHealth: ReturnType<typeof useSessionHealthAndIdle>;
  audioDsp: ReturnType<typeof useAudioStreamAndDspControls>;
  authAdminActions: ReturnType<typeof useRealtimeAuthAndAdminActions>;
  createPeerConnection: (targetUserId: string, stream: MediaStream, sock: Socket) => RTCPeerConnection;
  forwardOverlayEventToTauriRef?: MutableRefObject<unknown>;
}

export function useSocketIoConnectionLifecycle({
  core,
  remoteBridge,
  voiceWebcamEq,
  sessionHealth,
  audioDsp,
  authAdminActions,
  createPeerConnection,
}: UseSocketIoConnectionLifecycleParams) {
  useEffect(() => {
    const isNativeApp = isNativeAppRuntime();
    const isDevVite = typeof window !== 'undefined' && window.location.port === '5173';
    const defaultHost = isNativeApp
      ? 'ses.yahyakemalokutan.com'
      : !isDevVite && typeof window !== 'undefined' && window.location.host
      ? window.location.host
      : 'localhost:4000';

    const savedHost = localStorage.getItem('dc_dedicated_server_host') || defaultHost;
    core.setCurrentServerHost(savedHost);
    const backendUrl =
      savedHost.startsWith('http://') || savedHost.startsWith('https://')
        ? savedHost
        : isNativeApp
        ? `${savedHost.startsWith('localhost') || savedHost.startsWith('127.0.0.1') ? 'http:' : 'https:'}//${savedHost}`
        : `${window.location.protocol}//${savedHost}`;

    let handshakeUsername = '';
    let handshakeAvatar = '🎮';
    const savedAuth = localStorage.getItem('dc_clone_auth');
    if (savedAuth) {
      try {
        const creds = JSON.parse(savedAuth) as { username?: string; avatar?: string };
        handshakeUsername = creds.username || '';
        handshakeAvatar = creds.avatar || '🎮';
      } catch {}
    }

    const newSocket = io(backendUrl, {
      transports: ['websocket', 'polling'],
      auth: {
        clientSignature: 'OFFICIAL_APP_CLIENT_TOKEN_V1_VERIFIED',
        username: handshakeUsername,
        avatar: handshakeAvatar,
      },
    });
    core.setSocket(newSocket);

    registerAuthAndSessionEvents({
      newSocket,
      backendUrl,
      isNativeApp,
      savedAuth,
      currentUserRef: core.currentUserRef,
      lastVoiceChannelIdRef: core.lastVoiceChannelIdRef,
      pendingMessageQueueRef: core.pendingMessageQueueRef,
      readCursorsRef: core.readCursorsRef,
      setConnectionState: core.setConnectionState,
      setIsAuthenticated: core.setIsAuthenticated,
      setCurrentUser: core.setCurrentUser,
      setShouldAutoOpenExplore: core.setShouldAutoOpenExplore,
      setConnectedVoiceChannelId: core.voiceLifecycle.setConnectedVoiceChannelId,
      setNewIpAlert: core.setNewIpAlert,
      setServers: core.setServers,
      setGroupDms: core.directCallState.setGroupDms,
      setOnlineUsers: core.setOnlineUsers,
      setMessagesMap: core.setMessagesMap,
      setHasMoreMessages: core.setHasMoreMessages,
      setReadCursors: core.setReadCursors,
      setUnreadCounts: core.setUnreadCounts,
      setActiveServerId: core.setActiveServerId,
      setActiveChannelId: core.setActiveChannelId,
      resetToMainServer: authAdminActions.resetToMainServer,
    });

    registerLiveKitAndVoiceSfuEvents({
      newSocket,
      backendUrl,
      currentUserRef: core.currentUserRef,
      onlineUsersRef: core.onlineUsersRef,
      serversRef: core.serversRef,
      currentServerHostRef: core.currentServerHostRef,
      activeChannelRef: core.activeChannelRef,
      activeServerRef: core.activeServerRef,
      livekitRoomRef: core.livekitRoomRef,
      livekitScreenTracksRef: core.livekitScreenTracksRef,
      livekitRemoteVideoPubsRef: core.livekitRemoteVideoPubsRef,
      voiceE2eeEnabledRef: audioDsp.voiceE2eeEnabledRef,
      voiceE2eePassphraseRef: audioDsp.voiceE2eePassphraseRef,
      userVolumesRef: voiceWebcamEq.userVolumesRef,
      userLocalMutesRef: voiceWebcamEq.userLocalMutesRef,
      isDeafenedRef: voiceWebcamEq.isDeafenedRef,
      outputVolumeRef: voiceWebcamEq.outputVolumeRef,
      selectedOutputDeviceIdRef: core.selectedOutputDeviceIdRef,
      globalLoudnessNormalizeRef: audioDsp.globalLoudnessNormalizeRef,
      spatialAudioEnabledRef: audioDsp.spatialAudioEnabledRef,
      userAudioEqRef: audioDsp.userAudioEqRef,
      audioElementsRef: core.audioPipeline.audioElementsRef,
      localStreamRef: core.localStreamRef,
      screenStreamRef: core.screenStreamRef,
      peerConnectionsRef: core.peerConnectionsRef,
      peerIceRecoveryRef: core.peerIceRecoveryRef,
      pendingIceCandidatesRef: core.pendingIceCandidatesRef,
      iceServersRef: core.directCallState.iceServersRef,
      lastVoiceChannelIdRef: core.lastVoiceChannelIdRef,
      tsSoundEffectsRef: voiceWebcamEq.tsSoundEffectsRef,
      isMuted: core.voiceLifecycle.isMuted,
      setSfuE2eeActive: audioDsp.setSfuE2eeActive,
      setVoiceTransportMode: core.setVoiceTransportMode,
      setOnlineUsers: core.setOnlineUsers,
      setRemoteScreenStreams: core.voiceLifecycle.setRemoteScreenStreams,
      setActiveMeetingNotesBanner: audioDsp.setActiveMeetingNotesBanner,
      setActiveSoundboardEffect: core.setActiveSoundboardEffect,
      setRadioBotState: core.setRadioBotState,
      setPrioritySpeakerUsername: voiceWebcamEq.setPrioritySpeakerUsername,
      setRemoteWebcamUserIds: voiceWebcamEq.setRemoteWebcamUserIds,
      setConnectedVoiceChannelId: core.voiceLifecycle.setConnectedVoiceChannelId,
      setIsMuted: core.voiceLifecycle.setIsMuted,
      setIsDeafened: core.voiceLifecycle.setIsDeafened,
      setLaserPoints: core.setLaserPoints,
      setVoicePasswordError: core.setVoicePasswordError,
      setVoicePullInvite: core.setVoicePullInvite,
      setVoicePullNotice: core.setVoicePullNotice,
      setActiveWhisperFrom: voiceWebcamEq.setActiveWhisperFrom,
      applyRemoteAudioEq: audioDsp.applyRemoteAudioEq,
      disposeRemoteAudioEqChain: audioDsp.disposeRemoteAudioEqChain,
      getLocalAudioStream: audioDsp.getLocalAudioStream,
      createPeerConnection,
      cleanupWebRTC: audioDsp.cleanupWebRTC,
    });

    registerChatAndChannelEvents({
      newSocket,
      currentUserRef: core.currentUserRef,
      onlineUsersRef: core.onlineUsersRef,
      serversRef: core.serversRef,
      activeChannelIdRef: core.activeChannelIdRef,
      currentServerHostRef: core.currentServerHostRef,
      keywordAlertsRef: core.workspacePrefs.keywordAlertsRef,
      notificationPrefsRef: core.notificationPrefsRef,
      desktopNotificationsRef: voiceWebcamEq.desktopNotificationsRef,
      tsSoundEffectsRef: voiceWebcamEq.tsSoundEffectsRef,
      peerConnectionsRef: core.peerConnectionsRef,
      setGroupDms: core.directCallState.setGroupDms,
      setActiveGroupDmId: core.directCallState.setActiveGroupDmId,
      setActiveDMUser: core.directCallState.setActiveDMUser,
      setActiveServerId: core.setActiveServerId,
      setActiveChannelId: core.setActiveChannelId,
      setIsLoadingOlderMessages: core.setIsLoadingOlderMessages,
      setHasMoreMessages: core.setHasMoreMessages,
      setMessagesMap: core.setMessagesMap,
      setUnreadCounts: core.setUnreadCounts,
      setUnreadDMByUser: core.directCallState.setUnreadDMByUser,
      setMentionCounts: core.setMentionCounts,
      setDmReadReceipts: core.setDmReadReceipts,
      setGdmReadReceipts: core.setGdmReadReceipts,
      setServers: core.setServers,
    });

    registerDirectCallAndRemoteAssistEvents({
      newSocket,
      currentUserRef: core.currentUserRef,
      directCallRef: core.directCallState.directCallRef,
      remoteAssistRef: core.directCallState.remoteAssistRef,
      DEFAULT_REMOTE_ASSIST_STATE: core.directCallState.DEFAULT_REMOTE_ASSIST_STATE,
      peerConnectionsRef: core.peerConnectionsRef,
      audioElementsRef: core.audioPipeline.audioElementsRef,
      directMediaTrackKindsRef: core.directCallState.directMediaTrackKindsRef,
      receivedRemoteVideoTracksRef: core.directCallState.receivedRemoteVideoTracksRef,
      handleIncomingMissedCallEventRef: core.handleIncomingMissedCallEventRef,
      setDirectCall: core.directCallState.setDirectCall,
      setPartnerDirectScreenSharing: core.directCallState.setPartnerDirectScreenSharing,
      setPartnerDirectCameraOn: core.directCallState.setPartnerDirectCameraOn,
      setRemoteScreenStreams: core.voiceLifecycle.setRemoteScreenStreams,
      setRemoteCameraStreams: core.voiceLifecycle.setRemoteCameraStreams,
      setRemoteAssist: core.directCallState.setRemoteAssist,
      setLastClipboardNotice: core.directCallState.setLastClipboardNotice,
      setRemoteLaser: core.directCallState.setRemoteLaser,
      setRemoteAnnotations: core.directCallState.setRemoteAnnotations,
      pushDirectCallToast: core.directCallState.pushDirectCallToast,
      getTauriInvoke: remoteBridge.getTauriInvoke,
      getLocalAudioStream: audioDsp.getLocalAudioStream,
      createPeerConnection,
      setupDirectDataChannelsOnPeer: remoteBridge.setupDirectDataChannelsOnPeer,
      cleanupDirectCallMedia: remoteBridge.cleanupDirectCallMedia,
      forwardOverlayEventToTauri: remoteBridge.forwardOverlayEventToTauri,
      syncTauriRemoteAssistHost: remoteBridge.syncTauriRemoteAssistHost,
      dispatchIncomingRemoteInput: remoteBridge.dispatchIncomingRemoteInput,
    });

    registerAdminAndSocialEvents({
      newSocket,
      currentUserRef: core.currentUserRef,
      tsSoundEffectsRef: voiceWebcamEq.tsSoundEffectsRef,
      screenAudioElementsRef: core.directCallState.screenAudioElementsRef,
      peerConnectionsRef: core.peerConnectionsRef,
      audioElementsRef: core.audioPipeline.audioElementsRef,
      setOnlineUsers: core.setOnlineUsers,
      setCurrentUser: core.setCurrentUser,
      setDirectCall: core.directCallState.setDirectCall,
      setRemoteScreenStreams: core.voiceLifecycle.setRemoteScreenStreams,
      setRemoteCameraStreams: core.voiceLifecycle.setRemoteCameraStreams,
      setAdminData: core.setAdminData,
      setStoreSettings: core.setStoreSettings,
      setGeneratedLicense: core.setGeneratedLicense,
      setMyLicenses: core.setMyLicenses,
      setAdminFeedback: core.setAdminFeedback,
      setSystemAnnouncement: core.setSystemAnnouncement,
      setPinnedBanner: core.setPinnedBanner,
      setMaintenanceStatus: core.setMaintenanceStatus,
      setFriends: core.socialState.setFriends,
      setIncomingFriendRequests: core.socialState.setIncomingFriendRequests,
      setOutgoingFriendRequests: core.socialState.setOutgoingFriendRequests,
      setWatchTogetherState: voiceWebcamEq.setWatchTogetherState,
      setMiniGameState: voiceWebcamEq.setMiniGameState,
      setLeaderboardData: voiceWebcamEq.setLeaderboardData,
      setServerAnalyticsData: core.setServerAnalyticsData,
      resetToMainServer: authAdminActions.resetToMainServer,
      fireReminderNotification: sessionHealth.fireReminderNotification,
    });

    const handleNetworkOnline = () => {
      if (!newSocket.connected) {
        newSocket.connect();
      }
    };
    window.addEventListener('online', handleNetworkOnline);

    return () => {
      window.removeEventListener('online', handleNetworkOnline);
      audioDsp.cleanupWebRTC();
      newSocket.disconnect();
    };
  }, [audioDsp.cleanupWebRTC]);
}
