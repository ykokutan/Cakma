import type { Server as SocketIOServer, Socket } from 'socket.io';
import type {
  AuditLog,
  Channel,
  ContentReport,
  DedicatedServerInfo,
  IssuedLicense,
  Message,
  RegisteredAccount,
  Server,
  ServerPermission,
  StoreSettings,
  SystemStats,
  User,
  UserConnectionRecord,
} from '../types.js';
import type { BannedIpRecord, ScheduledBackupInfo, SystemConfig } from '../storage.js';
import { type AdminPermission, hasAdminPermission } from '../utils/adminPermissions.js';
import type { ConfigRevisionStore } from './adminOperationsService.js';
import type { MailConfigInput, MailSendResult } from '../utils/mailDelivery.js';
import { registerSystemAdminConfigAndBackups } from './systemAdminConfigAndBackups.js';
import { registerSystemAdminUsersAndLicenses } from './systemAdminUsersAndLicenses.js';

export interface SystemAdminSocketDeps {
  io: SocketIOServer;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  servers: Server[];
  messages: Record<string, Message[]>;
  auditLogs: AuditLog[];
  connectionLogs: UserConnectionRecord[];
  storeSettings: StoreSettings;
  contentReports: ContentReport[];
  issuedLicenses: Map<string, IssuedLicense>;
  dedicatedServersRegistry: Map<string, DedicatedServerInfo>;
  activeSessions: Map<string, { socketId: string; username: string; ip: string; userAgent: string; connectedAt: string }>;
  MASTER_API_KEY: string;
  SESSION_SECRET: string;
  ALLOWED_ORIGINS: string[];
  defaultSystemConfig: SystemConfig;
  getSystemConfig: () => SystemConfig;
  setSystemConfig: (cfg: SystemConfig) => void;
  saveSystemConfig: (cfg: SystemConfig) => void;
  loadSystemConfig: (def: SystemConfig) => SystemConfig;
  getBannedIps: () => BannedIpRecord[];
  setBannedIps: (ips: BannedIpRecord[]) => void;
  saveBannedIps: (ips: BannedIpRecord[]) => void;
  loadBannedIps: () => BannedIpRecord[];
  sanitizeText: (input: string) => string;
  checkServerPermission: (user: User, server: Server, permission: ServerPermission, channel?: Channel) => boolean;
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  saveServers: (servers: Server[]) => void;
  saveConnectionLogs: (logs: UserConnectionRecord[]) => void;
  saveAuditLogs: (logs: AuditLog[]) => void;
  saveLicenses: (licenses: Map<string, IssuedLicense>) => void;
  saveStoreSettings: (settings: StoreSettings) => void;
  saveChannelMessageBulkReplace: (channelId: string, list: Message[]) => void;
  purgeLastNChannelMessages?: (
    channelId: string,
    messagesMap: Record<string, Message[]>,
    count: number
  ) => { deletedCount: number; remaining: Message[] };
  deleteChannelMessagesCompletely?: (channelId: string, messagesMap?: Record<string, Message[]>) => void;
  hashPasswordAsync: (password: string) => Promise<string>;
  generateLicenseKey: (
    licensee: string,
    maxSlots: number,
    expireDaysOrIso: number | string,
    tier?: 'Starter' | 'Pro' | 'Enterprise'
  ) => string;
  sendSmtpEmail: (
    toEmail: string,
    subject: string,
    text: string,
    html?: string,
    overrideConfig?: MailConfigInput
  ) => Promise<MailSendResult>;
  sendAdminWebhook: (category: 'security' | 'bans' | 'dedicated' | 'backups' | 'test', title: string, description: string) => Promise<boolean>;
  getLiveKitDiagnostics: () => Promise<{
    enabled: boolean;
    url: string;
    configured: boolean;
    reachable: boolean;
    reason: string;
  }>;
  resetLiveKitHealthyCache: () => void;
  getEffectiveIceServers: () => unknown;
  getSystemStats: () => SystemStats;
  getStorageStats: () => unknown;
  getStorageEngineInfo: () => { engine: string };
  clearGifCache: () => void;
  exportAllDataBundle: () => unknown;
  importAllDataBundle: (bundle: { files?: Record<string, unknown> }) => string[];
  createScheduledBackup: (maxToKeep?: number) => { filename: string; size?: number };
  listScheduledBackups: () => ScheduledBackupInfo[];
  readScheduledBackup: (filename: string) => unknown;
  deleteScheduledBackup: (filename: string) => boolean;
  pushBackupToS3: (filename: string, cfg: SystemConfig) => Promise<unknown>;
  emitToAdmins: (event: string, payload: unknown) => void;
  emitUserUpdated: (user: User) => void;
  emitServerUpdatedToMembers: (srv: Server) => void;
  emitToServerMembers: (srv: Server, event: string, payload: unknown) => void;
  emitToChannelAudience: (channelId: string, serverId: string | undefined, event: string, payload: unknown, excludeSocketId?: string) => void;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  getClientIp: (socket: Socket) => string;
  onSystemAnnouncement?: (payload: { sender: string; message: string; timestamp: string }) => void;
  getMetricsSnapshot?: () => { current: Record<string, unknown>; liveHistory: unknown[] };
  queryMetricsHistory?: (range: 'live' | '1h' | '6h' | '24h') => unknown[];
  configRevisionStore?: ConfigRevisionStore;
}

export function registerSystemAdminSocketHandlers(socket: Socket, deps: SystemAdminSocketDeps): void {
  const requireSocketAdminPerm = (perm: AdminPermission): User | null => {
    const requester = deps.activeUsers.get(socket.id);
    if (!requester || requester.role !== 'admin') {
      socket.emit('admin_error', 'Yetkisiz erişim! Bu işlem için Sistem Yöneticisi olmalısınız.');
      return null;
    }
    const acc = deps.registeredAccounts.get(requester.username.toLowerCase());
    if (!hasAdminPermission(acc || requester, perm)) {
      socket.emit('admin_action_error', 'Bu işlem için yönetici yetki seviyeniz yetersiz.');
      return null;
    }
    return requester;
  };

  registerSystemAdminConfigAndBackups(socket, deps, requireSocketAdminPerm);
  registerSystemAdminUsersAndLicenses(socket, deps, requireSocketAdminPerm);
}
