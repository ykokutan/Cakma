import crypto from 'node:crypto';
import type { Socket } from 'socket.io';
import type { StoreSettings, User } from '../types.js';
import type { SystemConfig } from '../storage.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import { resolveAdminTier } from '../utils/adminPermissions.js';
import { logger } from '../utils/logger.js';
import { extractBareEmail, maskEmail, type MailConfigInput } from '../utils/mailDelivery.js';
import type { SystemAdminSocketDeps } from './systemAdminSocketHandlers.js';

function getErrMsg(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function registerSystemAdminConfigAndBackups(
  socket: Socket,
  deps: SystemAdminSocketDeps,
  requireSocketAdminPerm: (perm: AdminPermission) => User | null
): void {
  const {
    io,
    activeUsers,
    registeredAccounts,
    servers,
    auditLogs,
    connectionLogs,
    storeSettings,
    contentReports,
    issuedLicenses,
    dedicatedServersRegistry,
    activeSessions,
    MASTER_API_KEY,
    SESSION_SECRET,
    ALLOWED_ORIGINS,
    defaultSystemConfig,
    sanitizeText,
    saveStoreSettings,
    sendSmtpEmail,
    sendAdminWebhook,
    getLiveKitDiagnostics,
    resetLiveKitHealthyCache,
    getEffectiveIceServers,
    getSystemStats,
    getStorageStats,
    getStorageEngineInfo,
    clearGifCache,
    exportAllDataBundle,
    importAllDataBundle,
    createScheduledBackup,
    listScheduledBackups,
    readScheduledBackup,
    deleteScheduledBackup,
    pushBackupToS3,
    emitToAdmins,
    addAuditLog,
    getMetricsSnapshot,
    queryMetricsHistory,
    configRevisionStore,
  } = deps;

  socket.on('admin_request_data', async () => {
    const requester = activeUsers.get(socket.id);
    if (!requester || requester.role !== 'admin') {
      return socket.emit('admin_error', 'Yetkisiz erişim! Bu işlem için Sistem Yöneticisi olmalısınız.');
    }

    const systemConfig = deps.getSystemConfig();
    const bannedIps = deps.getBannedIps();
    const livekitStatus = await getLiveKitDiagnostics();
    const metricsSnap = getMetricsSnapshot?.();

    socket.emit('admin_data_response', {
      stats: getSystemStats(),
      runtimeMetrics: metricsSnap?.current,
      metricsHistory: metricsSnap?.liveHistory || [],
      livekitStatus,
      registeredUsers: Array.from(registeredAccounts.values()).map((acc) => ({
        id: acc.id,
        username: acc.username,
        email: acc.email,
        role: acc.role,
        adminTier: acc.role === 'admin' ? resolveAdminTier(acc) || undefined : undefined,
        avatar: acc.avatar,
        status: Array.from(activeUsers.values()).some((u) => u.username === acc.username) ? 'online' : 'offline',
        createdAt: acc.createdAt,
        walletBalance: acc.walletBalance ?? 0,
        isBanned: Boolean(acc.isBanned),
        bannedReason: acc.bannedReason || '',
        bannedUntil: acc.bannedUntil || null,
        twoFactorEnabled: Boolean(acc.twoFactorEnabled),
      })),
      servers,
      auditLogs,
      dedicatedServers: Array.from(dedicatedServersRegistry.values()),
      issuedLicenses: Array.from(issuedLicenses.values()),
      storeSettings,
      connectionLogs,
      systemConfig: {
        ...systemConfig,
        aiSummaryApiKey: systemConfig.aiSummaryApiKey ? '********' : '',
        hasAiSummaryApiKey: Boolean(systemConfig.aiSummaryApiKey),
        backupS3SecretKey: systemConfig.backupS3SecretKey ? '********' : '',
        hasBackupS3SecretKey: Boolean(systemConfig.backupS3SecretKey),
        mediaS3SecretKey: systemConfig.mediaS3SecretKey ? '********' : '',
        hasMediaS3SecretKey: Boolean(systemConfig.mediaS3SecretKey),
        steamWebApiKey: systemConfig.steamWebApiKey ? '********' : '',
        hasSteamWebApiKey: Boolean(systemConfig.steamWebApiKey),
        githubClientSecret: systemConfig.githubClientSecret ? '********' : '',
        hasGithubClientSecret: Boolean(systemConfig.githubClientSecret),
        googleClientSecret: systemConfig.googleClientSecret ? '********' : '',
        hasGoogleClientSecret: Boolean(systemConfig.googleClientSecret),
      },
      bannedIps: bannedIps.filter((b) => !b.expiresAt || b.expiresAt > Date.now()),
      storageStats: getStorageStats(),
      storageEngine: getStorageEngineInfo().engine,
      pinnedBanner: systemConfig.pinnedBanner || null,
      activeSessions: Array.from(activeSessions.values()),
      scheduledBackups: listScheduledBackups(),
      contentReports,
      securityAudit: (() => {
        const admins = Array.from(registeredAccounts.values()).filter((a) => a.role === 'admin');
        const adminsWithout2fa = admins.filter((a) => !a.twoFactorEnabled).map((a) => a.username);
        const usingDefaultMasterKey =
          !MASTER_API_KEY || MASTER_API_KEY === 'cakma_master_sec_2026' || MASTER_API_KEY.length < 24;
        const usingDefaultSessionSecret =
          !SESSION_SECRET || SESSION_SECRET === 'cakma_default_session_secret' || SESSION_SECRET.length < 24;
        const checks: Array<{ id: string; label: string; status: 'pass' | 'warn' | 'fail'; detail: string }> = [
          {
            id: 'master_key',
            label: 'Master API Anahtarı',
            status: usingDefaultMasterKey ? 'fail' : 'pass',
            detail: usingDefaultMasterKey
              ? 'Varsayılan MASTER_API_KEY kullanılıyor! .env içinde değiştirin.'
              : process.env.MASTER_API_KEY
              ? 'Özel MASTER_API_KEY (.env) tanımlı.'
              : 'Kriptografik MASTER_API_KEY aktif (server-secrets.json).',
          },
          {
            id: 'session_secret',
            label: 'Oturum İmza Anahtarı (SESSION_SECRET)',
            status: usingDefaultSessionSecret ? 'warn' : 'pass',
            detail: usingDefaultSessionSecret
              ? 'Özel SESSION_SECRET ortam değişkeni tanımlı değil.'
              : process.env.SESSION_SECRET
              ? 'Özel SESSION_SECRET (.env) aktif.'
              : 'Kriptografik SESSION_SECRET aktif (server-secrets.json).',
          },
          {
            id: 'admin_2fa',
            label: 'Yönetici 2FA Koruması',
            status: adminsWithout2fa.length === 0 ? 'pass' : systemConfig.requireAdmin2FA ? 'fail' : 'warn',
            detail:
              adminsWithout2fa.length === 0
                ? 'Tüm yöneticilerde 2FA aktif.'
                : `2FA kapalı yöneticiler: ${adminsWithout2fa.join(', ')}`,
          },
          {
            id: 'strong_pass',
            label: 'Güçlü Şifre Politikası',
            status: systemConfig.requireStrongPasswords ? 'pass' : 'warn',
            detail: systemConfig.requireStrongPasswords
              ? 'Yeni kayıtlarda güçlü şifre zorunlu.'
              : 'Güçlü şifre zorunluluğu kapalı.',
          },
          {
            id: 'brute_force',
            label: 'Giriş Deneme Sınırı',
            status: (systemConfig.maxLoginAttempts || 5) <= 7 ? 'pass' : 'warn',
            detail: `Maksimum ${systemConfig.maxLoginAttempts || 5} hatalı deneme, ${systemConfig.loginLockoutMinutes || 15} dk kilit.`,
          },
          {
            id: 'cors_origins',
            label: 'CORS İzin Listesi',
            status: ALLOWED_ORIGINS.includes('*') ? 'fail' : 'pass',
            detail: `${ALLOWED_ORIGINS.length} izinli kaynak yapılandırıldı.`,
          },
        ];
        const passed = checks.filter((c) => c.status === 'pass').length;
        const warned = checks.filter((c) => c.status === 'warn').length;
        const score = Math.round(((passed + warned * 0.5) / checks.length) * 100);
        return { score, checkedAt: new Date().toISOString(), checks };
      })(),
    });
  });

  socket.on(
    'admin_request_metrics',
    (
      payload: { range?: string } | undefined,
      ack?: (res: { ok: boolean; current?: Record<string, unknown>; points?: unknown[]; error?: string }) => void
    ) => {
      if (typeof ack !== 'function') return;
      const requester = activeUsers.get(socket.id);
      if (!requester || requester.role !== 'admin') return ack({ ok: false, error: 'Yetkisiz erişim.' });
      const rawRange = String(payload?.range || 'live').trim().toLowerCase();
      const range: 'live' | '1h' | '6h' | '24h' =
        rawRange === '1h' || rawRange === '6h' || rawRange === '24h' ? rawRange : 'live';
      const snap = getMetricsSnapshot?.();
      const points = queryMetricsHistory ? queryMetricsHistory(range) : snap?.liveHistory || [];
      return ack({ ok: true, current: snap?.current, points });
    }
  );

  socket.on('admin_update_system_config', (nextCfg: Partial<SystemConfig>) => {
    const requester = requireSocketAdminPerm('manage_system_config');
    if (!requester || !nextCfg || typeof nextCfg !== 'object') return;
    const systemConfig = deps.getSystemConfig();
    const prevConfigSnapshot = JSON.parse(JSON.stringify(systemConfig)) as SystemConfig;

    if (typeof nextCfg.registrationEnabled === 'boolean') systemConfig.registrationEnabled = nextCfg.registrationEnabled;
    if (typeof nextCfg.inviteOnlyRegistration === 'boolean') systemConfig.inviteOnlyRegistration = nextCfg.inviteOnlyRegistration;
    if (typeof nextCfg.requireUniqueEmail === 'boolean') systemConfig.requireUniqueEmail = nextCfg.requireUniqueEmail;
    if (typeof nextCfg.defaultWalletBalance === 'number') {
      systemConfig.defaultWalletBalance = Math.min(Math.max(Math.floor(nextCfg.defaultWalletBalance), 0), 10000);
    }
    if (typeof nextCfg.maxAccountsPerIpPerDay === 'number') {
      systemConfig.maxAccountsPerIpPerDay = Math.min(Math.max(Math.floor(nextCfg.maxAccountsPerIpPerDay), 1), 20);
    }
    if (typeof nextCfg.requireEmailVerification === 'boolean') systemConfig.requireEmailVerification = nextCfg.requireEmailVerification;
    if (typeof nextCfg.smtpHost === 'string') systemConfig.smtpHost = nextCfg.smtpHost.trim().slice(0, 120);
    if (typeof nextCfg.smtpPort === 'number') systemConfig.smtpPort = Math.min(Math.max(Math.floor(nextCfg.smtpPort), 1), 65535);
    if (typeof nextCfg.smtpSecure === 'boolean') systemConfig.smtpSecure = nextCfg.smtpSecure;
    if (typeof nextCfg.smtpUser === 'string') systemConfig.smtpUser = nextCfg.smtpUser.trim().slice(0, 120);
    if (typeof nextCfg.smtpPass === 'string') systemConfig.smtpPass = nextCfg.smtpPass.trim().slice(0, 200);
    if (typeof nextCfg.smtpFrom === 'string') systemConfig.smtpFrom = nextCfg.smtpFrom.trim().slice(0, 120);
    if (typeof nextCfg.mailRelayUrl === 'string') systemConfig.mailRelayUrl = nextCfg.mailRelayUrl.trim().slice(0, 300);
    if (typeof nextCfg.mailRelaySecret === 'string') systemConfig.mailRelaySecret = nextCfg.mailRelaySecret.trim().slice(0, 160);
    if (typeof nextCfg.maintenanceMode === 'boolean') systemConfig.maintenanceMode = nextCfg.maintenanceMode;
    if (typeof nextCfg.maintenanceMessage === 'string') {
      systemConfig.maintenanceMessage = sanitizeText(nextCfg.maintenanceMessage.trim()).slice(0, 240);
    }
    if (typeof nextCfg.requireStrongPasswords === 'boolean') systemConfig.requireStrongPasswords = nextCfg.requireStrongPasswords;
    if (typeof nextCfg.requireAdmin2FA === 'boolean') systemConfig.requireAdmin2FA = nextCfg.requireAdmin2FA;
    if (typeof nextCfg.maxMessageLength === 'number') systemConfig.maxMessageLength = Math.min(Math.max(nextCfg.maxMessageLength, 200), 8000);
    if (typeof nextCfg.defaultSlowmodeSeconds === 'number') systemConfig.defaultSlowmodeSeconds = Math.min(Math.max(nextCfg.defaultSlowmodeSeconds, 0), 120);
    if (typeof nextCfg.maxUploadSizeMb === 'number') systemConfig.maxUploadSizeMb = Math.min(Math.max(nextCfg.maxUploadSizeMb, 1), 25);
    if (typeof nextCfg.maxLoginAttempts === 'number') systemConfig.maxLoginAttempts = Math.min(Math.max(nextCfg.maxLoginAttempts, 3), 20);
    if (typeof nextCfg.loginLockoutMinutes === 'number') systemConfig.loginLockoutMinutes = Math.min(Math.max(nextCfg.loginLockoutMinutes, 1), 120);
    if (typeof nextCfg.globalBlockLinks === 'boolean') systemConfig.globalBlockLinks = nextCfg.globalBlockLinks;
    if (Array.isArray(nextCfg.globalBannedWords)) {
      systemConfig.globalBannedWords = nextCfg.globalBannedWords
        .map((w) => sanitizeText(String(w).trim()).toLowerCase())
        .filter(Boolean)
        .slice(0, 100);
    }
    if (typeof nextCfg.autoBackupEnabled === 'boolean') systemConfig.autoBackupEnabled = nextCfg.autoBackupEnabled;
    if (typeof nextCfg.autoBackupIntervalHours === 'number') systemConfig.autoBackupIntervalHours = Math.min(Math.max(nextCfg.autoBackupIntervalHours, 1), 168);
    if (typeof nextCfg.maxBackupsToKeep === 'number') systemConfig.maxBackupsToKeep = Math.min(Math.max(nextCfg.maxBackupsToKeep, 1), 50);
    if (typeof nextCfg.backupS3Enabled === 'boolean') systemConfig.backupS3Enabled = nextCfg.backupS3Enabled;
    if (typeof nextCfg.backupS3AutoPush === 'boolean') systemConfig.backupS3AutoPush = nextCfg.backupS3AutoPush;
    if (typeof nextCfg.backupS3Endpoint === 'string') systemConfig.backupS3Endpoint = nextCfg.backupS3Endpoint.trim().slice(0, 300);
    if (typeof nextCfg.backupS3Bucket === 'string') systemConfig.backupS3Bucket = nextCfg.backupS3Bucket.trim().slice(0, 120);
    if (typeof nextCfg.backupS3Region === 'string') systemConfig.backupS3Region = nextCfg.backupS3Region.trim().slice(0, 64) || 'auto';
    if (typeof nextCfg.backupS3Prefix === 'string') systemConfig.backupS3Prefix = nextCfg.backupS3Prefix.trim().slice(0, 120);
    if (typeof nextCfg.backupS3AccessKey === 'string') systemConfig.backupS3AccessKey = nextCfg.backupS3AccessKey.trim().slice(0, 160);
    if (typeof nextCfg.backupS3SecretKey === 'string' && nextCfg.backupS3SecretKey.trim() !== '********') {
      systemConfig.backupS3SecretKey = nextCfg.backupS3SecretKey.trim().slice(0, 240);
    }
    if (typeof nextCfg.mediaS3Enabled === 'boolean') systemConfig.mediaS3Enabled = nextCfg.mediaS3Enabled;
    if (typeof nextCfg.mediaS3UseBackupCredentials === 'boolean') systemConfig.mediaS3UseBackupCredentials = nextCfg.mediaS3UseBackupCredentials;
    if (typeof nextCfg.mediaS3Endpoint === 'string') systemConfig.mediaS3Endpoint = nextCfg.mediaS3Endpoint.trim().slice(0, 300);
    if (typeof nextCfg.mediaS3Bucket === 'string') systemConfig.mediaS3Bucket = nextCfg.mediaS3Bucket.trim().slice(0, 120);
    if (typeof nextCfg.mediaS3Region === 'string') systemConfig.mediaS3Region = nextCfg.mediaS3Region.trim().slice(0, 64) || 'auto';
    if (typeof nextCfg.mediaS3AccessKey === 'string') systemConfig.mediaS3AccessKey = nextCfg.mediaS3AccessKey.trim().slice(0, 160);
    if (typeof nextCfg.mediaS3SecretKey === 'string' && nextCfg.mediaS3SecretKey.trim() !== '********') {
      systemConfig.mediaS3SecretKey = nextCfg.mediaS3SecretKey.trim().slice(0, 240);
    }
    if (typeof nextCfg.mediaS3Prefix === 'string') systemConfig.mediaS3Prefix = nextCfg.mediaS3Prefix.trim().slice(0, 120);
    if (typeof nextCfg.mediaS3PublicBaseUrl === 'string') systemConfig.mediaS3PublicBaseUrl = nextCfg.mediaS3PublicBaseUrl.trim().slice(0, 300);
    if (typeof nextCfg.mediaS3MinSizeKb === 'number') systemConfig.mediaS3MinSizeKb = Math.min(Math.max(Math.floor(nextCfg.mediaS3MinSizeKb), 0), 25_000);
    if (typeof nextCfg.steamAuthEnabled === 'boolean') systemConfig.steamAuthEnabled = nextCfg.steamAuthEnabled;
    if (typeof nextCfg.steamWebApiKey === 'string' && nextCfg.steamWebApiKey.trim() !== '********') {
      systemConfig.steamWebApiKey = nextCfg.steamWebApiKey.trim().slice(0, 200);
    }
    if (typeof nextCfg.githubClientId === 'string') systemConfig.githubClientId = nextCfg.githubClientId.trim().slice(0, 160);
    if (typeof nextCfg.githubClientSecret === 'string' && nextCfg.githubClientSecret.trim() !== '********') {
      systemConfig.githubClientSecret = nextCfg.githubClientSecret.trim().slice(0, 240);
    }
    if (typeof nextCfg.googleClientId === 'string') systemConfig.googleClientId = nextCfg.googleClientId.trim().slice(0, 200);
    if (typeof nextCfg.googleClientSecret === 'string' && nextCfg.googleClientSecret.trim() !== '********') {
      systemConfig.googleClientSecret = nextCfg.googleClientSecret.trim().slice(0, 240);
    }
    if (typeof nextCfg.oauthPublicBaseUrl === 'string') systemConfig.oauthPublicBaseUrl = nextCfg.oauthPublicBaseUrl.trim().slice(0, 300);
    if (typeof nextCfg.webhookUrl === 'string') systemConfig.webhookUrl = nextCfg.webhookUrl.trim().slice(0, 500);
    if (typeof nextCfg.giphyApiKey === 'string') {
      systemConfig.giphyApiKey = nextCfg.giphyApiKey.trim().slice(0, 120);
      clearGifCache();
    }
    if (nextCfg.aiSummaryProvider === 'builtin' || nextCfg.aiSummaryProvider === 'gemini' || nextCfg.aiSummaryProvider === 'openai') {
      systemConfig.aiSummaryProvider = nextCfg.aiSummaryProvider;
    }
    if (typeof nextCfg.aiSummaryApiKey === 'string' && nextCfg.aiSummaryApiKey.trim() !== '********') {
      systemConfig.aiSummaryApiKey = nextCfg.aiSummaryApiKey.trim().slice(0, 200);
    }
    if (typeof nextCfg.aiSummaryModel === 'string') systemConfig.aiSummaryModel = nextCfg.aiSummaryModel.trim().slice(0, 80);
    if (typeof nextCfg.sfuEnabled === 'boolean') systemConfig.sfuEnabled = nextCfg.sfuEnabled;
    if (typeof nextCfg.sfuThreshold === 'number') systemConfig.sfuThreshold = Math.min(Math.max(Math.floor(nextCfg.sfuThreshold), 2), 30);
    if (typeof nextCfg.livekitUrl === 'string') systemConfig.livekitUrl = nextCfg.livekitUrl.trim().slice(0, 240);
    if (typeof nextCfg.livekitApiKey === 'string') systemConfig.livekitApiKey = nextCfg.livekitApiKey.trim().slice(0, 120);
    if (typeof nextCfg.livekitApiSecret === 'string') systemConfig.livekitApiSecret = nextCfg.livekitApiSecret.trim().slice(0, 200);
    if (typeof nextCfg.turnUrl === 'string') systemConfig.turnUrl = nextCfg.turnUrl.trim().slice(0, 240);
    if (typeof nextCfg.turnUsername === 'string') systemConfig.turnUsername = nextCfg.turnUsername.trim().slice(0, 120);
    if (typeof nextCfg.turnCredential === 'string') systemConfig.turnCredential = nextCfg.turnCredential.trim().slice(0, 200);
    if (typeof nextCfg.turnSecret === 'string') systemConfig.turnSecret = nextCfg.turnSecret.trim().slice(0, 200);
    if (typeof nextCfg.turnCredentialTtlSeconds === 'number') {
      systemConfig.turnCredentialTtlSeconds = Math.min(86_400, Math.max(60, Math.floor(nextCfg.turnCredentialTtlSeconds)));
    }
    if (typeof nextCfg.fcmEnabled === 'boolean') systemConfig.fcmEnabled = nextCfg.fcmEnabled;
    if (typeof nextCfg.fcmProjectId === 'string') systemConfig.fcmProjectId = nextCfg.fcmProjectId.trim().slice(0, 128);
    if (typeof nextCfg.fcmClientEmail === 'string') systemConfig.fcmClientEmail = nextCfg.fcmClientEmail.trim().slice(0, 180);
    if (typeof nextCfg.fcmPrivateKey === 'string') systemConfig.fcmPrivateKey = nextCfg.fcmPrivateKey.trim().slice(0, 4096);
    if (typeof nextCfg.requireAdminStepUp === 'boolean') systemConfig.requireAdminStepUp = nextCfg.requireAdminStepUp;
    if (typeof nextCfg.alertWebhookUrl === 'string') systemConfig.alertWebhookUrl = nextCfg.alertWebhookUrl.trim().slice(0, 300);
    if (typeof nextCfg.alertTelegramBotToken === 'string') {
      systemConfig.alertTelegramBotToken = nextCfg.alertTelegramBotToken.trim().slice(0, 180);
    }
    if (typeof nextCfg.alertTelegramChatId === 'string') systemConfig.alertTelegramChatId = nextCfg.alertTelegramChatId.trim().slice(0, 64);
    if (typeof nextCfg.siemWebhookUrl === 'string') systemConfig.siemWebhookUrl = nextCfg.siemWebhookUrl.trim().slice(0, 300);
    resetLiveKitHealthyCache();
    io.emit('ice_servers', getEffectiveIceServers());
    if (nextCfg.webhookEvents && typeof nextCfg.webhookEvents === 'object') {
      systemConfig.webhookEvents = {
        security: Boolean(nextCfg.webhookEvents.security),
        bans: Boolean(nextCfg.webhookEvents.bans),
        dedicated: Boolean(nextCfg.webhookEvents.dedicated),
        backups: Boolean(nextCfg.webhookEvents.backups),
      };
    }

    deps.saveSystemConfig(systemConfig);
    if (configRevisionStore) {
      configRevisionStore.recordRevision({ author: requester.username, prevConfig: prevConfigSnapshot, nextConfig: systemConfig });
      emitToAdmins('admin_config_revisions_updated', configRevisionStore.listRevisions());
    }
    io.emit('system_maintenance_status', {
      active: Boolean(systemConfig.maintenanceMode),
      message: systemConfig.maintenanceMessage || 'Sistem şu anda planlı bakım modundadır.',
    });
    addAuditLog(
      'SISTEM_AYARLARI_GUNCELLENDI',
      `${requester.username} sistem yapılandırmasını güncelledi.${systemConfig.maintenanceMode ? ' [BAKIM MODU AKTİF]' : ''}`,
      systemConfig.maintenanceMode ? 'warn' : 'info'
    );
    socket.emit('admin_feedback', { type: 'success', message: 'Sistem yapılandırması başarıyla kaydedildi.' });
    socket.emit('admin_action_success', 'Sistem yapılandırması başarıyla kaydedildi.');
    emitToAdmins('audit_log_added', auditLogs[0]);
  });

  socket.on('admin_create_reg_invite', ({ maxUses, expiresHours }: { maxUses?: number; expiresHours?: number }) => {
    const requester = requireSocketAdminPerm('manage_system_config');
    if (!requester) return;
    const systemConfig = deps.getSystemConfig();
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    const list = systemConfig.registrationInvites || [];
    list.unshift({
      code,
      createdBy: requester.username,
      createdAt: new Date().toLocaleString('tr-TR'),
      maxUses: Math.min(Math.max(Number(maxUses) || 1, 1), 100),
      uses: 0,
      expiresAt: expiresHours && Number(expiresHours) > 0 ? Date.now() + Number(expiresHours) * 3600_000 : null,
    });
    systemConfig.registrationInvites = list.slice(0, 50);
    deps.saveSystemConfig(systemConfig);
    addAuditLog('KAYIT_DAVETI_OLUSTURULDU', `${requester.username} kayıt davet kodu oluşturdu: ${code}`, 'auth');
    socket.emit('admin_action_success', `Kayıt davet kodu oluşturuldu: ${code}`);
    socket.emit('admin_reg_invites_updated', systemConfig.registrationInvites);
  });

  socket.on('admin_delete_reg_invite', ({ code }: { code: string }) => {
    const requester = requireSocketAdminPerm('manage_system_config');
    if (!requester) return;
    const systemConfig = deps.getSystemConfig();
    systemConfig.registrationInvites = (systemConfig.registrationInvites || []).filter((i) => i.code !== code);
    deps.saveSystemConfig(systemConfig);
    socket.emit('admin_reg_invites_updated', systemConfig.registrationInvites);
  });

  socket.on('admin_test_smtp', async ({ toEmail, smtpConfig }: { toEmail?: string; smtpConfig?: MailConfigInput }) => {
    const requester = requireSocketAdminPerm('manage_system_config');
    if (!requester) return;
    const systemConfig = deps.getSystemConfig();
    const target = (
      toEmail ||
      smtpConfig?.smtpUser ||
      systemConfig.smtpUser ||
      extractBareEmail(smtpConfig?.smtpFrom || systemConfig.smtpFrom) ||
      ''
    ).trim();
    if (!target || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(target)) {
      const msg = 'Test için geçerli bir alıcı e-posta girin.';
      socket.emit('admin_feedback', { type: 'error', message: msg });
      socket.emit('admin_smtp_test_result', { ok: false, message: msg });
      return;
    }
    const res = await sendSmtpEmail(
      target,
      'Çakma SMTP Test Mesajı',
      'Tebrikler! SMTP ayarlarınız doğru çalışıyor ve e-posta doğrulama kodları gönderilmeye hazır.',
      undefined,
      smtpConfig
    );
    const viaLabel = res.transport === 'relay' ? 'HTTPS Relay' : 'SMTP';
    if (res.ok) {
      const msg = `Test e-postası (${viaLabel}) ${target} adresine gönderildi (Spam klasörünü de kontrol edin).`;
      socket.emit('admin_feedback', { type: 'success', message: msg });
      socket.emit('admin_smtp_test_result', { ok: true, message: msg });
    } else {
      const msg = `${viaLabel} Test Hatası: ${res.error}`;
      logger.warn(`[${viaLabel} Test] ${maskEmail(target)} gönderimi başarısız: ${res.error}`);
      socket.emit('admin_feedback', { type: 'error', message: msg });
      socket.emit('admin_smtp_test_result', { ok: false, message: msg });
    }
  });

  socket.on('admin_export_full_backup', () => {
    const requester = requireSocketAdminPerm('manage_backups');
    if (!requester) return;
    const bundle = exportAllDataBundle();
    addAuditLog('TAM_YEDEK_ALINDI', `${requester.username} tam sistem yedeğini dışa aktardı.`, 'info');
    socket.emit('admin_full_backup_response', bundle);
  });

  socket.on('admin_restore_full_backup', (bundle: unknown) => {
    const requester = requireSocketAdminPerm('manage_backups');
    if (!requester) return;
    try {
      const restoredFiles = importAllDataBundle(bundle as { files?: Record<string, unknown> });
      deps.setSystemConfig(deps.loadSystemConfig(defaultSystemConfig));
      deps.setBannedIps(deps.loadBannedIps());
      addAuditLog('YEDEK_GERI_YUKLENDI', `${requester.username} sistem yedeğini geri yükledi (${restoredFiles.length} dosya).`, 'warn');
      socket.emit(
        'admin_action_success',
        `${restoredFiles.length} veri dosyası geri yüklendi. Tüm verilerin tam etkinleşmesi için sunucuyu yeniden başlatmanız önerilir.`
      );
    } catch (err: unknown) {
      socket.emit('admin_action_error', getErrMsg(err, 'Yedek geri yüklenemedi.'));
    }
  });

  socket.on('admin_trigger_backup_now', () => {
    const requester = requireSocketAdminPerm('manage_backups');
    if (!requester) return;
    try {
      const systemConfig = deps.getSystemConfig();
      const info = createScheduledBackup(systemConfig.maxBackupsToKeep || 7);
      addAuditLog('MANUEL_YEDEK_ALINDI', `${requester.username} sunucu yedeği oluşturdu: ${info.filename}`, 'info');
      void sendAdminWebhook('backups', 'Manuel Sunucu Yedeği Oluşturuldu', `Yetkili: ${requester.username} | Dosya: ${info.filename}`);
      if (systemConfig.backupS3Enabled && systemConfig.backupS3AutoPush) {
        void pushBackupToS3(info.filename, systemConfig);
      }
      socket.emit('admin_action_success', `Sunucu yedeği oluşturuldu: ${info.filename}`);
    } catch (err: unknown) {
      socket.emit('admin_action_error', getErrMsg(err, 'Yedek oluşturulamadı.'));
    }
  });

  socket.on('admin_restore_scheduled_backup', ({ filename }: { filename: string }) => {
    const requester = requireSocketAdminPerm('manage_backups');
    if (!requester) return;
    try {
      const bundle = readScheduledBackup(filename) as { files?: Record<string, unknown> };
      const restoredFiles = importAllDataBundle(bundle);
      deps.setSystemConfig(deps.loadSystemConfig(defaultSystemConfig));
      deps.setBannedIps(deps.loadBannedIps());
      addAuditLog('YEDEK_GERI_YUKLENDI', `${requester.username}, "${filename}" yedeğini geri yükledi (${restoredFiles.length} dosya).`, 'warn');
      socket.emit('admin_action_success', `"${filename}" yedeği geri yüklendi (${restoredFiles.length} dosya).`);
    } catch (err: unknown) {
      socket.emit('admin_action_error', getErrMsg(err, 'Yedek geri yüklenemedi.'));
    }
  });

  socket.on('admin_delete_scheduled_backup', ({ filename }: { filename: string }) => {
    const requester = requireSocketAdminPerm('manage_backups');
    if (!requester) return;
    if (deleteScheduledBackup(filename)) {
      addAuditLog('YEDEK_SILINDI', `${requester.username}, "${filename}" yedeğini sildi.`, 'info');
      socket.emit('admin_action_success', `"${filename}" yedeği silindi.`);
    } else {
      socket.emit('admin_action_error', 'Yedek dosyası bulunamadı.');
    }
  });

  socket.on('admin_test_webhook', async () => {
    const requester = requireSocketAdminPerm('manage_system_config');
    if (!requester) return;
    const ok = await sendAdminWebhook('test', 'Webhook Bağlantı Testi', `Yetkili ${requester.username} tarafından test bildirimi gönderildi.`);
    if (ok) socket.emit('admin_action_success', 'Test webhook bildirimi başarıyla gönderildi.');
    else socket.emit('admin_action_error', 'Webhook gönderilemedi! URL adresini kontrol edin.');
  });

  socket.on('admin_update_store_settings', (newSettings: StoreSettings) => {
    const requester = requireSocketAdminPerm('manage_store');
    if (!requester || !newSettings || typeof newSettings !== 'object') return;

    storeSettings.isOpen = Boolean(newSettings.isOpen);
    storeSettings.closedReason = typeof newSettings.closedReason === 'string' ? newSettings.closedReason.trim() : '';
    storeSettings.currencySymbol = newSettings.currencySymbol || '₺';
    storeSettings.customSlotUnitPrice = Math.max(1, Number(newSettings.customSlotUnitPrice) || 4);
    storeSettings.discountPercentage = Math.min(90, Math.max(0, Number(newSettings.discountPercentage) || 0));
    storeSettings.campaignBanner = typeof newSettings.campaignBanner === 'string' ? newSettings.campaignBanner.trim() : '';
    if (newSettings.durationMultipliers && typeof newSettings.durationMultipliers === 'object') {
      storeSettings.durationMultipliers = {
        days90: Math.min(20, Math.max(1, Number(newSettings.durationMultipliers.days90) || 2.5)),
        days180: Math.min(30, Math.max(1, Number(newSettings.durationMultipliers.days180) || 4.5)),
        days365: Math.min(50, Math.max(1, Number(newSettings.durationMultipliers.days365) || 8)),
        lifetime: Math.min(100, Math.max(1, Number(newSettings.durationMultipliers.lifetime) || 12)),
      };
    }
    if (typeof newSettings.allowCustomSlots === 'boolean') storeSettings.allowCustomSlots = newSettings.allowCustomSlots;
    if (typeof newSettings.minCustomSlots === 'number') {
      storeSettings.minCustomSlots = Math.min(100, Math.max(2, Math.floor(newSettings.minCustomSlots)));
    }
    if (typeof newSettings.maxCustomSlots === 'number') {
      storeSettings.maxCustomSlots = Math.min(500, Math.max(16, Math.floor(newSettings.maxCustomSlots)));
    }
    if (typeof newSettings.allowLifetimePurchase === 'boolean') storeSettings.allowLifetimePurchase = newSettings.allowLifetimePurchase;
    if (typeof newSettings.renewalDiscountPercentage === 'number') {
      storeSettings.renewalDiscountPercentage = Math.min(75, Math.max(0, Number(newSettings.renewalDiscountPercentage) || 0));
    }
    if (newSettings.packages) {
      storeSettings.packages = {
        starter: { ...storeSettings.packages.starter, ...newSettings.packages.starter },
        pro: { ...storeSettings.packages.pro, ...newSettings.packages.pro },
        enterprise: { ...storeSettings.packages.enterprise, ...newSettings.packages.enterprise },
      };
    }
    if (Array.isArray(newSettings.paymentMethods)) {
      storeSettings.paymentMethods = newSettings.paymentMethods.map((m) => ({
        id: m.id,
        name: (m.name || '').trim() || m.id,
        enabled: Boolean(m.enabled),
        icon: m.icon || 'Wallet',
        description: (m.description || '').trim(),
      }));
    }

    saveStoreSettings(storeSettings);
    addAuditLog(
      'MAGAZA_AYARLARI_GUNCEL',
      `Mağaza ayarları güncellendi. Satış: ${storeSettings.isOpen ? 'AÇIK' : 'KAPALI (BAKIM)'} | İndirim: %${storeSettings.discountPercentage}`,
      'info'
    );
    io.emit('store_settings_updated', storeSettings);
    io.emit('store_settings_response', storeSettings);
    socket.emit('admin_action_success', 'Mağaza ayarları ve ödeme yöntemleri başarıyla kaydedildi.');
  });
}
