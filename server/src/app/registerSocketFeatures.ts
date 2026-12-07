import type { Socket } from 'socket.io';
import { registerProfileAndSessionSocketHandlers } from '../features/accountSecuritySocketHandlers.js';
import { registerAccountSecuritySocketHandlers } from '../features/accountSecurityHandlers.js';
import type { ConfigRevisionStore } from '../features/adminOperationsService.js';
import { registerAuthSocketHandlers } from '../features/authSocketHandlers.js';
import { dispatchBotEvent, evaluateAutomationRules, registerBotCommandSocketHandlers } from '../features/botsAndAutomationRoutes.js';
import type { ChannelBridgeService } from '../features/channelBridgeService.js';
import { registerChatMessageHandlers } from '../features/chatMessageHandlers.js';
import { registerCollabPadSocketHandlers } from '../features/collabPadHandlers.js';
import { registerDirectCallSocketHandlers } from '../features/directCallSocketHandlers.js';
import { registerDjQueueSocketHandlers } from '../features/djQueueHandlers.js';
import { registerFriendsSocketHandlers } from '../features/friendsSocketHandlers.js';
import { type GiveawayStore, registerGiveawaySocketHandlers } from '../features/giveawayAndTeamHandlers.js';
import { registerGroupDmSocketHandlers } from '../features/groupDmSocketHandlers.js';
import { clearGifCache } from '../features/healthAndPushRoutes.js';
import type { MaintenanceService } from '../features/maintenanceService.js';
import { registerRemoteAssistSocketHandlers } from '../features/remoteAssistSocketHandlers.js';
import { registerServerAdminSocketHandlers } from '../features/serverAdminSocketHandlers.js';
import { registerServerGovernanceSocketHandlers } from '../features/serverGovernanceHandlers.js';
import { registerStageAndMediaSocketHandlers } from '../features/stageAndMediaHandlers.js';
import { registerStoreSocketHandlers } from '../features/storeSocketHandlers.js';
import { registerSystemAdminSocketHandlers } from '../features/systemAdminSocketHandlers.js';
import { registerVoiceRoomSocketHandlers } from '../features/voiceRoomSocketHandlers.js';
import { registerVoiceMediaMetadataHandlers } from '../features/voiceStreamThumbnails.js';
import { registerWatchTogetherAndGamesHandlers } from '../features/watchTogetherAndGamesHandlers.js';
import { registerWikiAndKanbanHandlers } from '../features/wikiAndKanbanHandlers.js';
import { generateLicenseKey } from '../licenseGenerator.js';
import {
  createScheduledBackup,
  deleteChannelMessagesCompletely,
  deleteScheduledBackup,
  exportAllDataBundle,
  findChannelMessageSmart,
  getChannelMessageContextSmart,
  getChannelMessagesPageSmart,
  getStorageEngineInfo,
  getStorageStats,
  importAllDataBundle,
  listScheduledBackups,
  loadBannedIps,
  loadSystemConfig,
  purgeLastNChannelMessages,
  readScheduledBackup,
  saveAccounts,
  saveAuditLogs,
  saveBannedIps,
  saveChannelMessageBulkReplace,
  saveChannelMessageDelete,
  saveChannelMessagesBulkDelete,
  saveChannelMessageUpsert,
  saveConnectionLogs,
  saveFriendRequests,
  saveGroupDms,
  saveLicenses,
  saveServers,
  saveStoreSettings,
  saveSystemConfig,
  saveUserReadCursor,
  searchMessagesSmart,
} from '../storage.js';
import { hashPasswordAsync, verifyPasswordAsync } from '../utils/authCrypto.js';
import { canUserAccessChannel, findServerByChannelId } from '../utils/channelAccess.js';
import { evaluateUserAchievements } from '../utils/cosmeticsAndBadges.js';
import { toPublicUser } from '../utils/publicUser.js';
import { ALLOWED_ORIGINS, DISPOSABLE_EMAIL_DOMAINS, generateAIResponse, getUserBadges } from './appDefaults.js';
import type { FeatureModulesContext } from './featureContext.js';

export function attachSocketFeatureRegistrars(
  socket: Socket,
  ctx: FeatureModulesContext,
  stores: {
    giveawayStore: GiveawayStore;
    maintenanceService: MaintenanceService;
    configRevisionStore: ConfigRevisionStore;
    channelBridgeService: ChannelBridgeService;
  }
): void {
  const { io, activeUsers, registeredAccounts, servers, messages, groupDms } = ctx;

  registerAccountSecuritySocketHandlers(socket, ctx.accountSecurityManager, ctx.accountSecurityDeps);
  registerVoiceMediaMetadataHandlers(socket, {
    io,
    activeUsers,
    servers,
    messages,
    groupDms,
    socketEventLimiter: ctx.socketEventLimiter,
    store: ctx.voiceStreamMetadataStore,
  });
  registerChatMessageHandlers(socket, {
    io,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    groupDms,
    onMessageCreated: () => stores.maintenanceService.incrementMessageCount(),
    serverLevels: ctx.serverLevels,
    socketEventLimiter: ctx.socketEventLimiter,
    getSystemConfig: ctx.getSystemConfig,
    sanitizeText: ctx.sanitizeText,
    isMessageFlooding: ctx.isMessageFlooding,
    hasDangerousAttachment: ctx.hasDangerousAttachment,
    checkServerPermission: ctx.checkServerPermission,
    addMemberXP: ctx.addMemberXP,
    generateAIResponse,
    saveAccounts,
    saveUserReadCursor,
    saveChannelMessageUpsert,
    saveChannelMessageDelete,
    saveChannelMessagesBulkDelete,
    recordServerAudit: ctx.governanceHelpers.recordServerAudit,
    getChannelMessagesPageSmart,
    getChannelMessageContextSmart,
    searchMessagesSmart,
    findMessageById: (chId, msgId) => findChannelMessageSmart(messages, chId, msgId),
    emitToChannelAudience: ctx.emitToChannelAudience,
    emitToRelevantUsers: ctx.emitToRelevantUsers,
    sendWebPushToUsername: ctx.sendWebPushToUsername,
    addAuditLog: ctx.addAuditLog,
    onBeforeMessageBroadcast: ({ sender, server: targetSrv, channelId, content }) => {
      if (!targetSrv) return;
      const evalRes = evaluateAutomationRules(
        {
          type: 'message',
          server: targetSrv,
          username: sender.username,
          userRole: sender.role,
          channelId,
          content,
          accountCreatedAtIso: registeredAccounts.get(sender.username.toLowerCase())?.createdAt,
        },
        ctx.serverAutomations,
        ctx.automationSpamTracker
      );
      ctx.applyAutomationOutcome(evalRes, targetSrv, sender.username);
      if (evalRes.blockMessage) return { blocked: true, reason: evalRes.blockReason };
    },
    onLfgCreated: ({ sender, server: targetSrv, channelId, game, title }) => {
      const evalRes = evaluateAutomationRules(
        {
          type: 'lfg_created',
          server: targetSrv,
          username: sender.username,
          userRole: sender.role,
          channelId,
          content: `${game} ${title}`,
          accountCreatedAtIso: registeredAccounts.get(sender.username.toLowerCase())?.createdAt,
        },
        ctx.serverAutomations,
        ctx.automationSpamTracker
      );
      ctx.applyAutomationOutcome(evalRes, targetSrv, sender.username);
    },
    onAfterMessageBroadcast: ({ sender, server: targetSrv, message }) => {
      if (!targetSrv) return;
      void dispatchBotEvent(
        'message_create',
        targetSrv.id,
        {
          messageId: message.id,
          channelId: message.channelId,
          authorUsername: sender.username,
          content: message.content,
        },
        ctx.serverBots
      );
      void stores.channelBridgeService.forwardMessageToBridges(targetSrv, message);
      const redisBus = ctx.getRedisBus();
      if (redisBus?.isConnected()) {
        void redisBus.publish('cluster:new_message', {
          channelId: message.channelId,
          serverId: targetSrv.id,
          message,
        });
      }
    },
    onReactionAdded: ({ user: reactor, serverId, channelId, messageId, emoji }) => {
      if (!serverId || serverId === 'direct-messages') return;
      void dispatchBotEvent('reaction_add', serverId, { channelId, messageId, emoji, username: reactor.username }, ctx.serverBots);
    },
  });

  registerDirectCallSocketHandlers(socket, {
    io,
    activeUsers,
    messages,
    activeDirectCallPairs: ctx.activeDirectCallPairs,
    activeDirectCallStartTimes: ctx.activeDirectCallStartTimes,
    pendingDirectCalls: ctx.pendingDirectCalls,
    pendingDirectCallTimers: ctx.pendingDirectCallTimers,
    remoteAssistManager: ctx.remoteAssistManager,
    clearPendingDirectCallTimer: ctx.clearPendingDirectCallTimer,
    persistAndEmitDirectCallLog: ctx.persistAndEmitDirectCallLog,
    sendWebPushToUsername: ctx.sendWebPushToUsername,
    saveChannelMessageUpsert,
    sanitizeText: ctx.sanitizeText,
  });

  registerFriendsSocketHandlers(socket, {
    io,
    activeUsers,
    registeredAccounts,
    pendingFriendRequests: ctx.pendingFriendRequests,
    socketEventLimiter: ctx.socketEventLimiter,
    getFriendsData: ctx.getFriendsData,
    saveAccounts,
    saveFriendRequests,
  });

  registerServerAdminSocketHandlers(socket, {
    io,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    socketEventLimiter: ctx.socketEventLimiter,
    sanitizeText: ctx.sanitizeText,
    isSafeImageMedia: ctx.isSafeImageMedia,
    isSafeEmojiOrShortIcon: ctx.isSafeEmojiOrShortIcon,
    checkServerPermission: ctx.checkServerPermission,
    addUserToServer: ctx.addUserToServer,
    saveServers,
    saveAccounts,
    saveChannelMessageBulkReplace,
    purgeLastNChannelMessages,
    deleteChannelMessagesCompletely,
    emitToServerMembers: ctx.emitToServerMembers,
    emitServerUpdatedToMembers: ctx.emitServerUpdatedToMembers,
    emitServersUpdatedForAll: ctx.emitServersUpdatedForAll,
    emitToUserSockets: ctx.emitToUserSockets,
    emitToChannelAudience: ctx.emitToChannelAudience,
    emitUserUpdated: ctx.emitUserUpdated,
    cleanupTemporaryChannels: ctx.cleanupTemporaryChannels,
    getInitialMessagesForServers: ctx.getInitialMessagesForServers,
    addAuditLog: ctx.addAuditLog,
    onModerationEvent: (serverId, entry) => {
      ctx.governanceHelpers.recordModerationCase({
        serverId,
        targetUsername: entry.targetUsername,
        moderatorUsername: entry.moderatorUsername,
        action: entry.action,
        reason: entry.reason,
        durationMinutes: entry.durationMinutes,
      });
      ctx.governanceHelpers.recordServerAudit(
        serverId,
        entry.moderatorUsername,
        `MOD_${entry.action.toUpperCase()}`,
        `${entry.targetUsername}: ${entry.reason}`,
        entry.targetUsername
      );
    },
    antiRaidTracker: ctx.antiRaidTracker,
    onAntiRaidTriggered: (srv, slowmodeApplied) => {
      ctx.governanceHelpers.recordServerAudit(
        srv.id,
        'Sistem',
        'RAID_KALKANI_AKTIF',
        `Ani katılım artışı tespit edildi; kilit modu ve ${slowmodeApplied} kanalda otomatik yavaş mod devreye alındı.`
      );
      ctx.emitServerUpdatedToMembers(srv);
    },
    onServerBoosted: ({ server: targetSrv, user: booster, tier, activeBoostCount }) => {
      const evalRes = evaluateAutomationRules(
        {
          type: 'server_boosted',
          server: targetSrv,
          username: booster.username,
          userRole: booster.role,
          content: `tier:${tier} boosts:${activeBoostCount}`,
          accountCreatedAtIso: registeredAccounts.get(booster.username.toLowerCase())?.createdAt,
        },
        ctx.serverAutomations,
        ctx.automationSpamTracker
      );
      ctx.applyAutomationOutcome(evalRes, targetSrv, booster.username);
    },
  });

  registerGroupDmSocketHandlers(socket, {
    activeUsers,
    registeredAccounts,
    groupDms,
    socketEventLimiter: ctx.socketEventLimiter,
    sanitizeText: ctx.sanitizeText,
    isSafeEmojiOrShortIcon: ctx.isSafeEmojiOrShortIcon,
    saveGroupDms,
    emitToUserSockets: ctx.emitToUserSockets,
    addAuditLog: ctx.addAuditLog,
  });
  registerServerGovernanceSocketHandlers(socket, ctx.governanceDeps, ctx.governanceHelpers);
  registerWikiAndKanbanHandlers(socket, {
    activeUsers,
    servers,
    socketEventLimiter: ctx.socketEventLimiter,
    sanitizeText: ctx.sanitizeText,
    checkServerPermission: ctx.checkServerPermission,
    saveServers,
    emitServerUpdatedToMembers: ctx.emitServerUpdatedToMembers,
  });
  registerStageAndMediaSocketHandlers(socket, {
    activeUsers,
    servers,
    groupDms,
    socketEventLimiter: ctx.socketEventLimiter,
    sanitizeText: ctx.sanitizeText,
    checkServerPermission: ctx.checkServerPermission,
    saveServers,
    saveGroupDms,
    emitToServerMembers: ctx.emitToServerMembers,
    emitToUserSockets: ctx.emitToUserSockets,
  });
  registerBotCommandSocketHandlers(socket, {
    activeUsers,
    servers,
    messages,
    bots: ctx.serverBots,
    socketEventLimiter: ctx.socketEventLimiter,
    sanitizeText: ctx.sanitizeText,
    saveChannelMessageUpsert,
    emitToChannelAudience: ctx.emitToChannelAudience,
    onMessageCreated: () => stores.maintenanceService.incrementMessageCount(),
  });

  const cfg = ctx.getSystemConfig();
  socket.emit('system_maintenance_status', {
    active: Boolean(cfg.maintenanceMode),
    message: cfg.maintenanceMessage || 'Sistem şu anda planlı bakım modundadır.',
  });
  socket.emit('pinned_banner_updated', cfg.pinnedBanner || null);
  socket.emit('store_settings_response', ctx.storeSettings);
  socket.emit('ice_servers', ctx.getEffectiveIceServers());

  registerAuthSocketHandlers(socket, {
    registeredAccounts,
    activeUsers,
    activeSessions: ctx.activeSessions,
    pendingEmailOtps: ctx.pendingEmailOtps,
    ipDailyRegistrations: ctx.ipDailyRegistrations,
    disposableEmailDomains: DISPOSABLE_EMAIL_DOMAINS,
    getSystemConfig: ctx.getSystemConfig,
    saveSystemConfig,
    saveAccounts,
    sanitizeText: ctx.sanitizeText,
    getClientIp: ctx.getClientIp,
    findActiveIpBan: ctx.findActiveIpBan,
    checkLoginRateLimit: ctx.checkLoginRateLimit,
    recordFailedLogin: ctx.recordFailedLogin,
    clearLoginRateLimit: ctx.clearLoginRateLimit,
    checkRegisterRateLimit: ctx.checkRegisterRateLimit,
    recordRegisterAttempt: ctx.recordRegisterAttempt,
    generateRegisterChallenge: ctx.generateRegisterChallenge,
    verifyRegisterChallenge: ctx.verifyRegisterChallenge,
    generateSessionToken: ctx.generateSessionToken,
    generateMediaToken: ctx.generateMediaToken,
    generatePending2faToken: ctx.generatePending2faToken,
    verifyPending2faToken: ctx.verifyPending2faToken,
    verifySessionTokenWithMeta: ctx.verifySessionTokenWithMeta,
    getUserBadges,
    toPublicUser,
    emitInitData: ctx.emitInitData,
    getFriendsData: ctx.getFriendsData,
    syncUserMembershipProfiles: ctx.syncUserMembershipProfiles,
    recordUserConnection: ctx.recordUserConnection,
    recordUserDisconnection: ctx.recordUserDisconnection,
    addAuditLog: ctx.addAuditLog,
    sendAdminWebhook: ctx.sendAdminWebhook,
    sendSmtpEmail: ctx.sendSmtpEmail,
    emitToRelevantUsers: ctx.emitToRelevantUsers,
  });

  registerProfileAndSessionSocketHandlers(socket, {
    io,
    activeUsers,
    registeredAccounts,
    activeSessions: ctx.activeSessions,
    systemConfig: cfg,
    socketEventLimiter: ctx.socketEventLimiter,
    verifyPasswordAsync,
    hashPasswordAsync,
    saveAccounts,
    addAuditLog: ctx.addAuditLog,
    emitUserUpdated: ctx.emitUserUpdated,
    emitToUserSockets: ctx.emitToUserSockets,
    sanitizeText: ctx.sanitizeText,
    isSafeImageMedia: ctx.isSafeImageMedia,
    isSafeEmojiOrShortIcon: ctx.isSafeEmojiOrShortIcon,
  });

  registerVoiceRoomSocketHandlers(socket, {
    io,
    activeUsers,
    activeDirectCallPairs: ctx.activeDirectCallPairs,
    soundboardCooldowns: ctx.soundboardCooldowns,
    userVoiceActivity: ctx.userVoiceActivity,
    voiceThumbnails: ctx.voiceStreamMetadataStore.thumbnails,
    redisBus: ctx.getRedisBus(),
    emitUserUpdated: ctx.emitUserUpdated,
    addAuditLog: ctx.addAuditLog,
  });

  registerRemoteAssistSocketHandlers(socket, {
    io,
    activeUsers,
    activeDirectCallPairs: ctx.activeDirectCallPairs,
    remoteAssistManager: ctx.remoteAssistManager,
  });

  registerWatchTogetherAndGamesHandlers(socket, {
    io,
    activeUsers,
    watchTogetherRooms: ctx.watchTogetherRooms,
    miniGameRooms: ctx.miniGameRooms,
    addAuditLog: ctx.addAuditLog,
    onGameWin: (winnerUsername) => {
      const acc = registeredAccounts.get(winnerUsername.toLowerCase());
      if (!acc) return;
      const updated = evaluateUserAchievements(acc.badges || getUserBadges(acc.role, acc.username), {
        gameWins: 1,
        level: acc.level || 1,
      });
      acc.badges = updated;
      saveAccounts(registeredAccounts);
      for (const activeU of activeUsers.values()) {
        if (activeU.username.toLowerCase() === winnerUsername.toLowerCase()) {
          activeU.badges = updated;
          ctx.emitUserUpdated(activeU);
        }
      }
    },
  });

  registerDjQueueSocketHandlers(socket, { io, activeUsers });
  registerGiveawaySocketHandlers(socket, {
    io,
    activeUsers,
    store: stores.giveawayStore,
    appendChannelMessage: ctx.appendGiveawayChannelMessage,
    updateStoredGiveawayMessage: ctx.updateStoredGiveawayMessage,
    emitToChannelAudience: ctx.emitToChannelAudience,
    findServerByChannelId: (chId) => findServerByChannelId(servers, chId),
    canUserAccessChannel: (u, chId) => canUserAccessChannel(u, chId, servers, undefined, messages[chId], groupDms),
  });
  registerCollabPadSocketHandlers(socket, {
    io,
    activeUsers,
    emitToChannelAudience: ctx.emitToChannelAudience,
    canUserAccessChannel: (u, chId) => canUserAccessChannel(u, chId, servers, undefined, messages[chId], groupDms),
  });

  registerSystemAdminSocketHandlers(socket, {
    io,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    auditLogs: ctx.auditLogs,
    connectionLogs: ctx.connectionLogs,
    storeSettings: ctx.storeSettings,
    contentReports: ctx.contentReports,
    issuedLicenses: ctx.issuedLicenses,
    dedicatedServersRegistry: ctx.dedicatedServersRegistry,
    activeSessions: ctx.activeSessions,
    MASTER_API_KEY: ctx.MASTER_API_KEY,
    SESSION_SECRET: ctx.SESSION_SECRET,
    ALLOWED_ORIGINS,
    defaultSystemConfig: ctx.defaultSystemConfig,
    getSystemConfig: ctx.getSystemConfig,
    setSystemConfig: ctx.setSystemConfig,
    saveSystemConfig,
    loadSystemConfig,
    getBannedIps: ctx.getBannedIps,
    setBannedIps: ctx.setBannedIps,
    saveBannedIps,
    loadBannedIps,
    sanitizeText: ctx.sanitizeText,
    checkServerPermission: ctx.checkServerPermission,
    saveAccounts,
    saveServers,
    saveConnectionLogs,
    saveAuditLogs,
    saveLicenses,
    saveStoreSettings,
    saveChannelMessageBulkReplace,
    purgeLastNChannelMessages,
    deleteChannelMessagesCompletely,
    hashPasswordAsync,
    generateLicenseKey,
    sendSmtpEmail: ctx.sendSmtpEmail,
    sendAdminWebhook: ctx.sendAdminWebhook,
    getLiveKitDiagnostics: ctx.getLiveKitDiagnostics,
    resetLiveKitHealthyCache: ctx.resetLiveKitHealthyCache,
    getEffectiveIceServers: ctx.getEffectiveIceServers,
    getSystemStats: ctx.getSystemStats,
    getStorageStats,
    getStorageEngineInfo,
    clearGifCache,
    exportAllDataBundle,
    importAllDataBundle,
    createScheduledBackup,
    listScheduledBackups,
    readScheduledBackup,
    deleteScheduledBackup,
    pushBackupToS3: (filename, s3Cfg) => stores.maintenanceService.pushBackupToS3(filename, s3Cfg),
    emitToAdmins: ctx.emitToAdmins,
    emitUserUpdated: ctx.emitUserUpdated,
    emitServerUpdatedToMembers: ctx.emitServerUpdatedToMembers,
    emitToServerMembers: ctx.emitToServerMembers,
    emitToChannelAudience: ctx.emitToChannelAudience,
    addAuditLog: ctx.addAuditLog,
    getClientIp: ctx.getClientIp,
    onSystemAnnouncement: (payload) => {
      const redisBus = ctx.getRedisBus();
      if (redisBus?.isConnected()) {
        void redisBus.publish('cluster:system_announcement', payload);
      }
    },
    getMetricsSnapshot: () => ({
      current: ctx.buildRuntimeMetrics(),
      liveHistory: stores.maintenanceService.getHistory(60),
    }),
    queryMetricsHistory: (range) =>
      range === 'live' ? stores.maintenanceService.getHistory(60) : stores.maintenanceService.getHistoryByRange(range),
    configRevisionStore: stores.configRevisionStore,
  });

  registerStoreSocketHandlers(socket, {
    io,
    activeUsers,
    registeredAccounts,
    issuedLicenses: ctx.issuedLicenses,
    storeSettings: ctx.storeSettings,
    sanitizeText: ctx.sanitizeText,
    generateLicenseKey,
    saveAccounts,
    saveLicenses,
    addAuditLog: ctx.addAuditLog,
  });
}
