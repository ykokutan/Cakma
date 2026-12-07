import type { Socket } from 'socket.io-client';
import type { SpatialPoint } from '../utils/spatialAudioEngine';
import type { VoiceFxPreset } from '../utils/voiceFxChain';
import type {
  User,
  AdminTier,
  AvatarFrameId,
  NameGradientId,
  Server,
  ServerCategory,
  DiscoverableServerSummary,
  ServerInvite,
  Channel,
  GroupDmRoom,
  ForumPostMeta,
  Message,
  AuditLog,
  SystemStats,
  DedicatedServerInfo,
  IssuedLicense,
  StoreSettings,
  MessageAttachment,
  DirectCallState,
  FriendRequest,
  FriendUser,
  ServerRole,
  ServerMember,
  ServerPermission,
  UserActivity,
  UserConnectionRecord,
  WatchTogetherState,
  MiniGameState,
  MemberLevelData,
  ServerAnalyticsData,
  ScreenShareSettings,
  ViewerStreamQuality,
  ScreenShareStats,
  ScreenShareLaserPoint,
  RemoteAssistPermissions,
  RemoteAssistAnnotationStroke,
  DirectScreenShareOptions,
  DirectCallToast,
  RemoteAssistState,
} from '../types';
import type { SoundPackType } from '../utils/tsSoundEffects';
import type { CustomThemeConfig } from '../utils/themeBuilder';
import type { NotificationLevel } from '../utils/notificationPrefs';
import type { VirtualBgMode } from '../utils/cameraBlur';
import type { MessageContextResponse, MessageSearchHit, OfflineQueuedMessage } from '../sharedContracts';
import type { useServerGovernanceAndStage, ModerationNoticeBanner } from '../hooks/useServerGovernanceAndStage';
import type { MissedCallRecord } from './hooks/useBookmarkAndSyncState';
import type { UserAudioEq } from '../hooks/useRemoteAudioEqNormalizer';
import type { NoiseDspProfile } from '../utils/noiseDspProfiles';
import type { ChatLayoutMode } from './ChatContext';
import type { AudioWorkletTelemetry } from './VoiceContext';

export interface RadioBotState {
  isPlaying: boolean;
  mode?: 'radio' | 'youtube';
  stationId?: string;
  youtubeId?: string;
  youtubeTitle?: string;
  volume: number;
}

export type UiThemeId =
  | 'system'
  | 'vision-dark'
  | 'midnight-blue'
  | 'cyber-emerald'
  | 'amber-gold'
  | 'crimson-rose'
  | 'royal-violet'
  | 'nordic-frost'
  | 'oled-black'
  | 'pearl-white'
  | 'sky-daylight'
  | 'warm-sand'
  | 'mint-breeze'
  | 'custom';

export const LIGHT_THEMES: ReadonlySet<string> = new Set([
  'pearl-white',
  'sky-daylight',
  'warm-sand',
  'mint-breeze',
]);

export interface SocketContextType {
  socket: Socket | null;
  currentUser: User | null;
  isAuthenticated: boolean;
  servers: Server[];
  activeServer: Server | null;
  activeChannel: Channel | null;
  messages: Message[];
  onlineUsers: User[];
  connectedVoiceChannelId: string | null;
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

  friends: FriendUser[];
  incomingFriendRequests: FriendRequest[];
  outgoingFriendRequests: FriendRequest[];
  sendFriendRequest: (targetUsername: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  acceptFriendRequest: (requestId: string) => void;
  declineFriendRequest: (requestId: string) => void;
  cancelFriendRequest: (requestId: string) => void;
  removeFriend: (targetUsername: string) => void;
  fetchFriendsData: () => void;

  activeDMUser: User | null;
  openDirectMessage: (user: User) => void;
  closeDirectMessage: () => void;
  groupDms: GroupDmRoom[];
  activeGroupDm: GroupDmRoom | null;
  openGroupDm: (groupId: string) => void;
  createGroupDm: (name: string, memberUsernames: string[], icon?: string) => void;
  addGroupDmMember: (groupId: string, username: string) => void;
  removeGroupDmMember: (groupId: string, username: string) => void;
  leaveGroupDm: (groupId: string) => void;
  renameGroupDm: (groupId: string, name: string, icon?: string) => void;
  joinGroupDmVoice: (group: GroupDmRoom) => void;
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
  unreadDMByUser: Record<string, number>;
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
  sendFileToDirectPartner: (file: File) => Promise<void>;
  sendScreenshotToDirectPartner: (dataUrl: string) => void;
  updateProfileDetails: (details: {
    statusMessage?: string;
    bio?: string;
    bannerColor?: string;
    bannerImage?: string;
    bannerPosition?: 'top' | 'center' | 'bottom';
    avatarFrame?: AvatarFrameId;
    nameGradient?: NameGradientId;
    pinnedBadgeId?: string;
    socialLinks?: { steam?: string; github?: string; website?: string };
    avatar?: string;
    status?: 'online' | 'idle' | 'dnd' | 'offline';
    readReceiptsEnabled?: boolean;
  }) => void;
  transferWalletBalance: (
    targetUsername: string,
    amount: number
  ) => Promise<{ success: boolean; message?: string; error?: string; newBalance?: number }>;

  systemAnnouncement: { sender: string; message: string; timestamp: string } | null;
  pinnedBanner: { message: string; sender: string; updatedAt: string } | null;
  maintenanceStatus: { active: boolean; message: string };
  dismissAnnouncement: () => void;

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

  selectServer: (serverId: string) => void;
  selectChannel: (channelId: string) => void;
  sendMessage: (
    content: string,
    attachments?: MessageAttachment[],
    replyTo?: { id: string; username: string; content: string },
    options?: { forumPost?: ForumPostMeta; ttlSeconds?: number }
  ) => void;
  forwardMessage: (sourceChannelId: string, messageId: string, targetChannelId: string, targetServerId?: string) => void;
  toggleRaiseHand: () => void;
  addServerEmoji: (serverId: string, name: string, url: string) => void;
  deleteServerEmoji: (serverId: string, emojiId: string) => void;
  toggleOverlayWindow: () => Promise<void>;
  overlayEnabled: boolean;
  setOverlayEnabled: (enabled: boolean) => Promise<void>;
  detectedGame: string | null;
  refreshDetectedGame: () => Promise<string | null>;
  joinVoiceChannel: (channelId: string, password?: string) => void;
  moveVoiceUser: (targetUserId: string, targetChannelId: string) => void;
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
  leaveVoiceChannel: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  startScreenShare: (settings?: ScreenShareSettings, preCapturedStream?: MediaStream | null) => Promise<void>;
  stopScreenShare: () => void;
  requestScreenShareQuality: (presenterUserId: string, quality: ViewerStreamQuality) => void;
  updateLiveScreenShareSettings: (patch: { fps?: 5 | 30 | 60; bitrateKbps?: number }) => Promise<void>;
  getScreenShareStats: (presenterUserId?: string) => Promise<ScreenShareStats | null>;
  laserPoints: ScreenShareLaserPoint[];
  sendScreenShareLaser: (presenterId: string, x: number, y: number) => void;
  setInputMode: (mode: 'vad' | 'ptt') => void;
  setPttKey: (key: string) => void;
  createServer: (
    name: string,
    icon?: string,
    template?: 'empty' | 'gaming' | 'friends' | 'work' | 'community' | 'study',
    options?: {
      isPublic?: boolean;
      category?: ServerCategory;
      description?: string;
      bannerGradient?: string;
      tags?: string[];
    }
  ) => void;
  shouldAutoOpenExplore: boolean;
  consumeAutoOpenExplore: () => void;
  fetchDiscoverableServers: () => Promise<DiscoverableServerSummary[]>;
  joinPublicServer: (serverId: string) => Promise<{ success: boolean; server?: Server; error?: string }>;
  leaveServer: (serverId: string) => Promise<{ success: boolean; error?: string }>;
  createChannel: (
    name: string,
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban',
    options?: {
      categoryId?: string | null;
      isLocked?: boolean;
      password?: string;
      topic?: string;
      bitrateKbps?: number;
      userLimit?: number;
      isTempCreatorChannel?: boolean;
      collabMode?: 'members' | 'admins_only';
    }
  ) => void;
  createCategory: (serverId: string, name: string) => void;
  renameCategory: (serverId: string, categoryId: string, name: string) => void;
  deleteCategory: (serverId: string, categoryId: string) => void;
  reorderChannelsBatch: (
    serverId: string,
    updates: Array<{ channelId: string; categoryId?: string | null; position: number }>,
    categoryOrder?: string[]
  ) => void;
  updateChannelSettings: (serverId: string, channelId: string, patch: { bitrateKbps?: number; userLimit?: number; topic?: string }) => void;
  serverMuteUser: (targetUserId: string, muted?: boolean, deafened?: boolean) => void;
  muteAllVoiceChannel: (channelId: string, muted: boolean) => void;
  connectionState: 'connected' | 'reconnecting' | 'disconnected';
  voiceTransportMode: 'p2p' | 'sfu';
  newIpAlert: { ip: string; timestamp: string } | null;
  dismissNewIpAlert: () => void;
  dmReadReceipts: Record<string, number>;
  gdmReadReceipts: Record<string, Record<string, number>>;
  markDmRead: (partnerUsername: string) => void;
  updateProfile: (username: string, avatar: string) => void;

  updateServerSettings: (data: {
    serverId: string;
    name?: string;
    icon?: string;
    bannerGradient?: string;
    bannerImage?: string;
    description?: string;
    afkChannelId?: string | null;
    afkTimeoutMinutes?: number;
    bitrateKbps?: number;
    voiceRegion?: string;
    sfuMode?: 'auto' | 'p2p' | 'sfu';
    systemChannelId?: string | null;
    verificationLevel?: 'none' | 'low' | 'medium' | 'high';
    defaultNotification?: 'all' | 'mentions';
    autoModEnabled?: boolean;
    vanityCode?: string;
    welcomeChannelId?: string | null;
    welcomeMessage?: string;
    welcomeEnabled?: boolean;
    autoRoleId?: string | null;
    isPublic?: boolean;
    category?: ServerCategory;
    tags?: string[];
  }) => void;
  restoreServerBackup: (serverId: string, backupData: any) => void;
  createServerRole: (data: { serverId: string; name: string; color: string; icon?: string; permissions: ServerPermission[] }) => void;
  updateServerRole: (data: { serverId: string; roleId: string; name: string; color: string; icon?: string; permissions: ServerPermission[]; position?: number }) => void;
  deleteServerRole: (serverId: string, roleId: string) => void;
  toggleMemberRole: (serverId: string, targetUserId: string, roleId: string) => void;
  updateServerNickname: (serverId: string, nickname: string, targetUsername?: string) => void;
  kickServerMember: (serverId: string, targetUserId: string) => void;
  deleteServer: (serverId: string) => void;
  hasServerPermission: (permission: ServerPermission) => boolean;
  getServerMemberHighestRole: (member: ServerMember, server: Server) => ServerRole | null;

  login: (usernameOrEmail: string, password: string) => Promise<{ success: boolean; requires2fa?: boolean; pending2faToken?: string; error?: string }>;
  verify2faLogin: (pending2faToken: string, code: string) => Promise<{ success: boolean; error?: string }>;
  loginWithSessionToken: (token: string, mediaToken?: string) => Promise<{ success: boolean; error?: string }>;
  register: (data: {
    username: string;
    email: string;
    password: string;
    avatar: string;
    inviteCode?: string;
    emailCode?: string;
    challengeToken?: string;
    challengeAnswer?: string;
    honeypot?: string;
    acceptedTerms?: boolean;
    acceptedTermsVersion?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  requestRegisterChallenge: () => Promise<{
    token: string;
    question: string;
    inviteOnly: boolean;
    requireStrongPasswords: boolean;
    requireEmailVerification: boolean;
  } | null>;
  sendRegisterEmailCode: (email: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  logout: () => void;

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

  adminData: {
    stats: SystemStats;
    registeredUsers: any[];
    servers: Server[];
    auditLogs: AuditLog[];
    dedicatedServers?: DedicatedServerInfo[];
    issuedLicenses?: IssuedLicense[];
    storeSettings?: StoreSettings;
    connectionLogs?: UserConnectionRecord[];
    systemConfig?: {
      registrationEnabled: boolean;
      inviteOnlyRegistration?: boolean;
      registrationInvites?: {
        code: string;
        createdBy: string;
        createdAt: string;
        maxUses: number;
        uses: number;
        expiresAt?: number | null;
      }[];
      defaultWalletBalance?: number;
      maxAccountsPerIpPerDay?: number;
      requireUniqueEmail?: boolean;
      requireEmailVerification?: boolean;
      smtpHost?: string;
      smtpPort?: number;
      smtpSecure?: boolean;
      smtpUser?: string;
      smtpPass?: string;
      smtpFrom?: string;
      mailRelayUrl?: string;
      mailRelaySecret?: string;
      maintenanceMode: boolean;
      maintenanceMessage?: string;
      maxMessageLength: number;
      defaultSlowmodeSeconds: number;
      maxUploadSizeMb: number;
      requireStrongPasswords: boolean;
      requireAdmin2FA?: boolean;
      maxLoginAttempts?: number;
      loginLockoutMinutes?: number;
      globalBlockLinks?: boolean;
      globalBannedWords?: string[];
      pinnedBanner?: { message: string; sender: string; updatedAt: string } | null;
      autoBackupEnabled?: boolean;
      autoBackupIntervalHours?: number;
      maxBackupsToKeep?: number;
      webhookUrl?: string;
      giphyApiKey?: string;
      webhookEvents?: {
        security?: boolean;
        bans?: boolean;
        dedicated?: boolean;
        backups?: boolean;
      };
      sfuEnabled?: boolean;
      sfuThreshold?: number;
      livekitUrl?: string;
      livekitApiKey?: string;
      livekitApiSecret?: string;
      turnUrl?: string;
      turnUsername?: string;
      turnCredential?: string;
    };
    livekitStatus?: {
      enabled: boolean;
      configured: boolean;
      reachable: boolean;
      url: string;
      reason: string;
    };
    bannedIps?: {
      ip: string;
      reason: string;
      bannedBy: string;
      bannedAt: string;
      expiresAt?: number | null;
    }[];
    storageStats?: {
      dataDir: string;
      totalBytes: number;
      files: { name: string; bytes: number }[];
    };
    storageEngine?: string;
    pinnedBanner?: { message: string; sender: string; updatedAt: string } | null;
    activeSessions?: {
      socketId: string;
      username: string;
      ip: string;
      userAgent: string;
      connectedAt: string;
    }[];
    scheduledBackups?: {
      filename: string;
      bytes: number;
      createdAt: string;
    }[];
    securityAudit?: {
      score: number;
      checkedAt: string;
      checks: { id: string; label: string; status: 'pass' | 'warn' | 'fail'; detail: string }[];
    };
  } | null;
  fetchAdminData: () => void;
  adminUpdateSystemConfig: (cfg: {
    registrationEnabled?: boolean;
    inviteOnlyRegistration?: boolean;
    defaultWalletBalance?: number;
    maxAccountsPerIpPerDay?: number;
    requireUniqueEmail?: boolean;
    requireEmailVerification?: boolean;
    smtpHost?: string;
    smtpPort?: number;
    smtpSecure?: boolean;
    smtpUser?: string;
    smtpPass?: string;
    smtpFrom?: string;
    mailRelayUrl?: string;
    mailRelaySecret?: string;
    maintenanceMode?: boolean;
    maintenanceMessage?: string;
    maxMessageLength?: number;
    defaultSlowmodeSeconds?: number;
    maxUploadSizeMb?: number;
    requireStrongPasswords?: boolean;
    requireAdmin2FA?: boolean;
    maxLoginAttempts?: number;
    loginLockoutMinutes?: number;
    globalBlockLinks?: boolean;
    globalBannedWords?: string[];
    autoBackupEnabled?: boolean;
    autoBackupIntervalHours?: number;
    maxBackupsToKeep?: number;
    webhookUrl?: string;
    giphyApiKey?: string;
    sfuEnabled?: boolean;
    sfuThreshold?: number;
    livekitUrl?: string;
    livekitApiKey?: string;
    livekitApiSecret?: string;
    turnUrl?: string;
    turnUsername?: string;
    turnCredential?: string;
    webhookEvents?: {
      security?: boolean;
      bans?: boolean;
      dedicated?: boolean;
      backups?: boolean;
    };
  }) => void;
  adminChangeRole: (targetUsername: string, newRole: 'admin' | 'user') => void;
  adminSetAdminTier: (targetUsername: string, adminTier: AdminTier) => void;
  adminKickUser: (targetSocketId: string, reason?: string) => void;
  adminDeleteChannel: (serverId: string, channelId: string) => void;
  adminBroadcastAnnouncement: (message: string, options?: { target?: 'all' | 'admins' | 'server'; serverId?: string; pinBanner?: boolean }) => void;
  adminClearPinnedBanner: () => void;
  adminCreateRegInvite: (maxUses?: number, expiresHours?: number) => void;
  adminDeleteRegInvite: (code: string) => void;
  adminTestSmtp: (
    toEmail?: string,
    smtpConfig?: {
      smtpHost?: string;
      smtpPort?: number;
      smtpSecure?: boolean;
      smtpUser?: string;
      smtpPass?: string;
      smtpFrom?: string;
      mailRelayUrl?: string;
      mailRelaySecret?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  generateDedicatedLicense: (data: { licensee: string; maxSlots: number; expireDays: number; tier: 'Starter' | 'Pro' | 'Enterprise'; assignedUsername?: string }) => void;
  adminRevokeLicense: (licenseId: string, reason?: string) => void;
  adminActivateLicense: (licenseId: string) => void;
  adminExtendLicense: (licenseId: string, addDays: number) => void;
  adminUpdateStoreSettings: (settings: StoreSettings) => void;
  adminClearConnectionLogs: () => void;
  adminUpdateWallet: (targetUsername: string, amount: number, mode?: 'set' | 'add') => void;
  adminBanUser: (targetUsername: string, reason?: string, durationMinutes?: number) => void;
  adminUnbanUser: (targetUsername: string) => void;
  adminResetUser2fa: (targetUsername: string) => void;
  adminBanIp: (ip: string, reason?: string, durationMinutes?: number) => void;
  adminUnbanIp: (ip: string) => void;
  adminExportFullBackup: () => void;
  adminRestoreFullBackup: (bundle: any) => void;
  adminTriggerBackupNow: () => void;
  adminRestoreScheduledBackup: (filename: string) => void;
  adminDeleteScheduledBackup: (filename: string) => void;
  adminTestWebhook: () => void;
  adminPurgeMessages: (channelId: string, mode: 'last_n' | 'all', count?: number) => void;
  adminResetUserPassword: (targetUsername: string, newPassword: string) => void;
  adminCreateChannel: (serverId: string, name: string, type: 'text' | 'voice') => void;
  adminDeleteServer: (serverId: string) => void;
  adminClearAuditLogs: () => void;
  adminFeedback: { type: 'success' | 'error'; message: string } | null;
  generatedLicense: IssuedLicense | null;
  clearGeneratedLicense: () => void;
  connectToDedicatedServer: (hostWithPort: string) => void;
  resetToMainServer: () => void;
  currentServerHost: string;
  isDedicatedServer: boolean;

  storeSettings: StoreSettings | null;
  myLicenses: IssuedLicense[];
  fetchMyLicenses: () => void;
  storePurchaseLicense: (data: {
    serverName: string;
    maxSlots: number;
    expireDays: number;
    tier: 'Starter' | 'Pro' | 'Enterprise';
    paymentMethod?: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  }) => Promise<{ success: boolean; license?: IssuedLicense; error?: string }>;
  storeExtendLicense: (data: {
    licenseId: string;
    addDays: number;
    paymentMethod?: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  }) => Promise<{ success: boolean; license?: IssuedLicense; error?: string }>;

  playSoundboard: (soundId: string) => void;
  activeSoundboardEffect: { soundId: string; username: string } | null;
  radioBotState: RadioBotState;
  syncRadioState: (state: Partial<RadioBotState>) => void;
  updateUserActivity: (activity: UserActivity | null) => void;

  addReaction: (messageId: string, emoji: string) => void;
  togglePinMessage: (messageId: string) => void;
  toggleForumSolved: (channelId: string, messageId: string) => void;
  createPoll: (
    question: string,
    options: string[],
    config?: { allowMultiple?: boolean; isAnonymous?: boolean; durationMinutes?: number }
  ) => void;
  votePoll: (messageId: string, optionId: string) => void;
  createLfgPost: (payload: {
    game: string;
    title: string;
    rankOrNote?: string;
    maxSlots?: number;
    voiceChannelId?: string | null;
  }) => void;
  toggleLfgSlot: (messageId: string) => void;
  closeLfgPost: (messageId: string) => void;
  boostServer: (serverId: string) => void;

  editMessage: (messageId: string, newContent: string) => void;
  deleteMessage: (messageId: string) => void;
  bulkDeleteMessages: (channelId: string, messageIds: string[]) => void;
  sendTyping: (isTyping: boolean) => void;
  unreadCounts: Record<string, number>;
  mentionCounts: Record<string, number>;

  requestPasswordResetCode: (email: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  requestEmailChangeCode: (currentPassword: string, newEmail: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  confirmEmailChange: (code: string) => Promise<{ success: boolean; email?: string; message?: string; error?: string }>;
  revokeSingleSession: (targetSocketId: string) => Promise<{ success: boolean; error?: string }>;
  deleteMyAccount: (currentPassword: string, confirmText: string, totpCode?: string) => Promise<{ success: boolean; error?: string }>;
  acceptLatestTerms: (version?: string) => Promise<{ success: boolean; error?: string }>;
  readCursors: Record<string, string>;
  markChannelRead: (channelId: string, lastMessageId: string) => void;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  blockUser: (targetUsername: string) => void;
  unblockUser: (targetUsername: string) => void;
  timeoutMember: (serverId: string, targetUsername: string, durationMinutes: number) => void;
  createServerInvite: (serverId: string, maxUses?: number, expireMinutes?: number) => Promise<ServerInvite | null>;
  previewServerInvite: (code: string) => Promise<{
    success: boolean;
    server?: {
      id: string;
      name: string;
      icon: string;
      bannerGradient?: string;
      bannerImage?: string;
      description?: string;
      memberCount: number;
    };
    error?: string;
  }>;
  joinServerByInvite: (code: string) => Promise<{ success: boolean; serverId?: string; serverName?: string; error?: string }>;
  reorderChannel: (serverId: string, channelId: string, direction: 'up' | 'down') => void;
  uiTheme: UiThemeId;
  setUiTheme: (theme: UiThemeId) => void;
  customTheme: CustomThemeConfig;
  setCustomTheme: (patch: Partial<CustomThemeConfig>) => void;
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
  globalMuteShortcut: string;
  setGlobalMuteShortcut: (key: string) => void;
  globalDeafenShortcut: string;
  setGlobalDeafenShortcut: (key: string) => void;
  soundboardShortcut: string;
  setSoundboardShortcut: (key: string) => void;
  interactiveOverlayShortcut: string;
  setInteractiveOverlayShortcut: (key: string) => void;
  hasMoreMessages: Record<string, boolean>;
  isLoadingOlderMessages: boolean;
  requestOlderMessages: (channelId: string) => void;
  offlineQueue: OfflineQueuedMessage[];
  pendingJumpTarget: { channelId: string; messageId: string } | null;
  clearPendingJumpTarget: () => void;
  searchServerMessages: (query: string, channelId?: string) => Promise<MessageSearchHit[]>;
  requestMessageContext: (channelId: string, messageId: string, radius?: number) => Promise<MessageContextResponse>;
  jumpToMessage: (channelId: string, messageId: string) => Promise<boolean>;
  retryQueuedMessage: (localId: string) => void;
  cancelQueuedMessage: (localId: string) => void;
  chatFontSize: 'sm' | 'base' | 'lg';
  setChatFontSize: (size: 'sm' | 'base' | 'lg') => void;
  glassIntensity: 'low' | 'normal' | 'high';
  setGlassIntensity: (v: 'low' | 'normal' | 'high') => void;
  messageDensity: 'cozy' | 'compact';
  setMessageDensity: (v: 'cozy' | 'compact') => void;
  chatLayout: ChatLayoutMode;
  setChatLayout: (v: ChatLayoutMode) => void;
  cornerStyle: 'rounded' | 'sharp';
  setCornerStyle: (v: 'rounded' | 'sharp') => void;
  bgPattern: 'grid' | 'dots' | 'clean';
  setBgPattern: (v: 'grid' | 'dots' | 'clean') => void;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
  overlayCorner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  setOverlayCorner: (v: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right') => void;
  overlayOpacity: number;
  setOverlayOpacity: (v: number) => void;
  ringtonePack: 'modern' | 'classic' | 'minimal' | 'silent';
  setRingtonePack: (v: 'modern' | 'classic' | 'minimal' | 'silent') => void;
  showLinkPreviews: boolean;
  setShowLinkPreviews: (v: boolean) => void;
  customSoundboard: Array<{ id: string; name: string; dataUrl: string }>;
  addCustomSound: (name: string, dataUrl: string) => void;
  removeCustomSound: (id: string) => void;
  userNotes: Record<string, string>;
  setUserNote: (username: string, note: string) => void;
  bookmarkedMessages: Message[];
  toggleBookmarkMessage: (msg: Message) => void;
  showcaseBadges: string[];
  setShowcaseBadges: (badgeIds: string[]) => void;
  bookmarkMeta: Record<string, { note?: string; tag?: string }>;
  setBookmarkMeta: (messageId: string, meta: { note?: string; tag?: string }) => void;
  missedCalls: MissedCallRecord[];
  unreadMissedCallCount: number;
  ackMissedCalls: (ids?: string[]) => Promise<void>;
  personalNotes: Array<{ id: string; text: string; pinned: boolean; createdAt: string }>;
  addPersonalNote: (text: string) => void;
  togglePinPersonalNote: (id: string) => void;
  deletePersonalNote: (id: string) => void;
  keywordAlerts: string[];
  setKeywordAlerts: (keywords: string[]) => void;
  createGiveaway: (prize: string, durationMs: number, winnerCount?: number) => void;
  toggleGiveawayEntry: (giveawayId: string) => void;
  rerollGiveaway: (giveawayId: string) => void;
  reminders: Array<{ id: string; text: string; triggerAt: number }>;
  addReminder: (text: string, delayMs: number) => void;
  removeReminder: (id: string) => void;
  messagesMap: Record<string, Message[]>;
  socketId: string | null;
  language: 'tr' | 'en' | 'de' | 'ru' | 'fr';
  setLanguage: (lang: 'tr' | 'en' | 'de' | 'ru' | 'fr') => void;

  ping: number;
  jitter: number;
  packetLoss: number;
  pingHistory: number[];
  measurePing: () => Promise<number>;
  isDiagnosticsOpen: boolean;
  setIsDiagnosticsOpen: (val: boolean) => void;
  openDiagnostics: () => void;

  userVolumes: Record<string, number>;
  setUserVolume: (userId: string, volume: number) => void;
  userLocalMutes: Record<string, boolean>;
  toggleUserLocalMute: (userId: string) => void;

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

  notificationPrefs: Record<string, NotificationLevel>;
  setTargetNotificationPref: (targetId: string, level: NotificationLevel) => void;

  userPans: Record<string, number>;
  setUserPan: (userId: string, pan: number) => void;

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

  tsSoundEffectsEnabled: boolean;
  setTsSoundEffectsEnabled: (val: boolean) => void;
  soundPack: SoundPackType;
  setSoundPack: (pack: SoundPackType) => void;
  pttBeepEnabled: boolean;
  setPttBeepEnabled: (val: boolean) => void;
  desktopNotificationsEnabled: boolean;
  setDesktopNotificationsEnabled: (val: boolean) => void;

  sendThreadMessage: (channelId: string, parentMessageId: string, content: string) => void;
  clearChannelMessages: (serverId: string, channelId: string, count: number) => void;
  createServerEvent: (serverId: string, data: { title: string; description?: string; startTime: string; voiceChannelId?: string | null }) => void;
  rsvpServerEvent: (serverId: string, eventId: string) => void;
  deleteServerEvent: (serverId: string, eventId: string) => void;

  activeWhisperFrom: string | null;
  sendWhisper: (targetUserId: string, active: boolean) => void;

  leaderboardData: Record<string, MemberLevelData[]>;
  fetchLeaderboard: (serverId: string) => void;

  serverAnalyticsData: ServerAnalyticsData | null;
  fetchServerAnalytics: (serverId: string) => void;

  updateChannelNotice: (serverId: string, channelId: string, notice?: string | null, topic?: string) => void;

  voicePasswordError: string | null;
  clearVoicePasswordError: () => void;
  unlockedChannelIds: string[];
  unlockChannel: (channelId: string) => void;

  pttReleaseDelayMs: number;
  setPttReleaseDelayMs: (ms: number) => void;
  autoGameDnd: boolean;
  setAutoGameDnd: (enabled: boolean) => void;
  latestModerationNotice: ModerationNoticeBanner | null;
  dismissModerationNotice: () => void;
  groupE2eeReadyEpochs: Record<string, number>;
  groupE2eeVersion: number;
  enableOrRotateGroupE2ee: (groupId: string, forcedEpoch?: number) => Promise<boolean>;
  requestGroupE2eeKeys: (groupId: string) => void;
  updateChannelPermissions: ReturnType<typeof useServerGovernanceAndStage>['updateChannelPermissions'];
  updateServerOnboarding: ReturnType<typeof useServerGovernanceAndStage>['updateServerOnboarding'];
  acceptServerOnboarding: ReturnType<typeof useServerGovernanceAndStage>['acceptServerOnboarding'];
  toggleSelfRole: ReturnType<typeof useServerGovernanceAndStage>['toggleSelfRole'];
  addServerSound: ReturnType<typeof useServerGovernanceAndStage>['addServerSound'];
  deleteServerSound: ReturnType<typeof useServerGovernanceAndStage>['deleteServerSound'];
  addServerSticker: ReturnType<typeof useServerGovernanceAndStage>['addServerSticker'];
  deleteServerSticker: ReturnType<typeof useServerGovernanceAndStage>['deleteServerSticker'];
  stageRequestSpeak: ReturnType<typeof useServerGovernanceAndStage>['stageRequestSpeak'];
  stageCancelSpeak: ReturnType<typeof useServerGovernanceAndStage>['stageCancelSpeak'];
  stagePromoteSpeaker: ReturnType<typeof useServerGovernanceAndStage>['stagePromoteSpeaker'];
  stageDemoteSpeaker: ReturnType<typeof useServerGovernanceAndStage>['stageDemoteSpeaker'];
  stageSetTopic: ReturnType<typeof useServerGovernanceAndStage>['stageSetTopic'];
  sendVoiceScreenAnnotation: ReturnType<typeof useServerGovernanceAndStage>['sendVoiceScreenAnnotation'];
  subscribeVoiceScreenAnnotations: ReturnType<typeof useServerGovernanceAndStage>['subscribeVoiceScreenAnnotations'];
  executeCustomCommand: ReturnType<typeof useServerGovernanceAndStage>['executeCustomCommand'];
  fetchServerAuditLogs: ReturnType<typeof useServerGovernanceAndStage>['fetchServerAuditLogs'];
  fetchServerCases: ReturnType<typeof useServerGovernanceAndStage>['fetchServerCases'];
  createServerModCase: ReturnType<typeof useServerGovernanceAndStage>['createServerModCase'];
  fetchScheduledMessages: ReturnType<typeof useServerGovernanceAndStage>['fetchScheduledMessages'];
  createScheduledMessage: ReturnType<typeof useServerGovernanceAndStage>['createScheduledMessage'];
  deleteScheduledMessage: ReturnType<typeof useServerGovernanceAndStage>['deleteScheduledMessage'];
  fetchServerBots: ReturnType<typeof useServerGovernanceAndStage>['fetchServerBots'];
  createServerBot: ReturnType<typeof useServerGovernanceAndStage>['createServerBot'];
  updateServerBot: ReturnType<typeof useServerGovernanceAndStage>['updateServerBot'];
  deleteServerBot: ReturnType<typeof useServerGovernanceAndStage>['deleteServerBot'];
  fetchServerAutomations: ReturnType<typeof useServerGovernanceAndStage>['fetchServerAutomations'];
  createServerAutomation: ReturnType<typeof useServerGovernanceAndStage>['createServerAutomation'];
  updateServerAutomation: ReturnType<typeof useServerGovernanceAndStage>['updateServerAutomation'];
  deleteServerAutomation: ReturnType<typeof useServerGovernanceAndStage>['deleteServerAutomation'];
}
