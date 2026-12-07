import type { AdminTier, IssuedLicense, StoreSettings } from '../../types';
import type { CustomThemeConfig } from '../../utils/themeBuilder';
import type { NotificationLevel } from '../../utils/notificationPrefs';
import type { ChatLayoutMode } from '../ChatContext';
import type { AdminDashboardData, AdminSystemConfigInput, UiThemeId } from './common';

export interface SocketWorkspaceAndAdminSlice {
  systemAnnouncement: { sender: string; message: string; timestamp: string } | null;
  pinnedBanner: { message: string; sender: string; updatedAt: string } | null;
  maintenanceStatus: { active: boolean; message: string };
  dismissAnnouncement: () => void;

  toggleOverlayWindow: () => Promise<void>;
  overlayEnabled: boolean;
  setOverlayEnabled: (enabled: boolean) => Promise<void>;
  detectedGame: string | null;
  refreshDetectedGame: () => Promise<string | null>;
  autoGameDnd: boolean;
  setAutoGameDnd: (enabled: boolean) => void;
  globalMuteShortcut: string;
  setGlobalMuteShortcut: (key: string) => void;
  globalDeafenShortcut: string;
  setGlobalDeafenShortcut: (key: string) => void;
  soundboardShortcut: string;
  setSoundboardShortcut: (key: string) => void;
  interactiveOverlayShortcut: string;
  setInteractiveOverlayShortcut: (key: string) => void;

  uiTheme: UiThemeId;
  setUiTheme: (theme: UiThemeId) => void;
  customTheme: CustomThemeConfig;
  setCustomTheme: (patch: Partial<CustomThemeConfig>) => void;
  chatFontSize: 'sm' | 'base' | 'lg';
  setChatFontSize: (size: 'sm' | 'base' | 'lg') => void;
  glassIntensity: 'low' | 'normal' | 'high';
  setGlassIntensity: (v: 'low' | 'normal' | 'high') => void;
  messageDensity: 'cozy' | 'compact';
  setMessageDensity: (v: 'cozy' | 'compact') => void;
  chatLayout: ChatLayoutMode;
  setChatLayout: (v: ChatLayoutMode) => void;
  cornerStyle: 'rounded' | 'sharp';
  setCornerStyle: (v: 'rounded' | 'sharp') => void;
  bgPattern: 'grid' | 'dots' | 'clean';
  setBgPattern: (v: 'grid' | 'dots' | 'clean') => void;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
  overlayCorner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  setOverlayCorner: (v: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right') => void;
  overlayOpacity: number;
  setOverlayOpacity: (v: number) => void;
  ringtonePack: 'modern' | 'classic' | 'minimal' | 'silent';
  setRingtonePack: (v: 'modern' | 'classic' | 'minimal' | 'silent') => void;
  showLinkPreviews: boolean;
  setShowLinkPreviews: (v: boolean) => void;
  desktopNotificationsEnabled: boolean;
  setDesktopNotificationsEnabled: (val: boolean) => void;
  notificationPrefs: Record<string, NotificationLevel>;
  setTargetNotificationPref: (targetId: string, level: NotificationLevel) => void;
  language: 'tr' | 'en' | 'de' | 'ru' | 'fr';
  setLanguage: (lang: 'tr' | 'en' | 'de' | 'ru' | 'fr') => void;

  ping: number;
  jitter: number;
  packetLoss: number;
  pingHistory: number[];
  measurePing: () => Promise<number>;
  isDiagnosticsOpen: boolean;
  setIsDiagnosticsOpen: (val: boolean) => void;
  openDiagnostics: () => void;

  adminData: AdminDashboardData | null;
  fetchAdminData: () => void;
  adminUpdateSystemConfig: (cfg: AdminSystemConfigInput) => void;
  adminChangeRole: (targetUsername: string, newRole: 'admin' | 'user') => void;
  adminSetAdminTier: (targetUsername: string, adminTier: AdminTier) => void;
  adminKickUser: (targetSocketId: string, reason?: string) => void;
  adminDeleteChannel: (serverId: string, channelId: string) => void;
  adminBroadcastAnnouncement: (message: string, options?: { target?: 'all' | 'admins' | 'server'; serverId?: string; pinBanner?: boolean }) => void;
  adminClearPinnedBanner: () => void;
  adminCreateRegInvite: (maxUses?: number, expiresHours?: number) => void;
  adminDeleteRegInvite: (code: string) => void;
  adminTestSmtp: (
    toEmail?: string,
    smtpConfig?: {
      smtpHost?: string;
      smtpPort?: number;
      smtpSecure?: boolean;
      smtpUser?: string;
      smtpPass?: string;
      smtpFrom?: string;
      mailRelayUrl?: string;
      mailRelaySecret?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
  generateDedicatedLicense: (data: { licensee: string; maxSlots: number; expireDays: number; tier: 'Starter' | 'Pro' | 'Enterprise'; assignedUsername?: string }) => void;
  adminRevokeLicense: (licenseId: string, reason?: string) => void;
  adminActivateLicense: (licenseId: string) => void;
  adminExtendLicense: (licenseId: string, addDays: number) => void;
  adminUpdateStoreSettings: (settings: StoreSettings) => void;
  adminClearConnectionLogs: () => void;
  adminUpdateWallet: (targetUsername: string, amount: number, mode?: 'set' | 'add') => void;
  adminBanUser: (targetUsername: string, reason?: string, durationMinutes?: number) => void;
  adminUnbanUser: (targetUsername: string) => void;
  adminResetUser2fa: (targetUsername: string) => void;
  adminBanIp: (ip: string, reason?: string, durationMinutes?: number) => void;
  adminUnbanIp: (ip: string) => void;
  adminExportFullBackup: () => void;
  adminRestoreFullBackup: (bundle: unknown) => void;
  adminTriggerBackupNow: () => void;
  adminRestoreScheduledBackup: (filename: string) => void;
  adminDeleteScheduledBackup: (filename: string) => void;
  adminTestWebhook: () => void;
  adminPurgeMessages: (channelId: string, mode: 'last_n' | 'all', count?: number) => void;
  adminResetUserPassword: (targetUsername: string, newPassword: string) => void;
  adminCreateChannel: (serverId: string, name: string, type: 'text' | 'voice') => void;
  adminDeleteServer: (serverId: string) => void;
  adminClearAuditLogs: () => void;
  adminFeedback: { type: 'success' | 'error'; message: string } | null;
  generatedLicense: IssuedLicense | null;
  clearGeneratedLicense: () => void;
  connectToDedicatedServer: (hostWithPort: string) => void;
  resetToMainServer: () => void;
  currentServerHost: string;
  isDedicatedServer: boolean;

  storeSettings: StoreSettings | null;
  myLicenses: IssuedLicense[];
  fetchMyLicenses: () => void;
  storePurchaseLicense: (data: {
    serverName: string;
    maxSlots: number;
    expireDays: number;
    tier: 'Starter' | 'Pro' | 'Enterprise';
    paymentMethod?: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  }) => Promise<{ success: boolean; license?: IssuedLicense; error?: string }>;
  storeExtendLicense: (data: {
    licenseId: string;
    addDays: number;
    paymentMethod?: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  }) => Promise<{ success: boolean; license?: IssuedLicense; error?: string }>;
}
