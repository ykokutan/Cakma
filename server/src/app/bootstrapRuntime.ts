import type http from 'http';
import type { Server as SocketIOServer } from 'socket.io';
import { pruneGifCache } from '../features/healthAndPushRoutes.js';
import type { ServerHealthWatchdog } from '../features/healthWatchdog.js';
import { startSubscriptionLifecyclePoller } from '../features/subscriptionLifecycleService.js';
import {
  closeStorageEngine,
  createScheduledBackup,
  flushPendingWritesSync,
  initStorageEngine,
  listScheduledBackups,
  saveAccounts,
  saveLicenses,
  saveServerLevels,
  sqliteStore,
  type SystemConfig,
} from '../storage.js';
import type {
  AuditLog,
  IssuedLicense,
  MemberLevelData,
  Message,
  RegisteredAccount,
  Server,
  StoreSettings,
  User,
} from '../types.js';
import { shouldMoveUserToAfk } from '../utils/afkVoiceHelper.js';
import type { DistributedRateLimiter } from '../utils/distributedRateLimiter.js';
import { logger } from '../utils/logger.js';
import type { RedisRealtimeBus } from '../utils/redisRealtimeBus.js';
import { resolveServerLevelRecord } from '../utils/serverIdentity.js';
import type { SocketEventRateLimiter } from '../utils/socketGuard.js';
import type { registerAllHttpAndBackgroundFeatures } from './registerHttpFeatures.js';
import type { VoicePullInvite } from './socketVoiceHandlers.js';

export interface RuntimeBootstrapDeps {
  port: number;
  server: http.Server;
  io: SocketIOServer;
  activeUsers: Map<string, User>;
  servers: Server[];
  messages: Record<string, Message[]>;
  registeredAccounts: Map<string, RegisteredAccount>;
  auditLogs: AuditLog[];
  serverLevels: Record<string, Record<string, MemberLevelData>>;
  issuedLicenses: Map<string, IssuedLicense>;
  storeSettings: StoreSettings;
  userVoiceActivity: Map<string, number>;
  apiRateLimits: Map<string, { count: number; resetAt: number }>;
  soundboardCooldowns: Map<string, number>;
  pendingEmailOtps: Map<string, { code: string; expiresAt: number; attempts: number; sentAt: number }>;
  ipDailyRegistrations: Map<string, { date: string; count: number }>;
  pendingVoicePullInvites: Map<string, VoicePullInvite>;
  automationSpamTracker: Map<string, number[]>;
  messageRateLimits: Map<string, number[]>;
  loginRateLimiter: DistributedRateLimiter;
  registerRateLimiter: DistributedRateLimiter;
  socketEventLimiter: SocketEventRateLimiter;
  webhookDlqStore: import('../features/webhookDlqService.js').WebhookDlqStore;
  healthWatchdog: ServerHealthWatchdog;
  featureStores: ReturnType<typeof registerAllHttpAndBackgroundFeatures>;
  getSystemConfig: () => SystemConfig;
  getRedisBus: () => RedisRealtimeBus | null;
  emitToServerMembers: (srv: Server, event: string, payload: unknown) => void;
  emitToVoiceChannelAudience: (
    channelId: string | null | undefined,
    fallbackUser: User | undefined,
    event: string,
    payload: unknown
  ) => void;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  sendWebPushToUsername: (
    username: string,
    payload: { title: string; body: string; url?: string; channelId?: string; dmUsername?: string }
  ) => Promise<void>;
  sendAdminWebhook: (
    eventType: 'security' | 'bans' | 'dedicated' | 'backups' | 'test',
    title: string,
    details: string
  ) => Promise<boolean>;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
}

export function startServerRuntimeLoopsAndListen(deps: RuntimeBootstrapDeps): void {
  const {
    port,
    server,
    io,
    activeUsers,
    servers,
    messages,
    registeredAccounts,
    auditLogs,
    serverLevels,
    featureStores,
  } = deps;

  setInterval(() => {
    for (const user of activeUsers.values()) {
      if (user.currentVoiceChannelId) {
        const targetSrv = servers.find((s) => s.channels.some((c) => c.id === user.currentVoiceChannelId));
        if (targetSrv) {
          if (!serverLevels[targetSrv.id]) serverLevels[targetSrv.id] = {};
          const userLevels = serverLevels[targetSrv.id];
          const { key: persistentKey, record } = resolveServerLevelRecord(userLevels, user);
          record.xp += 10;
          record.voiceMinutes += 1;
          const newLevel = Math.max(1, Math.floor(0.2 * Math.sqrt(record.xp)));
          if (newLevel > record.level) {
            record.level = newLevel;
            deps.emitToServerMembers(targetSrv, 'member_level_up', {
              serverId: targetSrv.id,
              userId: persistentKey,
              username: user.username,
              level: newLevel,
              xp: record.xp,
            });
          }
        }
      }
    }
    saveServerLevels(serverLevels);
  }, 60_000).unref();

  setInterval(() => {
    const cfg = deps.getSystemConfig();
    if (!cfg.autoBackupEnabled) return;
    try {
      const intervalMs = Math.max(1, cfg.autoBackupIntervalHours || 24) * 3600 * 1000;
      const existing = listScheduledBackups();
      const lastTs = existing.length > 0 ? new Date(existing[0].createdAt).getTime() : 0;
      if (Date.now() - lastTs >= intervalMs) {
        const info = createScheduledBackup(cfg.maxBackupsToKeep || 7);
        deps.addAuditLog('OTOMATIK_YEDEK', `Zamanlanmış otomatik yedek oluşturuldu: ${info.filename}`, 'info');
        void deps.sendAdminWebhook(
          'backups',
          'Otomatik Yedek Oluşturuldu',
          `${info.filename} (${(info.bytes / 1024).toFixed(1)} KB)`
        );
        if (cfg.backupS3Enabled && cfg.backupS3AutoPush) {
          void featureStores.maintenanceService.pushBackupToS3(info.filename, cfg);
        }
      }
    } catch {}
  }, 15 * 60_000).unref();

  setInterval(() => {
    const now = Date.now();
    const todayKey = new Date().toISOString().slice(0, 10);
    for (const [ip, entry] of deps.apiRateLimits.entries()) {
      if (now >= entry.resetAt) deps.apiRateLimits.delete(ip);
    }
    deps.loginRateLimiter.pruneExpired(now);
    deps.registerRateLimiter.pruneExpired(now);
    for (const [k, ts] of deps.soundboardCooldowns.entries()) {
      if (now - ts > 5 * 60_000) deps.soundboardCooldowns.delete(k);
    }
    for (const [uId, stamps] of deps.messageRateLimits.entries()) {
      const fresh = stamps.filter((t) => now - t < 60_000);
      if (fresh.length === 0) deps.messageRateLimits.delete(uId);
      else deps.messageRateLimits.set(uId, fresh);
    }
    for (const [emailKey, otp] of deps.pendingEmailOtps.entries()) {
      if (now > otp.expiresAt) deps.pendingEmailOtps.delete(emailKey);
    }
    for (const [ip, rec] of deps.ipDailyRegistrations.entries()) {
      if (rec.date !== todayKey) deps.ipDailyRegistrations.delete(ip);
    }
    for (const [reqId, inv] of deps.pendingVoicePullInvites.entries()) {
      if (now > inv.expiresAt) deps.pendingVoicePullInvites.delete(reqId);
    }
    for (const [k, stamps] of deps.automationSpamTracker.entries()) {
      const fresh = stamps.filter((t) => now - t <= 120_000);
      if (fresh.length === 0) deps.automationSpamTracker.delete(k);
      else deps.automationSpamTracker.set(k, fresh);
    }
    deps.socketEventLimiter.prune();
    pruneGifCache();
  }, 10 * 60_000).unref();

  setInterval(() => {
    const now = Date.now();
    for (const [sid, user] of activeUsers.entries()) {
      if (!user.currentVoiceChannelId) continue;
      const srv = servers.find((s) => s.channels.some((c) => c.id === user.currentVoiceChannelId));
      if (!srv || !srv.afkChannelId || !srv.afkTimeoutMinutes || srv.afkTimeoutMinutes <= 0) continue;

      const afkChannel = srv.channels.find((c) => c.id === srv.afkChannelId && c.type === 'voice');
      if (!afkChannel) continue;

      const lastActive = deps.userVoiceActivity.get(sid) || now;
      if (
        shouldMoveUserToAfk({
          currentVoiceChannelId: user.currentVoiceChannelId,
          isSpeaking: user.isSpeaking,
          lastActivityMs: lastActive,
          nowMs: now,
          afkChannelId: afkChannel.id,
          afkTimeoutMinutes: srv.afkTimeoutMinutes,
        })
      ) {
        const sock = io.sockets.sockets.get(sid);
        const oldChannelId = user.currentVoiceChannelId;
        if (sock) {
          sock.leave(oldChannelId);
          sock.join(afkChannel.id);
          sock.emit('afk_moved', { channelId: afkChannel.id, channelName: afkChannel.name });
        }
        user.currentVoiceChannelId = afkChannel.id;
        user.isSpeaking = false;
        user.isMuted = true;
        deps.userVoiceActivity.set(sid, now);

        io.to(oldChannelId).emit('user_left_voice', { userId: sid, channelId: oldChannelId });
        io.to(afkChannel.id).emit('user_joined_voice', { user, channelId: afkChannel.id });
        deps.emitToVoiceChannelAudience(afkChannel.id, user, 'voice_state_update', {
          userId: sid,
          channelId: afkChannel.id,
          isMuted: user.isMuted,
          isDeafened: user.isDeafened,
        });
        deps.addAuditLog(
          'AFK_TASIMA',
          `${user.username} hareketsiz kaldığı için AFK odasına (${afkChannel.name}) taşındı.`,
          'voice'
        );
      }
    }
  }, 30_000).unref();

  server.listen(port, '0.0.0.0', () => {
    logger.info(`[Backend Server] Discord/TeamSpeak Clone running on http://127.0.0.1:${port}`);
    const redisBus = deps.getRedisBus();
    if (redisBus) {
      void redisBus.start();
    }
    void initStorageEngine(messages, { accounts: registeredAccounts, auditLogs }).then(() => {
      const kvBackend = sqliteStore.asKvBackend();
      if (kvBackend.isActive()) {
        featureStores.paymentHubStore.attachKvBackend(kvBackend);
        featureStores.adsStore.attachKvBackend(kvBackend);
        featureStores.fcmTokenStore.attachKvBackend(kvBackend);
        featureStores.bookmarksStore.attachKvBackend(kvBackend);
        featureStores.missedCallsStore.attachKvBackend(kvBackend);
        featureStores.giveawayStore.attachKvBackend(kvBackend);
        deps.webhookDlqStore.attachKvBackend(kvBackend);
        featureStores.creatorEconomyStore.attachKvBackend(kvBackend);
        deps.loginRateLimiter.attachKvBackend(kvBackend);
        deps.registerRateLimiter.attachKvBackend(kvBackend);
      }
      sqliteStore.syncServersRelational(servers);
      if (process.env.NODE_ENV !== 'test') {
        deps.healthWatchdog.start();
      }
      featureStores.maintenanceService.startSchedulers();
      featureStores.scheduledMessagesService.start();
      if (process.env.NODE_ENV !== 'test') {
        startSubscriptionLifecyclePoller({
          licenses: deps.issuedLicenses,
          accounts: registeredAccounts,
          storeSettings: deps.storeSettings,
          saveLicenses,
          saveAccounts,
          emitToUserSockets: deps.emitToUserSockets,
          sendWebPushToUsername: deps.sendWebPushToUsername,
          addAuditLog: deps.addAuditLog,
        });
      }
    });
  });

  function handleGracefulShutdown(signal: string): void {
    logger.info(`[Shutdown] ${signal} alındı, bekleyen veriler diske yazılıyor...`);
    try {
      deps.healthWatchdog.stop();
      void deps.getRedisBus()?.stop();
      featureStores.scheduledMessagesService.stop();
      featureStores.maintenanceService.stopSchedulers();
      flushPendingWritesSync();
      closeStorageEngine();
    } catch (err) {
      logger.error('Shutdown flush error', { err });
    }
    if (signal !== 'beforeExit') {
      process.exit(0);
    }
  }

  process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
  process.on('beforeExit', () => {
    try {
      flushPendingWritesSync();
    } catch {}
  });
}
