import type {
  AuditLog,
  DedicatedServerInfo,
  IssuedLicense,
  Server,
  StoreSettings,
  SystemStats,
  UserConnectionRecord,
} from '../../types';

export interface RadioBotState {
  isPlaying: boolean;
  mode?: 'radio' | 'youtube';
  stationId?: string;
  youtubeId?: string;
  youtubeTitle?: string;
  volume: number;
}

export type UiThemeId =
  | 'system'
  | 'vision-dark'
  | 'midnight-blue'
  | 'cyber-emerald'
  | 'amber-gold'
  | 'crimson-rose'
  | 'royal-violet'
  | 'nordic-frost'
  | 'oled-black'
  | 'pearl-white'
  | 'sky-daylight'
  | 'warm-sand'
  | 'mint-breeze'
  | 'custom';

export const LIGHT_THEMES: ReadonlySet<string> = new Set([
  'pearl-white',
  'sky-daylight',
  'warm-sand',
  'mint-breeze',
]);

export interface AdminSystemConfigInput {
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
  webhookUrl?: string;
  giphyApiKey?: string;
  sfuEnabled?: boolean;
  sfuThreshold?: number;
  livekitUrl?: string;
  livekitApiKey?: string;
  livekitApiSecret?: string;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
  webhookEvents?: {
    security?: boolean;
    bans?: boolean;
    dedicated?: boolean;
    backups?: boolean;
  };
}

export interface AdminDashboardData {
  stats: SystemStats;
  registeredUsers: import('../../types').User[];
  servers: Server[];
  auditLogs: AuditLog[];
  dedicatedServers?: DedicatedServerInfo[];
  issuedLicenses?: IssuedLicense[];
  storeSettings?: StoreSettings;
  connectionLogs?: UserConnectionRecord[];
  systemConfig?: AdminSystemConfigInput & {
    registrationEnabled: boolean;
    maintenanceMode: boolean;
    maxMessageLength: number;
    defaultSlowmodeSeconds: number;
    maxUploadSizeMb: number;
    requireStrongPasswords: boolean;
    registrationInvites?: {
      code: string;
      createdBy: string;
      createdAt: string;
      maxUses: number;
      uses: number;
      expiresAt?: number | null;
    }[];
    pinnedBanner?: { message: string; sender: string; updatedAt: string } | null;
  };
  livekitStatus?: {
    enabled: boolean;
    configured: boolean;
    reachable: boolean;
    url: string;
    reason: string;
  };
  bannedIps?: {
    ip: string;
    reason: string;
    bannedBy: string;
    bannedAt: string;
    expiresAt?: number | null;
  }[];
  storageStats?: {
    dataDir: string;
    totalBytes: number;
    files: { name: string; bytes: number }[];
  };
  storageEngine?: string;
  pinnedBanner?: { message: string; sender: string; updatedAt: string } | null;
  activeSessions?: {
    socketId: string;
    username: string;
    ip: string;
    userAgent: string;
    connectedAt: string;
  }[];
  scheduledBackups?: {
    filename: string;
    bytes: number;
    createdAt: string;
  }[];
  securityAudit?: {
    score: number;
    checkedAt: string;
    checks: { id: string; label: string; status: 'pass' | 'warn' | 'fail'; detail: string }[];
  };
}
