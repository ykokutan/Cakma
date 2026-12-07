import React from 'react';
import { Eye } from 'lucide-react';
import { AvatarView } from '../../AvatarView';
import type { AdminTier, User } from '../../../types';
import { ADMIN_TIER_META, resolveClientAdminTier } from '../../../utils/adminPermissions';
import type { AdminRegisteredUser, RequestAdminDialogFn } from '../adminTypes';

export interface AdminUserTableRowProps {
  user: AdminRegisteredUser;
  onlineUser: User | undefined;
  isSelected: boolean;
  isInspected: boolean;
  canManageRoles: boolean;
  onToggleSelect: (username: string) => void;
  onToggleInspect: (username: string) => void;
  onChangeRole: (targetUsername: string, newRole: 'admin' | 'user') => void;
  onSetAdminTier?: (targetUsername: string, adminTier: AdminTier) => void;
  onUpdateWallet: (targetUsername: string, amount: number, mode?: 'set' | 'add') => void;
  onResetUserPassword: (targetUsername: string, newPassword: string) => void;
  onResetUser2fa: (targetUsername: string) => void;
  onBanUser: (targetUsername: string, reason?: string, durationMinutes?: number) => void;
  onUnbanUser: (targetUsername: string) => void;
  onKickUser: (targetSocketId: string, reason?: string) => void;
  onRequestDialog: RequestAdminDialogFn;
}

export const AdminUserTableRow: React.FC<AdminUserTableRowProps> = ({
  user: u,
  onlineUser,
  isSelected,
  isInspected,
  canManageRoles,
  onToggleSelect,
  onToggleInspect,
  onChangeRole,
  onSetAdminTier,
  onUpdateWallet,
  onResetUserPassword,
  onResetUser2fa,
  onBanUser,
  onUnbanUser,
  onKickUser,
  onRequestDialog,
}) => {
  const isOnline = !!onlineUser;
  const effTier = resolveClientAdminTier(u) || 'super_admin';
  const meta = ADMIN_TIER_META[effTier];
  const tierCls =
    meta.tone === 'amber'
      ? 'bg-amber-500/15 text-amber-200 border-amber-400/35'
      : meta.tone === 'sky'
      ? 'bg-sky-500/15 text-sky-200 border-sky-400/35'
      : 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35';

  return (
    <tr className={`hover:bg-white/[0.03] transition ${u.isBanned ? 'bg-rose-500/[0.04]' : isSelected ? 'bg-amber-500/[0.06]' : ''}`}>
      <td className="px-3 py-3 align-middle">
        <input type="checkbox" checked={isSelected} onChange={() => onToggleSelect(u.username)} className="rounded border-white/25 bg-black/40 text-amber-500" />
      </td>
      <td className="px-4 py-3 align-middle">
        <div className="flex items-center gap-2.5 min-w-[155px]">
          <div className="w-8 h-8 rounded-xl bg-white/10 overflow-hidden shrink-0 flex items-center justify-center">
            <AvatarView avatar={u.avatar} alt={u.username} fallback="👤" className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-white flex items-center gap-1.5">
              <span className="truncate">{u.username}</span>
              {u.isBanned && (
                <span className="px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[9px] font-bold shrink-0">YASAKLI</span>
              )}
            </div>
            <div className="text-[10px] text-white/35">Kayıt: {u.createdAt || '-'}</div>
          </div>
        </div>
      </td>
      <td className="px-4 py-3 align-middle text-white/50 max-w-[190px] truncate" title={u.email}>{u.email}</td>
      <td className="px-4 py-3 align-middle whitespace-nowrap">
        {u.role === 'admin' ? (
          <div className="inline-flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold text-[10px] border border-amber-500/30">YÖNETİCİ</span>
            {canManageRoles && onSetAdminTier ? (
              <select
                aria-label={`${u.username} yönetici profili`}
                value={effTier}
                onChange={(e) => onSetAdminTier(u.username, e.target.value as AdminTier)}
                className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold bg-[#0c111e] outline-none ${tierCls}`}
              >
                <option value="super_admin">Süper Admin</option>
                <option value="operator">Operatör</option>
                <option value="moderator">Moderatör</option>
              </select>
            ) : (
              <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${tierCls}`}>{meta.shortLabel}</span>
            )}
          </div>
        ) : (
          <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 font-medium text-[10px]">KULLANICI</span>
        )}
      </td>
      <td className="px-4 py-3 align-middle whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-bold text-emerald-400">₺{u.walletBalance ?? 0}</span>
          <button
            type="button"
            onClick={() =>
              onRequestDialog({
                type: 'edit_wallet',
                targets: [u.username],
                currentBalance: u.walletBalance ?? 0,
                onSubmit: (amt, mode) => onUpdateWallet(u.username, amt, mode),
              })
            }
            className="px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 text-[10px] font-semibold transition"
            title="Bakiyeyi Düzenle"
          >
            Düzenle
          </button>
        </div>
      </td>
      <td className="px-4 py-3 align-middle whitespace-nowrap">
        <span className={`inline-flex items-center gap-1.5 text-[11px] ${isOnline ? 'text-emerald-400' : 'text-white/30'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-white/30'}`} />
          {isOnline ? 'Çevrimiçi' : 'Çevrimdışı'}
        </span>
      </td>
      <td className="px-3 py-3 align-middle text-right min-w-[240px]">
        <div className="inline-flex items-center justify-end gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => onToggleInspect(u.username)}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition border flex items-center gap-1 whitespace-nowrap ${
              isInspected ? 'bg-teal-500/25 border-teal-400/50 text-teal-200' : 'bg-white/5 hover:bg-white/15 border-white/10 text-white/80'
            }`}
            title="Kullanıcı Detay Çekmecesini Aç (Oturumlar, IP, Lisans, Log)"
          >
            <Eye className="w-3 h-3" />
            Detay
          </button>

          {canManageRoles &&
            (u.role === 'admin' ? (
              <button type="button" onClick={() => onChangeRole(u.username, 'user')} className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-medium transition whitespace-nowrap">
                Standart Yap
              </button>
            ) : (
              <button type="button" onClick={() => onChangeRole(u.username, 'admin')} className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black text-[10px] font-bold transition border border-amber-500/30 whitespace-nowrap">
                Yönetici Yap
              </button>
            ))}

          <button
            type="button"
            onClick={() => onRequestDialog({ type: 'reset_password', username: u.username, onSubmit: (pw) => onResetUserPassword(u.username, pw) })}
            className="px-2 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 text-[10px] font-semibold transition border border-indigo-500/20 whitespace-nowrap"
            title="Şifre Sıfırla"
          >
            Şifre
          </button>

          {u.twoFactorEnabled && (
            <button
              type="button"
              onClick={() =>
                onRequestDialog({
                  type: 'confirm',
                  title: '2FA Korumasını Sıfırla',
                  description: `${u.username} kullanıcısının 2FA korumasını sıfırlamak istediğinize emin misiniz?`,
                  confirmLabel: '2FA Sıfırla',
                  tone: 'amber',
                  onConfirm: () => onResetUser2fa(u.username),
                })
              }
              className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 text-[10px] font-semibold transition border border-amber-500/20 whitespace-nowrap"
              title="2FA Sıfırla"
            >
              2FA Sıfırla
            </button>
          )}

          {u.isBanned ? (
            <button type="button" onClick={() => onUnbanUser(u.username)} className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[10px] font-bold transition border border-emerald-500/30 whitespace-nowrap">
              Yasağı Kaldır
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onRequestDialog({ type: 'ban_user', targets: [u.username], onSubmit: (reason, mins) => onBanUser(u.username, reason, mins) })}
              className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white text-[10px] font-bold transition border border-rose-500/30 whitespace-nowrap"
            >
              Yasakla
            </button>
          )}

          {isOnline && onlineUser && (
            <button
              type="button"
              onClick={() => onRequestDialog({ type: 'kick_user', username: u.username, onSubmit: (reason) => onKickUser(onlineUser.id, reason) })}
              className="px-2 py-1 rounded-lg bg-red-500/20 hover:bg-red-500 text-red-300 hover:text-white text-[10px] font-medium transition whitespace-nowrap"
              title="Anlık Bağlantıyı Kes"
            >
              At
            </button>
          )}
        </div>
      </td>
    </tr>
  );
};
