import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Cpu,
  FileText,
  HardDrive,
  RefreshCw,
  Search,
  Server,
  Shield,
  Sliders,
  User as UserIcon,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { AdminTier } from '../../types';
import { hasClientAdminPermission, type ClientAdminPermission } from '../../utils/adminPermissions';
import type { AdminRegisteredUser } from './adminTypes';

export type AdminModuleTabId =
  | 'overview'
  | 'system'
  | 'users'
  | 'servers'
  | 'security'
  | 'infra'
  | 'ops';

export type SystemSectionNav = 'general' | 'security' | 'email' | 'media' | 'backup' | 'revisions';

export interface AdminPaletteCommand {
  id: string;
  label: string;
  group: 'Modüller' | 'Sistem Alt Sayfaları' | 'Hızlı Operasyonlar';
  requiredPerm?: ClientAdminPermission;
  keywords: string;
  badge?: string;
  onExecute: () => void;
}

export function filterPaletteCommandsForTier(
  commands: AdminPaletteCommand[],
  adminTier: AdminTier | null,
  query: string
): AdminPaletteCommand[] {
  const q = query.trim().toLowerCase();
  const userLike = adminTier ? { role: 'admin' as const, adminTier } : null;
  return commands.filter((cmd) => {
    if (cmd.requiredPerm && !hasClientAdminPermission(userLike, cmd.requiredPerm)) {
      return false;
    }
    if (!q) return true;
    return (
      cmd.label.toLowerCase().includes(q) ||
      cmd.group.toLowerCase().includes(q) ||
      cmd.keywords.toLowerCase().includes(q)
    );
  });
}

interface AdminCommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminTier: AdminTier | null;
  registeredUsers: AdminRegisteredUser[];
  maintenanceMode: boolean;
  onNavigateModule: (tab: AdminModuleTabId, subTab?: string) => void;
  onNavigateSystemSection: (sec: SystemSectionNav) => void;
  onInspectUser: (username: string) => void;
  onToggleMaintenance: () => void;
  onTriggerBackupNow: () => void;
  onRefreshData: () => void;
}

export const AdminCommandPaletteModal: React.FC<AdminCommandPaletteModalProps> = ({
  isOpen,
  onClose,
  adminTier,
  registeredUsers,
  maintenanceMode,
  onNavigateModule,
  onNavigateSystemSection,
  onInspectUser,
  onToggleMaintenance,
  onTriggerBackupNow,
  onRefreshData,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const commands: AdminPaletteCommand[] = useMemo(
    () => [
      {
        id: 'mod-overview',
        label: 'Genel Bakış & Hazır Bulunuşluk',
        group: 'Modüller',
        keywords: 'genel bakış sağlık metrik dashboard kokpit',
        onExecute: () => onNavigateModule('overview'),
      },
      {
        id: 'mod-system',
        label: 'Sistem Yapılandırma',
        group: 'Modüller',
        requiredPerm: 'manage_system_config',
        keywords: 'sistem ayarları konfigürasyon bakım mod smtp',
        onExecute: () => onNavigateModule('system'),
      },
      {
        id: 'mod-users',
        label: 'Kullanıcılar & Yetkiler',
        group: 'Modüller',
        requiredPerm: 'manage_users_moderation',
        keywords: 'kullanıcılar üye ban kick 2fa rol tier',
        onExecute: () => onNavigateModule('users'),
      },
      {
        id: 'mod-servers',
        label: 'Sunucular & Kanallar',
        group: 'Modüller',
        requiredPerm: 'manage_servers',
        keywords: 'sunucu kanal oluştur sil purge',
        onExecute: () => onNavigateModule('servers'),
      },
      {
        id: 'mod-security',
        label: 'Güvenlik, Canlı Loglar & 5651 Şikayetler',
        group: 'Modüller',
        requiredPerm: 'view_audit_logs',
        keywords: 'güvenlik canlı log denetim 5651 şikayet ihbar',
        onExecute: () => onNavigateModule('security', 'logs'),
      },
      {
        id: 'mod-reports',
        label: '5651 İçerik Şikayetleri',
        group: 'Modüller',
        requiredPerm: 'manage_reports',
        keywords: '5651 şikayet ihbar rapor',
        onExecute: () => onNavigateModule('security', 'reports'),
      },
      {
        id: 'mod-infra',
        label: 'Dedicated Düğümler, Lisanslar & Mağaza',
        group: 'Modüller',
        requiredPerm: 'manage_infrastructure',
        keywords: 'dedicated node lisans key mağaza fiyat',
        onExecute: () => onNavigateModule('infra'),
      },
      {
        id: 'mod-ads',
        label: 'Altyapı → Reklam & Sponsorluk Stüdyosu',
        group: 'Modüller',
        requiredPerm: 'manage_store',
        keywords: 'reklam sponsorluk adsense admob ads.txt kampanya ctr',
        onExecute: () => onNavigateModule('infra', 'ads'),
      },
      {
        id: 'mod-ops',
        label: 'Sistem Duyurusu & Disk / Raporlar',
        group: 'Modüller',
        requiredPerm: 'manage_broadcast',
        keywords: 'duyuru banner disk sqlite rapor',
        onExecute: () => onNavigateModule('ops'),
      },
      {
        id: 'sys-general',
        label: 'Sistem → Genel & Kayıt Politikası',
        group: 'Sistem Alt Sayfaları',
        requiredPerm: 'manage_system_config',
        keywords: 'kayıt davet cüzdan slowmode bakım giphy ai',
        onExecute: () => onNavigateSystemSection('general'),
      },
      {
        id: 'sys-security',
        label: 'Sistem → Güvenlik, 2FA & IP Ban',
        group: 'Sistem Alt Sayfaları',
        requiredPerm: 'manage_system_config',
        keywords: 'güvenlik 2fa brute force ip ban automod parola',
        onExecute: () => onNavigateSystemSection('security'),
      },
      {
        id: 'sys-email',
        label: 'Sistem → E-posta / SMTP & Mail Relay',
        group: 'Sistem Alt Sayfaları',
        requiredPerm: 'manage_system_config',
        keywords: 'smtp email mail relay doğrulama',
        onExecute: () => onNavigateSystemSection('email'),
      },
      {
        id: 'sys-media',
        label: 'Sistem → LiveKit SFU & TURN Medya',
        group: 'Sistem Alt Sayfaları',
        requiredPerm: 'manage_system_config',
        keywords: 'livekit sfu turn stun webrtc',
        onExecute: () => onNavigateSystemSection('media'),
      },
      {
        id: 'sys-backup',
        label: 'Sistem → Yedekleme, S3/R2, OAuth & Webhook',
        group: 'Sistem Alt Sayfaları',
        requiredPerm: 'manage_system_config',
        keywords: 'yedek s3 r2 oauth steam github google webhook bakım',
        onExecute: () => onNavigateSystemSection('backup'),
      },
      {
        id: 'sys-revs',
        label: 'Sistem → Revizyon Geçmişi & Geri Alma',
        group: 'Sistem Alt Sayfaları',
        requiredPerm: 'manage_system_config',
        keywords: 'revizyon rollback geri al geçmiş diff',
        onExecute: () => onNavigateSystemSection('revisions'),
      },
      {
        id: 'act-refresh',
        label: 'Konsol Verilerini Şimdi Yenile',
        group: 'Hızlı Operasyonlar',
        keywords: 'yenile refresh telemetri güncelle',
        onExecute: onRefreshData,
      },
      {
        id: 'act-maint',
        label: maintenanceMode ? 'Bakım Modunu Kapat (Normale Dön)' : 'Bakım Modunu Aç',
        group: 'Hızlı Operasyonlar',
        requiredPerm: 'manage_system_config',
        badge: maintenanceMode ? 'Aktif' : 'Kapalı',
        keywords: 'bakım modu maintenance aç kapat',
        onExecute: onToggleMaintenance,
      },
      {
        id: 'act-backup',
        label: 'Anlık Sunucu Yedeği Oluştur',
        group: 'Hızlı Operasyonlar',
        requiredPerm: 'manage_backups',
        keywords: 'yedek al snapshot oluştur backup',
        onExecute: onTriggerBackupNow,
      },
      {
        id: 'act-livelogs',
        label: 'Canlı Denetim Log Akışını Aç',
        group: 'Hızlı Operasyonlar',
        requiredPerm: 'view_audit_logs',
        keywords: 'canlı log stream denetim',
        onExecute: () => onNavigateModule('security', 'logs'),
      },
    ],
    [
      maintenanceMode,
      onNavigateModule,
      onNavigateSystemSection,
      onRefreshData,
      onToggleMaintenance,
      onTriggerBackupNow,
    ]
  );

  const visibleCommands = useMemo(
    () => filterPaletteCommandsForTier(commands, adminTier, query),
    [commands, adminTier, query]
  );

  const matchingUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    if (!hasClientAdminPermission(adminTier ? { role: 'admin', adminTier } : null, 'manage_users_moderation')) {
      return [];
    }
    return registeredUsers
      .filter((u) => u.username.toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q))
      .slice(0, 6);
  }, [query, registeredUsers, adminTier]);

  if (!isOpen) return null;

  const groupIcon = (group: AdminPaletteCommand['group']) => {
    if (group === 'Modüller') return <Activity className="w-3.5 h-3.5 text-amber-300" />;
    if (group === 'Sistem Alt Sayfaları') return <Sliders className="w-3.5 h-3.5 text-teal-300" />;
    return <Wrench className="w-3.5 h-3.5 text-indigo-300" />;
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-md flex items-start justify-center pt-[10vh] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Yönetici Komut Paleti"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[#0b0f1b]/98 border border-amber-400/35 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.9)] overflow-hidden animate-spring-in"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/[0.08] bg-black/40">
          <Search className="w-4 h-4 text-amber-300 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Modül, sistem ayarı, hızlı aksiyon veya kullanıcı adı ara..."
            className="flex-1 bg-transparent text-sm text-white placeholder-white/40 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-mono text-white/70 flex items-center gap-1"
          >
            <span>ESC</span>
            <X className="w-3 h-3" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2.5 space-y-3">
          {matchingUsers.length > 0 && (
            <div className="space-y-1">
              <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-amber-300/80 flex items-center gap-1.5">
                <Users className="w-3 h-3" />
                <span>Kullanıcı İncele</span>
              </div>
              {matchingUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    onInspectUser(u.username);
                    onClose();
                  }}
                  className="w-full px-3 py-2 rounded-xl hover:bg-amber-500/20 text-left text-xs flex items-center justify-between gap-2 transition"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <UserIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="font-semibold text-white truncate">{u.username}</span>
                    {u.email && <span className="text-[11px] text-white/45 truncate">{u.email}</span>}
                  </span>
                  <span className="text-[10px] text-amber-200 flex items-center gap-1 shrink-0">
                    <span>İncele</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </button>
              ))}
            </div>
          )}

          {(['Hızlı Operasyonlar', 'Modüller', 'Sistem Alt Sayfaları'] as const).map((grp) => {
            const items = visibleCommands.filter((c) => c.group === grp);
            if (items.length === 0) return null;
            return (
              <div key={grp} className="space-y-1">
                <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-white/40 flex items-center gap-1.5">
                  {groupIcon(grp)}
                  <span>{grp}</span>
                </div>
                {items.map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => {
                      cmd.onExecute();
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-white/[0.08] text-left text-xs text-white/85 hover:text-white flex items-center justify-between gap-2 transition"
                  >
                    <span className="flex items-center gap-2 truncate">
                      {cmd.id === 'act-refresh' ? (
                        <RefreshCw className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                      ) : cmd.id.startsWith('mod-server') ? (
                        <Server className="w-3.5 h-3.5 text-white/60 shrink-0" />
                      ) : cmd.id.startsWith('mod-sec') || cmd.id.startsWith('mod-rep') ? (
                        <Shield className="w-3.5 h-3.5 text-white/60 shrink-0" />
                      ) : cmd.id.startsWith('mod-infra') ? (
                        <Cpu className="w-3.5 h-3.5 text-white/60 shrink-0" />
                      ) : cmd.id.startsWith('sys-') ? (
                        <Sliders className="w-3.5 h-3.5 text-white/60 shrink-0" />
                      ) : cmd.id.startsWith('act-') ? (
                        <HardDrive className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-white/60 shrink-0" />
                      )}
                      <span className="font-medium truncate">{cmd.label}</span>
                    </span>
                    {cmd.badge && (
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold text-white/75 shrink-0">
                        {cmd.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            );
          })}

          {visibleCommands.length === 0 && matchingUsers.length === 0 && (
            <div className="py-10 text-center text-xs text-white/45">
              Aramanızla eşleşen komut veya kullanıcı bulunamadı.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
