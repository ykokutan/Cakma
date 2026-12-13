import type { Socket } from 'socket.io';
import type { DedicatedServerContext, DedicatedUser } from '../types.js';
import { clearDedicatedUserThumbnails } from './stateAndAuth.js';
import { logger } from '../utils/logger.js';

interface MasterLicenseSummary {
  id?: string;
  licenseKey?: string;
  licensee?: string;
  assignedUsername?: string;
  maxSlots?: number;
  tier?: string;
  status?: string;
  issuedAt?: string;
  expiresAt?: string;
  source?: string;
  activeServerHost?: string;
}

export function registerDedicatedAdminAndMasterHandlers(
  socket: Socket,
  user: DedicatedUser,
  ctx: DedicatedServerContext
): void {
  const {
    io,
    config,
    license,
    port,
    startTime,
    dedicatedServerId,
    masterServerUrl,
    registeredAccounts,
    connectedUsers,
    serverChannels,
  } = ctx;

  socket.on('admin_request_data', async () => {
    let masterDedicatedServers: Array<Record<string, unknown>> = [];
    let masterLicenses: MasterLicenseSummary[] = [];
    let masterStoreSettings: unknown = null;

    try {
      const [resDed, resLic, resStore] = await Promise.all([
        fetch(`${masterServerUrl}/api/dedicated/list`).catch(() => null),
        fetch(`${masterServerUrl}/api/master/licenses`).catch(() => null),
        fetch(`${masterServerUrl}/api/master/store-settings`).catch(() => null),
      ]);

      if (resDed && resDed.ok) {
        const json = (await resDed.json()) as { servers?: Array<Record<string, unknown>> };
        masterDedicatedServers = json.servers || [];
      }
      if (resLic && resLic.ok) {
        const json = (await resLic.json()) as { licenses?: MasterLicenseSummary[] };
        masterLicenses = json.licenses || [];
      }
      if (resStore && resStore.ok) {
        masterStoreSettings = await resStore.json();
      }
    } catch {}

    if (masterDedicatedServers.length === 0) {
      masterDedicatedServers = [
        {
          id: dedicatedServerId,
          serverName: config.serverName,
          host: config.host || `localhost:${port}`,
          port,
          licenseKey: config.licenseKey,
          licensee: license.licensee,
          tier: license.tier,
          maxSlots: license.maxSlots,
          onlineCount: connectedUsers.size,
          channelsCount: serverChannels.length,
          uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
          lastHeartbeat: new Date().toISOString(),
          status: ctx.isLicenseRevoked() ? 'revoked' : 'online',
        },
      ];
    }

    const hasOwnLicense = masterLicenses.some(
      (l) => l.licenseKey === config.licenseKey || l.licensee === license.licensee
    );
    if (!hasOwnLicense) {
      masterLicenses.unshift({
        id: 'lic-dedicated-current',
        licenseKey: config.licenseKey,
        licensee: license.licensee,
        assignedUsername: 'admin',
        maxSlots: license.maxSlots,
        tier: license.tier,
        status: ctx.isLicenseRevoked() ? 'revoked' : 'active',
        issuedAt: license.issuedAt || new Date().toISOString(),
        expiresAt: license.expiresAt,
        source: 'admin',
        activeServerHost: config.host || `localhost:${port}`,
      });
    }

    socket.emit('admin_data_response', {
      stats: {
        uptime: Math.floor((Date.now() - startTime) / 1000),
        memoryMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        totalRegisteredUsers: registeredAccounts.size,
        activeSocketsCount: connectedUsers.size,
        activeVoiceRoomsCount: 0,
        totalMessagesCount: 0,
        totalDedicatedServersCount: Math.max(1, masterDedicatedServers.length),
      },
      registeredUsers: Array.from(registeredAccounts.values()).map((acc) => ({
        id: `usr-${acc.username}`,
        username: acc.username,
        email: acc.email,
        role: acc.role,
        avatar: acc.avatar,
        status: Array.from(connectedUsers.values()).some((u) => u.username === acc.username) ? 'online' : 'offline',
        createdAt: 'Bugün',
      })),
      servers: [ctx.buildDedicatedServerPayload()],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          action: 'DEDICATED_PANEL',
          details: `Dedicated sunucu yönetim paneli senkronize edildi. Lisans: ${license.licensee} (${license.maxSlots} Slot)`,
          timestamp: new Date().toLocaleTimeString('tr-TR'),
          type: 'info',
        },
      ],
      dedicatedServers: masterDedicatedServers,
      issuedLicenses: masterLicenses,
      storeSettings: masterStoreSettings,
    });
  });

  socket.on('admin_revoke_license', async ({ licenseId, reason }: { licenseId?: string; reason?: string }) => {
    try {
      await fetch(`${masterServerUrl}/api/master/license/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseId, reason }),
      });
    } catch {}

    if (licenseId === 'lic-dedicated-current' || licenseId === 'lic-init-1') {
      ctx.shutdownDueToLicenseRevocation(reason || 'Lisans sistem yöneticisi tarafından feshedildi.');
    } else {
      try {
        const checkRes = await fetch(
          `${masterServerUrl}/api/dedicated/verify-license?licenseKey=${encodeURIComponent(config.licenseKey)}`
        );
        const d = (await checkRes.json()) as { revoked?: boolean; status?: string };
        if (checkRes.status === 403 || d.revoked || d.status === 'revoked') {
          ctx.shutdownDueToLicenseRevocation(reason || 'Lisans iptal edildi.');
        }
      } catch {}
    }

    try {
      const res = await fetch(`${masterServerUrl}/api/master/licenses`);
      if (res.ok) {
        const j = (await res.json()) as { licenses?: unknown[] };
        io.emit('admin_licenses_list', j.licenses || []);
      }
    } catch {}
    socket.emit('admin_action_success', 'Lisans başarıyla iptal edildi.');
  });

  socket.on('admin_extend_license', async ({ licenseId, addDays }: { licenseId?: string; addDays?: number }) => {
    try {
      const res = await fetch(`${masterServerUrl}/api/master/license/extend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseId, addDays }),
      });
      if (res.ok) {
        const licRes = await fetch(`${masterServerUrl}/api/master/licenses`);
        if (licRes.ok) {
          const j = (await licRes.json()) as { licenses?: unknown[] };
          io.emit('admin_licenses_list', j.licenses || []);
        }
        socket.emit('admin_action_success', 'Lisans süresi başarıyla uzatıldı.');
      }
    } catch {}
  });

  socket.on('admin_generate_license', async (data: Record<string, unknown>) => {
    try {
      const res = await fetch(`${masterServerUrl}/api/master/license/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = (await res.json()) as { license?: unknown };
      if (json.license) {
        socket.emit('admin_license_generated', json.license);
        const licRes = await fetch(`${masterServerUrl}/api/master/licenses`);
        if (licRes.ok) {
          const j = (await licRes.json()) as { licenses?: unknown[] };
          io.emit('admin_licenses_list', j.licenses || []);
        }
      }
    } catch {}
  });

  socket.on('admin_update_store_settings', async (newSettings: Record<string, unknown>) => {
    try {
      const res = await fetch(`${masterServerUrl}/api/master/store-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings),
      });
      if (res.ok) {
        io.emit('store_settings_updated', newSettings);
        socket.emit('admin_action_success', 'Mağaza ayarları kaydedildi.');
      }
    } catch {}
  });

  socket.on('get_my_licenses', async () => {
    try {
      const res = await fetch(`${masterServerUrl}/api/master/user-licenses?username=${encodeURIComponent(user.username)}`);
      if (res.ok) {
        const j = (await res.json()) as { licenses?: unknown[] };
        socket.emit('my_licenses_response', j.licenses || []);
        return;
      }
    } catch {}

    if (user.role === 'admin' || user.username.toLowerCase() === 'admin') {
      socket.emit('my_licenses_response', [
        {
          id: 'lic-dedicated-current',
          licenseKey: config.licenseKey,
          licensee: license.licensee,
          assignedUsername: user.username,
          maxSlots: license.maxSlots,
          tier: license.tier,
          status: ctx.isLicenseRevoked() ? 'revoked' : 'active',
          issuedAt: license.issuedAt || new Date().toISOString(),
          expiresAt: license.expiresAt,
          source: 'admin',
          activeServerHost: config.host || `localhost:${port}`,
        },
      ]);
    } else {
      socket.emit('my_licenses_response', []);
    }
  });

  socket.on('get_store_settings', async () => {
    try {
      const res = await fetch(`${masterServerUrl}/api/master/store-settings`);
      if (res.ok) {
        const j: unknown = await res.json();
        socket.emit('store_settings_response', j);
      }
    } catch {}
  });

  socket.on('disconnect', () => {
    clearDedicatedUserThumbnails(ctx.dedicatedStreamThumbnails, socket.id);
    if (user.currentVoiceChannelId) {
      socket.to(user.currentVoiceChannelId).emit('user_left_voice', { userId: socket.id, channelId: user.currentVoiceChannelId });
    }
    connectedUsers.delete(socket.id);
    io.emit('user_disconnected', socket.id);
    logger.info(`[Ayrıldı] ${user.username} çıktı (${connectedUsers.size}/${license.maxSlots})`);
  });
}

export function createMasterHeartbeatController(ctx: DedicatedServerContext) {
  let hasReportedHeartbeat = false;

  async function sendMasterHeartbeat(): Promise<void> {
    if (ctx.isShuttingDown() || ctx.isLicenseRevoked()) return;

    const payload = {
      id: ctx.dedicatedServerId,
      serverName: ctx.config.serverName,
      host: ctx.config.host || `127.0.0.1:${ctx.port}`,
      port: ctx.port,
      licenseKey: ctx.config.licenseKey,
      channelsCount: ctx.serverChannels.length,
      onlineCount: ctx.connectedUsers.size,
      uptimeSeconds: Math.floor((Date.now() - ctx.startTime) / 1000),
    };

    const urlsToTry = Array.from(new Set(['http://127.0.0.1:4000', ctx.masterServerUrl, 'http://localhost:4000']));

    for (const masterUrl of urlsToTry) {
      try {
        const res = await fetch(`${masterUrl}/api/dedicated/heartbeat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (res.status === 403) {
          const resData = (await res.json().catch(() => ({}))) as { error?: string };
          ctx.shutdownDueToLicenseRevocation(resData.error || 'Lisans anahtarı iptal edilmiştir veya geçersizdir.');
          return;
        }

        if (res.ok) {
          if (!hasReportedHeartbeat) {
            hasReportedHeartbeat = true;
            logger.info(`[MASTER SENKRON]: Ana sunucuya (${masterUrl}) başarıyla bağlandı ve tescil edildi.`);
          }
          return;
        }
      } catch {}
    }
  }

  async function notifyMasterShutdown(): Promise<void> {
    try {
      await fetch(`${ctx.masterServerUrl}/api/dedicated/shutdown`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ctx.dedicatedServerId, licenseKey: ctx.config.licenseKey }),
      });
    } catch {}
  }

  return { sendMasterHeartbeat, notifyMasterShutdown };
}
