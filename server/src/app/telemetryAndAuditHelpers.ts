import os from 'os';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { MaintenanceService } from '../features/maintenanceService.js';
import type { VoiceTelemetryStore } from '../features/voiceTelemetryService.js';
import type { WebhookDlqStore } from '../features/webhookDlqService.js';
import { dispatchWebhookWithRetry } from '../features/webhookDlqService.js';
import type { PushSubscriptionRecord, SystemConfig, BannedIpRecord } from '../storage.js';
import {
  appendAuditLogRecord,
  getPendingWriteCount,
  getStorageEngineInfo,
  saveBannedIps,
  saveConnectionLogs,
  sqliteStore,
} from '../storage.js';
import type {
  AuditLog,
  DedicatedServerInfo,
  Message,
  RegisteredAccount,
  Server,
  SystemStats,
  User,
  UserConnectionRecord,
} from '../types.js';
import type { RedisRealtimeBus } from '../utils/redisRealtimeBus.js';
import { extractClientIp, parseUserAgent } from './securityAndRateLimit.js';

export interface TelemetryAndAuditContext {
  io: SocketIOServer;
  serverStartTime: number;
  activeUsers: Map<string, User>;
  servers: Server[];
  messages: Record<string, Message[]>;
  registeredAccounts: Map<string, RegisteredAccount>;
  dedicatedServersRegistry: Map<string, DedicatedServerInfo>;
  auditLogs: AuditLog[];
  connectionLogs: UserConnectionRecord[];
  webhookDlqStore: WebhookDlqStore;
  getSystemConfig: () => SystemConfig;
  getBannedIps: () => BannedIpRecord[];
  setBannedIps: (next: BannedIpRecord[]) => void;
  getPushSubscriptions: () => PushSubscriptionRecord[];
  getRedisBus: () => RedisRealtimeBus | null;
  getMaintenanceService: () => MaintenanceService | undefined;
  getVoiceTelemetryStore: () => VoiceTelemetryStore | undefined;
  getWatchdogSnapshot: () => ReturnType<import('../features/healthWatchdog.js').ServerHealthWatchdog['getSnapshot']>;
  emitToAdmins: (event: string, payload: unknown) => void;
}

export function createTelemetryAndAuditHelpers(ctx: TelemetryAndAuditContext) {
  let lastCpuUsage = process.cpuUsage();
  let lastCpuSampleAt = Date.now();
  let cachedCpuPercent = 0;
  let cachedEventLoopLagMs = 0;

  const cpuSamplerTimer = setInterval(() => {
    const now = Date.now();
    const elapsedMs = Math.max(250, now - lastCpuSampleAt);
    const delta = process.cpuUsage(lastCpuUsage);
    lastCpuUsage = process.cpuUsage();
    lastCpuSampleAt = now;
    const cpuCount = Math.max(1, os.cpus().length);
    cachedCpuPercent = Number(
      Math.min(100, Math.max(0, ((delta.user + delta.system) / 1000 / (elapsedMs * cpuCount)) * 100)).toFixed(1)
    );

    const t0 = performance.now();
    const lagTimer = setTimeout(() => {
      const dt = performance.now() - t0 - 10;
      cachedEventLoopLagMs = Math.max(0, Math.round(dt * 10) / 10);
    }, 10);
    lagTimer.unref?.();
  }, 2500);
  cpuSamplerTimer.unref?.();

  function getCachedEventLoopLagMs(): number {
    return cachedEventLoopLagMs;
  }

  function findActiveIpBan(ip: string): BannedIpRecord | undefined {
    const now = Date.now();
    const current = ctx.getBannedIps();
    const active = current.filter((b) => !b.expiresAt || b.expiresAt > now);
    if (active.length !== current.length) {
      ctx.setBannedIps(active);
      saveBannedIps(active);
    }
    return ctx.getBannedIps().find((b) => b.ip === ip);
  }

  function addAuditLog(action: string, details: string, type: 'info' | 'warn' | 'voice' | 'auth' = 'info'): void {
    const newLog: AuditLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      action,
      details,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      type,
    };
    ctx.auditLogs.unshift(newLog);
    if (ctx.auditLogs.length > 200) ctx.auditLogs.pop();
    appendAuditLogRecord(newLog, ctx.auditLogs);

    ctx.io.to('admins').emit('admin_new_log', newLog);
    ctx.emitToAdmins('admin_live_log', newLog);

    const siemUrl = (ctx.getSystemConfig()?.siemWebhookUrl || '').trim();
    if (siemUrl && process.env.NODE_ENV !== 'test') {
      void dispatchWebhookWithRetry({
        source: 'siem-audit',
        url: siemUrl,
        payload: { service: 'cakma', ...newLog, isoTimestamp: new Date().toISOString() },
        maxAttempts: 2,
        dlqStore: ctx.webhookDlqStore,
      });
    }
  }

  function recordUserConnection(
    socket: Socket,
    username: string,
    role: 'admin' | 'user',
    serverName = 'Ana Topluluk',
    channelName = '#genel-sohbet'
  ): UserConnectionRecord {
    const ip = extractClientIp(socket);
    const ua = parseUserAgent(socket.handshake.headers['user-agent']);
    const now = new Date();
    const timeStr =
      now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
      ' · ' +
      now.toLocaleDateString('tr-TR');

    for (const log of ctx.connectionLogs) {
      if (log.socketId === socket.id && log.status === 'online') {
        log.status = 'disconnected';
        log.disconnectedAt = timeStr;
      }
    }

    const newRecord: UserConnectionRecord = {
      id: `conn-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      socketId: socket.id,
      username,
      role,
      ip,
      userAgent: ua,
      connectedServer: serverName,
      connectedChannel: channelName,
      connectedAt: timeStr,
      status: 'online',
      lastActiveAt: now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
    };

    ctx.connectionLogs.unshift(newRecord);
    if (ctx.connectionLogs.length > 300) ctx.connectionLogs.pop();
    saveConnectionLogs(ctx.connectionLogs);
    return newRecord;
  }

  function updateUserConnectionLocation(socketId: string, serverName?: string, channelName?: string): void {
    const record = ctx.connectionLogs.find((l) => l.socketId === socketId && l.status === 'online');
    if (record) {
      if (serverName) record.connectedServer = serverName;
      if (channelName) record.connectedChannel = channelName;
      record.lastActiveAt = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      saveConnectionLogs(ctx.connectionLogs);
    }
  }

  function recordUserDisconnection(socketId: string): void {
    const record = ctx.connectionLogs.find((l) => l.socketId === socketId && l.status === 'online');
    if (record) {
      record.status = 'disconnected';
      const now = new Date();
      record.disconnectedAt =
        now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
        ' · ' +
        now.toLocaleDateString('tr-TR');
      saveConnectionLogs(ctx.connectionLogs);
    }
  }

  function buildRuntimeMetrics() {
    const mem = process.memoryUsage();
    const totalSysMb = Math.round(os.totalmem() / 1048576);
    const freeSysMb = Math.round(os.freemem() / 1048576);
    const cpuCount = Math.max(1, os.cpus().length);

    const activeVoiceRooms = new Set<string>();
    let voiceParticipantsCount = 0;
    ctx.activeUsers.forEach((u) => {
      if (u.currentVoiceChannelId) {
        activeVoiceRooms.add(u.currentVoiceChannelId);
        voiceParticipantsCount++;
      }
    });
    const maint = ctx.getMaintenanceService();
    const latestHist = maint ? maint.getHistory(1)[0] : undefined;
    const vStore = ctx.getVoiceTelemetryStore();
    const mosSummary = vStore ? vStore.getSummary() : null;
    const cfg = ctx.getSystemConfig();
    return {
      uptimeSeconds: Math.floor((Date.now() - ctx.serverStartTime) / 1000),
      onlineUsers: ctx.activeUsers.size,
      serverCount: ctx.servers.length,
      activeVoiceRooms: activeVoiceRooms.size,
      voiceParticipantsCount,
      cpuPercent: cachedCpuPercent,
      cpuCores: cpuCount,
      systemTotalMemMb: totalSysMb,
      systemUsedMemMb: Math.max(0, totalSysMb - freeSysMb),
      eventLoopLagMs: cachedEventLoopLagMs,
      messagesPerMin: latestHist?.messagesPerMin ?? 0,
      voiceMosAverage: mosSummary?.avgMos ?? 4.4,
      voiceMosSamplesTotal: mosSummary?.sampleCount ?? 0,
      memoryRssMb: Math.round(mem.rss / 1048576),
      memoryHeapUsedMb: Math.round(mem.heapUsed / 1048576),
      pendingStorageWrites: getPendingWriteCount(),
      storageEngine: getStorageEngineInfo().engine,
      livekitEnabled: cfg.sfuEnabled !== false,
      pushSubscriptionCount: ctx.getPushSubscriptions().length,
      redisClusterActive: Boolean(ctx.getRedisBus()?.isConnected()),
      relationalIndex: sqliteStore.getRelationalStats(),
      watchdog: ctx.getWatchdogSnapshot(),
    };
  }

  function getSystemStats(): SystemStats {
    const m = buildRuntimeMetrics();
    let totalMsgCount = 0;
    for (const channelMsgs of Object.values(ctx.messages)) {
      totalMsgCount += channelMsgs.length;
    }

    return {
      uptime: Math.floor((Date.now() - ctx.serverStartTime) / 1000),
      memoryMB: m.memoryHeapUsedMb,
      memoryRssMB: m.memoryRssMb,
      systemTotalMemMB: m.systemTotalMemMb,
      systemUsedMemMB: m.systemUsedMemMb,
      cpuPercent: m.cpuPercent,
      cpuCores: m.cpuCores,
      onlineUsersCount: m.onlineUsers,
      voiceParticipantsCount: m.voiceParticipantsCount,
      eventLoopLagMs: m.eventLoopLagMs,
      messagesPerMin: m.messagesPerMin,
      pendingStorageWrites: m.pendingStorageWrites,
      totalRegisteredUsers: ctx.registeredAccounts.size,
      activeSocketsCount: ctx.io.engine.clientsCount,
      activeVoiceRoomsCount: m.activeVoiceRooms,
      totalMessagesCount: totalMsgCount,
      totalDedicatedServersCount: ctx.dedicatedServersRegistry.size,
    };
  }

  return {
    getCachedEventLoopLagMs,
    findActiveIpBan,
    addAuditLog,
    recordUserConnection,
    updateUserConnectionLocation,
    recordUserDisconnection,
    buildRuntimeMetrics,
    getSystemStats,
  };
}

export type TelemetryAndAuditHelpers = ReturnType<typeof createTelemetryAndAuditHelpers>;
