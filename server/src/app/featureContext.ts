import type express from 'express';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { AccountSecurityDeps, AccountSecurityManager } from '../features/accountSecurityHandlers.js';
import type { AlertNotifierService } from '../features/alertNotifierService.js';
import type { AutomationEvaluationResult } from '../features/botsAndAutomationRoutes.js';
import type { ServerHealthWatchdog } from '../features/healthWatchdog.js';
import type { ServerGovernanceDeps, ServerGovernanceHelpers } from '../features/serverGovernanceHandlers.js';
import type { VoiceStreamMetadataStore } from '../features/voiceStreamThumbnails.js';
import type { WebhookDlqStore } from '../features/webhookDlqService.js';
import type {
  BannedIpRecord,
  PushSubscriptionRecord,
  S3UploadRecord,
  SystemConfig,
} from '../storage.js';
import type {
  AuditLog,
  ChannelBridge,
  ContentReport,
  DedicatedServerInfo,
  FriendRequest,
  FriendUser,
  GiveawayData,
  GroupDmRoom,
  IssuedLicense,
  MemberLevelData,
  Message,
  MessageAttachment,
  MiniGameState,
  RegisteredAccount,
  ScheduledMessage,
  Server,
  ServerAutomationRule,
  ServerBot,
  ServerPermission,
  ServerWebhook,
  StoreSettings,
  SystemStats,
  TicketsAndFormsStore,
  User,
  UserConnectionRecord,
  WatchTogetherState,
} from '../types.js';
import type { AntiRaidTracker } from '../utils/antiRaidShield.js';
import type { MailConfigInput, MailSendResult } from '../utils/mailDelivery.js';
import type { RedisRealtimeBus } from '../utils/redisRealtimeBus.js';
import type { DirectCallLogStatus, RemoteAssistManager } from '../utils/remoteAssistState.js';
import type { buildIceServers } from '../utils/sfuLogic.js';
import type { SocketEventRateLimiter } from '../utils/socketGuard.js';
import type { VapidKeys } from '../utils/webPush.js';
import type { DirectCallPendingEntry } from './socketVoiceHandlers.js';
import type { TelemetryAndAuditHelpers } from './telemetryAndAuditHelpers.js';

export interface FeatureModulesContext {
  app: express.Express;
  io: SocketIOServer;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  pendingFriendRequests: Map<string, FriendRequest>;
  servers: Server[];
  messages: Record<string, Message[]>;
  groupDms: GroupDmRoom[];
  webhooks: ServerWebhook[];
  channelBridges: ChannelBridge[];
  ticketsAndFormsStore: TicketsAndFormsStore;
  antiRaidTracker: AntiRaidTracker;
  governanceHelpers: ServerGovernanceHelpers;
  governanceDeps: ServerGovernanceDeps;
  scheduledMessages: ScheduledMessage[];
  serverBots: ServerBot[];
  serverAutomations: ServerAutomationRule[];
  contentReports: ContentReport[];
  automationSpamTracker: Map<string, number[]>;
  issuedLicenses: Map<string, IssuedLicense>;
  dedicatedServersRegistry: Map<string, DedicatedServerInfo>;
  serverLevels: Record<string, Record<string, MemberLevelData>>;
  watchTogetherRooms: Map<string, WatchTogetherState>;
  miniGameRooms: Map<string, MiniGameState>;
  storeSettings: StoreSettings;
  auditLogs: AuditLog[];
  connectionLogs: UserConnectionRecord[];
  activeSessions: Map<string, { socketId: string; username: string; ip: string; userAgent: string; connectedAt: string }>;
  userVoiceActivity: Map<string, number>;
  activeDirectCallPairs: Map<string, string>;
  activeDirectCallStartTimes: Map<string, number>;
  pendingDirectCalls: Map<string, DirectCallPendingEntry>;
  pendingDirectCallTimers: Map<string, ReturnType<typeof setTimeout>>;
  remoteAssistManager: RemoteAssistManager;
  soundboardCooldowns: Map<string, number>;
  pendingEmailOtps: Map<string, { code: string; expiresAt: number; attempts: number; sentAt: number }>;
  ipDailyRegistrations: Map<string, { date: string; count: number }>;
  s3UploadsIndex: Record<string, S3UploadRecord>;
  socketEventLimiter: SocketEventRateLimiter;
  voiceStreamMetadataStore: VoiceStreamMetadataStore;
  webhookDlqStore: WebhookDlqStore;
  alertNotifier: AlertNotifierService;
  healthWatchdog: ServerHealthWatchdog;
  defaultSystemConfig: SystemConfig;
  getSystemConfig: () => SystemConfig;
  setSystemConfig: (cfg: SystemConfig) => void;
  getBannedIps: () => BannedIpRecord[];
  setBannedIps: (ips: BannedIpRecord[]) => void;
  getPushSubscriptions: () => PushSubscriptionRecord[];
  setPushSubscriptions: (records: PushSubscriptionRecord[]) => void;
  getRedisBus: () => RedisRealtimeBus | null;
  MASTER_API_KEY: string;
  SESSION_SECRET: string;
  VAPID_KEYS: VapidKeys;
  isMasterRequest: (req: express.Request) => boolean;
  verifySessionToken: (token: string) => string | null;
  verifySessionTokenWithMeta: (token: string) => { username: string; iat: number } | null;
  verifyMediaToken: (token: string) => string | null;
  generateSessionToken: (username: string) => string;
  generateMediaToken: (username: string) => string;
  generatePending2faToken: (username: string) => string;
  verifyPending2faToken: (token: string) => string | null;
  generateRegisterChallenge: () => { token: string; question: string };
  verifyRegisterChallenge: (token: string, answer: string | number) => boolean;
  checkLoginRateLimit: (ip: string) => { allowed: boolean; retryAfterSeconds?: number };
  recordFailedLogin: (ip: string) => void;
  clearLoginRateLimit: (ip: string) => void;
  checkRegisterRateLimit: (ip: string) => { allowed: boolean; retryAfterSeconds?: number };
  recordRegisterAttempt: (ip: string) => void;
  findActiveIpBan: (ip: string) => BannedIpRecord | undefined;
  getClientIp: (socket: Socket) => string;
  sanitizeText: (input: string) => string;
  isSafeImageMedia: (val: string) => boolean;
  isSafeEmojiOrShortIcon: (val: string) => boolean;
  isMessageFlooding: (userId: string) => boolean;
  hasDangerousAttachment: (attachments?: MessageAttachment[]) => boolean;
  checkServerPermission: (user: User, server: Server, permission: ServerPermission) => boolean;
  addMemberXP: (serverId: string, user: User, amount: number, isMessage?: boolean) => void;
  addUserToServer: (user: User, srv: Server, invitedBy?: string) => boolean;
  syncUserMembershipProfiles: (user: User) => void;
  applyAutomationOutcome: (
    evalRes: AutomationEvaluationResult,
    targetSrv: Server,
    actorUsername: string,
    options?: { skipModerationActions?: boolean }
  ) => void;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  emitToServerMembers: (srv: Server, event: string, payload: unknown) => void;
  emitServerUpdatedToMembers: (srv: Server) => void;
  emitServersUpdatedForAll: () => void;
  emitToAdmins: (event: string, payload: unknown) => void;
  emitToRelevantUsers: (subjectUser: User, event: string, payload: unknown) => void;
  emitToChannelAudience: (channelId: string, serverId: string | undefined, event: string, payload: unknown, excludeSocketId?: string) => void;
  emitUserUpdated: (user: User) => void;
  emitInitData: (targetSocket: Socket, currentUser: User) => void;
  getFriendsData: (username: string) => { friends: FriendUser[]; incomingRequests: FriendRequest[]; outgoingRequests: FriendRequest[] };
  getInitialMessagesForServers: (userServers: Server[], username: string, userId?: string, role?: string) => {
    initialMessages: Record<string, Message[]>;
    hasMoreMessages: Record<string, boolean>;
  };
  sendWebPushToUsername: (username: string, payload: { title: string; body: string; url?: string; channelId?: string; dmUsername?: string }) => Promise<void>;
  sendAdminWebhook: (eventType: 'security' | 'bans' | 'dedicated' | 'backups' | 'test', title: string, details: string) => Promise<boolean>;
  sendSmtpEmail: (to: string, subject: string, text: string, html?: string, overrideCfg?: MailConfigInput) => Promise<MailSendResult>;
  appendGiveawayChannelMessage: (serverId: string, channelId: string, msg: Message) => void;
  updateStoredGiveawayMessage: (channelId: string, messageId: string, giveaway: GiveawayData) => void;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  recordUserConnection: (socket: Socket, username: string, role: 'admin' | 'user', serverName?: string, channelName?: string) => UserConnectionRecord;
  recordUserDisconnection: (socketId: string) => void;
  cleanupTemporaryChannels: () => void;
  clearPendingDirectCallTimer: (targetUsernameLower: string) => void;
  persistAndEmitDirectCallLog: (
    userA: User | undefined,
    userB: User | undefined,
    status: DirectCallLogStatus,
    durationSeconds: number,
    reason?: string
  ) => void;
  buildRuntimeMetrics: TelemetryAndAuditHelpers['buildRuntimeMetrics'];
  getSystemStats: () => SystemStats;
  getEffectiveLiveKitConfig: () => { enabled: boolean; threshold: number; url: string; apiKey: string; apiSecret: string };
  getLiveKitDiagnostics: () => Promise<{ enabled: boolean; configured: boolean; reachable: boolean; url: string; reason: string }>;
  resetLiveKitHealthyCache: () => void;
  getEffectiveIceServers: () => ReturnType<typeof buildIceServers>;
  accountSecurityDeps: AccountSecurityDeps;
  accountSecurityManager: AccountSecurityManager;
}
