import type { Socket } from 'socket.io';
import { z } from 'zod';
import type { AdminTier, Channel, IssuedLicense, Message, User } from '../types.js';
import type { BannedIpRecord } from '../storage.js';
import { type AdminPermission, isValidAdminTier, resolveAdminTier } from '../utils/adminPermissions.js';
import { isUserMemberOfServer } from '../utils/serverDiscovery.js';
import { isServerOwner } from '../utils/serverIdentity.js';
import { validateSocketPayload } from '../validation/index.js';
import { notifyDedicatedLicenseRevoked } from './dedicatedRoutes.js';
import type { SystemAdminSocketDeps } from './systemAdminSocketHandlers.js';

const generateLicensePayloadSchema = z.object({
  licensee: z.string().trim().max(120).optional(),
  maxSlots: z.coerce.number().int().min(2).max(50000).optional(),
  expireDays: z.coerce.number().int().min(-1).max(36500).optional(),
  tier: z.enum(['Starter', 'Pro', 'Enterprise']).optional(),
  assignedUsername: z.string().trim().max(64).optional(),
});

const revokeLicensePayloadSchema = z.object({
  licenseId: z.string().trim().min(1).max(160),
  reason: z.string().trim().max(500).optional(),
});

const activateLicensePayloadSchema = z.object({
  licenseId: z.string().trim().min(1).max(160),
});

export function registerSystemAdminUsersAndLicenses(
  socket: Socket,
  deps: SystemAdminSocketDeps,
  requireSocketAdminPerm: (perm: AdminPermission) => User | null
): void {
  const {
    io,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    auditLogs,
    connectionLogs,
    issuedLicenses,
    dedicatedServersRegistry,
    sanitizeText,
    checkServerPermission,
    saveAccounts,
    saveServers,
    saveConnectionLogs,
    saveAuditLogs,
    saveLicenses,
    saveChannelMessageBulkReplace,
    purgeLastNChannelMessages,
    deleteChannelMessagesCompletely,
    hashPasswordAsync,
    generateLicenseKey,
    sendAdminWebhook,
    emitUserUpdated,
    emitServerUpdatedToMembers,
    emitToServerMembers,
    emitToChannelAudience,
    addAuditLog,
    getClientIp,
    onSystemAnnouncement,
  } = deps;

  socket.on('admin_mute_all_voice', ({ channelId, muted }: { channelId: string; muted: boolean }) => {
    const requester = activeUsers.get(socket.id);
    if (!requester || !channelId) return;
    const server = servers.find((s) => s.channels.some((c) => c.id === channelId));
    const canModerate =
      requester.role === 'admin' || (server && (isServerOwner(requester, server) || checkServerPermission(requester, server, 'mute_members')));
    if (!canModerate) {
      return socket.emit('server_action_error', { message: 'Odadaki herkesi susturmak için yetkiniz yok.' });
    }

    for (const [sId, u] of activeUsers.entries()) {
      if (u.currentVoiceChannelId === channelId && sId !== socket.id && u.role !== 'admin') {
        u.isServerMuted = muted;
        if (muted) u.isMuted = true;
        emitUserUpdated(u);
        io.to(sId).emit('server_moderation_voice', {
          isServerMuted: !!u.isServerMuted,
          isServerDeafened: !!u.isServerDeafened,
          byUsername: requester.username,
        });
      }
    }
    addAuditLog('TOPLANTI_SUSTURMA', `${requester.username}, ses odasındaki tüm katılımcıları ${muted ? 'susturdu' : 'açtı'}.`, 'voice');
  });

  socket.on('admin_clear_connection_logs', () => {
    const requester = requireSocketAdminPerm('manage_users_roles');
    if (!requester) return;
    connectionLogs.length = 0;
    saveConnectionLogs(connectionLogs);
    addAuditLog('BAGLANTI_LOGLARI_TEMIZLENDI', `${requester.username} bağlantı ve IP geçmişini temizledi.`, 'warn');
    socket.emit('admin_action_success', 'Bağlantı ve IP kayıtları temizlendi.');
  });

  socket.on('admin_clear_audit_logs', () => {
    const requester = requireSocketAdminPerm('manage_users_roles');
    if (!requester) return;
    auditLogs.length = 0;
    saveAuditLogs(auditLogs);
    addAuditLog('DENETIM_GUNLUGU_TEMIZLENDI', `${requester.username} denetim günlüklerini temizledi.`, 'warn');
    socket.emit('admin_action_success', 'Denetim günlükleri temizlendi.');
  });

  socket.on('admin_update_wallet', ({ targetUsername, amount, mode }: { targetUsername: string; amount: number; mode?: 'set' | 'add' }) => {
    const requester = requireSocketAdminPerm('manage_users_roles');
    if (!requester) return;
    const acc = registeredAccounts.get((targetUsername || '').toLowerCase());
    if (!acc) return socket.emit('admin_action_error', 'Hedef kullanıcı hesabı bulunamadı.');
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount)) return socket.emit('admin_action_error', 'Geçerli bir tutar giriniz.');

    const nextBalance =
      mode === 'add' ? Math.max(0, Math.round((acc.walletBalance || 0) + numAmount)) : Math.max(0, Math.round(numAmount));
    acc.walletBalance = nextBalance;
    saveAccounts(registeredAccounts);
    for (const [sockId, u] of activeUsers.entries()) {
      if (u.username.toLowerCase() === acc.username.toLowerCase()) {
        u.walletBalance = nextBalance;
        io.to(sockId).emit('user_updated', u);
      }
    }
    addAuditLog('BAKIYE_GUNCELLEME', `${requester.username}, "${acc.username}" kullanıcısının cüzdan bakiyesini ₺${nextBalance} olarak güncelledi.`, 'info');
    socket.emit('admin_action_success', `"${acc.username}" bakiyesi ₺${nextBalance} olarak güncellendi.`);
  });

  socket.on('admin_ban_user', ({ targetUsername, reason, durationMinutes }: { targetUsername: string; reason?: string; durationMinutes?: number }) => {
    const requester = requireSocketAdminPerm('manage_users_moderation');
    if (!requester) return;
    const acc = registeredAccounts.get((targetUsername || '').toLowerCase());
    if (!acc) return socket.emit('admin_action_error', 'Hedef kullanıcı hesabı bulunamadı.');
    if (acc.username.toLowerCase() === requester.username.toLowerCase()) {
      return socket.emit('admin_action_error', 'Kendi yönetici hesabınızı yasaklayamazsınız.');
    }

    const cleanReason = sanitizeText((reason || 'Yönetici tarafından sistemden yasaklandı.').trim()).slice(0, 160);
    const mins = typeof durationMinutes === 'number' && durationMinutes > 0 ? Math.min(durationMinutes, 525600) : 0;
    acc.isBanned = true;
    acc.bannedReason = cleanReason;
    acc.bannedUntil = mins > 0 ? Date.now() + mins * 60 * 1000 : null;
    saveAccounts(registeredAccounts);

    for (const [sockId, u] of activeUsers.entries()) {
      if (u.username.toLowerCase() === acc.username.toLowerCase()) {
        io.to(sockId).emit('kicked_by_admin', { reason: `Hesabınız yasaklandı${mins > 0 ? ` (${mins} dk)` : ''}: ${cleanReason}` });
        io.sockets.sockets.get(sockId)?.disconnect(true);
      }
    }
    addAuditLog('KULLANICI_YASAKLANDI', `${requester.username}, "${acc.username}" hesabını ${mins > 0 ? `${mins} dk süreli` : 'kalıcı'} yasakladı. Sebep: ${cleanReason}`, 'warn');
    void sendAdminWebhook('bans', 'Kullanıcı Yasaklandı', `Yetkili: ${requester.username} | Hedef: ${acc.username} | Süre: ${mins > 0 ? `${mins} dk` : 'Kalıcı'} | Sebep: ${cleanReason}`);
    socket.emit('admin_action_success', `"${acc.username}" hesabı ${mins > 0 ? `${mins} dakika süreli` : 'kalıcı'} yasaklandı.`);
  });

  socket.on('admin_unban_user', ({ targetUsername }: { targetUsername: string }) => {
    const requester = requireSocketAdminPerm('manage_users_moderation');
    if (!requester) return;
    const acc = registeredAccounts.get((targetUsername || '').toLowerCase());
    if (!acc) return socket.emit('admin_action_error', 'Hedef kullanıcı hesabı bulunamadı.');
    acc.isBanned = false;
    acc.bannedReason = '';
    acc.bannedUntil = null;
    saveAccounts(registeredAccounts);
    addAuditLog('YASAK_KALDIRILDI', `${requester.username}, "${acc.username}" hesabının yasağını kaldırdı.`, 'info');
    socket.emit('admin_action_success', `"${acc.username}" hesabının yasağı kaldırıldı.`);
  });

  socket.on('admin_reset_user_2fa', ({ targetUsername }: { targetUsername: string }) => {
    const requester = requireSocketAdminPerm('manage_users_roles');
    if (!requester) return;
    const acc = registeredAccounts.get((targetUsername || '').toLowerCase());
    if (!acc) return socket.emit('admin_action_error', 'Hedef kullanıcı hesabı bulunamadı.');
    acc.twoFactorEnabled = false;
    acc.twoFactorSecret = undefined;
    acc.pendingTwoFactorSecret = undefined;
    acc.twoFactorBackupCodes = undefined;
    saveAccounts(registeredAccounts);
    addAuditLog('2FA_SIFIRLANDI', `${requester.username}, "${acc.username}" kullanıcısının 2FA korumasını sıfırladı.`, 'warn');
    socket.emit('admin_action_success', `"${acc.username}" kullanıcısının 2FA koruması sıfırlandı.`);
  });

  socket.on('admin_ban_ip', ({ ip, reason, durationMinutes }: { ip: string; reason?: string; durationMinutes?: number }) => {
    const requester = requireSocketAdminPerm('manage_users_moderation');
    if (!requester) return;
    const cleanIp = (ip || '').trim().slice(0, 64);
    if (!cleanIp) return socket.emit('admin_action_error', 'Geçerli bir IP adresi girin.');
    if (cleanIp === getClientIp(socket)) return socket.emit('admin_action_error', 'Kendi aktif IP adresinizi engelleyemezsiniz.');

    const cleanReason = sanitizeText((reason || 'Yönetici tarafından engellendi.').trim()).slice(0, 160);
    const mins = typeof durationMinutes === 'number' && durationMinutes > 0 ? Math.min(durationMinutes, 525600) : 0;
    const record: BannedIpRecord = {
      ip: cleanIp,
      reason: cleanReason,
      bannedBy: requester.username,
      bannedAt: new Date().toISOString(),
      expiresAt: mins > 0 ? Date.now() + mins * 60 * 1000 : null,
    };
    const nextIps = [record, ...deps.getBannedIps().filter((b) => b.ip !== cleanIp)];
    deps.setBannedIps(nextIps);
    deps.saveBannedIps(nextIps);

    for (const [sockId] of activeUsers.entries()) {
      const targetSock = io.sockets.sockets.get(sockId);
      if (targetSock && getClientIp(targetSock) === cleanIp) {
        targetSock.emit('kicked_by_admin', { reason: `IP adresiniz (${cleanIp}) engellendi: ${cleanReason}` });
        targetSock.disconnect(true);
      }
    }
    addAuditLog('IP_ENGELLENDI', `${requester.username}, ${cleanIp} IP adresini engelledi. Sebep: ${cleanReason}`, 'warn');
    void sendAdminWebhook('bans', 'IP Adresi Engellendi', `Yetkili: ${requester.username} | IP: ${cleanIp} | Sebep: ${cleanReason}`);
    socket.emit('admin_action_success', `${cleanIp} IP adresi engellendi.`);
  });

  socket.on('admin_unban_ip', ({ ip }: { ip: string }) => {
    const requester = requireSocketAdminPerm('manage_users_moderation');
    if (!requester) return;
    const cleanIp = (ip || '').trim();
    const nextIps = deps.getBannedIps().filter((b) => b.ip !== cleanIp);
    deps.setBannedIps(nextIps);
    deps.saveBannedIps(nextIps);
    addAuditLog('IP_ENGELI_KALDIRILDI', `${requester.username}, ${cleanIp} IP engelini kaldırdı.`, 'info');
    socket.emit('admin_action_success', `${cleanIp} IP engeli kaldırıldı.`);
  });

  socket.on('admin_purge_messages', ({ channelId, mode, count }: { channelId: string; mode: 'last_n' | 'all'; count?: number }) => {
    const requester = requireSocketAdminPerm('manage_servers');
    if (!requester) return;
    if (!channelId) return socket.emit('admin_action_error', 'Kanalda temizlenecek mesaj bulunamadı.');

    let deletedCount: number;
    let remaining: Message[];
    if (mode === 'all') {
      const hadRam = Array.isArray(messages[channelId]) ? messages[channelId].length : 0;
      if (deleteChannelMessagesCompletely) {
        deleteChannelMessagesCompletely(channelId, messages);
        messages[channelId] = [];
        deletedCount = hadRam;
      } else {
        if (!messages[channelId]) return socket.emit('admin_action_error', 'Kanalda temizlenecek mesaj bulunamadı.');
        deletedCount = hadRam;
        messages[channelId] = [];
        saveChannelMessageBulkReplace(channelId, []);
      }
      remaining = [];
    } else {
      const n = Math.min(Math.max(Number(count) || 50, 1), 1000);
      if (purgeLastNChannelMessages) {
        const res = purgeLastNChannelMessages(channelId, messages, n);
        deletedCount = res.deletedCount;
        remaining = res.remaining;
        if (deletedCount === 0 && (!messages[channelId] || messages[channelId].length === 0)) {
          return socket.emit('admin_action_error', 'Kanalda temizlenecek mesaj bulunamadı.');
        }
      } else {
        if (!messages[channelId]) return socket.emit('admin_action_error', 'Kanalda temizlenecek mesaj bulunamadı.');
        const totalBefore = messages[channelId].length;
        messages[channelId] = messages[channelId].slice(0, Math.max(0, totalBefore - n));
        deletedCount = totalBefore - messages[channelId].length;
        remaining = messages[channelId];
        saveChannelMessageBulkReplace(channelId, remaining);
      }
    }

    emitToChannelAudience(channelId, undefined, 'channel_messages_purged', { channelId, remainingMessages: remaining });
    socket.emit('channel_messages_purged', { channelId, remainingMessages: remaining });
    addAuditLog('MESAJ_TEMIZLENDI', `${requester.username}, #${channelId} kanalından ${deletedCount} mesaj temizledi.`, 'warn');
    socket.emit('admin_action_success', `${deletedCount} mesaj başarıyla temizlendi.`);
  });

  socket.on('admin_reset_user_password', async ({ targetUsername, newPassword }: { targetUsername: string; newPassword: string }) => {
    const requester = requireSocketAdminPerm('manage_users_roles');
    if (!requester) return;
    const acc = registeredAccounts.get((targetUsername || '').toLowerCase());
    if (!acc) return socket.emit('admin_action_error', 'Hedef kullanıcı hesabı bulunamadı.');
    if (!newPassword || newPassword.length < 6) {
      return socket.emit('admin_action_error', 'Yeni şifre en az 6 karakter olmalıdır.');
    }
    acc.password = await hashPasswordAsync(newPassword);
    saveAccounts(registeredAccounts);
    addAuditLog('SIFRE_SIFIRLANDI', `${requester.username}, "${acc.username}" kullanıcısının şifresini sıfırladı.`, 'auth');
    socket.emit('admin_action_success', `"${acc.username}" kullanıcısının şifresi sıfırlandı.`);
  });

  socket.on('admin_create_channel', ({ serverId, name, type }: { serverId: string; name: string; type: 'text' | 'voice' }) => {
    const requester = requireSocketAdminPerm('manage_servers');
    if (!requester) return;
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) return socket.emit('admin_action_error', 'Hedef sunucu bulunamadı.');
    const cleanName = sanitizeText((name || '').trim()).slice(0, 40);
    if (!cleanName) return socket.emit('admin_action_error', 'Kanal adı boş olamaz.');
    const newChannel: Channel = {
      id: `ch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: cleanName,
      type: type === 'voice' ? 'voice' : 'text',
      serverId: srv.id,
    };
    srv.channels.push(newChannel);
    saveServers(servers);
    emitServerUpdatedToMembers(srv);
    addAuditLog('KANAL_OLUSTURULDU', `${requester.username}, "${srv.name}" sunucusunda #${cleanName} kanalını oluşturdu.`, 'info');
    socket.emit('admin_action_success', `"${srv.name}" içinde #${cleanName} kanalı oluşturuldu.`);
  });

  socket.on('admin_delete_server', ({ serverId }: { serverId: string }) => {
    const requester = requireSocketAdminPerm('manage_servers');
    if (!requester) return;
    if (serverId === 'default-server' || serverId === 'direct-messages') {
      return socket.emit('admin_action_error', 'Ana topluluk sunucusu silinemez.');
    }
    const idx = servers.findIndex((s) => s.id === serverId);
    if (idx === -1) return socket.emit('admin_action_error', 'Sunucu bulunamadı.');
    const targetServerObj = servers[idx];
    const recipientSocketIds = new Set<string>([socket.id]);
    for (const [sId, u] of activeUsers.entries()) {
      if (u.role === 'admin' || isUserMemberOfServer(u, targetServerObj)) recipientSocketIds.add(sId);
    }
    const [removed] = servers.splice(idx, 1);
    for (const ch of removed.channels || []) {
      delete messages[ch.id];
      deleteChannelMessagesCompletely?.(ch.id, messages);
    }
    saveServers(servers);
    for (const sId of recipientSocketIds) io.to(sId).emit('server_deleted', { serverId });
    addAuditLog('SUNUCU_SILINDI', `${requester.username}, "${removed.name}" sunucusunu sildi.`, 'warn');
    socket.emit('admin_action_success', `"${removed.name}" sunucusu silindi.`);
  });

  socket.on('admin_change_role', ({ targetUsername, newRole }: { targetUsername: string; newRole: 'admin' | 'user' }) => {
    const requester = requireSocketAdminPerm('manage_users_roles');
    if (!requester) return;
    const acc = registeredAccounts.get(targetUsername.toLowerCase());
    if (!acc) return;
    acc.role = newRole;
    if (newRole === 'admin' && !acc.adminTier) acc.adminTier = 'moderator';
    else if (newRole === 'user') acc.adminTier = undefined;
    saveAccounts(registeredAccounts);
    addAuditLog('YETKI_DEGISTIRILDI', `${targetUsername} kullanicisinin rolu [${newRole}] yapildi (Yetkili: ${requester.username})`, 'warn');
    for (const u of activeUsers.values()) {
      if (u.username.toLowerCase() === targetUsername.toLowerCase()) {
        u.role = newRole;
        u.adminTier = acc.adminTier;
        emitUserUpdated(u);
        break;
      }
    }
    socket.emit('admin_action_success', `Kullanıcı rolü "${newRole}" olarak güncellendi.`);
  });

  socket.on('admin_set_admin_tier', ({ targetUsername, adminTier }: { targetUsername: string; adminTier: AdminTier }) => {
    const requester = requireSocketAdminPerm('manage_users_roles');
    if (!requester) return;
    if (!isValidAdminTier(adminTier)) return socket.emit('admin_action_error', 'Geçersiz alt-admin yetki profili.');
    const acc = registeredAccounts.get((targetUsername || '').toLowerCase());
    if (!acc || acc.role !== 'admin') return socket.emit('admin_action_error', 'Hedef hesap yönetici rolünde değil.');
    if (adminTier !== 'super_admin') {
      const superAdmins = Array.from(registeredAccounts.values()).filter(
        (a) => a.role === 'admin' && resolveAdminTier(a) === 'super_admin'
      );
      if (superAdmins.length <= 1 && superAdmins[0]?.username.toLowerCase() === acc.username.toLowerCase()) {
        return socket.emit('admin_action_error', 'Sistemdeki son Süper Admin hesabının yetkisi düşürülemez.');
      }
    }
    acc.adminTier = adminTier;
    saveAccounts(registeredAccounts);
    addAuditLog('ADMIN_SEVIYESI_DEGISTI', `${requester.username}, "${acc.username}" yönetici profilini [${adminTier}] olarak güncelledi.`, 'warn');
    for (const u of activeUsers.values()) {
      if (u.username.toLowerCase() === acc.username.toLowerCase()) {
        u.adminTier = adminTier;
        emitUserUpdated(u);
      }
    }
    socket.emit('admin_action_success', `"${acc.username}" alt-admin profili "${adminTier}" olarak güncellendi.`);
  });

  socket.on('admin_kick_user', ({ targetSocketId, reason }: { targetSocketId: string; reason?: string }) => {
    const requester = requireSocketAdminPerm('manage_users_moderation');
    if (!requester) return;
    const targetUser = activeUsers.get(targetSocketId);
    if (!targetUser) return;
    addAuditLog('KULLANICI_ATILDI', `${targetUser.username} sunucudan atildi. Sebep: ${reason || 'Belirtilmedi'} (Yetkili: ${requester.username})`, 'warn');
    io.to(targetSocketId).emit('kicked_by_admin', { reason: reason || 'Yönetici tarafından sunucudan atıldınız.' });
    io.sockets.sockets.get(targetSocketId)?.disconnect(true);
    activeUsers.delete(targetSocketId);
    io.emit('user_disconnected', targetSocketId);
    socket.emit('admin_action_success', `${targetUser.username} başarıyla atıldı.`);
  });

  socket.on('admin_delete_channel', ({ serverId, channelId }: { serverId: string; channelId: string }) => {
    const requester = requireSocketAdminPerm('manage_servers');
    if (!requester) return;
    const targetServer = servers.find((s) => s.id === serverId);
    if (!targetServer) return;
    const chIndex = targetServer.channels.findIndex((c) => c.id === channelId);
    if (chIndex === -1) return;
    const removedCh = targetServer.channels.splice(chIndex, 1)[0];
    delete messages[channelId];
    deleteChannelMessagesCompletely?.(channelId, messages);
    saveServers(servers);
    addAuditLog('KANAL_SILINDI', `${targetServer.name} sunucusundan #${removedCh.name} kanali silindi.`, 'warn');
    emitToServerMembers(targetServer, 'channel_deleted', { serverId, channelId });
    emitServerUpdatedToMembers(targetServer);
    socket.emit('admin_action_success', 'Kanal başarıyla silindi.');
  });

  socket.on(
    'admin_broadcast_announcement',
    ({ message, target = 'all', serverId, pinBanner = false }: { message: string; target?: 'all' | 'admins' | 'server'; serverId?: string; pinBanner?: boolean }) => {
      const requester = requireSocketAdminPerm('manage_broadcast');
      if (!requester) return;
      const cleanMsg = sanitizeText((message || '').trim()).slice(0, 500);
      if (!cleanMsg) return;
      const systemConfig = deps.getSystemConfig();
      const payload = {
        sender: requester.username,
        message: cleanMsg,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      if (pinBanner) {
        systemConfig.pinnedBanner = { message: cleanMsg, sender: requester.username, updatedAt: new Date().toISOString() };
        deps.saveSystemConfig(systemConfig);
        io.emit('pinned_banner_updated', systemConfig.pinnedBanner);
      }
      if (target === 'admins') {
        io.to('admins').emit('system_announcement', payload);
        addAuditLog('SISTEM_DUYURUSU', `Yöneticilere özel duyuru yapıldı: "${cleanMsg}" (Yetkili: ${requester.username})`, 'warn');
      } else if (target === 'server' && serverId) {
        const srv = servers.find((s) => s.id === serverId);
        const memberSet = new Set((srv?.members || []).map((m) => m.username.toLowerCase()));
        for (const [sockId, u] of activeUsers.entries()) {
          if (memberSet.has(u.username.toLowerCase())) io.to(sockId).emit('system_announcement', payload);
        }
        addAuditLog('SISTEM_DUYURUSU', `"${srv?.name || serverId}" sunucusuna duyuru yapıldı: "${cleanMsg}" (Yetkili: ${requester.username})`, 'warn');
      } else {
        io.emit('system_announcement', payload);
        onSystemAnnouncement?.(payload);
        addAuditLog('SISTEM_DUYURUSU', `Genel duyuru yapıldı: "${cleanMsg}" (Yetkili: ${requester.username})`, 'warn');
      }
      socket.emit('admin_action_success', pinBanner ? 'Duyuru yayınlandı ve üst banner olarak sabitlendi.' : 'Duyuru başarıyla yayınlandı.');
    }
  );

  socket.on('admin_clear_pinned_banner', () => {
    const requester = requireSocketAdminPerm('manage_broadcast');
    if (!requester) return;
    const systemConfig = deps.getSystemConfig();
    systemConfig.pinnedBanner = null;
    deps.saveSystemConfig(systemConfig);
    io.emit('pinned_banner_updated', null);
    addAuditLog('SABIT_BANNER_KALDIRILDI', `${requester.username} sabit duyuru bannerını kaldırdı.`, 'info');
    socket.emit('admin_action_success', 'Sabit duyuru bannerı kaldırıldı.');
  });

  socket.on('admin_generate_license', (rawPayload: unknown) => {
    const requester = requireSocketAdminPerm('manage_infrastructure');
    if (!requester) return;
    const parsed = validateSocketPayload(generateLicensePayloadSchema, rawPayload, undefined, (err) =>
      socket.emit('admin_action_error', err.error)
    );
    if (!parsed) return;

    const cleanLicensee = (parsed.licensee || 'Ozel Musteri').trim();
    const slots = parsed.maxSlots ?? 64;
    const days = parsed.expireDays ?? 365;
    const selectedTier = parsed.tier ?? 'Pro';
    const targetUsername = parsed.assignedUsername?.trim() || requester.username;

    const licenseKey = generateLicenseKey(cleanLicensee, slots, days, selectedTier);
    const expiresAt = days === -1 ? 'lifetime' : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

    const newLicense: IssuedLicense = {
      id: `lic-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      licenseKey,
      licensee: cleanLicensee,
      assignedUsername: targetUsername,
      maxSlots: slots,
      tier: selectedTier,
      status: 'active',
      issuedAt: new Date().toISOString(),
      expiresAt,
      source: 'admin',
    };

    issuedLicenses.set(newLicense.id, newLicense);
    saveLicenses(issuedLicenses);
    addAuditLog('LISANS_URETILDI', `Musteri: ${cleanLicensee} | Atanan Kullanici: ${targetUsername} | Slot: ${slots} (${selectedTier}) (Yetkili: ${requester.username})`, 'warn');
    socket.emit('admin_license_generated', newLicense);
    io.to('admins').emit('admin_licenses_list', Array.from(issuedLicenses.values()));
  });

  socket.on('admin_revoke_license', (rawPayload: unknown) => {
    const requester = requireSocketAdminPerm('manage_infrastructure');
    if (!requester) return;
    const parsed = validateSocketPayload(revokeLicensePayloadSchema, rawPayload, undefined, (err) =>
      socket.emit('admin_action_error', err.error)
    );
    if (!parsed) return;

    const lic = issuedLicenses.get(parsed.licenseId);
    if (!lic) return;
    lic.status = 'revoked';
    saveLicenses(issuedLicenses);
    addAuditLog('LISANS_IPTAL_EDILDI', `Lisans iptal edildi: "${lic.licensee}" (${lic.assignedUsername}) - Sebep: ${parsed.reason || 'Yönetici kararı'}`, 'warn');
    io.to('admins').emit('admin_licenses_list', Array.from(issuedLicenses.values()));
    socket.emit('admin_action_success', `"${lic.licensee}" lisansı iptal edildi.`);
    for (const [sId, u] of activeUsers.entries()) {
      if (u.username.toLowerCase() === lic.assignedUsername.toLowerCase()) {
        io.to(sId).emit(
          'my_licenses_response',
          Array.from(issuedLicenses.values()).filter((l) => l.assignedUsername.toLowerCase() === u.username.toLowerCase())
        );
      }
    }
    notifyDedicatedLicenseRevoked(io, dedicatedServersRegistry, lic, parsed.reason);
  });

  socket.on('admin_extend_license', ({ licenseId, addDays }: { licenseId: string; addDays: number }) => {
    const requester = requireSocketAdminPerm('manage_infrastructure');
    if (!requester) return;
    const lic = issuedLicenses.get(licenseId);
    if (!lic) return;
    const rawDays = Number(addDays);
    const allowedDays = [30, 90, 180, 365, -1];
    if (!Number.isFinite(rawDays) || (!allowedDays.includes(rawDays) && rawDays < 1)) {
      return socket.emit('admin_error', 'Geçersiz süre uzatma değeri.');
    }
    const days = rawDays === -1 ? -1 : Math.floor(rawDays);
    let newExpiresAt: string;
    if (days === -1) {
      newExpiresAt = 'lifetime';
    } else {
      const currentExpiry =
        lic.expiresAt === 'lifetime' || lic.expiresAt.startsWith('2099') ? Date.now() : new Date(lic.expiresAt).getTime();
      const baseTime = currentExpiry > Date.now() ? currentExpiry : Date.now();
      newExpiresAt = new Date(baseTime + days * 24 * 60 * 60 * 1000).toISOString();
    }
    lic.licenseKey = generateLicenseKey(lic.licensee, lic.maxSlots, newExpiresAt, lic.tier);
    lic.expiresAt = newExpiresAt;
    if (lic.status === 'expired') lic.status = 'active';
    saveLicenses(issuedLicenses);
    addAuditLog(
      'LISANS_UZATILDI',
      `"${lic.licensee}" (${lic.assignedUsername}) lisansı ${days === -1 ? 'Ömür Boyu (Lifetime)' : '+' + days + ' gün'} uzatıldı. Yeni Bitiş: ${newExpiresAt === 'lifetime' ? 'Ömür Boyu' : new Date(newExpiresAt).toLocaleDateString('tr-TR')} (Yetkili: ${requester.username})`,
      'info'
    );
    io.to('admins').emit('admin_licenses_list', Array.from(issuedLicenses.values()));
    socket.emit('admin_action_success', `"${lic.licensee}" lisansı başarıyla ${days === -1 ? 'Ömür Boyu yapıldı' : days + ' gün uzatıldı'}.`);
    for (const [sId, u] of activeUsers.entries()) {
      if (u.username.toLowerCase() === lic.assignedUsername.toLowerCase()) {
        io.to(sId).emit(
          'my_licenses_response',
          Array.from(issuedLicenses.values()).filter((l) => l.assignedUsername.toLowerCase() === u.username.toLowerCase())
        );
      }
    }
  });

  socket.on('admin_activate_license', (rawPayload: unknown) => {
    const requester = requireSocketAdminPerm('manage_infrastructure');
    if (!requester) return;
    const parsed = validateSocketPayload(activateLicensePayloadSchema, rawPayload, undefined, (err) =>
      socket.emit('admin_action_error', err.error)
    );
    if (!parsed) return;
    const lic = issuedLicenses.get(parsed.licenseId);
    if (!lic) return;
    lic.status = 'active';
    saveLicenses(issuedLicenses);
    addAuditLog('LISANS_AKTIFLESTIRILDI', `Lisans yeniden aktifleştirildi: "${lic.licensee}"`, 'info');
    io.to('admins').emit('admin_licenses_list', Array.from(issuedLicenses.values()));
    socket.emit('admin_action_success', `"${lic.licensee}" lisansı aktif duruma getirildi.`);
  });
}
