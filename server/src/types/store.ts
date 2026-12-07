export type LicenseStatus = 'active' | 'revoked' | 'expired' | 'pending_payment';

export interface IssuedLicense {
  id: string;
  licenseKey: string;
  licensee: string;
  assignedUsername: string;
  assignedUserId?: string;
  maxSlots: number;
  tier: 'Starter' | 'Pro' | 'Enterprise';
  status: LicenseStatus;
  issuedAt: string;
  expiresAt: string;
  price?: number;
  source: 'admin' | 'store';
  activeServerHost?: string;
  autoRenew?: boolean;
  expiryReminderSentAt?: string;
  renewedCount?: number;
}

export interface AuditLog {
  id: string;
  action: string;
  details: string;
  timestamp: string;
  type: 'info' | 'warn' | 'voice' | 'auth';
}

export interface UserConnectionRecord {
  id: string;
  socketId: string;
  username: string;
  role: 'admin' | 'user';
  ip: string;
  userAgent: string;
  connectedServer: string;
  connectedChannel: string;
  connectedAt: string;
  disconnectedAt?: string;
  durationText?: string;
  status: 'online' | 'disconnected';
  lastActiveAt?: string;
}

export interface DedicatedServerInfo {
  id: string;
  serverName: string;
  host: string;
  port: number;
  licenseKey: string;
  licensee: string;
  tier: string;
  maxSlots: number;
  onlineCount: number;
  channelsCount: number;
  uptimeSeconds: number;
  lastHeartbeat: string;
  status: 'online' | 'offline' | 'revoked';
}

export interface StorePackageConfig {
  tier: 'Starter' | 'Pro' | 'Enterprise';
  name: string;
  slots: number;
  price: number;
  enabled: boolean;
  description: string;
}

export interface StorePaymentMethod {
  id: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  name: string;
  enabled: boolean;
  icon: string;
  description: string;
}

export interface StoreSettings {
  isOpen: boolean;
  closedReason?: string;
  currencySymbol: string;
  customSlotUnitPrice: number;
  discountPercentage: number;
  campaignBanner?: string;
  durationMultipliers?: {
    days90: number;
    days180: number;
    days365: number;
    lifetime: number;
  };
  allowCustomSlots?: boolean;
  minCustomSlots?: number;
  maxCustomSlots?: number;
  allowLifetimePurchase?: boolean;
  renewalDiscountPercentage?: number;
  packages: {
    starter: StorePackageConfig;
    pro: StorePackageConfig;
    enterprise: StorePackageConfig;
  };
  paymentMethods: StorePaymentMethod[];
}

export interface SystemStats {
  uptime: number;
  memoryMB: number;
  memoryRssMB?: number;
  systemTotalMemMB?: number;
  systemUsedMemMB?: number;
  cpuPercent?: number;
  cpuCores?: number;
  onlineUsersCount?: number;
  voiceParticipantsCount?: number;
  eventLoopLagMs?: number;
  messagesPerMin?: number;
  pendingStorageWrites?: number;
  totalRegisteredUsers: number;
  activeSocketsCount: number;
  activeVoiceRoomsCount: number;
  totalMessagesCount: number;
  totalDedicatedServersCount?: number;
}

export interface MetricsHistoryPoint {
  ts: number;
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  cpuPercent?: number;
  onlineUsers: number;
  activeVoiceRooms: number;
  voiceParticipantsCount?: number;
  messagesPerMin: number;
  eventLoopLagMs: number;
  pendingStorageWrites: number;
}

export type ContentReportCategory = 'harassment' | 'spam' | 'illegal' | 'malware' | 'other';
export type ContentReportStatus = 'open' | 'resolved' | 'dismissed';

export interface ContentReport {
  id: string;
  reporterUsername: string;
  targetUsername: string;
  serverId?: string;
  channelId?: string;
  messageId?: string;
  messageExcerpt?: string;
  category: ContentReportCategory;
  reason: string;
  status: ContentReportStatus;
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}
