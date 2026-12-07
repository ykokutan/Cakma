import type { AdminDashboardData } from './adminTypes';
import type { FloatingSaveDiffItem } from '../ui/WorkspaceShell';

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
