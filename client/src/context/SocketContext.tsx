import React, { useRef } from 'react';
import type { UserAudioEq } from '../hooks/useRemoteAudioEqNormalizer';
import { useSocketCoreState } from './hooks/useSocketCoreState';
import { useSessionHealthAndIdle } from './hooks/useSessionHealthAndIdle';
import { useDirectCallAndRemoteAssistBridge } from './hooks/useDirectCallAndRemoteAssistBridge';
import { useVoiceRecordingWebcamAndEq } from './hooks/useVoiceRecordingWebcamAndEq';
import { useAudioStreamAndDspControls } from './hooks/useAudioStreamAndDspControls';
import { useWebRtcPeerAndPtt } from './hooks/useWebRtcPeerAndPtt';
import { useRealtimeAuthAndAdminActions } from './hooks/useRealtimeAuthAndAdminActions';
import { useRealtimeDirectCallAndAssistActions } from './hooks/useRealtimeDirectCallAndAssistActions';
import { useRealtimeChatAndServerActions } from './hooks/useRealtimeChatAndServerActions';
import { useRealtimeServerManagementActions } from './hooks/useRealtimeServerManagementActions';
import { useRealtimeVoiceAndScreenShareActions } from './hooks/useRealtimeVoiceAndScreenShareActions';
import { useRealtimeAccountAndCloudSync } from './hooks/useRealtimeAccountAndCloudSync';
import { useRealtimeNativeTrayAndCloudPrefs } from './hooks/useRealtimeNativeTrayAndCloudPrefs';
import { useSocketIoConnectionLifecycle } from './hooks/useSocketIoConnectionLifecycle';
import { useSocketContextProviders } from './hooks/useSocketContextProviders';
import { AuthContext } from './AuthContext';
import { ChatContext, type ChatLayoutMode } from './ChatContext';
import { VoiceContext, type AudioWorkletTelemetry } from './VoiceContext';
import { SocialContext } from './SocialContext';
import { WorkspaceContext } from './WorkspaceContext';
import { LIGHT_THEMES, type RadioBotState, type UiThemeId } from './socketContextTypes';

export type { UserAudioEq, ChatLayoutMode, AudioWorkletTelemetry, RadioBotState, UiThemeId };
export { LIGHT_THEMES };

const viteEnv: Record<string, string | undefined> =
  (import.meta as { env?: Record<string, string | undefined> }).env || {};
const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  ...(viteEnv.VITE_TURN_URL
    ? [
        {
          urls: viteEnv.VITE_TURN_URL,
          ...(viteEnv.VITE_TURN_USERNAME ? { username: viteEnv.VITE_TURN_USERNAME } : {}),
          ...(viteEnv.VITE_TURN_CREDENTIAL ? { credential: viteEnv.VITE_TURN_CREDENTIAL } : {}),
        },
      ]
    : []),
];

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const core = useSocketCoreState(DEFAULT_ICE_SERVERS);

  const remoteBridge = useDirectCallAndRemoteAssistBridge({
    tauriInvokeRef: core.tauriInvokeRef,
    remoteAssistRef: core.directCallState.remoteAssistRef,
    setRemoteAssist: core.directCallState.setRemoteAssist,
    remoteAssistSafeModeRef: core.directCallState.remoteAssistSafeModeRef,
    setRemoteAssistSafeModeState: core.directCallState.setRemoteAssistSafeModeState,
    setIsDirectScreenSharing: core.directCallState.setIsDirectScreenSharing,
    setPartnerDirectScreenSharing: core.directCallState.setPartnerDirectScreenSharing,
    setIsDirectCameraOn: core.directCallState.setIsDirectCameraOn,
    setPartnerDirectCameraOn: core.directCallState.setPartnerDirectCameraOn,
    setLocalDirectCameraStream: core.voiceLifecycle.setLocalDirectCameraStream,
    setRemoteLaser: core.directCallState.setRemoteLaser,
    setRemoteAnnotations: core.directCallState.setRemoteAnnotations,
    remoteAnnotations: core.directCallState.remoteAnnotations,
    directCall: core.directCallState.directCall,
    directCallRef: core.directCallState.directCallRef,
    directScreenStreamRef: core.directCallState.directScreenStreamRef,
    directCameraStreamRef: core.directCallState.directCameraStreamRef,
    setRemoteScreenStreams: core.voiceLifecycle.setRemoteScreenStreams,
    setRemoteCameraStreams: core.voiceLifecycle.setRemoteCameraStreams,
    remoteDataChannelsRef: core.directCallState.remoteDataChannelsRef,
    screenAudioElementsRef: core.directCallState.screenAudioElementsRef,
    directMediaTrackKindsRef: core.directCallState.directMediaTrackKindsRef,
    receivedRemoteVideoTracksRef: core.directCallState.receivedRemoteVideoTracksRef,
    directStatsPrevRef: core.directCallState.directStatsPrevRef,
    peerConnectionsRef: core.peerConnectionsRef,
    DEFAULT_REMOTE_ASSIST_STATE: core.directCallState.DEFAULT_REMOTE_ASSIST_STATE,
  });

  const voiceWebcamEq = useVoiceRecordingWebcamAndEq({
    socket: core.socket,
    audioElementsRef: core.audioPipeline.audioElementsRef,
    isDeafened: core.voiceLifecycle.isDeafened,
    outputVolume: core.outputVolume,
    localStreamRef: core.localStreamRef,
    activeServerRef: core.activeServerRef,
    screenStreamRef: core.screenStreamRef,
    peerConnectionsRef: core.peerConnectionsRef,
  });

  const sessionHealth = useSessionHealthAndIdle({
    socket: core.socket,
    isAuthenticated: core.isAuthenticated,
    currentUser: core.currentUser,
    currentUserRef: core.currentUserRef,
    currentServerHost: core.currentServerHost,
    currentServerHostRef: core.currentServerHostRef,
    tsSoundEffectsRef: voiceWebcamEq.tsSoundEffectsRef,
    unreadCounts: core.unreadCounts,
  });

  const audioDsp = useAudioStreamAndDspControls({
    socket: core.socket,
    currentUser: core.currentUser,
    onlineUsers: core.onlineUsers,
    connectedVoiceChannelId: core.voiceLifecycle.connectedVoiceChannelId,
    connectedVoiceChannelIdRef: core.voiceLifecycle.connectedVoiceChannelIdRef,
    isMuted: core.voiceLifecycle.isMuted,
    isDeafened: core.voiceLifecycle.isDeafened,
    outputVolume: core.outputVolume,
    setOutputVolumeState: core.setOutputVolumeState,
    setIsSpeaking: core.voiceLifecycle.setIsSpeaking,
    setVoiceTransportMode: core.setVoiceTransportMode,
    resetVoiceMediaState: core.voiceLifecycle.resetVoiceMediaState,
    setLocalDirectCameraStream: core.voiceLifecycle.setLocalDirectCameraStream,
    localStreamRef: core.localStreamRef,
    screenStreamRef: core.screenStreamRef,
    peerConnectionsRef: core.peerConnectionsRef,
    peerIceRecoveryRef: core.peerIceRecoveryRef,
    livekitRoomRef: core.livekitRoomRef,
    livekitScreenTracksRef: core.livekitScreenTracksRef,
    screenAudioElementsRef: core.directCallState.screenAudioElementsRef,
    remoteDataChannelsRef: core.directCallState.remoteDataChannelsRef,
    userVolumes: voiceWebcamEq.userVolumes,
    userLocalMutes: voiceWebcamEq.userLocalMutes,
    audioPipeline: core.audioPipeline,
  });

  const { createPeerConnection } = useWebRtcPeerAndPtt({
    socket: core.socket,
    currentUserRef: core.currentUserRef,
    iceServersRef: core.directCallState.iceServersRef,
    voiceE2eeKeyRef: audioDsp.voiceE2eeKeyRef,
    localStreamRef: core.localStreamRef,
    screenStreamRef: core.screenStreamRef,
    peerIceRecoveryRef: core.peerIceRecoveryRef,
    attachIncomingDataChannelHandlers: remoteBridge.attachIncomingDataChannelHandlers,
    receivedRemoteVideoTracksRef: core.directCallState.receivedRemoteVideoTracksRef,
    directMediaTrackKindsRef: core.directCallState.directMediaTrackKindsRef,
    directCallRef: core.directCallState.directCallRef,
    directCallStatus: core.directCallState.directCall?.status,
    connectedVoiceChannelId: core.voiceLifecycle.connectedVoiceChannelId,
    partnerDirectCameraOnRef: core.directCallState.partnerDirectCameraOnRef,
    partnerDirectScreenSharingRef: core.directCallState.partnerDirectScreenSharingRef,
    setRemoteCameraStreams: core.voiceLifecycle.setRemoteCameraStreams,
    setRemoteScreenStreams: core.voiceLifecycle.setRemoteScreenStreams,
    audioElementsRef: core.audioPipeline.audioElementsRef,
    screenAudioElementsRef: core.directCallState.screenAudioElementsRef,
    isDeafened: core.voiceLifecycle.isDeafened,
    isMuted: core.voiceLifecycle.isMuted,
    outputVolume: audioDsp.outputVolume,
    selectedOutputDeviceId: core.audioPipeline.selectedOutputDeviceId,
    lowLatencyAudio: audioDsp.lowLatencyAudio,
    userVolumes: voiceWebcamEq.userVolumes,
    userLocalMutes: voiceWebcamEq.userLocalMutes,
    userAudioEqRef: audioDsp.userAudioEqRef,
    globalLoudnessNormalizeRef: audioDsp.globalLoudnessNormalizeRef,
    spatialAudioEnabledRef: audioDsp.spatialAudioEnabledRef,
    applyRemoteAudioEq: audioDsp.applyRemoteAudioEq,
    inputMode: core.inputMode,
    pttKey: core.pttKey,
    pttReleaseDelayMs: core.pttReleaseDelayMs,
    isPttActive: core.isPttActive,
    setIsPttActive: core.setIsPttActive,
    setIsSpeaking: core.voiceLifecycle.setIsSpeaking,
    pttBeepRef: voiceWebcamEq.pttBeepRef,
    tsSoundEffectsRef: voiceWebcamEq.tsSoundEffectsRef,
  });

  const toggleMuteRef = useRef<() => void>(() => {});
  const toggleDeafenRef = useRef<() => void>(() => {});
  const leaveVoiceChannelRef = useRef<() => void>(() => {});

  const authAdminActions = useRealtimeAuthAndAdminActions({
    socket: core.socket,
    currentUser: core.currentUser,
    currentServerHost: core.currentServerHost,
    setCurrentUser: core.setCurrentUser,
    setIsAuthenticated: core.setIsAuthenticated,
    setCurrentServerHost: core.setCurrentServerHost,
    setAdminData: core.setAdminData,
    setStoreSettings: core.setStoreSettings,
    setMyLicenses: core.setMyLicenses,
    setGeneratedLicense: core.setGeneratedLicense,
    setSystemAnnouncement: core.setSystemAnnouncement,
    cleanupWebRTC: audioDsp.cleanupWebRTC,
  });

  const directAssistActions = useRealtimeDirectCallAndAssistActions({
    socket: core.socket,
    currentUser: core.currentUser,
    currentUserRef: core.currentUserRef,
    servers: core.servers,
    currentServerHostRef: core.currentServerHostRef,
    connectedVoiceChannelIdRef: core.voiceLifecycle.connectedVoiceChannelIdRef,
    leaveVoiceChannelRef,
    setActiveDMUser: core.directCallState.setActiveDMUser,
    setActiveGroupDmId: core.directCallState.setActiveGroupDmId,
    setActiveServerId: core.setActiveServerId,
    setActiveChannelId: core.setActiveChannelId,
    setUnreadDMByUser: core.directCallState.setUnreadDMByUser,
    setUnreadCounts: core.setUnreadCounts,
    directCall: core.directCallState.directCall,
    setDirectCall: core.directCallState.setDirectCall,
    directCallRef: core.directCallState.directCallRef,
    pushDirectCallToast: core.directCallState.pushDirectCallToast,
    getLocalAudioStream: audioDsp.getLocalAudioStream,
    cleanupDirectCallMedia: remoteBridge.cleanupDirectCallMedia,
    peerConnectionsRef: core.peerConnectionsRef,
    audioElementsRef: core.audioPipeline.audioElementsRef,
    directScreenStreamRef: core.directCallState.directScreenStreamRef,
    directCameraStreamRef: core.directCallState.directCameraStreamRef,
    renegotiateDirectPeerConnection: remoteBridge.renegotiateDirectPeerConnection,
    setIsDirectScreenSharing: core.directCallState.setIsDirectScreenSharing,
    isDirectCameraOn: core.directCallState.isDirectCameraOn,
    setIsDirectCameraOn: core.directCallState.setIsDirectCameraOn,
    setLocalDirectCameraStream: core.voiceLifecycle.setLocalDirectCameraStream,
    remoteAssistRef: core.directCallState.remoteAssistRef,
    setRemoteAssist: core.directCallState.setRemoteAssist,
    DEFAULT_REMOTE_ASSIST_STATE: core.directCallState.DEFAULT_REMOTE_ASSIST_STATE,
    getTauriInvoke: remoteBridge.getTauriInvoke,
    syncTauriRemoteAssistHost: remoteBridge.syncTauriRemoteAssistHost,
    remoteDataChannelsRef: core.directCallState.remoteDataChannelsRef,
    setRemoteAnnotations: core.directCallState.setRemoteAnnotations,
  });

  const chatActions = useRealtimeChatAndServerActions({
    socket: core.socket,
    isAuthenticated: core.isAuthenticated,
    currentUserRef: core.currentUserRef,
    servers: core.servers,
    serversRef: core.serversRef,
    activeServer: core.activeServer,
    activeChannel: core.activeChannel,
    activeChannelId: core.activeChannelId,
    activeGroupDm: core.activeGroupDm,
    onlineUsersRef: core.onlineUsersRef,
    messagesMapRef: core.messagesMapRef,
    pendingMessageQueueRef: core.pendingMessageQueueRef,
    setActiveDMUser: core.directCallState.setActiveDMUser,
    setActiveGroupDmId: core.directCallState.setActiveGroupDmId,
    setActiveServerId: core.setActiveServerId,
    setActiveChannelId: core.setActiveChannelId,
    setUnreadCounts: core.setUnreadCounts,
    setMentionCounts: core.setMentionCounts,
    setMessagesMap: core.setMessagesMap,
    setHasMoreMessages: core.setHasMoreMessages,
    setIsLoadingOlderMessages: core.setIsLoadingOlderMessages,
    setPendingJumpTarget: core.setPendingJumpTarget,
    openDirectMessage: directAssistActions.openDirectMessage,
    enqueueOfflineMessage: core.enqueueOfflineMessage,
    requestGroupE2eeKeys: core.governance.requestGroupE2eeKeys,
  });

  const serverActions = useRealtimeServerManagementActions({
    socket: core.socket,
    currentUser: core.currentUser,
    activeServer: core.activeServer,
    serversRef: core.serversRef,
    peerConnectionsRef: core.peerConnectionsRef,
    setServers: core.setServers,
    setMessagesMap: core.setMessagesMap,
    setHasMoreMessages: core.setHasMoreMessages,
    setActiveDMUser: core.directCallState.setActiveDMUser,
    setActiveServerId: core.setActiveServerId,
    setActiveChannelId: core.setActiveChannelId,
  });

  const voiceScreenActions = useRealtimeVoiceAndScreenShareActions({
    socket: core.socket,
    isAuthenticated: core.isAuthenticated,
    currentUser: core.currentUser,
    currentUserRef: core.currentUserRef,
    setCurrentUser: core.setCurrentUser,
    serversRef: core.serversRef,
    currentServerHostRef: core.currentServerHostRef,
    connectedVoiceChannelId: core.voiceLifecycle.connectedVoiceChannelId,
    setConnectedVoiceChannelId: core.voiceLifecycle.setConnectedVoiceChannelId,
    lastVoiceChannelIdRef: core.lastVoiceChannelIdRef,
    isMuted: core.voiceLifecycle.isMuted,
    setIsMuted: core.voiceLifecycle.setIsMuted,
    isDeafened: core.voiceLifecycle.isDeafened,
    setIsDeafened: core.voiceLifecycle.setIsDeafened,
    isScreenSharing: core.voiceLifecycle.isScreenSharing,
    setIsScreenSharing: core.voiceLifecycle.setIsScreenSharing,
    screenStream: core.voiceLifecycle.screenStream,
    setScreenStream: core.voiceLifecycle.setScreenStream,
    screenStreamRef: core.screenStreamRef,
    localStreamRef: core.localStreamRef,
    audioElementsRef: core.audioPipeline.audioElementsRef,
    peerConnectionsRef: core.peerConnectionsRef,
    livekitRoomRef: core.livekitRoomRef,
    livekitScreenTracksRef: core.livekitScreenTracksRef,
    livekitRemoteVideoPubsRef: core.livekitRemoteVideoPubsRef,
    screenShareStatsPrevRef: core.screenShareStatsPrevRef,
    tsSoundEffectsRef: voiceWebcamEq.tsSoundEffectsRef,
    setVoicePasswordError: core.setVoicePasswordError,
    setUnlockedChannelIds: core.setUnlockedChannelIds,
    setVoicePullInvite: core.setVoicePullInvite,
    setVoicePullNotice: core.setVoicePullNotice,
    setRadioBotState: core.setRadioBotState,
    cleanupWebRTC: audioDsp.cleanupWebRTC,
  });

  const accountCloudSync = useRealtimeAccountAndCloudSync({
    socket: core.socket,
    isAuthenticated: core.isAuthenticated,
    currentServerHost: core.currentServerHost,
    currentUser: core.currentUser,
    currentUserRef: core.currentUserRef,
    setCurrentUser: core.setCurrentUser,
    setIsAuthenticated: core.setIsAuthenticated,
    servers: core.servers,
    serversRef: core.serversRef,
    groupDms: core.directCallState.groupDms,
    onlineUsers: core.onlineUsers,
    onlineUsersRef: core.onlineUsersRef,
    readCursorsRef: core.readCursorsRef,
    setReadCursors: core.setReadCursors,
    setUnreadCounts: core.setUnreadCounts,
    setUnreadDMByUser: core.directCallState.setUnreadDMByUser,
    setActiveDMUser: core.directCallState.setActiveDMUser,
    setActiveServerId: core.setActiveServerId,
    setActiveChannelId: core.setActiveChannelId,
    setMessagesMap: core.setMessagesMap,
    openDirectMessage: directAssistActions.openDirectMessage,
    cleanupWebRTC: audioDsp.cleanupWebRTC,
    connectedVoiceChannelId: core.voiceLifecycle.connectedVoiceChannelId,
    isMuted: core.voiceLifecycle.isMuted,
    isDeafened: core.voiceLifecycle.isDeafened,
    isSpeaking: core.voiceLifecycle.isSpeaking,
    directCall: core.directCallState.directCall,
    toggleMuteRef,
    toggleDeafenRef,
    leaveVoiceChannelRef,
    acceptDirectCall: directAssistActions.acceptDirectCall,
    declineDirectCall: directAssistActions.declineDirectCall,
    joinServerByInvite: serverActions.joinServerByInvite,
  });

  useRealtimeNativeTrayAndCloudPrefs({
    socket: core.socket,
    socketRef: core.socketRef,
    isAuthenticated: core.isAuthenticated,
    currentUser: core.currentUser,
    currentUserRef: core.currentUserRef,
    currentServerHost: core.currentServerHost,
    servers: core.servers,
    groupDms: core.directCallState.groupDms,
    activeServer: core.activeServer,
    activeChannel: core.activeChannel,
    messagesMap: core.messagesMap,
    onlineUsers: core.onlineUsers,
    connectedVoiceChannelId: core.voiceLifecycle.connectedVoiceChannelId,
    isMuted: core.voiceLifecycle.isMuted,
    isDeafened: core.voiceLifecycle.isDeafened,
    isSpeaking: core.voiceLifecycle.isSpeaking,
    isScreenSharing: core.voiceLifecycle.isScreenSharing,
    screenStream: core.voiceLifecycle.screenStream,
    ping: sessionHealth.ping,
    userVolumes: voiceWebcamEq.userVolumes,
    inputModeRef: core.inputModeRef,
    noiseProfileRef: core.audioPipeline.noiseProfileRef,
    autoGameDndRef: core.autoGameDndRef,
    preGameStatusRef: core.preGameStatusRef,
    preGameAudioProfileRef: core.preGameAudioProfileRef,
    detectedGameStartedAtRef: voiceScreenActions.detectedGameStartedAtRef,
    setDetectedGame: voiceScreenActions.setDetectedGame,
    setInputMode: core.setInputMode,
    setNoiseProfile: audioDsp.setNoiseProfile,
    setOverlayEnabled: voiceScreenActions.setOverlayEnabled,
    globalMuteShortcut: audioDsp.globalMuteShortcut,
    globalDeafenShortcut: audioDsp.globalDeafenShortcut,
    soundboardShortcut: audioDsp.soundboardShortcut,
    interactiveOverlayShortcut: audioDsp.interactiveOverlayShortcut,
    toggleMute: voiceScreenActions.toggleMute,
    toggleDeafen: voiceScreenActions.toggleDeafen,
    leaveVoiceChannel: voiceScreenActions.leaveVoiceChannel,
    joinVoiceChannel: voiceScreenActions.joinVoiceChannel,
    sendMessage: chatActions.sendMessage,
    setUserVolume: voiceWebcamEq.setUserVolume,
    updateProfileDetails: directAssistActions.updateProfileDetails,
    joinServerByInvite: serverActions.joinServerByInvite,
    stopRemoteAssist: directAssistActions.stopRemoteAssist,
    pauseRemoteAssist: directAssistActions.pauseRemoteAssist,
    pushDirectCallToast: core.directCallState.pushDirectCallToast,
    toggleOverlayWindow: voiceScreenActions.toggleOverlayWindow,
    toggleMuteRef,
    toggleDeafenRef,
    leaveVoiceChannelRef,
    cloudSyncLoadedUserRef: core.cloudSyncLoadedUserRef,
    uiTheme: core.appearance.uiTheme,
    setUiTheme: core.appearance.setUiTheme,
    customTheme: core.appearance.customTheme,
    setCustomTheme: core.appearance.setCustomTheme,
    language: core.appearance.language,
    setLanguage: core.appearance.setLanguage,
    ringtonePack: core.workspacePrefs.ringtonePack,
    setRingtonePack: core.workspacePrefs.setRingtonePack,
    showLinkPreviews: core.workspacePrefs.showLinkPreviews,
    setShowLinkPreviews: core.workspacePrefs.setShowLinkPreviews,
    userNotes: core.workspacePrefs.userNotes,
    setUserNotes: core.workspacePrefs.setUserNotes,
    bookmarkedMessages: core.bookmarksAndSync.bookmarkedMessages,
    setBookmarkedMessages: core.bookmarksAndSync.setBookmarkedMessages,
    showcaseBadges: core.workspacePrefs.showcaseBadges,
    setShowcaseBadgesState: core.workspacePrefs.setShowcaseBadgesState,
    bookmarkMeta: core.bookmarksAndSync.bookmarkMeta,
    setBookmarkMetaState: core.bookmarksAndSync.setBookmarkMetaState,
    personalNotes: core.workspacePrefs.personalNotes,
    setPersonalNotesState: core.workspacePrefs.setPersonalNotesState,
    keywordAlerts: core.workspacePrefs.keywordAlerts,
    setKeywordAlertsState: core.workspacePrefs.setKeywordAlertsState,
    setUserVolumes: voiceWebcamEq.setUserVolumes,
    userAudioEq: audioDsp.userAudioEq,
    setUserAudioEqState: audioDsp.setUserAudioEqState,
    notificationPrefs: core.notificationPrefs,
    setNotificationPrefsState: core.setNotificationPrefsState,
  });

  useSocketIoConnectionLifecycle({
    core,
    remoteBridge,
    voiceWebcamEq,
    sessionHealth,
    audioDsp,
    authAdminActions,
    createPeerConnection,
  });

  const { authValue, chatValue, voiceValue, socialValue, workspaceValue } = useSocketContextProviders({
    core,
    remoteBridge,
    voiceWebcamEq,
    sessionHealth,
    audioDsp,
    authAdminActions,
    directAssistActions,
    chatActions,
    serverActions,
    voiceScreenActions,
    accountCloudSync,
  });

  return (
    <AuthContext.Provider value={authValue}>
      <ChatContext.Provider value={chatValue}>
        <VoiceContext.Provider value={voiceValue}>
          <SocialContext.Provider value={socialValue}>
            <WorkspaceContext.Provider value={workspaceValue}>{children}</WorkspaceContext.Provider>
          </SocialContext.Provider>
        </VoiceContext.Provider>
      </ChatContext.Provider>
    </AuthContext.Provider>
  );
};
