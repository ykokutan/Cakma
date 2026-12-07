import React from 'react';
import { FileText, Key, X } from 'lucide-react';
import { AvatarView } from '../../AvatarView';
import type { AuditLog, IssuedLicense, User, UserConnectionRecord } from '../../../types';
import type { AdminActiveSession, AdminRegisteredUser, RequestAdminDialogFn } from '../adminTypes';

export interface AdminUserDetailDrawerProps {
  inspectedAccount: AdminRegisteredUser;
  inspectedOnlineUser: User | null;
  inspectedSessions: AdminActiveSession[];
  inspectedConnectionLogs: UserConnectionRecord[];
  inspectedLicenses: IssuedLicense[];
  inspectedAuditLogs: AuditLog[];
  drawerTab: 'summary' | 'sessions' | 'connections' | 'activity';
  setDrawerTab: (tab: 'summary' | 'sessions' | 'connections' | 'activity') => void;
  revokingSocketId: string | null;
  onClose: () => void;
  onRevokeSession: (socketId: string) => void;
  onRequestDialog: RequestAdminDialogFn;
  onUpdateWallet: (targetUsername: string, amount: number, mode?: 'set' | 'add') => void;
  onResetUserPassword: (targetUsername: string, newPassword: string) => void;
  onResetUser2fa: (targetUsername: string) => void;
  onChangeRole: (targetUsername: string, newRole: 'admin' | 'user') => void;
  onUnbanUser: (targetUsername: string) => void;
  onBanUser: (targetUsername: string, reason?: string, durationMinutes?: number) => void;
  onBanIp: (ip: string, reason?: string, durationMinutes?: number) => void;
  onClearConnectionLogs: () => void;
}

export const AdminUserDetailDrawer: React.FC<AdminUserDetailDrawerProps> = ({
  inspectedAccount,
  inspectedOnlineUser,
  inspectedSessions,
  inspectedConnectionLogs,
  inspectedLicenses,
  inspectedAuditLogs,
  drawerTab,
  setDrawerTab,
  revokingSocketId,
  onClose,
  onRevokeSession,
  onRequestDialog,
  onUpdateWallet,
  onResetUserPassword,
  onResetUser2fa,
  onChangeRole,
  onUnbanUser,
  onBanUser,
  onBanIp,
  onClearConnectionLogs,
}) => (
  <div className="p-4 rounded-2xl ios-glass-card border border-teal-400/35 space-y-4 animate-fade-in">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-11 h-11 rounded-2xl bg-white/10 overflow-hidden shrink-0 flex items-center justify-center">
          <AvatarView avatar={inspectedAccount.avatar} alt={inspectedAccount.username} fallback="👤" className="w-full h-full object-cover" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm font-bold text-white truncate">@{inspectedAccount.username}</h4>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                inspectedAccount.role === 'admin' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-blue-500/15 text-blue-300'
              }`}
            >
              {inspectedAccount.role === 'admin' ? 'YÖNETİCİ' : 'KULLANICI'}
            </span>
            {inspectedAccount.isBanned && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold">YASAKLI</span>
            )}
            <span className={`text-[11px] font-medium ${inspectedOnlineUser ? 'text-emerald-400' : 'text-white/40'}`}>
              {inspectedOnlineUser ? '● Çevrimiçi' : '○ Çevrimdışı'}
            </span>
          </div>
          <div className="text-[11px] text-white/50 truncate">
            {inspectedAccount.email || 'E-posta yok'} • Kayıt: {inspectedAccount.createdAt || '-'}
          </div>
        </div>
      </div>

      <button type="button" onClick={onClose} className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-white/60 hover:text-white transition" title="Çekmeceyi Kapat">
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="flex flex-wrap gap-1.5 bg-black/30 p-1 rounded-xl border border-white/10 text-[11px]">
      {(
        [
          { id: 'summary', label: 'Özet & İşlemler' },
          { id: 'sessions', label: `Aktif Oturumlar (${inspectedSessions.length})` },
          { id: 'connections', label: `IP Geçmişi (${inspectedConnectionLogs.length})` },
          { id: 'activity', label: `Lisans (${inspectedLicenses.length}) & Log (${inspectedAuditLogs.length})` },
        ] as const
      ).map((dt) => (
        <button
          key={dt.id}
          type="button"
          onClick={() => setDrawerTab(dt.id)}
          className={`px-3 py-1 rounded-lg font-semibold transition ${drawerTab === dt.id ? 'bg-teal-500 text-black' : 'text-white/65 hover:text-white'}`}
        >
          {dt.label}
        </button>
      ))}
    </div>

    {drawerTab === 'summary' && (
      <div className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
            <div className="text-[10px] text-white/40">Bakiye</div>
            <div className="font-mono font-bold text-emerald-400 mt-0.5">₺{inspectedAccount.walletBalance ?? 0}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
            <div className="text-[10px] text-white/40">2FA Koruması</div>
            <div className="font-semibold text-white mt-0.5">{inspectedAccount.twoFactorEnabled ? 'Açık (TOTP)' : 'Kapalı'}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
            <div className="text-[10px] text-white/40">Aktif Oturum</div>
            <div className="font-semibold text-teal-300 mt-0.5">{inspectedSessions.length} soket</div>
          </div>
          <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
            <div className="text-[10px] text-white/40">Lisanslar</div>
            <div className="font-semibold text-amber-300 mt-0.5">{inspectedLicenses.length} adet</div>
          </div>
        </div>

        {inspectedAccount.isBanned && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
            <b>Yasaklama Sebebi:</b> {inspectedAccount.bannedReason || 'Belirtilmemiş'}
            {inspectedAccount.bannedUntil && (
              <span className="ml-2 text-rose-300/80">(Bitiş: {new Date(inspectedAccount.bannedUntil).toLocaleString('tr-TR')})</span>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onRequestDialog({
                type: 'edit_wallet',
                targets: [inspectedAccount.username],
                currentBalance: inspectedAccount.walletBalance ?? 0,
                onSubmit: (amt, mode) => onUpdateWallet(inspectedAccount.username, amt, mode),
              })
            }
            className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold"
          >
            Bakiye Düzenle
          </button>
          <button
            type="button"
            onClick={() =>
              onRequestDialog({
                type: 'reset_password',
                username: inspectedAccount.username,
                onSubmit: (pw) => onResetUserPassword(inspectedAccount.username, pw),
              })
            }
            className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold"
          >
            Şifre Sıfırla
          </button>
          {inspectedAccount.twoFactorEnabled && (
            <button
              type="button"
              onClick={() =>
                onRequestDialog({
                  type: 'confirm',
                  title: '2FA Korumasını Sıfırla',
                  description: `${inspectedAccount.username} kullanıcısının 2FA korumasını sıfırlamak istediğinize emin misiniz?`,
                  confirmLabel: '2FA Sıfırla',
                  tone: 'amber',
                  onConfirm: () => onResetUser2fa(inspectedAccount.username),
                })
              }
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold"
            >
              2FA Sıfırla
            </button>
          )}
          <button
            type="button"
            onClick={() => onChangeRole(inspectedAccount.username, inspectedAccount.role === 'admin' ? 'user' : 'admin')}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
          >
            {inspectedAccount.role === 'admin' ? 'Standart Yap' : 'Yönetici Yap'}
          </button>
          {inspectedAccount.isBanned ? (
            <button
              type="button"
              onClick={() => onUnbanUser(inspectedAccount.username)}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-xs font-bold"
            >
              Yasağı Kaldır
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onRequestDialog({
                  type: 'ban_user',
                  targets: [inspectedAccount.username],
                  onSubmit: (reason, mins) => onBanUser(inspectedAccount.username, reason, mins),
                })
              }
              className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-xs font-bold"
            >
              Hesabı Yasakla
            </button>
          )}
        </div>
      </div>
    )}

    {drawerTab === 'sessions' && (
      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
        {inspectedSessions.length === 0 ? (
          <div className="text-xs text-white/40 py-2">Bu kullanıcıya ait aktif oturum yok.</div>
        ) : (
          inspectedSessions.map((sess) => (
            <div key={sess.socketId} className="p-2.5 rounded-xl bg-black/30 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="font-mono text-amber-300 shrink-0">{sess.ip}</span>
                <span className="text-white/55 truncate" title={sess.userAgent}>{sess.userAgent}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-mono text-white/40">{new Date(sess.connectedAt).toLocaleTimeString('tr-TR')}</span>
                <button
                  type="button"
                  disabled={revokingSocketId === sess.socketId}
                  onClick={() => onRevokeSession(sess.socketId)}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white text-[10px] font-semibold transition disabled:opacity-50"
                >
                  {revokingSocketId === sess.socketId ? 'Kapatılıyor...' : 'Oturumu Sonlandır'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    )}

    {drawerTab === 'connections' && (
      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-[11px] text-white/45">Son bağlantılar, cihaz bilgisi ve IP adresleri</span>
          {inspectedConnectionLogs.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onRequestDialog({
                  type: 'confirm',
                  title: 'Bağlantı Geçmişini Temizle',
                  description: 'Tüm bağlantı ve IP geçmişini temizlemek istediğinize emin misiniz?',
                  confirmLabel: 'Tüm Logları Temizle',
                  tone: 'danger',
                  onConfirm: onClearConnectionLogs,
                })
              }
              className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-300 hover:text-white border border-rose-500/30 text-[10px] font-semibold transition"
            >
              Tüm Logları Temizle
            </button>
          )}
        </div>
        {inspectedConnectionLogs.length === 0 ? (
          <div className="text-xs text-white/40 py-2">Bu kullanıcıya ait kayıtlı bağlantı geçmişi bulunamadı.</div>
        ) : (
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
            {inspectedConnectionLogs.slice(0, 25).map((log) => (
              <div key={log.id} className="p-2.5 rounded-xl bg-black/30 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${log.status === 'online' ? 'bg-emerald-400' : 'bg-white/25'}`} />
                  <span className="font-mono font-bold text-amber-300 shrink-0">{log.ip}</span>
                  <span className="text-white/50 truncate" title={log.userAgent}>{log.userAgent || 'Bilinmeyen Cihaz'}</span>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-white/45 shrink-0 font-mono">
                  <span>Giriş: {log.connectedAt}</span>
                  {log.disconnectedAt && <span>Çıkış: {log.disconnectedAt}</span>}
                  <button
                    type="button"
                    onClick={() =>
                      onRequestDialog({
                        type: 'ban_ip',
                        ip: log.ip,
                        defaultReason: `${inspectedAccount.username} üzerinden engellendi`,
                        onSubmit: (reason, mins) => onBanIp(log.ip, reason, mins),
                      })
                    }
                    className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-sans font-semibold transition"
                  >
                    IP Engelle
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )}

    {drawerTab === 'activity' && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
          <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
            <Key className="w-3.5 h-3.5" />
            Atanan Lisanslar ({inspectedLicenses.length})
          </div>
          {inspectedLicenses.length === 0 ? (
            <div className="text-xs text-white/40 py-2">Kullanıcıya atanmış lisans yok.</div>
          ) : (
            inspectedLicenses.map((lic) => (
              <div key={lic.id} className="p-2.5 rounded-xl bg-black/30 border border-white/5 text-xs space-y-0.5">
                <div className="font-semibold text-white flex items-center justify-between">
                  <span>{lic.licensee}</span>
                  <span className="text-[10px] font-mono text-amber-300">{lic.maxSlots} Slot • {lic.tier}</span>
                </div>
                <div className="text-[10px] text-white/45 font-mono truncate">{lic.licenseKey}</div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
          <div className="text-[11px] font-bold text-teal-300 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            İlgili Denetim Günlükleri ({inspectedAuditLogs.length})
          </div>
          {inspectedAuditLogs.length === 0 ? (
            <div className="text-xs text-white/40 py-2">Kullanıcıyla ilgili son log yok.</div>
          ) : (
            inspectedAuditLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="p-2 rounded-xl bg-black/30 border border-white/5 text-[11px] space-y-0.5">
                <div className="flex items-center justify-between text-[10px] font-mono text-white/40">
                  <span className="text-teal-300 font-bold">{log.action}</span>
                  <span>{log.timestamp}</span>
                </div>
                <div className="text-white/75 break-words">{log.details}</div>
              </div>
            ))
          )}
        </div>
      </div>
    )}
  </div>
);
