import type {
  DirectCallState,
  DirectCallToast,
  DirectScreenShareOptions,
  MiniGameState,
  RemoteAssistAnnotationStroke,
  RemoteAssistPermissions,
  RemoteAssistState,
  ScreenShareLaserPoint,
  ScreenShareSettings,
  ScreenShareStats,
  User,
  ViewerStreamQuality,
  WatchTogetherState,
} from '../../types';
import type { SpatialPoint } from '../../utils/spatialAudioEngine';
import type { VoiceFxPreset } from '../../utils/voiceFxChain';
import type { UserAudioEq } from '../../hooks/useRemoteAudioEqNormalizer';
import type { NoiseDspProfile } from '../../utils/noiseDspProfiles';
import type { AudioWorkletTelemetry } from '../VoiceContext';
import type { VirtualBgMode } from '../../utils/cameraBlur';
import type { SoundPackType } from '../../utils/tsSoundEffects';
import type { RadioBotState } from './common';

export interface SocketVoiceAndMediaSlice {
  connectedVoiceChannelId: string | null;
  voiceTransportMode: 'p2p' | 'sfu';
  isMuted: boolean;
  isDeafened: boolean;
  isSpeaking: boolean;
  isScreenSharing: boolean;
  screenStream: MediaStream | null;
  remoteScreenStreams: Map<string, MediaStream>;
  remoteCameraStreams: Map<string, MediaStream>;
  localDirectCameraStream: MediaStream | null;
  inputMode: 'vad' | 'ptt';
  pttKey: string;
  isPttActive: boolean;
  pttReleaseDelayMs: number;
  setPttReleaseDelayMs: (ms: number) => void;
  setInputMode: (mode: 'vad' | 'ptt') => void;
  setPttKey: (key: string) => void;

  joinVoiceChannel: (channelId: string, password?: string) => void;
  moveVoiceUser: (targetUserId: string, targetChannelId: string) => void;
  leaveVoiceChannel: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  toggleRaiseHand: () => void;
  serverMuteUser: (targetUserId: string, muted?: boolean, deafened?: boolean) => void;
  muteAllVoiceChannel: (channelId: string, muted: boolean) => void;
  voicePasswordError: string | null;
  clearVoicePasswordError: () => void;
  unlockedChannelIds: string[];
  unlockChannel: (channelId: string) => void;

  voicePullInvite: {
    requestId: string;
    fromUserId: string;
    fromUsername: string;
    fromAvatar?: string;
    targetChannelId: string;
    channelName: string;
    serverName: string;
  } | null;
  voicePullNotice: { status: 'sent' | 'accepted' | 'rejected'; message: string } | null;
  respondVoicePullInvite: (requestId: string, accepted: boolean) => void;
  dismissVoicePullNotice: () => void;

  startScreenShare: (settings?: ScreenShareSettings, preCapturedStream?: MediaStream | null) => Promise<void>;
  stopScreenShare: () => void;
  requestScreenShareQuality: (presenterUserId: string, quality: ViewerStreamQuality) => void;
  updateLiveScreenShareSettings: (patch: { fps?: 5 | 30 | 60; bitrateKbps?: number }) => Promise<void>;
  getScreenShareStats: (presenterUserId?: string) => Promise<ScreenShareStats | null>;
  laserPoints: ScreenShareLaserPoint[];
  sendScreenShareLaser: (presenterId: string, x: number, y: number) => void;
  fetchChannelStreamThumbnails: (
    channelId: string
  ) => Promise<Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }>>;
  activeMeetingNotesBanner: {
    channelId: string;
    active: boolean;
    startedBy: string;
    startedAt: string;
  } | null;
  setMeetingNotesState: (channelId: string, active: boolean) => void;

  audioInputDevices: MediaDeviceInfo[];
  audioOutputDevices: MediaDeviceInfo[];
  selectedInputDeviceId: string;
  selectedOutputDeviceId: string;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
  inputSensitivity: number;
  inputVolume: number;
  outputVolume: number;
  isMicTesting: boolean;
  micVolumeLevel: number;
  setSelectedInputDeviceId: (deviceId: string) => void;
  setSelectedOutputDeviceId: (deviceId: string) => void;
  setNoiseSuppression: (val: boolean) => void;
  setEchoCancellation: (val: boolean) => void;
  setAutoGainControl: (val: boolean) => void;
  studioAudioDsp: boolean;
  setStudioAudioDsp: (val: boolean) => void;
  lowLatencyAudio: boolean;
  setLowLatencyAudio: (val: boolean) => void;
  userAudioEq: Record<string, UserAudioEq>;
  setUserAudioEq: (userId: string, patch: Partial<UserAudioEq>) => void;
  setInputSensitivity: (val: number) => void;
  setInputVolume: (val: number) => void;
  setOutputVolume: (val: number) => void;
  toggleMicTest: () => void;
  refreshAudioDevices: () => Promise<void>;

  aiNoiseSuppression: boolean;
  setAiNoiseSuppression: (val: boolean) => void;
  voiceGateDb: number;
  setVoiceGateDb: (db: number) => void;
  noiseAggressiveness: number;
  setNoiseAggressiveness: (val: number) => void;
  noiseProfile: NoiseDspProfile;
  setNoiseProfile: (profile: NoiseDspProfile) => void;
  voiceFxPreset: VoiceFxPreset;
  setVoiceFxPreset: (preset: VoiceFxPreset) => Promise<void>;
  voiceE2eeEnabled: boolean;
  sfuE2eeActive: boolean;
  voiceE2eeFingerprint: string | null;
  setVoiceE2eeConfig: (enabled: boolean, passphrase: string) => Promise<void>;
  globalLoudnessNormalize: boolean;
  setGlobalLoudnessNormalize: (enabled: boolean) => void;
  spatialAudioEnabled: boolean;
  setSpatialAudioEnabled: (enabled: boolean) => void;
  spatialPositions: Record<string, SpatialPoint>;
  setPeerSpatialPosition: (userId: string, point: SpatialPoint) => void;
  autoArrangeSpatialPositions: (peerIds: string[]) => void;
  liveAudioTelemetry: AudioWorkletTelemetry;

  userVolumes: Record<string, number>;
  setUserVolume: (userId: string, volume: number) => void;
  userLocalMutes: Record<string, boolean>;
  toggleUserLocalMute: (userId: string) => void;
  userPans: Record<string, number>;
  setUserPan: (userId: string, pan: number) => void;

  isVoiceRecording: boolean;
  voiceRecordingSeconds: number;
  startVoiceRecording: () => Promise<void>;
  stopVoiceRecording: () => void;

  isWebcamActive: boolean;
  toggleWebcam: () => Promise<void>;
  webcamStream: MediaStream | null;
  webcamBlurEnabled: boolean;
  toggleWebcamBlur: () => void;
  webcamBgMode: VirtualBgMode;
  setWebcamBgMode: (mode: VirtualBgMode) => void;
  remoteWebcamUserIds: string[];
  isPrioritySpeakerActive: boolean;
  prioritySpeakerUsername: string | null;
  togglePrioritySpeaker: () => void;

  activeWhisperFrom: string | null;
  sendWhisper: (targetUserId: string, active: boolean) => void;
  playSoundboard: (soundId: string) => void;
  activeSoundboardEffect: { soundId: string; username: string } | null;
  customSoundboard: Array<{ id: string; name: string; dataUrl: string }>;
  addCustomSound: (name: string, dataUrl: string) => void;
  removeCustomSound: (id: string) => void;
  radioBotState: RadioBotState;
  syncRadioState: (state: Partial<RadioBotState>) => void;
  tsSoundEffectsEnabled: boolean;
  setTsSoundEffectsEnabled: (val: boolean) => void;
  soundPack: SoundPackType;
  setSoundPack: (pack: SoundPackType) => void;
  pttBeepEnabled: boolean;
  setPttBeepEnabled: (val: boolean) => void;

  directCall: DirectCallState | null;
  directCallToasts: DirectCallToast[];
  dismissDirectCallToast: (id: string) => void;
  startDirectCall: (targetUser: User) => void;
  acceptDirectCall: () => void;
  declineDirectCall: (replyMessage?: string) => void;
  endDirectCall: () => void;
  isDirectScreenSharing: boolean;
  partnerDirectScreenSharing: boolean;
  isDirectCameraOn: boolean;
  partnerDirectCameraOn: boolean;
  toggleDirectCamera: () => Promise<void>;

  remoteAssist: RemoteAssistState;
  remoteAssistSafeMode: boolean;
  setRemoteAssistSafeMode: (enabled: boolean) => void;
  startDirectScreenShare: (options?: Partial<DirectScreenShareOptions>) => Promise<void>;
  stopDirectScreenShare: () => void;
  requestRemoteAssist: (permissions?: RemoteAssistPermissions) => void;
  respondRemoteAssist: (accepted: boolean, permissions?: RemoteAssistPermissions) => void;
  stopRemoteAssist: () => void;
  pauseRemoteAssist: (paused: boolean) => void;
  updateRemoteAssistPermissions: (permissions: Partial<RemoteAssistPermissions>) => void;
  selectRemoteMonitor: (monitorIndex: number | null) => void;
  sendRemoteInput: (payload: {
    kind: 'move' | 'mousedown' | 'mouseup' | 'wheel' | 'keydown' | 'keyup' | 'text';
    x?: number;
    y?: number;
    button?: number;
    delta_x?: number;
    delta_y?: number;
    key?: string;
    code?: string;
    text?: string;
    ctrl?: boolean;
    alt?: boolean;
    shift?: boolean;
    meta?: boolean;
    monitor_x?: number;
    monitor_y?: number;
    monitor_w?: number;
    monitor_h?: number;
  }) => void;
  sendRemoteClipboard: (text: string) => void;
  pullRemoteClipboard: () => void;
  lastClipboardNotice: string | null;
  remoteLaser: { x: number; y: number; active: boolean } | null;
  sendRemoteLaser: (x: number, y: number, active: boolean) => void;
  remoteAnnotations: RemoteAssistAnnotationStroke[];
  sendRemoteAnnotation: (stroke: RemoteAssistAnnotationStroke) => void;
  clearRemoteAnnotations: () => void;

  watchTogetherState: WatchTogetherState | null;
  startWatchTogether: (channelId: string, videoId: string, title: string) => void;
  sendWatchTogetherAction: (channelId: string, action: 'play' | 'pause' | 'seek', currentTime: number) => void;
  stopWatchTogether: (channelId: string) => void;
  enqueueWatchTogether: (channelId: string, videoId: string, title?: string) => void;
  voteSkipWatchTogether: (channelId: string) => void;
  nextWatchTogether: (channelId: string) => void;

  miniGameState: MiniGameState | null;
  startMiniGame: (channelId: string, game: 'xox' | 'typeracer') => void;
  joinMiniGame: (channelId: string) => void;
  sendMiniGameMove: (channelId: string, index: number) => void;
  resetMiniGame: (channelId: string) => void;
  stopMiniGame: (channelId: string) => void;
}
