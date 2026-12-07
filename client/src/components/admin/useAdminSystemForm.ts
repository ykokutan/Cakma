import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminDashboardData } from './adminTypes';
import type { FloatingSaveDiffItem } from '../ui/WorkspaceShell';

const SYSTEM_DIFF_LABELS: Record<string, string> = {
  registrationEnabled: 'Yeni Üye Kaydı',
  inviteOnlyRegistration: 'Yalnızca Davetiye ile Kayıt',
  requireUniqueEmail: 'Benzersiz E-posta Zorunluluğu',
  defaultWalletBalance: 'Başlangıç Cüzdan Bakiyesi',
  maxAccountsPerIpPerDay: 'Günlük IP Hesap Limiti',
  requireEmailVerification: 'E-posta Doğrulama Zorunluluğu',
  smtpHost: 'SMTP Sunucusu',
  smtpPort: 'SMTP Port',
  smtpSecure: 'SMTP SSL/TLS',
  smtpUser: 'SMTP Kullanıcısı',
  smtpPass: 'SMTP Parolası',
  smtpFrom: 'Gönderen Adres',
  mailRelayUrl: 'Mail Relay URL',
  mailRelaySecret: 'Mail Relay Gizli Anahtarı',
  maintenanceMode: 'Bakım Modu',
  maintenanceMessage: 'Bakım Mesajı',
  maxMessageLength: 'Maksimum Mesaj Uzunluğu',
  defaultSlowmodeSeconds: 'Varsayılan Yavaş Mod (sn)',
  maxUploadSizeMb: 'Maksimum Dosya Boyutu (MB)',
  requireStrongPasswords: 'Güçlü Parola Politikası',
  requireAdmin2FA: 'Yönetici 2FA Zorunluluğu',
  maxLoginAttempts: 'Maksimum Giriş Denemesi',
  loginLockoutMinutes: 'Hesap Kilit Süresi (dk)',
  globalBlockLinks: 'Global Bağlantı Engeli',
  globalBannedWords: 'Yasaklı Kelimeler',
  autoBackupEnabled: 'Otomatik Yedekleme',
  autoBackupIntervalHours: 'Yedekleme Sıklığı (saat)',
  maxBackupsToKeep: 'Saklanacak Yedek Sayısı',
  backupS3Enabled: 'S3/R2 Yedekleme',
  backupS3Endpoint: 'Yedek S3 Endpoint',
  backupS3Bucket: 'Yedek S3 Bucket',
  backupS3Region: 'Yedek S3 Bölge',
  backupS3AccessKey: 'Yedek S3 Access Key',
  backupS3SecretKey: 'Yedek S3 Secret Key',
  backupS3Prefix: 'Yedek S3 Öneki',
  backupS3AutoPush: 'Yedek Otomatik S3 Gönderimi',
  mediaS3Enabled: 'S3/R2 Medya Depolama',
  mediaS3UseBackupCredentials: 'Medya S3 Ortak Kimlik',
  mediaS3Endpoint: 'Medya S3 Endpoint',
  mediaS3Bucket: 'Medya S3 Bucket',
  mediaS3Region: 'Medya S3 Bölge',
  mediaS3AccessKey: 'Medya S3 Access Key',
  mediaS3SecretKey: 'Medya S3 Secret Key',
  mediaS3Prefix: 'Medya S3 Öneki',
  mediaS3PublicBaseUrl: 'Medya S3 Genel URL',
  mediaS3MinSizeKb: 'Medya S3 Minimum Boyut (KB)',
  steamAuthEnabled: 'Steam Girişi',
  steamWebApiKey: 'Steam Web API Anahtarı',
  githubClientId: 'GitHub Client ID',
  githubClientSecret: 'GitHub Client Secret',
  googleClientId: 'Google Client ID',
  googleClientSecret: 'Google Client Secret',
  oauthPublicBaseUrl: 'OAuth Genel URL',
  webhookUrl: 'Discord/Admin Webhook URL',
  giphyApiKey: 'Giphy API Anahtarı',
  aiSummaryProvider: 'AI Özet Sağlayıcı',
  aiSummaryApiKey: 'AI Özet API Anahtarı',
  aiSummaryModel: 'AI Özet Modeli',
  sfuEnabled: 'LiveKit SFU Etkin',
  sfuThreshold: 'SFU Geçiş Eşiği',
  livekitUrl: 'LiveKit URL',
  livekitApiKey: 'LiveKit API Key',
  livekitApiSecret: 'LiveKit API Secret',
  turnUrl: 'TURN URL',
  turnUsername: 'TURN Kullanıcısı',
  turnCredential: 'TURN Kimlik Anahtarı',
  turnSecret: 'TURN Shared Secret (HMAC)',
  turnCredentialTtlSeconds: 'TURN TTL (sn)',
  requireAdminStepUp: 'Yönetici Step-Up Doğrulaması',
  alertWebhookUrl: 'Proaktif Alarm Webhook URL',
  alertTelegramBotToken: 'Telegram Alarm Bot Token',
  alertTelegramChatId: 'Telegram Alarm Chat ID',
  siemWebhookUrl: 'SIEM Denetim Akış Webhook URL',
  webhookEvents: 'Webhook Olay Filtreleri',
};

const SENSITIVE_FIELD_RE = /(pass|secret|apikey|credential|token)/i;

function formatSystemFieldForDiff(key: string, val: unknown): string {
  if (val === undefined || val === null || val === '') return '(boş)';
  if (SENSITIVE_FIELD_RE.test(key)) return '***';
  if (typeof val === 'boolean') return val ? 'Açık' : 'Kapalı';
  if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '(boş)';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function normalizeBaselineValue(
  key: keyof SystemConfigUpdatePayload,
  baseline: AdminDashboardData['systemConfig'] | undefined
): unknown {
  if (!baseline) return undefined;
  switch (key) {
    case 'inviteOnlyRegistration':
      return Boolean(baseline.inviteOnlyRegistration);
    case 'requireUniqueEmail':
      return baseline.requireUniqueEmail !== false;
    case 'defaultWalletBalance':
      return baseline.defaultWalletBalance ?? 100;
    case 'maxAccountsPerIpPerDay':
      return baseline.maxAccountsPerIpPerDay ?? 3;
    case 'maintenanceMessage':
      return baseline.maintenanceMessage || 'Sistem şu anda planlı bakım modundadır. Lütfen daha sonra tekrar deneyin.';
    case 'requireAdmin2FA':
      return Boolean(baseline.requireAdmin2FA);
    case 'maxLoginAttempts':
      return baseline.maxLoginAttempts ?? 5;
    case 'loginLockoutMinutes':
      return baseline.loginLockoutMinutes ?? 15;
    case 'globalBlockLinks':
      return Boolean(baseline.globalBlockLinks);
    case 'globalBannedWords':
      return (baseline.globalBannedWords || []).filter(Boolean);
    case 'autoBackupEnabled':
      return Boolean(baseline.autoBackupEnabled);
    case 'autoBackupIntervalHours':
      return baseline.autoBackupIntervalHours ?? 24;
    case 'maxBackupsToKeep':
      return baseline.maxBackupsToKeep ?? 7;
    case 'backupS3Enabled':
      return Boolean(baseline.backupS3Enabled);
    case 'backupS3Region':
      return baseline.backupS3Region || 'auto';
    case 'backupS3Prefix':
      return baseline.backupS3Prefix || 'cakma-backups/';
    case 'backupS3AutoPush':
      return Boolean(baseline.backupS3AutoPush);
    case 'mediaS3Enabled':
      return Boolean(baseline.mediaS3Enabled);
    case 'mediaS3UseBackupCredentials':
      return baseline.mediaS3UseBackupCredentials !== false;
    case 'mediaS3Region':
      return baseline.mediaS3Region || 'auto';
    case 'mediaS3Prefix':
      return baseline.mediaS3Prefix || 'uploads/';
    case 'mediaS3MinSizeKb':
      return baseline.mediaS3MinSizeKb ?? 0;
    case 'steamAuthEnabled':
      return baseline.steamAuthEnabled !== false;
    case 'aiSummaryProvider':
      return baseline.aiSummaryProvider || 'builtin';
    case 'sfuEnabled':
      return baseline.sfuEnabled !== false;
    case 'sfuThreshold':
      return baseline.sfuThreshold || 6;
    case 'requireEmailVerification':
      return Boolean(baseline.requireEmailVerification);
    case 'requireAdminStepUp':
      return Boolean(baseline.requireAdminStepUp);
    case 'smtpPort':
      return baseline.smtpPort ?? 587;
    case 'smtpSecure':
      return Boolean(baseline.smtpSecure);
    case 'webhookEvents':
      return {
        security: baseline.webhookEvents?.security ?? true,
        bans: baseline.webhookEvents?.bans ?? true,
        dedicated: baseline.webhookEvents?.dedicated ?? true,
        backups: baseline.webhookEvents?.backups ?? false,
      };
    default: {
      const v = (baseline as unknown as Record<string, unknown>)[key];
      return v === undefined ? '' : v;
    }
  }
}

export function computeSystemConfigDiff(
  baseline: AdminDashboardData['systemConfig'] | undefined,
  currentPayload: SystemConfigUpdatePayload
): { count: number; items: FloatingSaveDiffItem[] } {
  if (!baseline) return { count: 0, items: [] };
  const items: FloatingSaveDiffItem[] = [];
  for (const key of Object.keys(currentPayload) as Array<keyof SystemConfigUpdatePayload>) {
    const nextVal = currentPayload[key];
    const baseVal = normalizeBaselineValue(key, baseline);
    const same =
      Array.isArray(nextVal) || (typeof nextVal === 'object' && nextVal !== null)
        ? JSON.stringify(baseVal ?? []) === JSON.stringify(nextVal)
        : String(baseVal ?? '') === String(nextVal ?? '');
    if (!same) {
      items.push({
        key: String(key),
        label: SYSTEM_DIFF_LABELS[String(key)] || String(key),
        before: formatSystemFieldForDiff(String(key), baseVal),
        after: formatSystemFieldForDiff(String(key), nextVal),
      });
    }
  }
  return { count: items.length, items };
}

export interface SystemConfigUpdatePayload {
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
  backupS3Enabled?: boolean;
  backupS3Endpoint?: string;
  backupS3Bucket?: string;
  backupS3Region?: string;
  backupS3AccessKey?: string;
  backupS3SecretKey?: string;
  backupS3Prefix?: string;
  backupS3AutoPush?: boolean;
  mediaS3Enabled?: boolean;
  mediaS3UseBackupCredentials?: boolean;
  mediaS3Endpoint?: string;
  mediaS3Bucket?: string;
  mediaS3Region?: string;
  mediaS3AccessKey?: string;
  mediaS3SecretKey?: string;
  mediaS3Prefix?: string;
  mediaS3PublicBaseUrl?: string;
  mediaS3MinSizeKb?: number;
  steamAuthEnabled?: boolean;
  steamWebApiKey?: string;
  githubClientId?: string;
  githubClientSecret?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  oauthPublicBaseUrl?: string;
  webhookUrl?: string;
  giphyApiKey?: string;
  aiSummaryProvider?: 'builtin' | 'gemini' | 'openai';
  aiSummaryApiKey?: string;
  aiSummaryModel?: string;
  sfuEnabled?: boolean;
  sfuThreshold?: number;
  livekitUrl?: string;
  livekitApiKey?: string;
  livekitApiSecret?: string;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
  turnSecret?: string;
  turnCredentialTtlSeconds?: number;
  requireAdminStepUp?: boolean;
  alertWebhookUrl?: string;
  alertTelegramBotToken?: string;
  alertTelegramChatId?: string;
  siemWebhookUrl?: string;
  webhookEvents?: {
    security?: boolean;
    bans?: boolean;
    dedicated?: boolean;
    backups?: boolean;
  };
}

export function useAdminSystemForm(systemConfig?: AdminDashboardData['systemConfig']) {
  const [sysRegEnabled, setSysRegEnabled] = useState<boolean>(true);
  const [sysInviteOnly, setSysInviteOnly] = useState<boolean>(false);
  const [sysRequireUniqueEmail, setSysRequireUniqueEmail] = useState<boolean>(true);
  const [sysDefaultWallet, setSysDefaultWallet] = useState<number>(100);
  const [sysMaxAccountsPerIp, setSysMaxAccountsPerIp] = useState<number>(3);
  const [sysMaintenance, setSysMaintenance] = useState<boolean>(false);
  const [sysMaintMsg, setSysMaintMsg] = useState<string>(
    'Sistem şu anda planlı bakım modundadır. Lütfen daha sonra tekrar deneyin.'
  );
  const [sysStrongPass, setSysStrongPass] = useState<boolean>(false);
  const [sysRequireAdmin2FA, setSysRequireAdmin2FA] = useState<boolean>(false);
  const [sysMaxMsgLen, setSysMaxMsgLen] = useState<number>(2000);
  const [sysSlowmode, setSysSlowmode] = useState<number>(0);
  const [sysMaxUploadMb, setSysMaxUploadMb] = useState<number>(5);
  const [sysMaxLoginAttempts, setSysMaxLoginAttempts] = useState<number>(5);
  const [sysLockoutMins, setSysLockoutMins] = useState<number>(15);
  const [sysGlobalBlockLinks, setSysGlobalBlockLinks] = useState<boolean>(false);
  const [sysGlobalBannedWordsText, setSysGlobalBannedWordsText] = useState<string>('');
  const [sysAutoBackupEnabled, setSysAutoBackupEnabled] = useState<boolean>(false);
  const [sysAutoBackupHours, setSysAutoBackupHours] = useState<number>(24);
  const [sysMaxBackups, setSysMaxBackups] = useState<number>(7);
  const [sysBackupS3Enabled, setSysBackupS3Enabled] = useState<boolean>(false);
  const [sysBackupS3Endpoint, setSysBackupS3Endpoint] = useState<string>('');
  const [sysBackupS3Bucket, setSysBackupS3Bucket] = useState<string>('');
  const [sysBackupS3Region, setSysBackupS3Region] = useState<string>('auto');
  const [sysBackupS3AccessKey, setSysBackupS3AccessKey] = useState<string>('');
  const [sysBackupS3SecretKey, setSysBackupS3SecretKey] = useState<string>('');
  const [sysBackupS3Prefix, setSysBackupS3Prefix] = useState<string>('cakma-backups/');
  const [sysBackupS3AutoPush, setSysBackupS3AutoPush] = useState<boolean>(false);
  const [sysMediaS3Enabled, setSysMediaS3Enabled] = useState<boolean>(false);
  const [sysMediaS3UseBackupCredentials, setSysMediaS3UseBackupCredentials] = useState<boolean>(true);
  const [sysMediaS3Endpoint, setSysMediaS3Endpoint] = useState<string>('');
  const [sysMediaS3Bucket, setSysMediaS3Bucket] = useState<string>('');
  const [sysMediaS3Region, setSysMediaS3Region] = useState<string>('auto');
  const [sysMediaS3AccessKey, setSysMediaS3AccessKey] = useState<string>('');
  const [sysMediaS3SecretKey, setSysMediaS3SecretKey] = useState<string>('');
  const [sysMediaS3Prefix, setSysMediaS3Prefix] = useState<string>('uploads/');
  const [sysMediaS3PublicBaseUrl, setSysMediaS3PublicBaseUrl] = useState<string>('');
  const [sysMediaS3MinSizeKb, setSysMediaS3MinSizeKb] = useState<number>(0);
  const [sysSteamAuthEnabled, setSysSteamAuthEnabled] = useState<boolean>(true);
  const [sysSteamWebApiKey, setSysSteamWebApiKey] = useState<string>('');
  const [sysGithubClientId, setSysGithubClientId] = useState<string>('');
  const [sysGithubClientSecret, setSysGithubClientSecret] = useState<string>('');
  const [sysGoogleClientId, setSysGoogleClientId] = useState<string>('');
  const [sysGoogleClientSecret, setSysGoogleClientSecret] = useState<string>('');
  const [sysOauthPublicBaseUrl, setSysOauthPublicBaseUrl] = useState<string>('');
  const [sysWebhookUrl, setSysWebhookUrl] = useState<string>('');
  const [sysGiphyApiKey, setSysGiphyApiKey] = useState<string>('');
  const [sysAiProvider, setSysAiProvider] = useState<'builtin' | 'gemini' | 'openai'>('builtin');
  const [sysAiApiKey, setSysAiApiKey] = useState<string>('');
  const [sysAiModel, setSysAiModel] = useState<string>('');
  const [sysSfuEnabled, setSysSfuEnabled] = useState<boolean>(true);
  const [sysSfuThreshold, setSysSfuThreshold] = useState<number>(6);
  const [sysLivekitUrl, setSysLivekitUrl] = useState<string>('');
  const [sysLivekitApiKey, setSysLivekitApiKey] = useState<string>('');
  const [sysLivekitApiSecret, setSysLivekitApiSecret] = useState<string>('');
  const [sysTurnUrl, setSysTurnUrl] = useState<string>('');
  const [sysTurnUsername, setSysTurnUsername] = useState<string>('');
  const [sysTurnCredential, setSysTurnCredential] = useState<string>('');
  const [sysTurnSecret, setSysTurnSecret] = useState<string>('');
  const [sysTurnTtlSeconds, setSysTurnTtlSeconds] = useState<number>(3600);
  const [sysRequireEmailVerif, setSysRequireEmailVerif] = useState<boolean>(false);
  const [sysSmtpHost, setSysSmtpHost] = useState<string>('');
  const [sysSmtpPort, setSysSmtpPort] = useState<number>(587);
  const [sysSmtpSecure, setSysSmtpSecure] = useState<boolean>(false);
  const [sysSmtpUser, setSysSmtpUser] = useState<string>('');
  const [sysSmtpPass, setSysSmtpPass] = useState<string>('');
  const [sysSmtpFrom, setSysSmtpFrom] = useState<string>('');
  const [sysMailRelayUrl, setSysMailRelayUrl] = useState<string>('');
  const [sysMailRelaySecret, setSysMailRelaySecret] = useState<string>('');
  const [sysRequireAdminStepUp, setSysRequireAdminStepUp] = useState<boolean>(false);
  const [sysAlertWebhookUrl, setSysAlertWebhookUrl] = useState<string>('');
  const [sysAlertTelegramBotToken, setSysAlertTelegramBotToken] = useState<string>('');
  const [sysAlertTelegramChatId, setSysAlertTelegramChatId] = useState<string>('');
  const [sysSiemWebhookUrl, setSysSiemWebhookUrl] = useState<string>('');
  const [sysWebhookEvents, setSysWebhookEvents] = useState<{
    security: boolean;
    bans: boolean;
    dedicated: boolean;
    backups: boolean;
  }>({
    security: true,
    bans: true,
    dedicated: true,
    backups: false,
  });
  const [isSystemDirty, setIsSystemDirtyState] = useState<boolean>(false);
  const isDirtyRef = useRef<boolean>(false);
  const lastSyncedSnapshotRef = useRef<string>('');

  const setIsSystemDirty = useCallback((next: boolean) => {
    isDirtyRef.current = next;
    if (!next) {
      lastSyncedSnapshotRef.current = '';
    }
    setIsSystemDirtyState(next);
  }, []);

  const syncFromServer = useCallback((cfg: NonNullable<AdminDashboardData['systemConfig']>) => {
    setSysRegEnabled(cfg.registrationEnabled);
    setSysInviteOnly(Boolean(cfg.inviteOnlyRegistration));
    setSysRequireUniqueEmail(cfg.requireUniqueEmail !== false);
    setSysDefaultWallet(cfg.defaultWalletBalance ?? 100);
    setSysMaxAccountsPerIp(cfg.maxAccountsPerIpPerDay ?? 3);
    setSysMaintenance(cfg.maintenanceMode);
    setSysMaintMsg(
      cfg.maintenanceMessage || 'Sistem şu anda planlı bakım modundadır. Lütfen daha sonra tekrar deneyin.'
    );
    setSysStrongPass(cfg.requireStrongPasswords);
    setSysRequireAdmin2FA(Boolean(cfg.requireAdmin2FA));
    setSysMaxMsgLen(cfg.maxMessageLength);
    setSysSlowmode(cfg.defaultSlowmodeSeconds);
    setSysMaxUploadMb(cfg.maxUploadSizeMb);
    setSysMaxLoginAttempts(cfg.maxLoginAttempts ?? 5);
    setSysLockoutMins(cfg.loginLockoutMinutes ?? 15);
    setSysGlobalBlockLinks(Boolean(cfg.globalBlockLinks));
    setSysGlobalBannedWordsText((cfg.globalBannedWords || []).join(', '));
    setSysAutoBackupEnabled(Boolean(cfg.autoBackupEnabled));
    setSysAutoBackupHours(cfg.autoBackupIntervalHours ?? 24);
    setSysMaxBackups(cfg.maxBackupsToKeep ?? 7);
    setSysBackupS3Enabled(Boolean(cfg.backupS3Enabled));
    setSysBackupS3Endpoint(cfg.backupS3Endpoint || '');
    setSysBackupS3Bucket(cfg.backupS3Bucket || '');
    setSysBackupS3Region(cfg.backupS3Region || 'auto');
    setSysBackupS3AccessKey(cfg.backupS3AccessKey || '');
    setSysBackupS3SecretKey(cfg.backupS3SecretKey || '');
    setSysBackupS3Prefix(cfg.backupS3Prefix || 'cakma-backups/');
    setSysBackupS3AutoPush(Boolean(cfg.backupS3AutoPush));
    setSysMediaS3Enabled(Boolean(cfg.mediaS3Enabled));
    setSysMediaS3UseBackupCredentials(cfg.mediaS3UseBackupCredentials !== false);
    setSysMediaS3Endpoint(cfg.mediaS3Endpoint || '');
    setSysMediaS3Bucket(cfg.mediaS3Bucket || '');
    setSysMediaS3Region(cfg.mediaS3Region || 'auto');
    setSysMediaS3AccessKey(cfg.mediaS3AccessKey || '');
    setSysMediaS3SecretKey(cfg.mediaS3SecretKey || '');
    setSysMediaS3Prefix(cfg.mediaS3Prefix || 'uploads/');
    setSysMediaS3PublicBaseUrl(cfg.mediaS3PublicBaseUrl || '');
    setSysMediaS3MinSizeKb(cfg.mediaS3MinSizeKb ?? 0);
    setSysSteamAuthEnabled(cfg.steamAuthEnabled !== false);
    setSysSteamWebApiKey(cfg.steamWebApiKey || '');
    setSysGithubClientId(cfg.githubClientId || '');
    setSysGithubClientSecret(cfg.githubClientSecret || '');
    setSysGoogleClientId(cfg.googleClientId || '');
    setSysGoogleClientSecret(cfg.googleClientSecret || '');
    setSysOauthPublicBaseUrl(cfg.oauthPublicBaseUrl || '');
    setSysWebhookUrl(cfg.webhookUrl || '');
    setSysGiphyApiKey(cfg.giphyApiKey || '');
    setSysAiProvider(cfg.aiSummaryProvider || 'builtin');
    setSysAiApiKey(cfg.aiSummaryApiKey || '');
    setSysAiModel(cfg.aiSummaryModel || '');
    setSysSfuEnabled(cfg.sfuEnabled !== false);
    setSysSfuThreshold(cfg.sfuThreshold || 6);
    setSysLivekitUrl(cfg.livekitUrl || '');
    setSysLivekitApiKey(cfg.livekitApiKey || '');
    setSysLivekitApiSecret(cfg.livekitApiSecret || '');
    setSysTurnUrl(cfg.turnUrl || '');
    setSysTurnUsername(cfg.turnUsername || '');
    setSysTurnCredential(cfg.turnCredential || '');
    setSysTurnSecret(cfg.turnSecret || '');
    setSysTurnTtlSeconds(cfg.turnCredentialTtlSeconds ?? 3600);
    setSysRequireEmailVerif(Boolean(cfg.requireEmailVerification));
    setSysSmtpHost(cfg.smtpHost || '');
    setSysSmtpPort(cfg.smtpPort ?? 587);
    setSysSmtpSecure(Boolean(cfg.smtpSecure));
    setSysSmtpUser(cfg.smtpUser || '');
    setSysSmtpPass(cfg.smtpPass || '');
    setSysSmtpFrom(cfg.smtpFrom || '');
    setSysMailRelayUrl(cfg.mailRelayUrl || '');
    setSysMailRelaySecret(cfg.mailRelaySecret || '');
    setSysRequireAdminStepUp(Boolean(cfg.requireAdminStepUp));
    setSysAlertWebhookUrl(cfg.alertWebhookUrl || '');
    setSysAlertTelegramBotToken(cfg.alertTelegramBotToken || '');
    setSysAlertTelegramChatId(cfg.alertTelegramChatId || '');
    setSysSiemWebhookUrl(cfg.siemWebhookUrl || '');
    setSysWebhookEvents({
      security: cfg.webhookEvents?.security ?? true,
      bans: cfg.webhookEvents?.bans ?? true,
      dedicated: cfg.webhookEvents?.dedicated ?? true,
      backups: cfg.webhookEvents?.backups ?? false,
    });
  }, []);

  useEffect(() => {
    if (!systemConfig || isDirtyRef.current) return;
    const serialized = JSON.stringify(systemConfig);
    if (serialized === lastSyncedSnapshotRef.current) return;
    lastSyncedSnapshotRef.current = serialized;
    syncFromServer(systemConfig);
  }, [systemConfig, isSystemDirty, syncFromServer]);

  const discardChanges = useCallback(() => {
    if (systemConfig) {
      lastSyncedSnapshotRef.current = JSON.stringify(systemConfig);
      syncFromServer(systemConfig);
    }
    setIsSystemDirty(false);
  }, [systemConfig, syncFromServer, setIsSystemDirty]);

  const buildPayload = useCallback((): SystemConfigUpdatePayload => {
    const bannedWords = sysGlobalBannedWordsText
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean);
    return {
      registrationEnabled: sysRegEnabled,
      inviteOnlyRegistration: sysInviteOnly,
      requireUniqueEmail: sysRequireUniqueEmail,
      defaultWalletBalance: sysDefaultWallet,
      maxAccountsPerIpPerDay: sysMaxAccountsPerIp,
      maintenanceMode: sysMaintenance,
      maintenanceMessage: sysMaintMsg,
      requireStrongPasswords: sysStrongPass,
      requireAdmin2FA: sysRequireAdmin2FA,
      maxMessageLength: sysMaxMsgLen,
      defaultSlowmodeSeconds: sysSlowmode,
      maxUploadSizeMb: sysMaxUploadMb,
      maxLoginAttempts: sysMaxLoginAttempts,
      loginLockoutMinutes: sysLockoutMins,
      globalBlockLinks: sysGlobalBlockLinks,
      globalBannedWords: bannedWords,
      autoBackupEnabled: sysAutoBackupEnabled,
      autoBackupIntervalHours: sysAutoBackupHours,
      maxBackupsToKeep: sysMaxBackups,
      backupS3Enabled: sysBackupS3Enabled,
      backupS3Endpoint: sysBackupS3Endpoint,
      backupS3Bucket: sysBackupS3Bucket,
      backupS3Region: sysBackupS3Region,
      backupS3AccessKey: sysBackupS3AccessKey,
      backupS3SecretKey: sysBackupS3SecretKey,
      backupS3Prefix: sysBackupS3Prefix,
      backupS3AutoPush: sysBackupS3AutoPush,
      mediaS3Enabled: sysMediaS3Enabled,
      mediaS3UseBackupCredentials: sysMediaS3UseBackupCredentials,
      mediaS3Endpoint: sysMediaS3Endpoint,
      mediaS3Bucket: sysMediaS3Bucket,
      mediaS3Region: sysMediaS3Region,
      mediaS3AccessKey: sysMediaS3AccessKey,
      mediaS3SecretKey: sysMediaS3SecretKey,
      mediaS3Prefix: sysMediaS3Prefix,
      mediaS3PublicBaseUrl: sysMediaS3PublicBaseUrl,
      mediaS3MinSizeKb: sysMediaS3MinSizeKb,
      steamAuthEnabled: sysSteamAuthEnabled,
      steamWebApiKey: sysSteamWebApiKey,
      githubClientId: sysGithubClientId,
      githubClientSecret: sysGithubClientSecret,
      googleClientId: sysGoogleClientId,
      googleClientSecret: sysGoogleClientSecret,
      oauthPublicBaseUrl: sysOauthPublicBaseUrl,
      webhookUrl: sysWebhookUrl,
      giphyApiKey: sysGiphyApiKey,
      aiSummaryProvider: sysAiProvider,
      aiSummaryApiKey: sysAiApiKey,
      aiSummaryModel: sysAiModel,
      sfuEnabled: sysSfuEnabled,
      sfuThreshold: sysSfuThreshold,
      livekitUrl: sysLivekitUrl,
      livekitApiKey: sysLivekitApiKey,
      livekitApiSecret: sysLivekitApiSecret,
      turnUrl: sysTurnUrl,
      turnUsername: sysTurnUsername,
      turnCredential: sysTurnCredential,
      turnSecret: sysTurnSecret,
      turnCredentialTtlSeconds: sysTurnTtlSeconds,
      requireEmailVerification: sysRequireEmailVerif,
      smtpHost: sysSmtpHost,
      smtpPort: sysSmtpPort,
      smtpSecure: sysSmtpSecure,
      smtpUser: sysSmtpUser,
      smtpPass: sysSmtpPass,
      smtpFrom: sysSmtpFrom,
      mailRelayUrl: sysMailRelayUrl,
      mailRelaySecret: sysMailRelaySecret,
      requireAdminStepUp: sysRequireAdminStepUp,
      alertWebhookUrl: sysAlertWebhookUrl,
      alertTelegramBotToken: sysAlertTelegramBotToken,
      alertTelegramChatId: sysAlertTelegramChatId,
      siemWebhookUrl: sysSiemWebhookUrl,
      webhookEvents: sysWebhookEvents,
    };
  }, [
    sysRegEnabled,
    sysInviteOnly,
    sysRequireUniqueEmail,
    sysDefaultWallet,
    sysMaxAccountsPerIp,
    sysMaintenance,
    sysMaintMsg,
    sysStrongPass,
    sysRequireAdmin2FA,
    sysMaxMsgLen,
    sysSlowmode,
    sysMaxUploadMb,
    sysMaxLoginAttempts,
    sysLockoutMins,
    sysGlobalBlockLinks,
    sysGlobalBannedWordsText,
    sysAutoBackupEnabled,
    sysAutoBackupHours,
    sysMaxBackups,
    sysBackupS3Enabled,
    sysBackupS3Endpoint,
    sysBackupS3Bucket,
    sysBackupS3Region,
    sysBackupS3AccessKey,
    sysBackupS3SecretKey,
    sysBackupS3Prefix,
    sysBackupS3AutoPush,
    sysMediaS3Enabled,
    sysMediaS3UseBackupCredentials,
    sysMediaS3Endpoint,
    sysMediaS3Bucket,
    sysMediaS3Region,
    sysMediaS3AccessKey,
    sysMediaS3SecretKey,
    sysMediaS3Prefix,
    sysMediaS3PublicBaseUrl,
    sysMediaS3MinSizeKb,
    sysSteamAuthEnabled,
    sysSteamWebApiKey,
    sysGithubClientId,
    sysGithubClientSecret,
    sysGoogleClientId,
    sysGoogleClientSecret,
    sysOauthPublicBaseUrl,
    sysWebhookUrl,
    sysGiphyApiKey,
    sysAiProvider,
    sysAiApiKey,
    sysAiModel,
    sysSfuEnabled,
    sysSfuThreshold,
    sysLivekitUrl,
    sysLivekitApiKey,
    sysLivekitApiSecret,
    sysTurnUrl,
    sysTurnUsername,
    sysTurnCredential,
    sysTurnSecret,
    sysTurnTtlSeconds,
    sysRequireEmailVerif,
    sysSmtpHost,
    sysSmtpPort,
    sysSmtpSecure,
    sysSmtpUser,
    sysSmtpPass,
    sysSmtpFrom,
    sysMailRelayUrl,
    sysMailRelaySecret,
    sysRequireAdminStepUp,
    sysAlertWebhookUrl,
    sysAlertTelegramBotToken,
    sysAlertTelegramChatId,
    sysSiemWebhookUrl,
    sysWebhookEvents,
  ]);

  const getConfigDiff = useCallback(
    () => computeSystemConfigDiff(systemConfig, buildPayload()),
    [systemConfig, buildPayload]
  );

  return {
    isSystemDirty,
    setIsSystemDirty,
    discardChanges,
    buildPayload,
    getConfigDiff,
    fields: {
      sysRegEnabled,
      setSysRegEnabled,
      sysInviteOnly,
      setSysInviteOnly,
      sysRequireUniqueEmail,
      setSysRequireUniqueEmail,
      sysDefaultWallet,
      setSysDefaultWallet,
      sysMaxAccountsPerIp,
      setSysMaxAccountsPerIp,
      sysMaintenance,
      setSysMaintenance,
      sysMaintMsg,
      setSysMaintMsg,
      sysStrongPass,
      setSysStrongPass,
      sysRequireAdmin2FA,
      setSysRequireAdmin2FA,
      sysMaxMsgLen,
      setSysMaxMsgLen,
      sysSlowmode,
      setSysSlowmode,
      sysMaxUploadMb,
      setSysMaxUploadMb,
      sysMaxLoginAttempts,
      setSysMaxLoginAttempts,
      sysLockoutMins,
      setSysLockoutMins,
      sysGlobalBlockLinks,
      setSysGlobalBlockLinks,
      sysGlobalBannedWordsText,
      setSysGlobalBannedWordsText,
      sysAutoBackupEnabled,
      setSysAutoBackupEnabled,
      sysAutoBackupHours,
      setSysAutoBackupHours,
      sysMaxBackups,
      setSysMaxBackups,
      sysBackupS3Enabled,
      setSysBackupS3Enabled,
      sysBackupS3Endpoint,
      setSysBackupS3Endpoint,
      sysBackupS3Bucket,
      setSysBackupS3Bucket,
      sysBackupS3Region,
      setSysBackupS3Region,
      sysBackupS3AccessKey,
      setSysBackupS3AccessKey,
      sysBackupS3SecretKey,
      setSysBackupS3SecretKey,
      sysBackupS3Prefix,
      setSysBackupS3Prefix,
      sysBackupS3AutoPush,
      setSysBackupS3AutoPush,
      sysMediaS3Enabled,
      setSysMediaS3Enabled,
      sysMediaS3UseBackupCredentials,
      setSysMediaS3UseBackupCredentials,
      sysMediaS3Endpoint,
      setSysMediaS3Endpoint,
      sysMediaS3Bucket,
      setSysMediaS3Bucket,
      sysMediaS3Region,
      setSysMediaS3Region,
      sysMediaS3AccessKey,
      setSysMediaS3AccessKey,
      sysMediaS3SecretKey,
      setSysMediaS3SecretKey,
      sysMediaS3Prefix,
      setSysMediaS3Prefix,
      sysMediaS3PublicBaseUrl,
      setSysMediaS3PublicBaseUrl,
      sysMediaS3MinSizeKb,
      setSysMediaS3MinSizeKb,
      sysSteamAuthEnabled,
      setSysSteamAuthEnabled,
      sysSteamWebApiKey,
      setSysSteamWebApiKey,
      sysGithubClientId,
      setSysGithubClientId,
      sysGithubClientSecret,
      setSysGithubClientSecret,
      sysGoogleClientId,
      setSysGoogleClientId,
      sysGoogleClientSecret,
      setSysGoogleClientSecret,
      sysOauthPublicBaseUrl,
      setSysOauthPublicBaseUrl,
      sysWebhookUrl,
      setSysWebhookUrl,
      sysGiphyApiKey,
      setSysGiphyApiKey,
      sysAiProvider,
      setSysAiProvider,
      sysAiApiKey,
      setSysAiApiKey,
      sysAiModel,
      setSysAiModel,
      sysSfuEnabled,
      setSysSfuEnabled,
      sysSfuThreshold,
      setSysSfuThreshold,
      sysLivekitUrl,
      setSysLivekitUrl,
      sysLivekitApiKey,
      setSysLivekitApiKey,
      sysLivekitApiSecret,
      setSysLivekitApiSecret,
      sysTurnUrl,
      setSysTurnUrl,
      sysTurnUsername,
      setSysTurnUsername,
      sysTurnCredential,
      setSysTurnCredential,
      sysTurnSecret,
      setSysTurnSecret,
      sysTurnTtlSeconds,
      setSysTurnTtlSeconds,
      sysRequireEmailVerif,
      setSysRequireEmailVerif,
      sysSmtpHost,
      setSysSmtpHost,
      sysSmtpPort,
      setSysSmtpPort,
      sysSmtpSecure,
      setSysSmtpSecure,
      sysSmtpUser,
      setSysSmtpUser,
      sysSmtpPass,
      setSysSmtpPass,
      sysSmtpFrom,
      setSysSmtpFrom,
      sysMailRelayUrl,
      setSysMailRelayUrl,
      sysMailRelaySecret,
      setSysMailRelaySecret,
      sysRequireAdminStepUp,
      setSysRequireAdminStepUp,
      sysAlertWebhookUrl,
      setSysAlertWebhookUrl,
      sysAlertTelegramBotToken,
      setSysAlertTelegramBotToken,
      sysAlertTelegramChatId,
      setSysAlertTelegramChatId,
      sysSiemWebhookUrl,
      setSysSiemWebhookUrl,
      sysWebhookEvents,
      setSysWebhookEvents,
    },
  };
}

export type AdminSystemFormController = ReturnType<typeof useAdminSystemForm>;
