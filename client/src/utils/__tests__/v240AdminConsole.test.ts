import { describe, expect, it } from 'vitest';
import {
  filterPaletteCommandsForTier,
  type AdminPaletteCommand,
} from '../../components/admin/AdminCommandPaletteModal';
import { computeSystemConfigDiff } from '../../components/admin/useAdminSystemForm';
import type { AdminSystemConfig } from '../../components/admin/adminTypes';
import {
  hasClientAdminPermission,
  resolveClientAdminTier,
} from '../adminPermissions';

function makeConfig(overrides: Partial<AdminSystemConfig> = {}): AdminSystemConfig {
  return {
    registrationEnabled: true,
    inviteOnlyRegistration: false,
    requireUniqueEmail: true,
    defaultWalletBalance: 100,
    maxAccountsPerIpPerDay: 3,
    requireEmailVerification: false,
    smtpHost: 'smtp.example.com',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: 'noreply@example.com',
    smtpPass: 'top-secret-pass',
    smtpFrom: 'Cakma <noreply@example.com>',
    mailRelayUrl: '',
    mailRelaySecret: '',
    maintenanceMode: false,
    maintenanceMessage: 'Sistem şu anda planlı bakım modundadır. Lütfen daha sonra tekrar deneyin.',
    maxMessageLength: 2000,
    defaultSlowmodeSeconds: 0,
    maxUploadSizeMb: 5,
    requireStrongPasswords: false,
    requireAdmin2FA: false,
    maxLoginAttempts: 5,
    loginLockoutMinutes: 15,
    globalBlockLinks: false,
    globalBannedWords: [],
    autoBackupEnabled: false,
    autoBackupIntervalHours: 24,
    maxBackupsToKeep: 7,
    backupS3Enabled: false,
    backupS3Endpoint: '',
    backupS3Bucket: '',
    backupS3Region: 'auto',
    backupS3AccessKey: '',
    backupS3SecretKey: '',
    backupS3Prefix: 'cakma-backups/',
    backupS3AutoPush: false,
    mediaS3Enabled: false,
    mediaS3UseBackupCredentials: true,
    mediaS3Endpoint: '',
    mediaS3Bucket: '',
    mediaS3Region: 'auto',
    mediaS3AccessKey: '',
    mediaS3SecretKey: '',
    mediaS3Prefix: 'uploads/',
    mediaS3PublicBaseUrl: '',
    mediaS3MinSizeKb: 0,
    steamAuthEnabled: true,
    steamWebApiKey: '',
    githubClientId: '',
    githubClientSecret: '',
    googleClientId: '',
    googleClientSecret: '',
    oauthPublicBaseUrl: '',
    webhookUrl: '',
    giphyApiKey: '',
    aiSummaryProvider: 'builtin',
    aiSummaryApiKey: '',
    aiSummaryModel: '',
    sfuEnabled: true,
    sfuThreshold: 6,
    livekitUrl: '',
    livekitApiKey: '',
    livekitApiSecret: '',
    turnUrl: '',
    turnUsername: '',
    turnCredential: '',
    webhookEvents: { security: true, bans: true, dedicated: true, backups: false },
    ...overrides,
  };
}

describe('v2.4.0 Admin Console Diff & RBAC Helpers', () => {
  it('computes system config diff accurately and masks secrets as ***', () => {
    const base = makeConfig();
    const diff = computeSystemConfigDiff(base, {
      ...base,
      maintenanceMode: true,
      maxUploadSizeMb: 20,
      smtpPass: 'new-smtp-password',
    });

    expect(diff.count).toBe(3);
    const maint = diff.items.find((i) => i.key === 'maintenanceMode');
    expect(maint?.before).toBe('Kapalı');
    expect(maint?.after).toBe('Açık');

    const smtpPassDiff = diff.items.find((i) => i.key === 'smtpPass');
    expect(smtpPassDiff?.before).toBe('***');
    expect(smtpPassDiff?.after).toBe('***');
  });

  it('filters command palette items and permissions by 3-tier admin profile', () => {
    expect(resolveClientAdminTier({ role: 'admin' })).toBe('super_admin');
    expect(hasClientAdminPermission({ role: 'admin', adminTier: 'moderator' }, 'manage_reports')).toBe(true);
    expect(hasClientAdminPermission({ role: 'admin', adminTier: 'moderator' }, 'manage_system_config')).toBe(false);

    const noop = () => {};
    const cmds: AdminPaletteCommand[] = [
      { id: '1', label: 'Genel Bakış', group: 'Modüller', keywords: 'overview', onExecute: noop },
      { id: '2', label: 'Sistem Ayarları', group: 'Modüller', requiredPerm: 'manage_system_config', keywords: 'system', onExecute: noop },
      { id: '3', label: '5651 Şikayet', group: 'Modüller', requiredPerm: 'manage_reports', keywords: 'reports', onExecute: noop },
      { id: '4', label: 'Yedek Al', group: 'Hızlı Operasyonlar', requiredPerm: 'manage_backups', keywords: 'backup', onExecute: noop },
    ];

    const modVisible = filterPaletteCommandsForTier(cmds, 'moderator', '');
    expect(modVisible.map((c) => c.id)).toEqual(['1', '3']);

    const superVisible = filterPaletteCommandsForTier(cmds, 'super_admin', '');
    expect(superVisible.map((c) => c.id)).toEqual(['1', '2', '3', '4']);
  });
});
