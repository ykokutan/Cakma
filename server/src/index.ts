import dns from 'dns';
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {}

import express from 'express';
import http from 'http';
import path from 'path';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { initialMessages, initialServers } from './mockData.js';
import { logger } from './utils/logger.js';
import type {
  AuditLog,
  ChannelBridge,
  ContentReport,
  DedicatedServerInfo,
  GroupDmRoom,
  MemberLevelData,
  Message,
  MiniGameState,
  ScheduledMessage,
  Server,
  ServerAuditEntry,
  ServerAutomationRule,
  ServerBot,
  ServerModerationCase,
  ServerWebhook,
  StoreSettings,
  User,
  UserConnectionRecord,
  WatchTogetherState,
} from './types.js';
import { configureLicenseKeys } from './licenseGenerator.js';
import {
  deleteUserReadCursors,
  loadAccounts,
  loadAuditLogs,
  loadBannedIps,
  loadChannelBridges,
  loadConnectionLogs,
  loadContentReports,
  loadFriendRequests,
  loadGroupDms,
  loadLicenses,
  loadMessages,
  loadPushSubscriptions,
  loadS3UploadsIndex,
  loadScheduledMessages,
  loadServerAuditLogs,
  loadServerAutomations,
  loadServerBots,
  loadServerLevels,
  loadServerModerationCases,
  loadServers,
  loadStoreSettings,
  loadSystemConfig,
  loadTicketsAndForms,
  loadWebhooks,
  saveAccounts,
  saveChannelMessageUpsert,
  saveFriendRequests,
  saveLicenses,
  savePushSubscriptions,
  saveServerAuditLogs,
  saveServerModerationCases,
  saveServers,
  sqliteStore,
  type BannedIpRecord,
  type PushSubscriptionRecord,
  type S3UploadRecord,
  type SystemConfig,
} from './storage.js';
import {
  createAccountSecurityManager,
  type AccountSecurityDeps,
} from './features/accountSecurityHandlers.js';
import { AlertNotifierService } from './features/alertNotifierService.js';
import { ServerHealthWatchdog } from './features/healthWatchdog.js';
import type { MaintenanceService } from './features/maintenanceService.js';
import {
  createServerGovernanceHelpers,
  type ServerGovernanceDeps,
} from './features/serverGovernanceHandlers.js';
import { VoiceStreamMetadataStore } from './features/voiceStreamThumbnails.js';
import type { VoiceTelemetryStore } from './features/voiceTelemetryService.js';
import { MissedCallsStore } from './features/userProductivityRoutes.js';
import { WebhookDlqStore } from './features/webhookDlqService.js';
import { AntiRaidTracker } from './utils/antiRaidShield.js';
import {
  hashPassword,
  hashPasswordAsync,
  verifyPassword,
  verifyPasswordAsync,
} from './utils/authCrypto.js';
import { createCorsOptionsDelegate } from './utils/corsConfig.js';
import { deliverEmail, type MailConfigInput, type MailSendResult } from './utils/mailDelivery.js';
import { RemoteAssistManager } from './utils/remoteAssistState.js';
import { createSocketEventRateLimiter } from './utils/socketGuard.js';
import {
  ALLOWED_ORIGINS,
  DISPOSABLE_EMAIL_DOMAINS,
  createDefaultSystemConfig,
  createInitialAuditLogs,
  defaultStoreSettings,
  getUserBadges,
} from './app/appDefaults.js';
import { startServerRuntimeLoopsAndListen } from './app/bootstrapRuntime.js';
import { createBroadcastAndMembershipHelpers } from './app/broadcastAndMembershipHelpers.js';
import type { FeatureModulesContext } from './app/featureContext.js';
import {
  registerAuthCookieAndSiemRoutes,
  registerHttpSecurityAndRateLimit,
  registerStaticDownloadsAndErrorHandler,
} from './app/httpCoreRoutes.js';
import {
  attachLivekitUpgradeProxy,
  createLivekitAndVoiceHelpers,
} from './app/livekitAndVoiceHelpers.js';
import { registerAllHttpAndBackgroundFeatures } from './app/registerHttpFeatures.js';
import { attachSocketFeatureRegistrars } from './app/registerSocketFeatures.js';
import {
  createRateLimitAndSecurityHelpers,
  getClientIp,
  isSafeEmojiOrShortIcon,
  isSafeImageMedia,
  loadOrCreateServerSecrets,
  sanitizeText,
} from './app/securityAndRateLimit.js';
import { registerSocketCoreMiscHandlers } from './app/socketCoreMiscHandlers.js';
import {
  registerSocketVoiceHandlers,
  type DirectCallPendingEntry,
  type VoicePullInvite,
} from './app/socketVoiceHandlers.js';
import { createTelemetryAndAuditHelpers } from './app/telemetryAndAuditHelpers.js';

export {
  getClientIp,
  getUserBadges,
  hashPassword,
  hashPasswordAsync,
  isSafeEmojiOrShortIcon,
  isSafeImageMedia,
  sanitizeText,
  verifyPassword,
  verifyPasswordAsync,
};

const app = express();
const apiRateLimits = registerHttpSecurityAndRateLimit(app);
const server = http.createServer(app);

const LIVEKIT_URL = process.env.LIVEKIT_URL || 'http://127.0.0.1:7880';
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY || '';
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET || '';
const SFU_THRESHOLD = Math.max(2, Number(process.env.SFU_THRESHOLD) || 6);
const PORT = Number(process.env.PORT) || 4000;
const SERVER_START_TIME = Date.now();

const io = new SocketIOServer(server, {
  maxHttpBufferSize: 10 * 1024 * 1024,
  cors: createCorsOptionsDelegate(ALLOWED_ORIGINS),
});

const registeredAccounts = loadAccounts();
const pendingFriendRequests = loadFriendRequests();
const activeUsers = new Map<string, User>();
const servers: Server[] = loadServers(initialServers);
const messages: Record<string, Message[]> = loadMessages(initialMessages);
const groupDms: GroupDmRoom[] = loadGroupDms();
const webhooks: ServerWebhook[] = loadWebhooks();
const channelBridges: ChannelBridge[] = loadChannelBridges();
const ticketsAndFormsStore = loadTicketsAndForms();
const antiRaidTracker = new AntiRaidTracker();
const serverAuditLogs: Record<string, ServerAuditEntry[]> = loadServerAuditLogs();
const serverCases: Record<string, ServerModerationCase[]> = loadServerModerationCases();
const scheduledMessages: ScheduledMessage[] = loadScheduledMessages();
const serverBots: ServerBot[] = loadServerBots();
const serverAutomations: ServerAutomationRule[] = loadServerAutomations();
const contentReports: ContentReport[] = loadContentReports();
const automationSpamTracker = new Map<string, number[]>();
const governanceHelpers = createServerGovernanceHelpers({
  serverAuditLogs,
  serverCases,
  saveServerAuditLogs,
  saveServerModerationCases,
});
const dedicatedServersRegistry = new Map<string, DedicatedServerInfo>();
const serverLevels: Record<string, Record<string, MemberLevelData>> = loadServerLevels();
const watchTogetherRooms = new Map<string, WatchTogetherState>();
const miniGameRooms = new Map<string, MiniGameState>();

const issuedLicenses = loadLicenses();
if (issuedLicenses.size === 0) {
  const initialLicenseKey =
    'LIC-eyJsaWNlbnNlZSI6IkNTMiAmIFZhbG9yYW50IFRvcGx1bHVndSIsIm1heFNsb3RzIjo2NCwiZXhwaXJlc0F0IjoiMjAyOC0xMi0zMVQyMzo1OTo1OS4wMDBaIiwidGllciI6IlBybyIsImlzc3VlZEF0IjoiMjAyNi0xMS0xMVQyMjo1MToxNC42ODVaIn0=.b1d1018b51675e4d8efb0480e5d7727a2d10996d32ae8888efd0b2c215bc9b08';
  issuedLicenses.set('lic-init-1', {
    id: 'lic-init-1',
    licenseKey: initialLicenseKey,
    licensee: 'CS2 & Valorant Toplulugu',
    assignedUsername: 'admin',
    maxSlots: 64,
    tier: 'Pro',
    status: 'active',
    issuedAt: '2026-11-11T22:51:14.685Z',
    expiresAt: '2028-12-31T23:59:59.000Z',
    price: 249,
    source: 'admin',
    activeServerHost: 'localhost:4001',
  });
  saveLicenses(issuedLicenses);
}

const defaultSystemConfig: SystemConfig = createDefaultSystemConfig(SFU_THRESHOLD);
let systemConfig: SystemConfig = loadSystemConfig(defaultSystemConfig);
let bannedIps: BannedIpRecord[] = loadBannedIps();
const s3UploadsIndex: Record<string, S3UploadRecord> = loadS3UploadsIndex();
const storeSettings: StoreSettings = loadStoreSettings(defaultStoreSettings);
const auditLogs: AuditLog[] = loadAuditLogs(createInitialAuditLogs());
const connectionLogs: UserConnectionRecord[] = loadConnectionLogs();
let pushSubscriptions: PushSubscriptionRecord[] = loadPushSubscriptions();

const serverSecrets = loadOrCreateServerSecrets(path.join(__dirname, '..', 'data'));
const MASTER_API_KEY = serverSecrets.masterApiKey;
const SESSION_SECRET = serverSecrets.sessionSecret;
const VAPID_KEYS = serverSecrets.vapidKeys;
configureLicenseKeys({
  privateKeyPem: serverSecrets.licensePrivateKeyPem,
  publicKeyPem: serverSecrets.licensePublicKeyPem,
  allowLegacyHmac: process.env.ALLOW_LEGACY_HMAC_LICENSES !== 'false',
});

const security = createRateLimitAndSecurityHelpers({
  sessionSecret: SESSION_SECRET,
  masterApiKey: MASTER_API_KEY,
  registeredAccounts,
  getSystemConfig: () => systemConfig,
});

export const checkLoginRateLimit = security.checkLoginRateLimit;
export const recordFailedLogin = security.recordFailedLogin;
export const clearLoginRateLimit = security.clearLoginRateLimit;
export const checkRegisterRateLimit = security.checkRegisterRateLimit;
export const recordRegisterAttempt = security.recordRegisterAttempt;
export const generateSessionToken = security.generateSessionToken;
export const generateMediaToken = security.generateMediaToken;
export const isAccountSessionValid = security.isAccountSessionValid;
export const verifyMediaToken = security.verifyMediaToken;
export const verifySessionTokenWithMeta = security.verifySessionTokenWithMeta;
export const verifySessionToken = security.verifySessionToken;
export const generateRegisterChallenge = security.generateRegisterChallenge;
export const verifyRegisterChallenge = security.verifyRegisterChallenge;
export const generatePending2faToken = security.generatePending2faToken;
export const verifyPending2faToken = security.verifyPending2faToken;

export async function sendSmtpEmail(
  to: string,
  subject: string,
  text: string,
  html?: string,
  overrideCfg?: MailConfigInput
): Promise<MailSendResult> {
  return deliverEmail(to, subject, text, html, systemConfig, overrideCfg);
}

const soundboardCooldowns = new Map<string, number>();
const ipDailyRegistrations = new Map<string, { date: string; count: number }>();
const pendingEmailOtps = new Map<string, { code: string; expiresAt: number; attempts: number; sentAt: number }>();
const activeSessions = new Map<string, { socketId: string; username: string; ip: string; userAgent: string; connectedAt: string }>();
const userVoiceActivity = new Map<string, number>();
const activeDirectCallPairs = new Map<string, string>();
const activeDirectCallStartTimes = new Map<string, number>();
const pendingDirectCalls = new Map<string, DirectCallPendingEntry>();
const pendingDirectCallTimers = new Map<string, ReturnType<typeof setTimeout>>();
const remoteAssistManager = new RemoteAssistManager();
const pendingVoicePullInvites = new Map<string, VoicePullInvite>();
const socketEventLimiter = createSocketEventRateLimiter();
const voiceStreamMetadataStore = new VoiceStreamMetadataStore();
const webhookDlqStore = new WebhookDlqStore();
const alertNotifier = new AlertNotifierService();

let redisBus: ReturnType<ReturnType<typeof createBroadcastAndMembershipHelpers>['createConfiguredRedisBus']> = null;
const maintenanceServiceHolder: { current?: MaintenanceService } = {};
const voiceTelemetryStoreHolder: { current?: VoiceTelemetryStore } = {};

const broadcast = createBroadcastAndMembershipHelpers({
  io,
  activeUsers,
  registeredAccounts,
  pendingFriendRequests,
  servers,
  messages,
  groupDms,
  serverLevels,
  serverAutomations,
  serverBots,
  automationSpamTracker,
  governanceHelpers,
  vapidKeys: VAPID_KEYS,
  getSystemConfig: () => systemConfig,
  getPushSubscriptions: () => pushSubscriptions,
  setPushSubscriptions: (next) => {
    pushSubscriptions = next;
  },
  getRedisBus: () => redisBus,
});

redisBus = broadcast.createConfiguredRedisBus();

const telemetry = createTelemetryAndAuditHelpers({
  io,
  serverStartTime: SERVER_START_TIME,
  activeUsers,
  servers,
  messages,
  registeredAccounts,
  dedicatedServersRegistry,
  auditLogs,
  connectionLogs,
  webhookDlqStore,
  getSystemConfig: () => systemConfig,
  getBannedIps: () => bannedIps,
  setBannedIps: (next) => {
    bannedIps = next;
  },
  getPushSubscriptions: () => pushSubscriptions,
  getRedisBus: () => redisBus,
  getMaintenanceService: () => maintenanceServiceHolder.current,
  getVoiceTelemetryStore: () => voiceTelemetryStoreHolder.current,
  getWatchdogSnapshot: () => healthWatchdog.getSnapshot(),
  emitToAdmins: broadcast.emitToAdmins,
});

const healthWatchdog = new ServerHealthWatchdog({
  checkIntervalMs: 30_000,
  walThresholdBytes: 32 * 1024 * 1024,
  getWalBytes: () => sqliteStore.getWalBytes(),
  runWalCheckpoint: () => sqliteStore.runWalPassiveCheckpoint(),
  measureEventLoopLagMs: () => telemetry.getCachedEventLoopLagMs(),
  onAlert: (alert) => {
    void alertNotifier.notify(alert, systemConfig);
  },
  sweepGhostVoiceMembers: () => {
    const liveSockets = io.sockets?.sockets;
    if (!liveSockets) return 0;
    let cleaned = 0;
    for (const [sockId, u] of activeUsers.entries()) {
      if (!liveSockets.has(sockId) && u.currentVoiceChannelId) {
        u.currentVoiceChannelId = undefined;
        u.isScreenSharing = false;
        activeUsers.delete(sockId);
        cleaned++;
      }
    }
    return cleaned;
  },
});

const missedCallsStoreHolder: { current?: MissedCallsStore } = {};
const voiceHelpers = createLivekitAndVoiceHelpers({
  io,
  activeUsers,
  servers,
  messages,
  userVoiceActivity,
  pendingDirectCallTimers,
  missedCallsStore: new Proxy(
    {},
    {
      get(_t, prop) {
        const target = missedCallsStoreHolder.current;
        if (!target) return undefined;
        const val = (target as unknown as Record<string | symbol, unknown>)[prop];
        return typeof val === 'function' ? val.bind(target) : val;
      },
    }
  ) as MissedCallsStore,
  getRedisBus: () => redisBus,
  getSystemConfig: () => systemConfig,
  defaultLivekitUrl: LIVEKIT_URL,
  defaultLivekitApiKey: LIVEKIT_API_KEY,
  defaultLivekitApiSecret: LIVEKIT_API_SECRET,
  sfuThreshold: SFU_THRESHOLD,
  saveServers,
  saveChannelMessageUpsert,
  emitServersUpdatedForAll: broadcast.emitServersUpdatedForAll,
  emitToServerMembers: broadcast.emitToServerMembers,
  emitToVoiceChannelAudience: broadcast.emitToVoiceChannelAudience,
  addAuditLog: telemetry.addAuditLog,
  updateUserConnectionLocation: telemetry.updateUserConnectionLocation,
});

attachLivekitUpgradeProxy(server, voiceHelpers.getEffectiveLiveKitConfig);

const accountSecurityDeps: AccountSecurityDeps = {
  io,
  registeredAccounts,
  activeUsers,
  activeSessions,
  servers,
  pendingFriendRequests,
  getPushSubscriptions: () => pushSubscriptions,
  setPushSubscriptions: (next) => {
    pushSubscriptions = next;
  },
  savePushSubscriptions,
  saveAccounts,
  deleteUserReadCursors,
  saveServers,
  saveFriendRequests,
  addAuditLog: telemetry.addAuditLog,
  emitUserUpdated: broadcast.emitUserUpdated,
  emitServerUpdatedToMembers: broadcast.emitServerUpdatedToMembers,
  sendSmtpEmail,
  disposableEmailDomains: DISPOSABLE_EMAIL_DOMAINS,
  getSystemConfig: () => systemConfig,
  getClientIp,
  isIpBanned: (ip) => Boolean(telemetry.findActiveIpBan(ip)),
};
const accountSecurityManager = createAccountSecurityManager(accountSecurityDeps);

const governanceDeps: ServerGovernanceDeps = {
  activeUsers,
  registeredAccounts,
  servers,
  serverAuditLogs,
  serverCases,
  socketEventLimiter,
  sanitizeText,
  isSafeImageMedia,
  checkServerPermission: broadcast.checkServerPermission,
  verifySessionTokenWithMeta,
  getAccount: (u) => registeredAccounts.get(u),
  saveServers,
  saveServerAuditLogs,
  saveServerModerationCases,
  emitServerUpdatedToMembers: broadcast.emitServerUpdatedToMembers,
  emitServersUpdatedForAll: broadcast.emitServersUpdatedForAll,
  emitToUserSockets: broadcast.emitToUserSockets,
  antiRaidTracker,
};

const featureCtx: FeatureModulesContext = {
  app,
  io,
  activeUsers,
  registeredAccounts,
  pendingFriendRequests,
  servers,
  messages,
  groupDms,
  webhooks,
  channelBridges,
  ticketsAndFormsStore,
  antiRaidTracker,
  governanceHelpers,
  governanceDeps,
  scheduledMessages,
  serverBots,
  serverAutomations,
  contentReports,
  automationSpamTracker,
  issuedLicenses,
  dedicatedServersRegistry,
  serverLevels,
  watchTogetherRooms,
  miniGameRooms,
  storeSettings,
  auditLogs,
  connectionLogs,
  activeSessions,
  userVoiceActivity,
  activeDirectCallPairs,
  activeDirectCallStartTimes,
  pendingDirectCalls,
  pendingDirectCallTimers,
  remoteAssistManager,
  soundboardCooldowns,
  pendingEmailOtps,
  ipDailyRegistrations,
  s3UploadsIndex,
  socketEventLimiter,
  voiceStreamMetadataStore,
  webhookDlqStore,
  alertNotifier,
  healthWatchdog,
  defaultSystemConfig,
  getSystemConfig: () => systemConfig,
  setSystemConfig: (cfg) => {
    systemConfig = cfg;
  },
  getBannedIps: () => bannedIps,
  setBannedIps: (ips) => {
    bannedIps = ips;
  },
  getPushSubscriptions: () => pushSubscriptions,
  setPushSubscriptions: (records) => {
    pushSubscriptions = records;
  },
  getRedisBus: () => redisBus,
  MASTER_API_KEY,
  SESSION_SECRET,
  VAPID_KEYS,
  isMasterRequest: security.isMasterRequest,
  verifySessionToken,
  verifySessionTokenWithMeta,
  verifyMediaToken,
  generateSessionToken,
  generateMediaToken,
  generatePending2faToken,
  verifyPending2faToken,
  generateRegisterChallenge,
  verifyRegisterChallenge,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginRateLimit,
  checkRegisterRateLimit,
  recordRegisterAttempt,
  findActiveIpBan: telemetry.findActiveIpBan,
  getClientIp,
  sanitizeText,
  isSafeImageMedia,
  isSafeEmojiOrShortIcon,
  isMessageFlooding: security.isMessageFlooding,
  hasDangerousAttachment: security.hasDangerousAttachment,
  checkServerPermission: broadcast.checkServerPermission,
  addMemberXP: broadcast.addMemberXP,
  addUserToServer: broadcast.addUserToServer,
  syncUserMembershipProfiles: broadcast.syncUserMembershipProfiles,
  applyAutomationOutcome: broadcast.applyAutomationOutcome,
  emitToUserSockets: broadcast.emitToUserSockets,
  emitToServerMembers: broadcast.emitToServerMembers,
  emitServerUpdatedToMembers: broadcast.emitServerUpdatedToMembers,
  emitServersUpdatedForAll: broadcast.emitServersUpdatedForAll,
  emitToAdmins: broadcast.emitToAdmins,
  emitToRelevantUsers: broadcast.emitToRelevantUsers,
  emitToChannelAudience: broadcast.emitToChannelAudience,
  emitUserUpdated: broadcast.emitUserUpdated,
  emitInitData: broadcast.emitInitData,
  getFriendsData: broadcast.getFriendsData,
  getInitialMessagesForServers: broadcast.getInitialMessagesForServers,
  sendWebPushToUsername: broadcast.sendWebPushToUsername,
  sendAdminWebhook: broadcast.sendAdminWebhook,
  sendSmtpEmail,
  appendGiveawayChannelMessage: broadcast.appendGiveawayChannelMessage,
  updateStoredGiveawayMessage: broadcast.updateStoredGiveawayMessage,
  addAuditLog: telemetry.addAuditLog,
  recordUserConnection: telemetry.recordUserConnection,
  recordUserDisconnection: telemetry.recordUserDisconnection,
  cleanupTemporaryChannels: voiceHelpers.cleanupTemporaryChannels,
  clearPendingDirectCallTimer: voiceHelpers.clearPendingDirectCallTimer,
  persistAndEmitDirectCallLog: voiceHelpers.persistAndEmitDirectCallLog,
  buildRuntimeMetrics: telemetry.buildRuntimeMetrics,
  getSystemStats: telemetry.getSystemStats,
  getEffectiveLiveKitConfig: voiceHelpers.getEffectiveLiveKitConfig,
  getLiveKitDiagnostics: voiceHelpers.getLiveKitDiagnostics,
  resetLiveKitHealthyCache: voiceHelpers.resetLiveKitHealthyCache,
  getEffectiveIceServers: voiceHelpers.getEffectiveIceServers,
  accountSecurityDeps,
  accountSecurityManager,
};

const featureStores = registerAllHttpAndBackgroundFeatures(featureCtx);
maintenanceServiceHolder.current = featureStores.maintenanceService;
voiceTelemetryStoreHolder.current = featureStores.voiceTelemetryStore;
missedCallsStoreHolder.current = featureStores.missedCallsStore;

registerAuthCookieAndSiemRoutes(app, {
  verifySessionToken,
  requireAdminPermission: featureStores.apiAuthMiddlewares.requireAdminPermission,
  auditLogs,
});
registerStaticDownloadsAndErrorHandler(app, __dirname);

io.on('connection', (socket: Socket) => {
  logger.info(`[Socket Connected] ID: ${socket.id}`);
  const initialIp = getClientIp(socket);
  const activeIpBan = telemetry.findActiveIpBan(initialIp);
  if (activeIpBan) {
    socket.emit('kicked_by_admin', {
      reason: `IP adresiniz (${initialIp}) sistem yöneticisi tarafından engellendi. Sebep: ${activeIpBan.reason}`,
    });
    socket.disconnect(true);
    return;
  }

  attachSocketFeatureRegistrars(socket, featureCtx, featureStores);

  const coreDeps = {
    io,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    groupDms,
    serverLevels,
    storeSettings,
    dedicatedServersRegistry,
    activeSessions,
    userVoiceActivity,
    activeDirectCallPairs,
    activeDirectCallStartTimes,
    pendingDirectCalls,
    pendingVoicePullInvites,
    messageRateLimits: security.messageRateLimits,
    socketEventLimiter,
    antiRaidTracker,
    governanceHelpers,
    voiceStreamMetadataStore,
    remoteAssistManager,
    sanitizeText,
    checkServerPermission: broadcast.checkServerPermission,
    saveAccounts,
    saveServers,
    emitUserUpdated: broadcast.emitUserUpdated,
    emitServerUpdatedToMembers: broadcast.emitServerUpdatedToMembers,
    emitServersUpdatedForAll: broadcast.emitServersUpdatedForAll,
    emitToServerMembers: broadcast.emitToServerMembers,
    emitToVoiceChannelAudience: broadcast.emitToVoiceChannelAudience,
    emitToRelevantUsers: broadcast.emitToRelevantUsers,
    addAuditLog: telemetry.addAuditLog,
    updateUserConnectionLocation: telemetry.updateUserConnectionLocation,
    recordUserDisconnection: telemetry.recordUserDisconnection,
    cleanupTemporaryChannels: voiceHelpers.cleanupTemporaryChannels,
    performVoiceMove: voiceHelpers.performVoiceMove,
    clearPendingDirectCallTimer: voiceHelpers.clearPendingDirectCallTimer,
    persistAndEmitDirectCallLog: voiceHelpers.persistAndEmitDirectCallLog,
    getEffectiveLiveKitConfig: voiceHelpers.getEffectiveLiveKitConfig,
    getLiveKitDiagnostics: voiceHelpers.getLiveKitDiagnostics,
    createLiveKitRoomToken: voiceHelpers.createLiveKitRoomToken,
    addUserToServer: broadcast.addUserToServer,
    getInitialMessagesForServers: broadcast.getInitialMessagesForServers,
  };
  registerSocketVoiceHandlers(socket, coreDeps);
  registerSocketCoreMiscHandlers(socket, coreDeps);
});

startServerRuntimeLoopsAndListen({
  port: PORT,
  server,
  io,
  activeUsers,
  servers,
  messages,
  registeredAccounts,
  auditLogs,
  serverLevels,
  issuedLicenses,
  storeSettings,
  userVoiceActivity,
  apiRateLimits,
  soundboardCooldowns,
  pendingEmailOtps,
  ipDailyRegistrations,
  pendingVoicePullInvites,
  automationSpamTracker,
  messageRateLimits: security.messageRateLimits,
  loginRateLimiter: security.loginRateLimiter,
  registerRateLimiter: security.registerRateLimiter,
  socketEventLimiter,
  webhookDlqStore,
  healthWatchdog,
  featureStores,
  getSystemConfig: () => systemConfig,
  getRedisBus: () => redisBus,
  emitToServerMembers: broadcast.emitToServerMembers,
  emitToVoiceChannelAudience: broadcast.emitToVoiceChannelAudience,
  emitToUserSockets: broadcast.emitToUserSockets,
  sendWebPushToUsername: broadcast.sendWebPushToUsername,
  sendAdminWebhook: broadcast.sendAdminWebhook,
  addAuditLog: telemetry.addAuditLog,
});
