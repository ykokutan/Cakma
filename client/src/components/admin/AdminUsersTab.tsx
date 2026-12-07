import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Radio,
  Search,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import type { AdminTier, User } from '../../types';
import type { AdminDashboardData, RequestAdminDialogFn } from './adminTypes';
import { authFetch } from '../../utils/authFetch';
import { AdminUserDetailDrawer } from './users/AdminUserDetailDrawer';
import { AdminUserTableRow } from './users/AdminUserTableRow';

interface AdminUsersTabProps {
  adminData: AdminDashboardData | null;
  onlineUsers: User[];
  currentServerHost: string;
  fetchAdminData: () => void;
  onChangeRole: (targetUsername: string, newRole: 'admin' | 'user') => void;
  onSetAdminTier?: (targetUsername: string, adminTier: AdminTier) => void;
  canManageRoles?: boolean;
  initialInspectUsername?: string | null;
  onKickUser: (targetSocketId: string, reason?: string) => void;
  onUpdateWallet: (targetUsername: string, amount: number, mode?: 'set' | 'add') => void;
  onBanUser: (targetUsername: string, reason?: string, durationMinutes?: number) => void;
  onUnbanUser: (targetUsername: string) => void;
  onResetUser2fa: (targetUsername: string) => void;
  onResetUserPassword: (targetUsername: string, newPassword: string) => void;
  onBanIp: (ip: string, reason?: string, durationMinutes?: number) => void;
  onClearConnectionLogs: () => void;
  onRequestDialog: RequestAdminDialogFn;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const USERS_PER_PAGE = 15;

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({
  adminData,
  onlineUsers,
  currentServerHost,
  fetchAdminData,
  onChangeRole,
  onSetAdminTier,
  canManageRoles = true,
  initialInspectUsername,
  onKickUser,
  onUpdateWallet,
  onBanUser,
  onUnbanUser,
  onResetUser2fa,
  onResetUserPassword,
  onBanIp,
  onClearConnectionLogs,
  onRequestDialog,
  onNotify,
}) => {
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'online' | 'banned' | 'admin'>('all');
  const [page, setPage] = useState(1);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [inspectedUsername, setInspectedUsername] = useState<string | null>(initialInspectUsername || null);
  useEffect(() => {
    if (initialInspectUsername) setInspectedUsername(initialInspectUsername);
  }, [initialInspectUsername]);
  const [drawerTab, setDrawerTab] = useState<'summary' | 'sessions' | 'connections' | 'activity'>('summary');
  const [revokingSocketId, setRevokingSocketId] = useState<string | null>(null);

  const allUsers = adminData?.registeredUsers || [];
  const filteredUsers = useMemo(() => {
    return allUsers.filter((u) => {
      const isOnline = onlineUsers.some((o) => o.username.toLowerCase() === u.username.toLowerCase());
      if (userFilter === 'online' && !isOnline) return false;
      if (userFilter === 'banned' && !u.isBanned) return false;
      if (userFilter === 'admin' && u.role !== 'admin') return false;
      if (userSearchQuery.trim()) {
        const q = userSearchQuery.toLowerCase();
        return u.username.toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [allUsers, onlineUsers, userFilter, userSearchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedUsers = filteredUsers.slice((safePage - 1) * USERS_PER_PAGE, safePage * USERS_PER_PAGE);

  useEffect(() => {
    setPage(1);
  }, [userSearchQuery, userFilter]);

  const toggleSelectUser = (username: string) => {
    setSelectedUsers((prev) =>
      prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username]
    );
  };

  const pageUsernames = paginatedUsers.map((u) => u.username);
  const allPageSelected = pageUsernames.length > 0 && pageUsernames.every((u) => selectedUsers.includes(u));

  const toggleSelectPage = () => {
    if (allPageSelected) {
      setSelectedUsers((prev) => prev.filter((u) => !pageUsernames.includes(u)));
    } else {
      setSelectedUsers((prev) => Array.from(new Set([...prev, ...pageUsernames])));
    }
  };

  const handleRevokeSession = async (socketId: string) => {
    setRevokingSocketId(socketId);
    try {
      const res = await authFetch(currentServerHost, `/api/admin/sessions/${encodeURIComponent(socketId)}/revoke`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        onNotify('success', data.revoked ? 'Oturum başarıyla sonlandırıldı.' : 'Oturum zaten kapalıydı.');
        fetchAdminData();
      } else {
        onKickUser(socketId, 'Yönetici tarafından oturum sonlandırıldı.');
      }
    } catch {
      onKickUser(socketId, 'Yönetici tarafından oturum sonlandırıldı.');
    } finally {
      setRevokingSocketId(null);
    }
  };

  const handleBulkForceLogout = () => {
    if (selectedUsers.length === 0) return;
    onRequestDialog({
      type: 'confirm',
      title: `Toplu Oturum Kapatma (${selectedUsers.length} Kullanıcı)`,
      description: 'Seçili tüm kullanıcıların aktif bağlantıları kesilecek. Devam edilsin mi?',
      confirmLabel: 'Oturumları Kapat',
      tone: 'amber',
      onConfirm: async () => {
        let total = 0;
        for (const uname of selectedUsers) {
          try {
            const res = await authFetch(currentServerHost, `/api/admin/users/${encodeURIComponent(uname)}/force-logout`, { method: 'POST' });
            const data = await res.json().catch(() => null);
            total += data?.disconnected || 0;
          } catch {
            // ignore individual logout failure
          }
        }
        onNotify('success', `${selectedUsers.length} kullanıcı için toplam ${total} oturum sonlandırıldı.`);
        setSelectedUsers([]);
        fetchAdminData();
      },
    });
  };

  const inspectedAccount = useMemo(
    () => (inspectedUsername ? allUsers.find((u) => u.username.toLowerCase() === inspectedUsername.toLowerCase()) || null : null),
    [allUsers, inspectedUsername]
  );
  const inspectedOnlineUser = useMemo(
    () => (inspectedUsername ? onlineUsers.find((o) => o.username.toLowerCase() === inspectedUsername.toLowerCase()) || null : null),
    [onlineUsers, inspectedUsername]
  );
  const inspectedSessions = useMemo(
    () => (inspectedUsername ? (adminData?.activeSessions || []).filter((s) => s.username.toLowerCase() === inspectedUsername.toLowerCase()) : []),
    [adminData?.activeSessions, inspectedUsername]
  );
  const inspectedConnectionLogs = useMemo(
    () => (inspectedUsername ? (adminData?.connectionLogs || []).filter((c) => c.username.toLowerCase() === inspectedUsername.toLowerCase()) : []),
    [adminData?.connectionLogs, inspectedUsername]
  );
  const inspectedLicenses = useMemo(
    () => (inspectedUsername ? (adminData?.issuedLicenses || []).filter((l) => (l.assignedUsername || '').toLowerCase() === inspectedUsername.toLowerCase()) : []),
    [adminData?.issuedLicenses, inspectedUsername]
  );
  const inspectedAuditLogs = useMemo(
    () => (inspectedUsername ? (adminData?.auditLogs || []).filter((log) => log.details.toLowerCase().includes(inspectedUsername.toLowerCase())) : []),
    [adminData?.auditLogs, inspectedUsername]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            Kayıtlı Kullanıcı Hesapları ({filteredUsers.length} / {allUsers.length})
          </h3>
          <span className="text-[11px] text-white/40">Yetki, bakiye, şifre sıfırlama, toplu işlem ve oturum yönetimi</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearchQuery}
              onChange={(e) => setUserSearchQuery(e.target.value)}
              placeholder="Kullanıcı veya e-posta ara..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder:text-white/30 outline-none focus:ring-1 focus:ring-amber-500 w-48"
            />
          </div>
          <div className="flex bg-white/5 p-0.5 rounded-xl border border-white/10 text-[11px]">
            {(
              [
                { id: 'all', label: 'Tümü' },
                { id: 'online', label: 'Çevrimiçi' },
                { id: 'admin', label: 'Admin' },
                { id: 'banned', label: 'Yasaklı' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setUserFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${userFilter === f.id ? 'bg-amber-500 text-black' : 'text-white/60 hover:text-white'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {selectedUsers.length > 0 && (
        <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 animate-fade-in">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
            <CheckSquare className="w-4 h-4 text-amber-400" />
            <span>{selectedUsers.length} kullanıcı seçili</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={handleBulkForceLogout} className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 text-xs font-semibold flex items-center gap-1">
              <LogOut className="w-3.5 h-3.5" />
              Toplu Çıkış
            </button>
            <button
              type="button"
              onClick={() =>
                onRequestDialog({
                  type: 'edit_wallet',
                  targets: selectedUsers,
                  onSubmit: (amount, mode) => {
                    selectedUsers.forEach((u) => onUpdateWallet(u, amount, mode));
                    onNotify('success', `${selectedUsers.length} kullanıcının bakiyesi güncellendi.`);
                    setSelectedUsers([]);
                  },
                })
              }
              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 text-xs font-semibold flex items-center gap-1"
            >
              <Wallet className="w-3.5 h-3.5" />
              Toplu Bakiye
            </button>
            <button
              type="button"
              onClick={() =>
                onRequestDialog({
                  type: 'ban_user',
                  targets: selectedUsers,
                  onSubmit: (reason, mins) => {
                    selectedUsers.forEach((u) => onBanUser(u, reason, mins));
                    onNotify('success', `${selectedUsers.length} kullanıcı yasaklandı.`);
                    setSelectedUsers([]);
                  },
                })
              }
              className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 text-xs font-semibold flex items-center gap-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Toplu Yasakla
            </button>
            <button type="button" onClick={() => setSelectedUsers([])} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white/75 text-xs font-semibold">
              Temizle
            </button>
          </div>
        </div>
      )}

      {inspectedUsername && inspectedAccount && (
        <AdminUserDetailDrawer
          inspectedAccount={inspectedAccount}
          inspectedOnlineUser={inspectedOnlineUser}
          inspectedSessions={inspectedSessions}
          inspectedConnectionLogs={inspectedConnectionLogs}
          inspectedLicenses={inspectedLicenses}
          inspectedAuditLogs={inspectedAuditLogs}
          drawerTab={drawerTab}
          setDrawerTab={setDrawerTab}
          revokingSocketId={revokingSocketId}
          onClose={() => setInspectedUsername(null)}
          onRevokeSession={handleRevokeSession}
          onRequestDialog={onRequestDialog}
          onUpdateWallet={onUpdateWallet}
          onResetUserPassword={onResetUserPassword}
          onResetUser2fa={onResetUser2fa}
          onChangeRole={onChangeRole}
          onUnbanUser={onUnbanUser}
          onBanUser={onBanUser}
          onBanIp={onBanIp}
          onClearConnectionLogs={onClearConnectionLogs}
        />
      )}

      <div className="rounded-2xl border border-white/10 overflow-x-auto bg-white/[0.02]">
        <table className="w-full text-left text-xs text-white/80">
          <thead className="bg-white/5 text-[11px] font-semibold text-white/40 uppercase border-b border-white/10">
            <tr>
              <th className="px-3 py-3 w-8">
                <input type="checkbox" checked={allPageSelected} onChange={toggleSelectPage} className="rounded border-white/25 bg-black/40 text-amber-500" title="Bu sayfadakileri seç" />
              </th>
              <th className="px-4 py-3">Kullanıcı</th>
              <th className="px-4 py-3">E-Posta</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Bakiye</th>
              <th className="px-4 py-3">Durum</th>
              <th className="px-4 py-3 text-right">Kontroller</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {paginatedUsers.map((u) => {
              const onlineUser = onlineUsers.find((o) => o.username.toLowerCase() === u.username.toLowerCase());
              return (
                <AdminUserTableRow
                  key={u.id}
                  user={u}
                  onlineUser={onlineUser}
                  isSelected={selectedUsers.includes(u.username)}
                  isInspected={inspectedUsername?.toLowerCase() === u.username.toLowerCase()}
                  canManageRoles={canManageRoles}
                  onToggleSelect={toggleSelectUser}
                  onToggleInspect={(uname) => setInspectedUsername((prev) => (prev?.toLowerCase() === uname.toLowerCase() ? null : uname))}
                  onChangeRole={onChangeRole}
                  onSetAdminTier={onSetAdminTier}
                  onUpdateWallet={onUpdateWallet}
                  onResetUserPassword={onResetUserPassword}
                  onResetUser2fa={onResetUser2fa}
                  onBanUser={onBanUser}
                  onUnbanUser={onUnbanUser}
                  onKickUser={onKickUser}
                  onRequestDialog={onRequestDialog}
                />
              );
            })}
            {paginatedUsers.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-white/40">Eşleşen kullanıcı bulunamadı.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-white/60">
          <span>Sayfa <b className="text-white">{safePage}</b> / {totalPages} ({filteredUsers.length} kayıt)</span>
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 flex items-center gap-1">
              <ChevronLeft className="w-3.5 h-3.5" />
              Önceki
            </button>
            <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 flex items-center gap-1">
              Sonraki
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="p-4 rounded-2xl ios-glass-card border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
              Canlı Oturum Gezgini ({adminData?.activeSessions?.length || 0})
            </h4>
            <p className="text-[11px] text-white/45">Şu anda sunucuya bağlı tüm aktif soket oturumları</p>
          </div>
        </div>
        {(adminData?.activeSessions || []).length === 0 ? (
          <div className="text-xs text-white/40 py-2">Aktif oturum bulunmuyor.</div>
        ) : (
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
            {(adminData?.activeSessions || []).map((sess) => (
              <div key={sess.socketId} className="p-2.5 rounded-xl bg-black/30 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="font-bold text-white shrink-0">{sess.username}</span>
                  <span className="font-mono text-amber-300 shrink-0">{sess.ip}</span>
                  <span className="text-white/45 truncate" title={sess.userAgent}>{sess.userAgent}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-mono text-white/40">{new Date(sess.connectedAt).toLocaleTimeString('tr-TR')}</span>
                  <button
                    type="button"
                    disabled={revokingSocketId === sess.socketId}
                    onClick={() => handleRevokeSession(sess.socketId)}
                    className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white text-[10px] font-semibold transition disabled:opacity-50"
                  >
                    Oturumu Kapat
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
