import { Activity, Cpu, Megaphone, Server, Shield, Sliders, Users } from 'lucide-react';
import type { WorkspaceNavGroup } from '../ui/WorkspaceShell';
import type { AdminModuleTabId } from './AdminCommandPaletteModal';
import { t, type AppLanguage } from '../../utils/i18n';

export interface BuildAdminNavParams {
  language: AppLanguage;
  canManageSystem: boolean;
  adminTier: string | null | undefined;
  isSystemDirty: boolean;
  securityScore: number | undefined;
  canManageUsersMod: boolean;
  onlineCount: number;
  registeredCount: number;
  canManageServers: boolean;
  canViewLogs: boolean;
  canManageReports: boolean;
  openReportsCount: number;
  auditLogsCount: number;
  activeTab: AdminModuleTabId;
  securitySubTab: 'logs' | 'reports' | 'social';
  setActiveTab: (tab: AdminModuleTabId) => void;
  setSecuritySubTab: (sub: 'logs' | 'reports' | 'social') => void;
  canManageInfra: boolean;
  canManageStore: boolean;
  canManageBroadcast: boolean;
  canManageTools: boolean;
  isStoreDirty: boolean;
  storeIsOpen: boolean;
}

export function buildAdminNavGroups(p: BuildAdminNavParams): WorkspaceNavGroup[] {
  const { language } = p;
  return [
    {
      title: 'Kokpit & Yapılandırma',
      items: [
        { id: 'overview', label: t(language, 'adminOverviewTab'), icon: Activity },
        ...(p.canManageSystem || p.adminTier === 'operator'
          ? [
              {
                id: 'system',
                label: p.canManageSystem ? t(language, 'adminSystemTab') : `${t(language, 'adminSystemTab')} (RO)`,
                icon: Sliders,
                dirty: p.isSystemDirty,
                badge:
                  typeof p.securityScore === 'number'
                    ? {
                        text: `${p.securityScore}/100`,
                        tone: (p.securityScore >= 80
                          ? 'emerald'
                          : p.securityScore >= 55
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
        ...(p.canManageUsersMod
          ? [
              {
                id: 'users',
                label: t(language, 'adminUsersTab'),
                icon: Users,
                badge: {
                  text: `${p.onlineCount}/${p.registeredCount}`,
                  tone: 'neutral' as const,
                },
              },
            ]
          : []),
        ...(p.canManageServers ? [{ id: 'servers', label: t(language, 'adminServersTab'), icon: Server }] : []),
        ...(p.canViewLogs || p.canManageReports
          ? [
              {
                id: 'security',
                label: 'Güvenlik & Denetim',
                icon: Shield,
                badge: p.openReportsCount > 0 ? { text: String(p.openReportsCount), tone: 'rose' as const } : undefined,
                children: [
                  ...(p.canViewLogs
                    ? [
                        {
                          id: 'sec-logs',
                          label: `Canlı Loglar (${p.auditLogsCount})`,
                          active: p.activeTab === 'security' && p.securitySubTab === 'logs',
                          onClick: () => {
                            p.setActiveTab('security');
                            p.setSecuritySubTab('logs');
                          },
                        },
                      ]
                    : []),
                  ...(p.canManageReports
                    ? [
                        {
                          id: 'sec-reports',
                          label: `${t(language, 'adminReportsTab')} 5651 (${p.openReportsCount})`,
                          active: p.activeTab === 'security' && p.securitySubTab === 'reports',
                          onClick: () => {
                            p.setActiveTab('security');
                            p.setSecuritySubTab('reports');
                          },
                        },
                        {
                          id: 'sec-social',
                          label: t(language, 'socialModerationTab'),
                          active: p.activeTab === 'security' && p.securitySubTab === 'social',
                          onClick: () => {
                            p.setActiveTab('security');
                            p.setSecuritySubTab('social');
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
    ...(p.canManageInfra || p.canManageStore || p.canManageBroadcast || p.canManageTools
      ? [
          {
            title: 'Altyapı, Mağaza & Araçlar',
            items: [
              ...(p.canManageInfra || p.canManageStore
                ? [
                    {
                      id: 'infra',
                      label: 'Altyapı & Ticaret',
                      icon: Cpu,
                      dirty: p.isStoreDirty,
                      badge: {
                        text: p.storeIsOpen ? 'Açık' : 'Kapalı',
                        tone: p.storeIsOpen ? ('emerald' as const) : ('neutral' as const),
                      },
                    },
                  ]
                : []),
              ...(p.canManageBroadcast || p.canManageTools
                ? [{ id: 'ops', label: 'İletişim & Araçlar', icon: Megaphone }]
                : []),
            ],
          },
        ]
      : []),
  ];
}

export function getAdminModuleTitleMap(
  language: AppLanguage,
  securitySubTab: 'logs' | 'reports' | 'social',
  infraSubTab: 'dedicated' | 'licenses' | 'store' | 'ads',
  opsSubTab: 'broadcast' | 'tools'
): Record<AdminModuleTabId, string> {
  return {
    overview: t(language, 'adminOverviewTab'),
    system: t(language, 'adminSystemTab'),
    users: t(language, 'adminUsersTab'),
    servers: t(language, 'adminServersTab'),
    security:
      securitySubTab === 'reports'
        ? `${t(language, 'adminReportsTab')} (5651)`
        : securitySubTab === 'social'
          ? t(language, 'socialModerationTab')
          : 'Canlı Akış & Denetim',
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
}
