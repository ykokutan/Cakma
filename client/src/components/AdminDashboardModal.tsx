import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  FileText,
  Flag,
  HardDrive,
  Key,
  Megaphone,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShoppingBag,
  Sliders,
  Users,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { formatAdminUptime } from '../utils/adminHelpers';
import {
  ADMIN_TIER_META,
  hasClientAdminPermission,
  resolveClientAdminTier,
} from '../utils/adminPermissions';
import { AdminActionDialogs } from './admin/AdminActionDialogs';
import {
  AdminCommandPaletteModal,
  type AdminModuleTabId,
  type SystemSectionNav,
} from './admin/AdminCommandPaletteModal';
import type { AdminDashboardData, AdminDialogState } from './admin/adminTypes';
import type { SystemFocusRequest } from './admin/AdminSystemTab';
import { useAdminStoreForm } from './admin/useAdminStoreForm';
import { useAdminSystemForm } from './admin/useAdminSystemForm';
import {
  WorkspaceSegmentedTabs,
  WorkspaceShell,
  WorkspaceStatusBadge,
  type WorkspaceNavGroup,
} from './ui/WorkspaceShell';

const AdminOverviewTab = lazy(() =>
  import('./admin/AdminOverviewTab').then((m) => ({ default: m.AdminOverviewTab }))
);
const AdminSystemTab = lazy(() =>
  import('./admin/AdminSystemTab').then((m) => ({ default: m.AdminSystemTab }))
);
const AdminUsersTab = lazy(() =>
  import('./admin/AdminUsersTab').then((m) => ({ default: m.AdminUsersTab }))
);
const AdminServersTab = lazy(() =>
  import('./admin/AdminServersTab').then((m) => ({ default: m.AdminServersTab }))
);
const AdminLogsTab = lazy(() =>
  import('./admin/AdminLogsTab').then((m) => ({ default: m.AdminLogsTab }))
);
const AdminReportsTab = lazy(() =>
  import('./admin/AdminReportsTab').then((m) => ({ default: m.AdminReportsTab }))
);
const AdminDedicatedTab = lazy(() =>
  import('./admin/AdminDedicatedTab').then((m) => ({ default: m.AdminDedicatedTab }))
);
const AdminLicensesTab = lazy(() =>
  import('./admin/AdminLicensesTab').then((m) => ({ default: m.AdminLicensesTab }))
);
const AdminStoreTab = lazy(() =>
  import('./admin/AdminStoreTab').then((m) => ({ default: m.AdminStoreTab }))
);
const AdminAdsTab = lazy(() =>
  import('./admin/AdminAdsTab').then((m) => ({ default: m.AdminAdsTab }))
);
const AdminBroadcastTab = lazy(() =>
  import('./admin/AdminBroadcastTab').then((m) => ({ default: m.AdminBroadcastTab }))
);
const AdminToolsPanel = lazy(() =>
  import('./admin/AdminToolsPanel').then((m) => ({ default: m.AdminToolsPanel }))
);

interface AdminDashboardModalProps {
  onClose: () => void;
}

function formatClockTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatUptime(seconds?: number): string {
  return formatAdminUptime(seconds);
}

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({ onClose }) => {
  const {
    socket,
    currentUser,
    adminData,
    fetchAdminData,
    adminChangeRole,
    adminSetAdminTier,
    adminKickUser,
    adminDeleteChannel,
    adminBroadcastAnnouncement,
    adminClearPinnedBanner,
    generateDedicatedLicense,
    adminRevokeLicense,
    adminActivateLicense,
    adminExtendLicense,
    adminUpdateStoreSettings,
    adminUpdateSystemConfig,
    adminClearConnectionLogs,
    adminUpdateWallet,
    adminBanUser,
    adminUnbanUser,
    adminResetUser2fa,
    adminBanIp,
    adminUnbanIp,
    adminExportFullBackup,
    adminRestoreFullBackup,
    adminTriggerBackupNow,
    adminRestoreScheduledBackup,
    adminDeleteScheduledBackup,
    adminTestWebhook,
    adminCreateRegInvite,
    adminDeleteRegInvite,
    adminTestSmtp,
    adminPurgeMessages,
    adminResetUserPassword,
    adminCreateChannel,
    adminDeleteServer,
    adminClearAuditLogs,
    adminFeedback,
    storeSettings,
    generatedLicense,
    clearGeneratedLicense,
    onlineUsers,
    serverMuteUser,
    connectToDedicatedServer,
    currentServerHost,
    isDedicatedServer,
    resetToMainServer,
  } = useSocket();

  const typedAdminData = adminData as AdminDashboardData | null;
  const adminTier = resolveClientAdminTier(currentUser);
  const tierMeta = adminTier ? ADMIN_TIER_META[adminTier] : null;

  const canManageSystem = hasClientAdminPermission(currentUser, 'manage_system_config');
  const canManageBackups = hasClientAdminPermission(currentUser, 'manage_backups');
  const canManageUsersMod = hasClientAdminPermission(currentUser, 'manage_users_moderation');
  const canManageRoles = hasClientAdminPermission(currentUser, 'manage_users_roles');
  const canManageServers = hasClientAdminPermission(currentUser, 'manage_servers');
  const canManageInfra = hasClientAdminPermission(currentUser, 'manage_infrastructure');
  const canManageStore = hasClientAdminPermission(currentUser, 'manage_store');
  const canManageBroadcast = hasClientAdminPermission(currentUser, 'manage_broadcast');
  const canViewLogs = hasClientAdminPermission(currentUser, 'view_audit_logs');
  const canManageReports = hasClientAdminPermission(currentUser, 'manage_reports');
  const canManageTools = hasClientAdminPermission(currentUser, 'manage_tools');

  const [activeTab, setActiveTab] = useState<AdminModuleTabId>('overview');
  const [securitySubTab, setSecuritySubTab] = useState<'logs' | 'reports'>('logs');
  const [infraSubTab, setInfraSubTab] = useState<'dedicated' | 'licenses' | 'store' | 'ads'>('dedicated');
  const [opsSubTab, setOpsSubTab] = useState<'broadcast' | 'tools'>('broadcast');
  const [inspectUsername, setInspectUsername] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [dialog, setDialog] = useState<AdminDialogState | null>(null);
  const [systemFocusRequest, setSystemFocusRequest] = useState<SystemFocusRequest | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>(() => formatClockTime());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [localToast, setLocalToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('dsp_admin_auto_refresh');
      if (raw === null) return 15;
      const saved = Number(raw);
      return [0, 5, 15, 30].includes(saved) ? saved : 15;
    } catch {
      return 15;
    }
  });

  const modalRef = useRef<HTMLDivElement>(null);
  const refreshTimerRef = useRef<number | null>(null);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setLocalToast({ type, message });
    window.setTimeout(() => {
      setLocalToast((curr) => (curr?.message === message ? null : curr));
    }, 3500);
  }, []);

  const systemForm = useAdminSystemForm(typedAdminData?.systemConfig);
  const storeForm = useAdminStoreForm(typedAdminData?.storeSettings || storeSettings);
  const hasUnsavedChanges = systemForm.isSystemDirty || storeForm.isStoreDirty;

  const triggerRefresh = useCallback(
    (silent = false) => {
      fetchAdminData();
      setLastUpdatedAt(formatClockTime());
      if (!silent) {
        setIsRefreshing(true);
        if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = window.setTimeout(() => {
          setIsRefreshing(false);
        }, 450);
      }
    },
    [fetchAdminData]
  );

  const handleRequestClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setConfirmCloseOpen(true);
    } else {
      onClose();
    }
  }, [hasUnsavedChanges, onClose]);

  useEffect(() => {
    fetchAdminData();
    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    };
  }, [fetchAdminData]);

  useEffect(() => {
    try {
      localStorage.setItem('dsp_admin_auto_refresh', String(autoRefreshSec));
    } catch {}
    if (autoRefreshSec <= 0) return;
    const id = window.setInterval(() => {
      triggerRefresh(true);
    }, autoRefreshSec * 1000);
    return () => window.clearInterval(id);
  }, [autoRefreshSec, triggerRefresh]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        if (paletteOpen) {
          e.preventDefault();
          e.stopPropagation();
          setPaletteOpen(false);
          return;
        }
        if (confirmCloseOpen) {
          e.preventDefault();
          setConfirmCloseOpen(false);
          return;
        }
        if (!dialog) {
          e.preventDefault();
          handleRequestClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [confirmCloseOpen, dialog, handleRequestClose, paletteOpen]);

  const activeBanner = localToast || adminFeedback;
  const securityScore = typedAdminData?.securityAudit?.score;
  const openReportsCount = (typedAdminData?.contentReports || []).filter(
    (r) => r.status === 'open'
  ).length;
  const maintenanceActive = Boolean(typedAdminData?.systemConfig?.maintenanceMode);

  const navigateSystemSection = (sec: SystemSectionNav) => {
    setActiveTab('system');
    setSystemFocusRequest({ section: sec, nonce: Date.now() });
  };

  const navGroups: WorkspaceNavGroup[] = [
    {
      title: 'Kokpit & Yapılandırma',
      items: [
        { id: 'overview', label: 'Genel Bakış & Sağlık', icon: Activity },
        ...(canManageSystem || adminTier === 'operator'
          ? [
              {
                id: 'system',
                label: canManageSystem ? 'Sistem Yapılandırma' : 'Sistem (Salt-Okunur)',
                icon: Sliders,
                dirty: systemForm.isSystemDirty,
                badge:
                  typeof securityScore === 'number'
                    ? {
                        text: `${securityScore}/100`,
                        tone: (securityScore >= 80
                          ? 'emerald'
                          : securityScore >= 55
                          ? 'amber'
                          : 'rose') as 'emerald' | 'amber' | 'rose',
                      }
                    : undefined,
              },
            ]
          : []),
      ],
    },
    {
      title: 'Topluluk & Güvenlik',
      items: [
        ...(canManageUsersMod
          ? [
              {
                id: 'users',
                label: 'Kullanıcılar & Yetkiler',
                icon: Users,
                badge: {
                  text: `${onlineUsers.length}/${typedAdminData?.registeredUsers.length || 0}`,
                  tone: 'neutral' as const,
                },
              },
            ]
          : []),
        ...(canManageServers
          ? [{ id: 'servers', label: 'Sunucular & Kanallar', icon: Server }]
          : []),
        ...(canViewLogs || canManageReports
          ? [
              {
                id: 'security',
                label: 'Güvenlik & Denetim',
                icon: Shield,
                badge:
                  openReportsCount > 0
                    ? { text: String(openReportsCount), tone: 'rose' as const }
                    : undefined,
                children: [
                  ...(canViewLogs
                    ? [
                        {
                          id: 'sec-logs',
                          label: `Canlı Loglar (${typedAdminData?.auditLogs.length || 0})`,
                          active: activeTab === 'security' && securitySubTab === 'logs',
                          onClick: () => {
                            setActiveTab('security');
                            setSecuritySubTab('logs');
                          },
                        },
                      ]
                    : []),
                  ...(canManageReports
                    ? [
                        {
                          id: 'sec-reports',
                          label: `Şikayetler 5651 (${openReportsCount})`,
                          active: activeTab === 'security' && securitySubTab === 'reports',
                          onClick: () => {
                            setActiveTab('security');
                            setSecuritySubTab('reports');
                          },
                        },
                      ]
                    : []),
                ],
              },
            ]
          : []),
      ],
    },
    ...(canManageInfra || canManageStore || canManageBroadcast || canManageTools
      ? [
          {
            title: 'Altyapı, Mağaza & Araçlar',
            items: [
              ...(canManageInfra || canManageStore
                ? [
                    {
                      id: 'infra',
                      label: 'Altyapı & Ticaret',
                      icon: Cpu,
                      dirty: storeForm.isStoreDirty,
                      badge: {
                        text: storeForm.fields.storeIsOpen ? 'Açık' : 'Kapalı',
                        tone: storeForm.fields.storeIsOpen ? ('emerald' as const) : ('neutral' as const),
                      },
                    },
                  ]
                : []),
              ...(canManageBroadcast || canManageTools
                ? [
                    {
                      id: 'ops',
                      label: 'İletişim & Araçlar',
                      icon: Megaphone,
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
  ];

  const moduleTitleMap: Record<AdminModuleTabId, string> = {
    overview: 'Genel Bakış & Sağlık',
    system: 'Sistem Yapılandırma',
    users: 'Kullanıcılar & Yetkiler',
    servers: 'Sunucular & Kanallar',
    security: securitySubTab === 'reports' ? 'Şikayetler (5651)' : 'Canlı Akış & Denetim',
    infra:
      infraSubTab === 'licenses'
        ? 'Lisans Yönetimi'
        : infraSubTab === 'store'
        ? 'Mağaza & Fiyatlandırma'
        : infraSubTab === 'ads'
        ? 'Reklam & Sponsorluk'
        : 'Dedicated Düğümler',
    ops: opsSubTab === 'tools' ? 'Raporlar & Disk' : 'Sistem Duyurusu',
  };

  return (
    <>
      <WorkspaceShell
        modalRef={modalRef}
        ariaLabel="Sistem Yönetim Konsolu"
        accent="amber"
        brandTitle="Sistem Yönetim Konsolu"
        brandSubtitle={`Çevrimiçi: ${typedAdminData?.stats?.onlineUsersCount ?? onlineUsers.length}`}
        brandIcon={
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-teal-500 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/25 shrink-0">
            <Shield className="w-4 h-4" />
          </div>
        }
        navGroups={navGroups}
        activeNavId={activeTab}
        onSelectNav={(id) => setActiveTab(id as AdminModuleTabId)}
        sidebarTopSlot={
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="w-full px-3 py-2 rounded-xl bg-black/45 hover:bg-black/60 border border-white/10 hover:border-amber-400/40 text-xs text-white/60 hover:text-white flex items-center justify-between gap-2 transition"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">Komut veya kullanıcı ara...</span>
            </span>
            <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[9px] font-mono text-white/50 shrink-0">
              Ctrl+K
            </span>
          </button>
        }
        sidebarFooterSlot={
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-white/45">Yetki Profili</span>
              {tierMeta && <WorkspaceStatusBadge text={tierMeta.label} tone={tierMeta.tone} />}
            </div>
            {maintenanceActive && (
              <WorkspaceStatusBadge text="BAKIM MODU AKTİF" tone="amber" className="w-full justify-center" />
            )}
          </div>
        }
        breadcrumbs={['Sistem Yönetim Konsolu', moduleTitleMap[activeTab]]}
        headerActionsSlot={
          <div className="flex items-center gap-2">
            {isDedicatedServer && (
              <button
                type="button"
                onClick={resetToMainServer}
                className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30 text-xs font-semibold transition"
                title="Ana Yönetim Sunucusuna Dön"
              >
                Ana Sunucu
              </button>
            )}
            <select
              aria-label="Otomatik yenileme süresi"
              value={autoRefreshSec}
              onChange={(e) => setAutoRefreshSec(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-[11px] font-medium text-white/80 outline-none focus:border-amber-400"
              title="Konsol otomatik yenileme sıklığı"
            >
              <option value={0}>Oto: Kapalı</option>
              <option value={5}>Oto: 5 sn</option>
              <option value={15}>Oto: 15 sn</option>
              <option value={30}>Oto: 30 sn</option>
            </select>
            <span className="hidden lg:inline text-[11px] text-white/45 tabular-nums">
              Son: {lastUpdatedAt}
            </span>
            <button
              type="button"
              onClick={() => triggerRefresh(false)}
              className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/15 border border-white/10 text-white/75 hover:text-white transition"
              title="Verileri şimdi yenile"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-amber-300' : ''}`} />
            </button>
          </div>
        }
        onClose={handleRequestClose}
        topBannerSlot={
          <>
            {confirmCloseOpen && (
              <div className="px-6 py-2.5 bg-amber-500/15 border-b border-amber-400/35 flex flex-wrap items-center justify-between gap-2 animate-fade-in">
                <span className="text-xs font-semibold text-amber-100">
                  Kaydedilmemiş sistem veya mağaza değişiklikleri var. Kaydetmeden çıkmak istediğinize emin misiniz?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmCloseOpen(false)}
                    className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition"
                  >
                    İptal
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-1 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-xs font-bold text-white transition"
                  >
                    Kaydetmeden Çık
                  </button>
                </div>
              </div>
            )}
            {activeBanner && (
              <div
                className={`px-6 py-2 text-xs font-semibold flex items-center justify-between border-b animate-fade-in ${
                  activeBanner.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                }`}
              >
                <span>{activeBanner.message}</span>
              </div>
            )}
          </>
        }
      >
        <Suspense
          fallback={
            <div className="py-12 text-center text-xs text-white/50">Modül yükleniyor...</div>
          }
        >
          {activeTab === 'overview' && (
            <AdminOverviewTab
              adminData={typedAdminData}
              onlineUsers={onlineUsers}
              currentServerHost={currentServerHost}
              socket={socket}
              formatUptime={formatUptime}
              onGoToSystemTab={() => setActiveTab('system')}
              onGoToSystemSection={(sec) => navigateSystemSection(sec)}
              onServerMuteUser={serverMuteUser}
              onKickUser={adminKickUser}
              onRequestDialog={setDialog}
            />
          )}

          {activeTab === 'system' && (
            <AdminSystemTab
              adminData={typedAdminData}
              currentServerHost={currentServerHost}
              form={systemForm}
              autoRefreshSec={autoRefreshSec}
              setAutoRefreshSec={setAutoRefreshSec}
              canEditSystem={canManageSystem}
              canManageBackups={canManageBackups}
              fetchAdminData={() => triggerRefresh(false)}
              onSaveSystemConfig={adminUpdateSystemConfig}
              onCreateRegInvite={adminCreateRegInvite}
              onDeleteRegInvite={adminDeleteRegInvite}
              onBanIp={adminBanIp}
              onUnbanIp={adminUnbanIp}
              onExportFullBackup={adminExportFullBackup}
              onRestoreFullBackup={adminRestoreFullBackup}
              onTriggerBackupNow={adminTriggerBackupNow}
              onRestoreScheduledBackup={adminRestoreScheduledBackup}
              onDeleteScheduledBackup={adminDeleteScheduledBackup}
              onTestWebhook={adminTestWebhook}
              onTestSmtp={adminTestSmtp}
              onRequestDialog={setDialog}
              onNotify={notify}
              focusRequest={systemFocusRequest}
            />
          )}

          {activeTab === 'users' && (
            <AdminUsersTab
              adminData={typedAdminData}
              onlineUsers={onlineUsers}
              currentServerHost={currentServerHost}
              fetchAdminData={() => triggerRefresh(false)}
              onChangeRole={adminChangeRole}
              onSetAdminTier={adminSetAdminTier}
              canManageRoles={canManageRoles}
              initialInspectUsername={inspectUsername}
              onKickUser={adminKickUser}
              onUpdateWallet={adminUpdateWallet}
              onBanUser={adminBanUser}
              onUnbanUser={adminUnbanUser}
              onResetUser2fa={adminResetUser2fa}
              onResetUserPassword={adminResetUserPassword}
              onBanIp={adminBanIp}
              onClearConnectionLogs={adminClearConnectionLogs}
              onRequestDialog={setDialog}
              onNotify={notify}
            />
          )}

          {activeTab === 'servers' && (
            <AdminServersTab
              adminData={typedAdminData}
              onDeleteServer={adminDeleteServer}
              onDeleteChannel={adminDeleteChannel}
              onCreateChannel={adminCreateChannel}
              onPurgeMessages={adminPurgeMessages}
              onRequestDialog={setDialog}
            />
          )}

          {activeTab === 'security' && (
            <div className="space-y-5">
              <WorkspaceSegmentedTabs
                accent="amber"
                activeTab={securitySubTab}
                onChange={(id) => setSecuritySubTab(id as 'logs' | 'reports')}
                tabs={[
                  ...(canViewLogs
                    ? [
                        {
                          id: 'logs',
                          label: 'Canlı Akış & Denetim',
                          icon: FileText,
                          badge: String(typedAdminData?.auditLogs.length || 0),
                        },
                      ]
                    : []),
                  ...(canManageReports
                    ? [
                        {
                          id: 'reports',
                          label: 'Şikayetler (5651)',
                          icon: Flag,
                          badge: openReportsCount > 0 ? String(openReportsCount) : undefined,
                        },
                      ]
                    : []),
                ]}
              />

              {securitySubTab === 'logs' && canViewLogs && (
                <AdminLogsTab
                  adminData={typedAdminData}
                  onClearAuditLogs={adminClearAuditLogs}
                  onRequestDialog={setDialog}
                />
              )}

              {securitySubTab === 'reports' && canManageReports && (
                <AdminReportsTab
                  currentServerHost={currentServerHost}
                  initialReports={typedAdminData?.contentReports}
                  onNotify={notify}
                />
              )}
            </div>
          )}

          {activeTab === 'infra' && (
            <div className="space-y-5">
              <WorkspaceSegmentedTabs
                accent="amber"
                activeTab={infraSubTab}
                onChange={(id) => setInfraSubTab(id as 'dedicated' | 'licenses' | 'store')}
                tabs={[
                  ...(canManageInfra
                    ? [
                        {
                          id: 'dedicated',
                          label: 'Dedicated Düğümler',
                          icon: Cpu,
                          badge: String(typedAdminData?.dedicatedServers?.length || 0),
                        },
                        {
                          id: 'licenses',
                          label: 'Lisanslar',
                          icon: Key,
                          badge: String(typedAdminData?.issuedLicenses?.length || 0),
                        },
                      ]
                    : []),
                  ...(canManageStore
                    ? [
                        {
                          id: 'store',
                          label: 'Mağaza & Fiyatlandırma',
                          icon: ShoppingBag,
                          badge: storeForm.fields.storeIsOpen ? 'Açık' : 'Kapalı',
                        },
                        {
                          id: 'ads',
                          label: 'Reklam & Sponsorluk',
                          icon: Megaphone,
                        },
                      ]
                    : []),
                ]}
              />

              {infraSubTab === 'dedicated' && canManageInfra && (
                <AdminDedicatedTab
                  adminData={typedAdminData}
                  formatUptime={formatUptime}
                  onConnectDedicated={connectToDedicatedServer}
                  onCloseModal={handleRequestClose}
                />
              )}

              {infraSubTab === 'licenses' && canManageInfra && (
                <AdminLicensesTab
                  adminData={typedAdminData}
                  generatedLicense={generatedLicense}
                  clearGeneratedLicense={clearGeneratedLicense}
                  onGenerateLicense={generateDedicatedLicense}
                  onActivateLicense={adminActivateLicense}
                  onRevokeLicense={adminRevokeLicense}
                  onExtendLicense={adminExtendLicense}
                  onRequestDialog={setDialog}
                  onNotify={notify}
                />
              )}

              {infraSubTab === 'store' && canManageStore && (
                <AdminStoreTab form={storeForm} onUpdateStoreSettings={adminUpdateStoreSettings} />
              )}

              {infraSubTab === 'ads' && canManageStore && (
                <AdminAdsTab onNotify={notify} />
              )}
            </div>
          )}

          {activeTab === 'ops' && (
            <div className="space-y-5">
              <WorkspaceSegmentedTabs
                accent="amber"
                activeTab={opsSubTab}
                onChange={(id) => setOpsSubTab(id as 'broadcast' | 'tools')}
                tabs={[
                  ...(canManageBroadcast
                    ? [{ id: 'broadcast', label: 'Sistem Duyurusu', icon: Megaphone }]
                    : []),
                  ...(canManageTools
                    ? [{ id: 'tools', label: 'Raporlar & Disk', icon: HardDrive }]
                    : []),
                ]}
              />

              {opsSubTab === 'broadcast' && canManageBroadcast && (
                <AdminBroadcastTab
                  adminData={typedAdminData}
                  onBroadcastAnnouncement={adminBroadcastAnnouncement}
                  onClearPinnedBanner={adminClearPinnedBanner}
                />
              )}

              {opsSubTab === 'tools' && canManageTools && (
                <AdminToolsPanel
                  currentServerHost={currentServerHost}
                  users={(typedAdminData?.registeredUsers || []).map((a) => ({
                    username: a.username,
                    role: a.role,
                    isBanned: a.isBanned,
                    isOnline: onlineUsers.some(
                      (o) => o.username.toLowerCase() === a.username.toLowerCase()
                    ),
                  }))}
                  licenses={typedAdminData?.issuedLicenses || []}
                  logs={typedAdminData?.auditLogs || []}
                  servers={typedAdminData?.servers || []}
                  defaultWebhookUrl={systemForm.fields.sysWebhookUrl}
                  onBanUser={(uname) => adminBanUser(uname, 'Admin Paneli Toplu İşlem')}
                  onUnbanUser={(uname) => adminUnbanUser(uname)}
                />
              )}
            </div>
          )}
        </Suspense>
      </WorkspaceShell>

      <AdminCommandPaletteModal
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        adminTier={adminTier}
        registeredUsers={typedAdminData?.registeredUsers || []}
        maintenanceMode={maintenanceActive}
        onNavigateModule={(tab, subTab) => {
          setActiveTab(tab);
          if (tab === 'security' && (subTab === 'logs' || subTab === 'reports')) {
            setSecuritySubTab(subTab);
          } else if (
            tab === 'infra' &&
            (subTab === 'dedicated' || subTab === 'licenses' || subTab === 'store' || subTab === 'ads')
          ) {
            setInfraSubTab(subTab);
          } else if (tab === 'ops' && (subTab === 'broadcast' || subTab === 'tools')) {
            setOpsSubTab(subTab);
          }
        }}
        onNavigateSystemSection={(sec) => navigateSystemSection(sec)}
        onInspectUser={(uname) => {
          setActiveTab('users');
          setInspectUsername(uname);
        }}
        onToggleMaintenance={() => {
          const next = !maintenanceActive;
          adminUpdateSystemConfig({ maintenanceMode: next });
          notify('success', next ? 'Bakım modu açıldı.' : 'Bakım modu kapatıldı.');
        }}
        onTriggerBackupNow={() => adminTriggerBackupNow()}
        onRefreshData={() => triggerRefresh(false)}
      />

      <AdminActionDialogs dialog={dialog} onClose={() => setDialog(null)} />
    </>
  );
};
