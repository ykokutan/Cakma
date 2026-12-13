import path from 'path';
import { registerAdminOperationsRoutes, ConfigRevisionStore } from '../features/adminOperationsService.js';
import { AdsStore, registerAdsRoutes } from '../features/adsService.js';
import { registerAlertNotifierRoutes } from '../features/alertNotifierService.js';
import { FcmTokenStore, registerAndroidPushAndLinksRoutes } from '../features/androidPushAndLinksService.js';
import { evaluateAutomationRules, registerBotsAndAutomationRoutes } from '../features/botsAndAutomationRoutes.js';
import { ChannelBridgeService, registerChannelBridgeRoutes } from '../features/channelBridgeService.js';
import { ChannelScheduleStore, registerChannelScheduleRoutes, startChannelScheduleLoop } from '../features/channelScheduleService.js';
import { registerChatEnhancementsRoutes } from '../features/chatEnhancementsRoutes.js';
import { registerQuickReplyRoute, registerVoiceTranscriptRoute } from '../features/chatMessageHandlers.js';
import { registerCloudSyncAndEvents } from '../features/cloudSyncAndEvents.js';
import { registerComplianceAndReportsRoutes } from '../features/complianceAndReportsRoutes.js';
import { CreatorEconomyStore, registerCreatorEconomyRoutes } from '../features/creatorEconomyService.js';
import { registerDedicatedAndMasterRoutes } from '../features/dedicatedRoutes.js';
import { registerE2eePairingRoutes } from '../features/e2eePairingRoutes.js';
import { FeedSubscriptionStore, registerFeedSubscriptionRoutes, startFeedPoller } from '../features/feedSubscriptionsService.js';
import { GiveawayStore, registerGiveawayRoutes, startGiveawayPoller } from '../features/giveawayAndTeamHandlers.js';
import { registerHealthAndPushRoutes } from '../features/healthAndPushRoutes.js';
import { registerInviteLandingRoute } from '../features/inviteLandingRoute.js';
import { MaintenanceService, registerMaintenanceRoutes } from '../features/maintenanceService.js';
import { registerOAuthAndConnectionsRoutes } from '../features/oauthAndConnectionsRoutes.js';
import { registerOpenApiDocsRoutes } from '../features/openApiDocsRoutes.js';
import { registerPasskeyRoutes } from '../features/passkeyRoutes.js';
import { PaymentHubStore, registerPaymentHubRoutes } from '../features/paymentHubService.js';
import { registerQrLoginRoutes } from '../features/qrLoginRoutes.js';
import { registerRemindersRoutes } from '../features/remindersService.js';
import { registerRtcTurnRoutes } from '../features/rtcTurnService.js';
import { ScheduledMessagesService, registerScheduledMessagesRoutes } from '../features/scheduledMessagesService.js';
import { registerServerSnapshotRoutes } from '../features/serverAutomationRoutes.js';
import { registerServerGovernanceRoutes } from '../features/serverGovernanceHandlers.js';
import { registerSocialPlatformRoutes } from '../features/social/index.js';
import { createRequireStepUpMiddleware, registerStepUpAuthRoutes } from '../features/stepUpAuthService.js';
import { registerSubscriptionLifecycleRoutes } from '../features/subscriptionLifecycleService.js';
import { registerSummaryRoutes } from '../features/summaryRoutes.js';
import { registerTicketsAndFormsRoutes } from '../features/ticketsAndFormsRoutes.js';
import { registerTranslateRoute } from '../features/translateRoute.js';
import { BookmarksStore, MissedCallsStore, registerUserProductivityRoutes } from '../features/userProductivityRoutes.js';
import { VoiceTelemetryStore, registerVoiceTelemetryRoutes } from '../features/voiceTelemetryService.js';
import { registerWebhooksAndTemplatesRoutes } from '../features/webhooksAndTemplatesRoutes.js';
import { registerWebhookDlqRoutes } from '../features/webhookDlqService.js';
import {
  exportAllDataBundle,
  getPersistentDir,
  getStorageEngineInfo,
  saveAccounts,
  saveChannelBridges,
  saveChannelMessageDelete,
  saveChannelMessagesBulkDelete,
  saveChannelMessageUpsert,
  saveContentReports,
  saveLicenses,
  savePushSubscriptions,
  saveS3UploadsIndex,
  saveScheduledMessages,
  saveServerAutomations,
  saveServerBots,
  saveServers,
  saveStoreSettings,
  saveSystemConfig,
  saveTicketsAndForms,
  saveWebhooks,
  sqliteStore,
} from '../storage.js';
import type { Server, User } from '../types.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import { canUserAccessChannel } from '../utils/channelAccess.js';
import { isUserMemberOfServer } from '../utils/serverDiscovery.js';
import type { FeatureModulesContext } from './featureContext.js';

export function registerAllHttpAndBackgroundFeatures(ctx: FeatureModulesContext) {
  const { app, io, activeUsers, registeredAccounts, servers, messages, groupDms } = ctx;
  const persistentDir = getPersistentDir();

  registerHealthAndPushRoutes(app, {
    systemConfig: ctx.getSystemConfig(),
    buildRuntimeMetrics: ctx.buildRuntimeMetrics,
    getSystemStats: ctx.getSystemStats,
    getPushSubscriptions: ctx.getPushSubscriptions,
    setPushSubscriptions: ctx.setPushSubscriptions,
    savePushSubscriptions,
    getVapidKeys: () => ctx.VAPID_KEYS,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    isMasterRequest: ctx.isMasterRequest,
    addAuditLog: ctx.addAuditLog,
    runWalCheckpoint: () => sqliteStore.runWalPassiveCheckpoint(),
    runWatchdogSweep: () => ctx.healthWatchdog.runCheckNow(),
    createSqliteBackup: (targetPath) => sqliteStore.createSnapshotBackup(targetPath),
  });

  registerDedicatedAndMasterRoutes(app, io, {
    dedicatedServersRegistry: ctx.dedicatedServersRegistry,
    issuedLicenses: ctx.issuedLicenses,
    saveLicenses,
    storeSettings: ctx.storeSettings,
    saveStoreSettings,
    registeredAccounts,
    saveAccounts,
    hasPaymentWebhookEvent: (eventId) => sqliteStore.hasPaymentWebhookEvent(eventId),
    recordPaymentWebhookEvent: (ev) => sqliteStore.recordPaymentWebhookEvent(ev),
    listPaymentWebhookEvents: (limit) => sqliteStore.listPaymentWebhookEvents(limit),
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    isMasterRequest: ctx.isMasterRequest,
    addAuditLog: ctx.addAuditLog,
  });

  const apiAuthMiddlewares = createAuthMiddlewares({
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
  });

  const giveawayStore = new GiveawayStore(path.join(persistentDir, 'giveaways.json'));
  const voiceTelemetryStore = new VoiceTelemetryStore(120);
  const maintenanceService = new MaintenanceService({
    dataDir: persistentDir,
    buildRuntimeMetrics: ctx.buildRuntimeMetrics,
    messages,
    registeredAccounts,
    servers,
    exportJsonBundle: () => exportAllDataBundle(),
    getSystemConfig: ctx.getSystemConfig,
    getS3UploadsIndex: () => ctx.s3UploadsIndex,
    saveS3UploadsIndex: () => saveS3UploadsIndex(ctx.s3UploadsIndex),
    sendBackupWebhook: (title, details) => ctx.sendAdminWebhook('backups', title, details),
    addAuditLog: ctx.addAuditLog,
  });

  registerChatEnhancementsRoutes(app, { authMiddlewares: apiAuthMiddlewares });
  registerTranslateRoute(app, { requireAuth: apiAuthMiddlewares.requireAuth });
  registerSummaryRoutes(app, {
    requireAuth: apiAuthMiddlewares.requireAuth,
    getSystemConfig: ctx.getSystemConfig,
    uploadsDir: path.join(persistentDir, 'uploads'),
    getS3UploadsIndex: () => ctx.s3UploadsIndex,
  });
  registerQuickReplyRoute(app, {
    requireAuth: apiAuthMiddlewares.requireAuth,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    groupDms,
    getSystemConfig: ctx.getSystemConfig,
    sanitizeText: ctx.sanitizeText,
    isMessageFlooding: ctx.isMessageFlooding,
    checkServerPermission: ctx.checkServerPermission,
    saveChannelMessageUpsert,
    emitToChannelAudience: ctx.emitToChannelAudience,
    onMessageCreated: () => maintenanceService.incrementMessageCount(),
  });
  registerVoiceTranscriptRoute(app, {
    requireAuth: apiAuthMiddlewares.requireAuth,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    groupDms,
    sanitizeText: ctx.sanitizeText,
    saveChannelMessageUpsert,
    emitToChannelAudience: ctx.emitToChannelAudience,
  });
  registerRemindersRoutes(app, { dataDir: persistentDir, requireAuth: apiAuthMiddlewares.requireAuth, io, activeUsers });
  registerVoiceTelemetryRoutes(app, {
    store: voiceTelemetryStore,
    requireAuth: apiAuthMiddlewares.requireAuth,
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
  });
  registerGiveawayRoutes(app, {
    store: giveawayStore,
    requireAuth: apiAuthMiddlewares.requireAuth,
    canUserAccessChannel: (u, chId) => canUserAccessChannel(u, chId, servers, undefined, messages[chId], groupDms),
  });
  startGiveawayPoller({
    io,
    store: giveawayStore,
    appendChannelMessage: ctx.appendGiveawayChannelMessage,
    updateStoredGiveawayMessage: ctx.updateStoredGiveawayMessage,
    emitToChannelAudience: ctx.emitToChannelAudience,
  });
  registerMaintenanceRoutes(app, {
    maintenance: maintenanceService,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    isMasterRequest: ctx.isMasterRequest,
    getSystemConfig: ctx.getSystemConfig,
    sendBackupWebhook: (title, details) => ctx.sendAdminWebhook('backups', title, details),
  });

  const configRevisionStore = new ConfigRevisionStore(path.join(persistentDir, 'config_revisions.json'), 15);
  registerAdminOperationsRoutes(app, {
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
    revisionStore: configRevisionStore,
    getSystemConfig: ctx.getSystemConfig,
    setSystemConfig: ctx.setSystemConfig,
    saveSystemConfig,
    getStorageEngineInfo,
    getAdminsWithout2faCount: () =>
      Array.from(registeredAccounts.values()).filter((a) => a.role === 'admin' && !a.twoFactorEnabled).length,
    getAuditLogs: () => ctx.auditLogs,
    addAuditLog: ctx.addAuditLog,
    emitToAdmins: ctx.emitToAdmins,
    getEffectiveLiveKitConfig: ctx.getEffectiveLiveKitConfig,
    getEffectiveTurnUrl: () => (ctx.getSystemConfig()?.turnUrl || process.env.TURN_URL || '').trim(),
  });

  const adsStore = new AdsStore(path.join(persistentDir, 'ads_config.json'));
  registerAdsRoutes(app, {
    store: adsStore,
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    getLicenses: () => ctx.issuedLicenses.values(),
    addAuditLog: ctx.addAuditLog,
  });

  const requireStepUpIfEnabled = createRequireStepUpMiddleware({
    getSessionSecret: () => ctx.SESSION_SECRET,
    getSystemConfig: ctx.getSystemConfig,
  });
  registerStepUpAuthRoutes(app, {
    requireAdmin: apiAuthMiddlewares.requireAdmin,
    getSessionSecret: () => ctx.SESSION_SECRET,
    getAccount: (u) => registeredAccounts.get(u),
    addAuditLog: ctx.addAuditLog,
  });

  ctx.alertNotifier.attachDlqStore(ctx.webhookDlqStore);
  registerAlertNotifierRoutes(app, {
    notifier: ctx.alertNotifier,
    getSystemConfig: ctx.getSystemConfig,
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
    addAuditLog: ctx.addAuditLog,
  });
  registerWebhookDlqRoutes(app, {
    store: ctx.webhookDlqStore,
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
    addAuditLog: ctx.addAuditLog,
  });
  registerOpenApiDocsRoutes(app, { getVersion: () => '5.0.0' });

  const paymentHubStore = new PaymentHubStore(path.join(persistentDir, 'payment_hub.json'));
  registerPaymentHubRoutes(app, {
    store: paymentHubStore,
    requireAuth: apiAuthMiddlewares.requireAuth,
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
    registeredAccounts,
    saveAccounts,
    emitToUserSockets: ctx.emitToUserSockets,
    recordPaymentWebhookEvent: (ev) => sqliteStore.recordPaymentWebhookEvent(ev),
    addAuditLog: ctx.addAuditLog,
    verifyStepUpIfRequired: requireStepUpIfEnabled,
  });
  registerSubscriptionLifecycleRoutes(app, {
    issuedLicenses: ctx.issuedLicenses,
    saveLicenses,
    requireAuth: apiAuthMiddlewares.requireAuth,
    addAuditLog: ctx.addAuditLog,
  });

  const creatorEconomyStore = new CreatorEconomyStore();
  registerCreatorEconomyRoutes(app, {
    store: creatorEconomyStore,
    requireAuth: apiAuthMiddlewares.requireAuth,
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
    verifyStepUpIfRequired: requireStepUpIfEnabled,
    servers,
    registeredAccounts,
    saveAccounts,
    saveServers,
    emitToUserSockets: ctx.emitToUserSockets,
    emitServerUpdated: ctx.emitServerUpdatedToMembers,
    addAuditLog: ctx.addAuditLog,
  });
  registerRtcTurnRoutes(app, { requireAuth: apiAuthMiddlewares.requireAuth, getSystemConfig: ctx.getSystemConfig });

  const fcmTokenStore = new FcmTokenStore(path.join(persistentDir, 'fcm_tokens.json'));
  registerAndroidPushAndLinksRoutes(app, {
    store: fcmTokenStore,
    requireAuth: apiAuthMiddlewares.requireAuth,
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
    getSystemConfig: ctx.getSystemConfig,
    addAuditLog: ctx.addAuditLog,
  });
  registerInviteLandingRoute(app, { getServers: () => servers });

  const bookmarksStore = new BookmarksStore(path.join(persistentDir, 'user_bookmarks.json'));
  const missedCallsStore = new MissedCallsStore(path.join(persistentDir, 'missed_calls.json'));
  registerUserProductivityRoutes(app, { bookmarksStore, missedCallsStore, requireAuth: apiAuthMiddlewares.requireAuth });

  registerWebhooksAndTemplatesRoutes(app, {
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    servers,
    messages,
    webhooks: ctx.webhooks,
    activeUsers,
    sanitizeText: ctx.sanitizeText,
    checkServerPermission: ctx.checkServerPermission,
    saveServers,
    saveWebhooks,
    saveChannelMessageUpsert,
    emitToChannelAudience: ctx.emitToChannelAudience,
    emitToUserSockets: ctx.emitToUserSockets,
    addAuditLog: ctx.addAuditLog,
    onMessageCreated: () => maintenanceService.incrementMessageCount(),
  });

  const isServerOwnerUser = (u: Pick<User, 'id' | 'accountId' | 'username' | 'role'>, srv: Server) =>
    srv.ownerId === u.id ||
    (Boolean(u.accountId) && srv.ownerId === u.accountId) ||
    srv.ownerId?.toLowerCase() === u.username.toLowerCase();

  registerServerSnapshotRoutes(app, {
    requireAuth: apiAuthMiddlewares.requireAuth,
    servers,
    saveServers,
    checkServerPermission: ctx.checkServerPermission,
    isUserServerOwner: isServerOwnerUser,
    emitToUserSockets: ctx.emitToUserSockets,
    addAuditLog: ctx.addAuditLog,
  });

  const feedSubscriptionStore = new FeedSubscriptionStore(path.join(persistentDir, 'feed_subscriptions.json'));
  registerFeedSubscriptionRoutes(app, {
    requireAuth: apiAuthMiddlewares.requireAuth,
    store: feedSubscriptionStore,
    servers,
    checkServerPermission: ctx.checkServerPermission,
    isUserServerOwner: isServerOwnerUser,
    appendChannelMessage: ctx.appendGiveawayChannelMessage,
  });
  startFeedPoller({ store: feedSubscriptionStore, appendChannelMessage: ctx.appendGiveawayChannelMessage });

  const channelScheduleStore = new ChannelScheduleStore(path.join(persistentDir, 'channel_schedules.json'));
  registerChannelScheduleRoutes(app, {
    requireAuth: apiAuthMiddlewares.requireAuth,
    store: channelScheduleStore,
    servers,
    saveServers,
    messages,
    emitServerUpdatedToMembers: ctx.emitServerUpdatedToMembers,
    checkServerPermission: ctx.checkServerPermission,
    isUserServerOwner: isServerOwnerUser,
  });
  startChannelScheduleLoop({
    store: channelScheduleStore,
    servers,
    saveServers,
    messages,
    emitServerUpdatedToMembers: ctx.emitServerUpdatedToMembers,
  });

  registerPasskeyRoutes(app, {
    registeredAccounts,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    generateSessionToken: ctx.generateSessionToken,
    generateMediaToken: ctx.generateMediaToken,
    saveAccounts,
    addAuditLog: ctx.addAuditLog,
    checkLoginRateLimit: ctx.checkLoginRateLimit,
    recordFailedLogin: ctx.recordFailedLogin,
    clearLoginRateLimit: ctx.clearLoginRateLimit,
    getClientIp: ctx.getClientIp,
  });
  registerQrLoginRoutes(app, {
    requireAuth: apiAuthMiddlewares.requireAuth,
    registeredAccounts,
    generateSessionToken: ctx.generateSessionToken,
    generateMediaToken: ctx.generateMediaToken,
    addAuditLog: ctx.addAuditLog,
  });
  registerOAuthAndConnectionsRoutes(app, {
    registeredAccounts,
    activeUsers,
    getSystemConfig: ctx.getSystemConfig,
    saveSystemConfig,
    saveAccounts,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    generateSessionToken: ctx.generateSessionToken,
    generateMediaToken: ctx.generateMediaToken,
    generatePending2faToken: ctx.generatePending2faToken,
    syncUserMembershipProfiles: ctx.syncUserMembershipProfiles,
    emitUserUpdated: ctx.emitUserUpdated,
    addAuditLog: ctx.addAuditLog,
  });

  const channelBridgeDeps = {
    bridges: ctx.channelBridges,
    servers,
    messages,
    activeUsers,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u: string) => registeredAccounts.get(u),
    sanitizeText: ctx.sanitizeText,
    checkServerPermission: ctx.checkServerPermission,
    saveBridges: saveChannelBridges,
    saveChannelMessageUpsert,
    emitToChannelAudience: ctx.emitToChannelAudience,
    addAuditLog: ctx.addAuditLog,
    onMessageCreated: () => maintenanceService.incrementMessageCount(),
    getPublicBaseUrl: () => ctx.getSystemConfig().mediaS3PublicBaseUrl || ctx.getSystemConfig().oauthPublicBaseUrl || '',
  };
  const channelBridgeService = new ChannelBridgeService(channelBridgeDeps);
  registerChannelBridgeRoutes(app, channelBridgeService, channelBridgeDeps);
  channelBridgeService.start();

  registerE2eePairingRoutes(app, {
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    registeredAccounts,
    saveAccounts,
  });
  registerComplianceAndReportsRoutes(app, {
    io,
    registeredAccounts,
    activeUsers,
    activeSessions: ctx.activeSessions,
    servers,
    groupDms,
    messages,
    contentReports: ctx.contentReports,
    saveContentReports,
    saveAccounts,
    saveChannelMessageDelete,
    emitToChannelAudience: ctx.emitToChannelAudience,
    emitUserUpdated: ctx.emitUserUpdated,
    addAuditLog: ctx.addAuditLog,
    sanitizeText: ctx.sanitizeText,
    checkServerPermission: ctx.checkServerPermission,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    legalVersion: '1.1.0',
  });

  registerServerGovernanceRoutes(app, ctx.governanceDeps, ctx.governanceHelpers);

  registerTicketsAndFormsRoutes(app, {
    store: ctx.ticketsAndFormsStore,
    servers,
    messages,
    activeUsers,
    registeredAccounts,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    checkServerPermission: ctx.checkServerPermission,
    sanitizeText: ctx.sanitizeText,
    saveStore: saveTicketsAndForms,
    saveServers,
    saveChannelMessageUpsert,
    emitServerUpdatedToMembers: ctx.emitServerUpdatedToMembers,
    emitToUserSockets: ctx.emitToUserSockets,
    recordServerAudit: ctx.governanceHelpers.recordServerAudit,
    onTicketCreated: ({ server: targetSrv, user: creator, ticket }) => {
      const evalRes = evaluateAutomationRules(
        {
          type: 'ticket_created',
          server: targetSrv,
          username: creator.username,
          userRole: creator.role,
          channelId: ticket.channelId,
          content: `${ticket.category} ${ticket.subject}`,
          accountCreatedAtIso: registeredAccounts.get(creator.username.toLowerCase())?.createdAt,
        },
        ctx.serverAutomations,
        ctx.automationSpamTracker
      );
      ctx.applyAutomationOutcome(evalRes, targetSrv, creator.username);
    },
  });

  const scheduledMessagesService = new ScheduledMessagesService({
    scheduledMessages: ctx.scheduledMessages,
    servers,
    messages,
    saveScheduledMessages,
    saveChannelMessageUpsert,
    saveChannelMessagesBulkDelete,
    sweepExpiredSqliteMessages: (nowMs) => sqliteStore.sweepExpiredMessages(nowMs),
    emitToChannelAudience: ctx.emitToChannelAudience,
    onMessageCreated: () => maintenanceService.incrementMessageCount(),
    recordServerAudit: ctx.governanceHelpers.recordServerAudit,
  });
  registerScheduledMessagesRoutes(app, {
    scheduledMessages: ctx.scheduledMessages,
    servers,
    activeUsers,
    sanitizeText: ctx.sanitizeText,
    checkServerPermission: ctx.checkServerPermission,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    saveScheduledMessages,
    recordServerAudit: ctx.governanceHelpers.recordServerAudit,
  });

  registerBotsAndAutomationRoutes(app, {
    servers,
    messages,
    bots: ctx.serverBots,
    automations: ctx.serverAutomations,
    activeUsers,
    sanitizeText: ctx.sanitizeText,
    checkServerPermission: ctx.checkServerPermission,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getAccount: (u) => registeredAccounts.get(u),
    saveBots: saveServerBots,
    saveAutomations: saveServerAutomations,
    saveChannelMessageUpsert,
    emitToChannelAudience: ctx.emitToChannelAudience,
    onMessageCreated: () => maintenanceService.incrementMessageCount(),
    recordServerAudit: ctx.governanceHelpers.recordServerAudit,
    webhookDlqStore: ctx.webhookDlqStore,
  });

  registerCloudSyncAndEvents(app, io, activeUsers, {
    getMessagesMap: () => messages,
    getAccounts: () => registeredAccounts,
    getServers: () => servers,
    verifySessionToken: ctx.verifySessionToken,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    verifyMediaToken: ctx.verifyMediaToken,
    getAccount: (u) => registeredAccounts.get(u),
    isUserMemberOfServer: (u, srv) => isUserMemberOfServer(u, srv),
    emitToServerMembers: ctx.emitToServerMembers,
    saveServers,
    sendWebPushToUsername: ctx.sendWebPushToUsername,
    getEffectiveLiveKitConfig: () => ({
      ...ctx.getEffectiveLiveKitConfig(),
      turnUrl: (ctx.getSystemConfig()?.turnUrl || process.env.TURN_URL || '').trim(),
      turnUsername: (ctx.getSystemConfig()?.turnUsername || process.env.TURN_USERNAME || '').trim(),
      turnCredential: (ctx.getSystemConfig()?.turnCredential || process.env.TURN_CREDENTIAL || '').trim(),
    }),
    addAuditLog: ctx.addAuditLog,
    getMaxUploadSizeMb: () => ctx.getSystemConfig().maxUploadSizeMb || 5,
    getSystemConfig: ctx.getSystemConfig,
    getS3UploadsIndex: () => ctx.s3UploadsIndex,
    saveS3UploadsIndex: () => saveS3UploadsIndex(ctx.s3UploadsIndex),
    getExtraReferencedUrls: () => sqliteStore.getAllReferencedAttachmentUrls(),
    getProtectedMediaUrls: () => sqliteStore.getPinnedAttachmentUrls(),
  });

  const { store: socialStore } = registerSocialPlatformRoutes(app, {
    persistentDir,
    sqliteBackend: sqliteStore.asKvBackend(),
    syncFts: (posts) => sqliteStore.syncSocialPostsFts(posts),
    searchFtsPostIds: (query, limit) => sqliteStore.searchSocialPostsFts(query, limit),
    requireAuth: apiAuthMiddlewares.requireAuth,
    requireAdminPermission: apiAuthMiddlewares.requireAdminPermission,
    registeredAccounts,
    activeUsers,
    servers,
    messages,
    contentReports: ctx.contentReports,
    saveAccounts,
    saveContentReports,
    saveChannelMessageUpsert,
    emitToUserSockets: ctx.emitToUserSockets,
    addAuditLog: ctx.addAuditLog,
    sanitizeText: ctx.sanitizeText,
    getSystemConfig: ctx.getSystemConfig,
  });

  return {
    apiAuthMiddlewares,
    giveawayStore,
    voiceTelemetryStore,
    maintenanceService,
    configRevisionStore,
    adsStore,
    paymentHubStore,
    creatorEconomyStore,
    fcmTokenStore,
    bookmarksStore,
    missedCallsStore,
    channelBridgeService,
    scheduledMessagesService,
    socialStore,
  };
}
