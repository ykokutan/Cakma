import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { RegisteredAccount, User, UserActivity } from '../types.js';
import type { SystemConfig } from '../storage.js';
import type { SocketEventRateLimiter } from '../utils/socketGuard.js';
import {
  isCosmeticUnlocked,
  unlockCosmeticWithWallet,
  VALID_AVATAR_FRAMES,
  VALID_NAME_GRADIENTS,
} from '../utils/cosmeticsAndBadges.js';
import {
  generateBackupCodes,
  generateBase32Secret,
  generateOtpAuthUri,
  verifyTotpCode,
} from '../totp.js';
import { validatePasswordAgainstPolicy } from '../utils/passwordPolicy.js';

export interface AccountSecuritySocketDeps {
  io: SocketIOServer;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  activeSessions: Map<string, { socketId: string; username: string; ip: string; userAgent: string; connectedAt: string }>;
  systemConfig: SystemConfig;
  socketEventLimiter: SocketEventRateLimiter;
  verifyPasswordAsync: (plain: string, stored: string) => Promise<boolean>;
  hashPasswordAsync: (plain: string) => Promise<string>;
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  emitUserUpdated: (user: User) => void;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  sanitizeText: (input: string) => string;
  isSafeImageMedia: (val: string) => boolean;
  isSafeEmojiOrShortIcon: (val: string) => boolean;
}

export function registerProfileAndSessionSocketHandlers(
  socket: Socket,
  deps: AccountSecuritySocketDeps
): void {
  const {
    io,
    activeUsers,
    registeredAccounts,
    activeSessions,
    systemConfig,
    socketEventLimiter,
    verifyPasswordAsync,
    hashPasswordAsync,
    saveAccounts,
    addAuditLog,
    emitUserUpdated,
    emitToUserSockets,
    sanitizeText,
    isSafeImageMedia,
    isSafeEmojiOrShortIcon,
  } = deps;

  socket.on('change_password', async ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (!acc) return socket.emit('change_password_response', { success: false, error: 'Hesap bulunamadı.' });

    if (!(await verifyPasswordAsync(currentPassword, acc.password))) {
      return socket.emit('change_password_response', { success: false, error: 'Mevcut şifreniz hatalı.' });
    }
    const passCheck = validatePasswordAgainstPolicy(newPassword, acc.username, Boolean(systemConfig.requireStrongPasswords));
    if (!passCheck.ok) {
      return socket.emit('change_password_response', { success: false, error: passCheck.error });
    }

    acc.password = await hashPasswordAsync(newPassword);
    acc.minTokenIssuedAt = Date.now();
    saveAccounts(registeredAccounts);
    addAuditLog('SIFRE_DEGISTIRILDI', `${user.username} kendi şifresini güncelledi (eski oturumlar geçersiz kılındı).`, 'auth');
    socket.emit('change_password_response', { success: true, message: 'Şifreniz başarıyla güncelledi ve diğer oturumlar sonlandırıldı.' });
  });

  socket.on('2fa_setup_init', () => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (!acc) return;
    if (acc.twoFactorEnabled) {
      return socket.emit('2fa_status_response', { success: false, error: '2FA zaten aktif.' });
    }
    const secret = generateBase32Secret(20);
    acc.pendingTwoFactorSecret = secret;
    saveAccounts(registeredAccounts);
    const otpauthUri = generateOtpAuthUri(acc.username, secret, 'Çakma');
    socket.emit('2fa_setup_data', { secret, otpauthUri });
  });

  socket.on('2fa_setup_verify', async ({ code }: { code: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (!acc || !acc.pendingTwoFactorSecret) {
      return socket.emit('2fa_status_response', { success: false, error: 'Önce 2FA kurulumunu başlatın.' });
    }
    if (!verifyTotpCode(acc.pendingTwoFactorSecret, code)) {
      return socket.emit('2fa_status_response', { success: false, error: 'Doğrulama kodu geçersiz. Saatinizin senkronize olduğundan emin olun.' });
    }

    const backupCodes = generateBackupCodes(6);
    acc.twoFactorSecret = acc.pendingTwoFactorSecret;
    delete acc.pendingTwoFactorSecret;
    acc.twoFactorEnabled = true;
    acc.twoFactorBackupCodes = await Promise.all(backupCodes.map((c) => hashPasswordAsync(c)));
    acc.minTokenIssuedAt = Date.now();
    saveAccounts(registeredAccounts);

    user.twoFactorEnabled = true;
    socket.emit('user_updated', user);
    addAuditLog('2FA_AKTIF_EDILDI', `${user.username} hesabında 2FA (TOTP) korumasını aktif etti.`, 'auth');
    socket.emit('2fa_status_response', {
      success: true,
      enabled: true,
      backupCodes,
      message: 'İki faktörlü doğrulama (2FA) başarıyla etkinleştirildi!'
    });
  });

  socket.on('2fa_disable', async ({ password, code }: { password: string; code: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (!acc || !acc.twoFactorEnabled || !acc.twoFactorSecret) {
      return socket.emit('2fa_status_response', { success: false, error: '2FA zaten devre dışı.' });
    }
    if (!(await verifyPasswordAsync(password || '', acc.password))) {
      return socket.emit('2fa_status_response', { success: false, error: 'Mevcut şifreniz hatalı.' });
    }
    const cleanCode = (code || '').trim().toUpperCase();
    const isTotpValid = verifyTotpCode(acc.twoFactorSecret, cleanCode);
    let isBackupValid = false;
    if (!isTotpValid && Array.isArray(acc.twoFactorBackupCodes)) {
      for (const h of acc.twoFactorBackupCodes) {
        if (await verifyPasswordAsync(cleanCode, h)) {
          isBackupValid = true;
          break;
        }
      }
    }
    if (!isTotpValid && !isBackupValid) {
      return socket.emit('2fa_status_response', { success: false, error: '2FA doğrulama kodu geçersiz.' });
    }

    acc.twoFactorEnabled = false;
    delete acc.twoFactorSecret;
    delete acc.pendingTwoFactorSecret;
    delete acc.twoFactorBackupCodes;
    acc.minTokenIssuedAt = Date.now();
    saveAccounts(registeredAccounts);

    user.twoFactorEnabled = false;
    socket.emit('user_updated', user);
    addAuditLog('2FA_DEVRE_DISI', `${user.username} hesabında 2FA korumasını devre dışı bıraktı.`, 'auth');
    socket.emit('2fa_status_response', {
      success: true,
      enabled: false,
      message: 'İki faktörlü doğrulama devre dışı bırakıldı.'
    });
  });

  socket.on('e2ee_publish_key', ({ publicKey }: { publicKey: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || typeof publicKey !== 'string' || publicKey.length > 600) return;
    user.e2eePublicKey = publicKey;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (acc) {
      acc.e2eePublicKey = publicKey;
      saveAccounts(registeredAccounts);
    }
    emitUserUpdated(user);
  });

  socket.on('get_active_sessions', () => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const list = Array.from(activeSessions.values())
      .filter((s) => s.username.toLowerCase() === user.username.toLowerCase())
      .map((s) => ({ ...s, isCurrent: s.socketId === socket.id }));
    socket.emit('active_sessions_list', list);
  });

  socket.on('revoke_other_sessions', () => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (acc) {
      acc.minTokenIssuedAt = Date.now();
      saveAccounts(registeredAccounts);
    }
    let revokedCount = 0;
    for (const [sid, sess] of activeSessions.entries()) {
      if (sess.username.toLowerCase() === user.username.toLowerCase() && sid !== socket.id) {
        const targetSock = io.sockets.sockets.get(sid);
        if (targetSock) {
          targetSock.emit('auth_response', {
            success: false,
            tokenExpired: true,
            error: 'Oturumunuz başka bir cihazdan sonlandırıldı.'
          });
          targetSock.emit('logged_out');
          targetSock.disconnect(true);
        }
        activeSessions.delete(sid);
        activeUsers.delete(sid);
        revokedCount++;
      }
    }
    addAuditLog('OTURUMLAR_SONLANDIRILDI', `${user.username} diğer ${revokedCount} oturumu sonlandırdı.`, 'auth');
    const remaining = Array.from(activeSessions.values())
      .filter((s) => s.username.toLowerCase() === user.username.toLowerCase())
      .map((s) => ({ ...s, isCurrent: s.socketId === socket.id }));
    socket.emit('active_sessions_list', remaining);
    socket.emit('revoke_sessions_result', { success: true, revokedCount });
  });

  socket.on('user_update_activity', ({ activity }: { activity: UserActivity | null }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    user.activity = activity || undefined;

    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (acc) {
      acc.activity = activity || undefined;
      saveAccounts(registeredAccounts);
    }

    emitUserUpdated(user);
  });

  socket.on('user_sync_server_folders', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user || !rawPayload || typeof rawPayload !== 'object') return;
    if (!socketEventLimiter.allow(socket.id, 'user_sync_server_folders', 20, 30_000)) return;
    const rawFolders = (rawPayload as { folders?: unknown }).folders;
    if (!Array.isArray(rawFolders)) return;
    const sanitized = rawFolders
      .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
      .slice(0, 25)
      .map((f, idx) => ({
        id: String(f.id || `fld-${idx}`).slice(0, 48),
        name: sanitizeText(String(f.name || 'Klasör')).trim().slice(0, 32) || 'Klasör',
        color: /^#[0-9a-fA-F]{6}$/.test(String(f.color || '')) ? String(f.color) : '#3b82f6',
        serverIds: Array.from(
          new Set(
            (Array.isArray(f.serverIds) ? f.serverIds : [])
              .map((id) => String(id).slice(0, 80))
              .filter(Boolean)
          )
        ).slice(0, 50),
        collapsed: Boolean(f.collapsed),
      }))
      .filter((f) => f.serverIds.length > 0);

    user.serverFolders = sanitized;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (acc) {
      acc.serverFolders = sanitized;
      saveAccounts(registeredAccounts);
    }
    emitToUserSockets(user.username, 'user_server_folders_synced', { folders: sanitized });
  });

  socket.on('update_profile', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user || !rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) return;
    if (!socketEventLimiter.allow(socket.id, 'update_profile', 12, 10_000)) return;
    const {
      statusMessage,
      bio,
      bannerColor,
      bannerImage,
      bannerPosition,
      avatarFrame,
      nameGradient,
      pinnedBadgeId,
      socialLinks,
      avatar,
      status,
      readReceiptsEnabled,
    } = rawPayload as {
      statusMessage?: string;
      bio?: string;
      bannerColor?: string;
      bannerImage?: string;
      bannerPosition?: 'top' | 'center' | 'bottom';
      avatarFrame?: string;
      nameGradient?: string;
      pinnedBadgeId?: string;
      socialLinks?: { steam?: string; github?: string; website?: string };
      avatar?: string;
      status?: 'online' | 'idle' | 'dnd' | 'offline';
      readReceiptsEnabled?: boolean;
    };

    const acc = registeredAccounts.get(user.username.toLowerCase());

    if (statusMessage !== undefined) {
      const cleanStatus = sanitizeText(statusMessage).trim().slice(0, 150);
      user.statusMessage = cleanStatus;
      if (acc) acc.statusMessage = cleanStatus;
    }
    if (bio !== undefined) {
      const cleanBio = sanitizeText(bio).trim().slice(0, 500);
      user.bio = cleanBio;
      if (acc) acc.bio = cleanBio;
    }
    if (bannerColor !== undefined && typeof bannerColor === 'string' && bannerColor.length <= 120) {
      user.bannerColor = bannerColor;
      if (acc) acc.bannerColor = bannerColor;
    }
    if (bannerImage !== undefined && typeof bannerImage === 'string') {
      if (bannerImage === '' || isSafeImageMedia(bannerImage)) {
        user.bannerImage = bannerImage;
        if (acc) acc.bannerImage = bannerImage;
      }
    }
    if (bannerPosition !== undefined && ['top', 'center', 'bottom'].includes(bannerPosition)) {
      user.bannerPosition = bannerPosition;
      if (acc) acc.bannerPosition = bannerPosition;
    }
    if (avatarFrame !== undefined && VALID_AVATAR_FRAMES.has(avatarFrame)) {
      const userLvl = user.level || 1;
      if (isCosmeticUnlocked(`frame:${avatarFrame}`, userLvl, acc?.unlockedCosmetics)) {
        user.avatarFrame = avatarFrame as User['avatarFrame'];
        if (acc) acc.avatarFrame = user.avatarFrame;
      }
    }
    if (nameGradient !== undefined && VALID_NAME_GRADIENTS.has(nameGradient)) {
      const userLvl = user.level || 1;
      if (isCosmeticUnlocked(`grad:${nameGradient}`, userLvl, acc?.unlockedCosmetics)) {
        user.nameGradient = nameGradient as User['nameGradient'];
        if (acc) acc.nameGradient = user.nameGradient;
      }
    }
    if (pinnedBadgeId !== undefined && typeof pinnedBadgeId === 'string') {
      const cleanPinned = sanitizeText(pinnedBadgeId).trim().slice(0, 64);
      user.pinnedBadgeId = cleanPinned;
      if (acc) acc.pinnedBadgeId = cleanPinned;
    }
    if (socialLinks !== undefined && socialLinks && typeof socialLinks === 'object') {
      const cleanLink = (val?: string) => {
        if (typeof val !== 'string') return undefined;
        const trimmed = val.trim().slice(0, 200);
        if (!trimmed) return undefined;
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
        return sanitizeText(trimmed).slice(0, 80);
      };
      const sanitizedLinks = {
        steam: cleanLink(socialLinks.steam),
        github: cleanLink(socialLinks.github),
        website: cleanLink(socialLinks.website),
      };
      user.socialLinks = sanitizedLinks;
      if (acc) acc.socialLinks = sanitizedLinks;
    }
    if (avatar !== undefined && typeof avatar === 'string') {
      const trimmedAvatar = avatar.trim();
      if (isSafeImageMedia(trimmedAvatar) || isSafeEmojiOrShortIcon(trimmedAvatar)) {
        user.avatar = trimmedAvatar;
        if (acc) acc.avatar = trimmedAvatar;
      }
    }
    if (status !== undefined && ['online', 'idle', 'dnd', 'offline'].includes(status)) {
      user.status = status;
    }
    if (typeof readReceiptsEnabled === 'boolean') {
      user.readReceiptsEnabled = readReceiptsEnabled;
      if (acc) acc.readReceiptsEnabled = readReceiptsEnabled;
    }

    if (acc) {
      saveAccounts(registeredAccounts);
    }

    emitUserUpdated(user);
    socket.emit('profile_updated', user);
    addAuditLog('PROFIL_GUNCELLE', `${user.username} profil bilgilerini güncelledi.`, 'info');
  });

  socket.on('unlock_cosmetic', ({ cosmeticId }: { cosmeticId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !cosmeticId) return;
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (!acc) return;
    const res = unlockCosmeticWithWallet(acc, String(cosmeticId), user.level || 1);
    if (!res.ok) {
      socket.emit('server_action_error', { message: res.error });
      return;
    }
    user.walletBalance = res.newBalance;
    user.unlockedCosmetics = res.unlockedCosmetics;
    saveAccounts(registeredAccounts);
    emitUserUpdated(user);
    socket.emit('profile_updated', user);
    socket.emit('admin_action_success', 'Yeni profil kozmetiği açıldı!');
  });

  socket.on('transfer_wallet_balance', ({ targetUsername, amount }: { targetUsername: string; amount: number }) => {
    const sender = activeUsers.get(socket.id);
    if (!sender) return;
    const senderAcc = registeredAccounts.get(sender.username.toLowerCase());
    const cleanTarget = typeof targetUsername === 'string' ? targetUsername.trim().toLowerCase() : '';
    const receiverAcc = cleanTarget ? registeredAccounts.get(cleanTarget) : undefined;
    const transferAmount = Math.floor(Number(amount));

    if (!senderAcc || !receiverAcc) {
      socket.emit('wallet_transfer_result', { success: false, error: 'Kullanıcı hesabı bulunamadı.' });
      return;
    }
    if (senderAcc.username.toLowerCase() === receiverAcc.username.toLowerCase()) {
      socket.emit('wallet_transfer_result', { success: false, error: 'Kendinize bakiye gönderemezsiniz.' });
      return;
    }
    if (!Number.isFinite(transferAmount) || transferAmount < 1 || transferAmount > 100000) {
      socket.emit('wallet_transfer_result', { success: false, error: 'Geçerli bir tutar girin (1 - 100.000 ₺).' });
      return;
    }
    if ((senderAcc.walletBalance ?? 0) < transferAmount) {
      socket.emit('wallet_transfer_result', { success: false, error: 'Yetersiz cüzdan bakiyesi.' });
      return;
    }

    senderAcc.walletBalance = (senderAcc.walletBalance ?? 0) - transferAmount;
    receiverAcc.walletBalance = (receiverAcc.walletBalance ?? 0) + transferAmount;
    saveAccounts(registeredAccounts);

    for (const u of activeUsers.values()) {
      if (u.username.toLowerCase() === senderAcc.username.toLowerCase()) {
        u.walletBalance = senderAcc.walletBalance;
        emitUserUpdated(u);
      } else if (u.username.toLowerCase() === receiverAcc.username.toLowerCase()) {
        u.walletBalance = receiverAcc.walletBalance;
        emitUserUpdated(u);
      }
    }

    socket.emit('profile_updated', { ...sender, walletBalance: senderAcc.walletBalance });
    socket.emit('wallet_transfer_result', {
      success: true,
      message: `${receiverAcc.username} kullanıcısına ${transferAmount} ₺ gönderildi.`,
      newBalance: senderAcc.walletBalance,
    });
    addAuditLog('BAKIYE_TRANSFER', `${senderAcc.username} -> ${receiverAcc.username}: ${transferAmount} ₺`, 'info');
  });
}
