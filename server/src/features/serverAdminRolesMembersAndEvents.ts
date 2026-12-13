import type { Socket } from 'socket.io';
import type { ServerPermission, ServerRole, User } from '../types.js';
import { findServerMember, getPersistentUserId, isServerOwner } from '../utils/serverIdentity.js';
import { normalizeInviteSourceLabel } from '../utils/inviteAnalytics.js';
import {
  kickServerMemberSocketSchema,
  timeoutServerMemberSocketSchema,
  validateSocketPayload,
} from '../validation/index.js';
import type { ServerAdminHandlerDeps } from './serverAdminSocketHandlers.js';

export function registerServerAdminRolesMembersAndEvents(socket: Socket, deps: ServerAdminHandlerDeps): void {
  const {
    activeUsers,
    registeredAccounts,
    servers,
    socketEventLimiter,
    sanitizeText,
    checkServerPermission,
    addUserToServer,
    saveServers,
    saveAccounts,
    emitServerUpdatedToMembers,
    emitToUserSockets,
    emitUserUpdated,
    getInitialMessagesForServers,
    addAuditLog,
    onModerationEvent,
  } = deps;

  socket.on(
    'create_server_role',
    ({ serverId, name, color, icon, permissions }: { serverId: string; name: string; color: string; icon?: string; permissions: ServerPermission[] }) => {
      const user = activeUsers.get(socket.id);
      if (!user) return;
      const s = servers.find((srv) => srv.id === serverId);
      if (!s) return;
      if (!checkServerPermission(user, s, 'manage_roles')) {
        return socket.emit('server_action_error', { message: 'Rol oluşturmak için Rolleri Yönet yetkiniz yok.' });
      }
      if (!s.roles) s.roles = deps.getDefaultRoles();
      const cleanIcon = typeof icon === 'string' && icon.trim() ? icon.trim().slice(0, 8) : undefined;
      const newRole: ServerRole = {
        id: `role-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        name: name.trim() || 'Yeni Rol',
        color: color || '#3b82f6',
        ...(cleanIcon ? { icon: cleanIcon } : {}),
        position: s.roles.length + 1,
        permissions: permissions || ['send_messages', 'connect_voice', 'speak_voice'],
      };
      s.roles.push(newRole);
      saveServers(servers);
      addAuditLog('ROL_OLUSTURULDU', `${s.name} sunucusunda yeni rol olusturuldu: ${newRole.name}`);
      emitServerUpdatedToMembers(s);
    }
  );

  socket.on(
    'update_server_role',
    ({
      serverId,
      roleId,
      name,
      color,
      icon,
      permissions,
      position,
    }: {
      serverId: string;
      roleId: string;
      name: string;
      color: string;
      icon?: string;
      permissions: ServerPermission[];
      position?: number;
    }) => {
      const user = activeUsers.get(socket.id);
      if (!user) return;
      const s = servers.find((srv) => srv.id === serverId);
      if (!s) return;
      if (!checkServerPermission(user, s, 'manage_roles')) {
        return socket.emit('server_action_error', { message: 'Rol düzenlemek için Rolleri Yönet yetkiniz yok.' });
      }
      if (!s.roles) s.roles = deps.getDefaultRoles();
      const role = s.roles.find((r) => r.id === roleId);
      if (!role) return;
      role.name = name.trim() || role.name;
      role.color = color || role.color;
      if (icon !== undefined) {
        const cleanIcon = typeof icon === 'string' ? icon.trim().slice(0, 8) : '';
        if (cleanIcon) role.icon = cleanIcon;
        else delete role.icon;
      }
      role.permissions = permissions;
      if (position !== undefined) role.position = position;
      saveServers(servers);
      emitServerUpdatedToMembers(s);
    }
  );

  socket.on('delete_server_role', ({ serverId, roleId }: { serverId: string; roleId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const s = servers.find((srv) => srv.id === serverId);
    if (!s) return;
    if (!checkServerPermission(user, s, 'manage_roles')) {
      return socket.emit('server_action_error', { message: 'Rol silmek için yetkiniz yok.' });
    }
    if (!s.roles) s.roles = deps.getDefaultRoles();
    const role = s.roles.find((r) => r.id === roleId);
    if (!role || role.isDefault || role.id === 'role-owner') {
      return socket.emit('server_action_error', { message: 'Bu rol korumalıdır ve silinemez.' });
    }
    s.roles = s.roles.filter((r) => r.id !== roleId);
    if (s.members) {
      s.members.forEach((m) => {
        m.roleIds = m.roleIds.filter((id) => id !== roleId);
      });
    }
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });

  socket.on('toggle_member_role', ({ serverId, targetUserId, roleId }: { serverId: string; targetUserId: string; roleId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const s = servers.find((srv) => srv.id === serverId);
    if (!s) return;
    if (!checkServerPermission(user, s, 'manage_roles')) {
      return socket.emit('server_action_error', { message: 'Üyelere rol atamak için yetkiniz yok.' });
    }
    if (!s.members) s.members = [];
    const activeTarget = activeUsers.get(targetUserId);
    const lookupIdentity = activeTarget || { id: targetUserId, accountId: targetUserId, username: targetUserId };
    let member = findServerMember(s, lookupIdentity);
    if (!member) {
      let targetUser: User | undefined = activeTarget;
      if (!targetUser) {
        for (const u of activeUsers.values()) {
          if (u.id === targetUserId || u.accountId === targetUserId || u.username.toLowerCase() === String(targetUserId || '').toLowerCase()) {
            targetUser = u;
            break;
          }
        }
      }
      if (!targetUser) return;
      member = {
        userId: getPersistentUserId(targetUser),
        username: targetUser.username,
        avatar: targetUser.avatar,
        roleIds: [],
        joinedAt: new Date().toLocaleDateString('tr-TR'),
      };
      s.members.push(member);
    }
    if (member.roleIds.includes(roleId)) member.roleIds = member.roleIds.filter((id) => id !== roleId);
    else member.roleIds.push(roleId);
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });

  socket.on('kick_server_member', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const parsed = validateSocketPayload(kickServerMemberSocketSchema, rawPayload, undefined, (err) => {
      socket.emit('server_action_error', { message: err.error });
    });
    if (!parsed) return;
    const { serverId, targetUserId } = parsed;
    const s = servers.find((srv) => srv.id === serverId);
    if (!s) return;
    if (!checkServerPermission(user, s, 'kick_members')) {
      return socket.emit('server_action_error', { message: 'Üyeyi atmak için yetkiniz yok.' });
    }
    const activeTarget = activeUsers.get(targetUserId);
    const lookupIdentity = activeTarget || { id: targetUserId, accountId: targetUserId, username: targetUserId };
    const kickedMember = findServerMember(s, lookupIdentity);
    if (targetUserId === s.ownerId || (kickedMember && kickedMember.isOwner) || isServerOwner(lookupIdentity, s)) {
      return socket.emit('server_action_error', { message: 'Sunucu sahibini atamazsınız!' });
    }
    if (s.members) {
      const targetLower = String(lookupIdentity.username || '').toLowerCase();
      s.members = s.members.filter(
        (m) =>
          m.userId !== targetUserId &&
          (!lookupIdentity.accountId || m.userId !== lookupIdentity.accountId) &&
          (!targetLower || m.username.toLowerCase() !== targetLower)
      );
    }
    saveServers(servers);
    addAuditLog('UYE_ATILDI', `${kickedMember?.username || targetUserId} sunucudan atildi (Yetkili: ${user.username})`, 'warn');
    emitServerUpdatedToMembers(s);
    const kickedName = kickedMember?.username || activeTarget?.username;
    onModerationEvent?.(s.id, {
      targetUsername: kickedName || targetUserId,
      moderatorUsername: user.username,
      action: 'kick',
      reason: 'Sunucu yetkilisi tarafından atıldı',
    });
    if (kickedName) emitToUserSockets(kickedName, 'server_removed', { serverId });
  });

  socket.on('timeout_server_member', (rawPayload: unknown) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const parsed = validateSocketPayload(timeoutServerMemberSocketSchema, rawPayload, undefined, (err) => {
      socket.emit('server_action_error', { message: err.error });
    });
    if (!parsed) return;
    const { serverId, targetUsername, durationMinutes } = parsed;
    const s = servers.find((srv) => srv.id === serverId);
    if (!s) return;
    if (!checkServerPermission(user, s, 'kick_members') && !checkServerPermission(user, s, 'mute_members')) {
      return socket.emit('server_action_error', { message: 'Üyeyi susturmak için yetkiniz yok.' });
    }
    const targetLower = targetUsername.toLowerCase();
    const targetAcc = registeredAccounts.get(targetLower);
    if (targetAcc?.role === 'admin' || isServerOwner({ id: targetAcc?.id, accountId: targetAcc?.id, username: targetAcc?.username || targetUsername }, s)) {
      return socket.emit('server_action_error', { message: 'Yöneticilere veya sunucu sahibine zaman aşımı uygulanamaz.' });
    }
    if (!s.timeouts) s.timeouts = {};
    if (durationMinutes <= 0) {
      delete s.timeouts[targetLower];
      addAuditLog('ZAMAN_ASIMI_KALDIRILDI', `${targetUsername} kullanıcısının susturması kaldırıldı (Yetkili: ${user.username})`, 'info');
      onModerationEvent?.(s.id, { targetUsername, moderatorUsername: user.username, action: 'untimeout', reason: 'Zaman aşımı kaldırıldı' });
    } else {
      s.timeouts[targetLower] = Date.now() + durationMinutes * 60 * 1000;
      addAuditLog('ZAMAN_ASIMI_UYGULANDI', `${targetUsername} ${durationMinutes} dakika susturuldu (Yetkili: ${user.username})`, 'warn');
      onModerationEvent?.(s.id, {
        targetUsername,
        moderatorUsername: user.username,
        action: 'timeout',
        reason: `${durationMinutes} dakika zaman aşımı uygulandı`,
        durationMinutes,
      });
    }
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });

  socket.on('create_server_invite', ({ serverId, maxUses, expireMinutes, sourceLabel }: { serverId: string; maxUses?: number; expireMinutes?: number; sourceLabel?: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user) return;
    const s = servers.find((srv) => srv.id === serverId);
    if (!s) return;
    if (!s.invites) s.invites = [];
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const newInvite = {
      code,
      serverId,
      createdBy: user.username,
      createdAt: new Date().toISOString(),
      expiresAt: expireMinutes && expireMinutes > 0 ? Date.now() + expireMinutes * 60 * 1000 : null,
      maxUses: maxUses && maxUses > 0 ? maxUses : undefined,
      uses: 0,
      sourceLabel: normalizeInviteSourceLabel(sourceLabel),
      recentJoiners: [],
    };
    s.invites.unshift(newInvite);
    if (s.invites.length > 20) s.invites = s.invites.slice(0, 20);
    saveServers(servers);
    emitServerUpdatedToMembers(s);
    socket.emit('server_invite_created', newInvite);
  });

  socket.on('preview_server_invite', ({ code }: { code: string }) => {
    const cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode) return socket.emit('preview_invite_response', { success: false, error: 'Davet kodu boş olamaz.' });
    const lowerVanity = (code || '').trim().toLowerCase();
    for (const s of servers) {
      const inv = s.invites?.find((i) => i.code === cleanCode);
      const isVanityMatch = Boolean(s.vanityCode && s.vanityCode.toLowerCase() === lowerVanity);
      if (inv || isVanityMatch) {
        if (inv && inv.expiresAt && inv.expiresAt < Date.now()) {
          return socket.emit('preview_invite_response', { success: false, error: 'Bu davet linkinin süresi dolmuş.' });
        }
        if (inv && inv.maxUses && inv.uses >= inv.maxUses) {
          return socket.emit('preview_invite_response', { success: false, error: 'Bu davet linki maksimum kullanım sınırına ulaşmış.' });
        }
        return socket.emit('preview_invite_response', {
          success: true,
          server: {
            id: s.id,
            name: s.name,
            icon: s.icon,
            bannerGradient: s.bannerGradient,
            bannerImage: s.bannerImage,
            description: s.description,
            memberCount: s.members?.length || 0,
          },
        });
      }
    }
    socket.emit('preview_invite_response', { success: false, error: 'Geçersiz veya bulunamayan davet kodu.' });
  });

  socket.on('join_server_by_invite', ({ code }: { code: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !code) return;
    const cleanCode = code.trim().toUpperCase();
    const lowerVanity = code.trim().toLowerCase();
    for (const s of servers) {
      const inv = s.invites?.find((i) => i.code === cleanCode);
      const isVanityMatch = Boolean(s.vanityCode && s.vanityCode.toLowerCase() === lowerVanity);
      if (inv || isVanityMatch) {
        if (deps.antiRaidTracker?.isServerLockedDown(s) && s.antiRaidConfig?.pauseInvites !== false && user.role !== 'admin') {
          return socket.emit('join_invite_response', {
            success: false,
            error: 'Bu sunucuda şu anda Raid Kalkanı kilit modu aktif olduğu için yeni katılımlar geçici olarak duraklatıldı.',
          });
        }
        if (inv && inv.expiresAt && inv.expiresAt < Date.now()) {
          return socket.emit('join_invite_response', { success: false, error: 'Bu davet linkinin süresi dolmuş.' });
        }
        if (inv && inv.maxUses && inv.uses >= inv.maxUses) {
          return socket.emit('join_invite_response', { success: false, error: 'Bu davet linki maksimum kullanım sınırına ulaşmış.' });
        }
        const wasAdded = addUserToServer(user, s, inv?.createdBy);
        if (wasAdded && deps.antiRaidTracker) {
          const raidRes = deps.antiRaidTracker.recordJoinAndCheck(s);
          if (raidRes.triggered) deps.onAntiRaidTriggered?.(s, raidRes.slowmodeApplied);
        }
        if (inv) {
          inv.uses += 1;
          const joiners = Array.isArray(inv.recentJoiners) ? inv.recentJoiners : [];
          joiners.push({ username: user.username, joinedAt: new Date().toISOString() });
          inv.recentJoiners = joiners.slice(-50);
        }
        saveServers(servers);
        emitServerUpdatedToMembers(s);
        const srvMsgs = getInitialMessagesForServers([s], user.username);
        return socket.emit('join_invite_response', {
          success: true,
          serverId: s.id,
          serverName: s.name,
          server: s,
          messages: srvMsgs.initialMessages,
          hasMoreMessages: srvMsgs.hasMoreMessages,
        });
      }
    }
    socket.emit('join_invite_response', { success: false, error: 'Geçersiz veya bulunamayan davet kodu.' });
  });

  socket.on('boost_server', ({ serverId }: { serverId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !serverId) return;
    if (!socketEventLimiter.allow(socket.id, 'boost_server', 5, 30_000)) return;
    const s = servers.find((srv) => srv.id === serverId);
    if (!s) return socket.emit('boost_server_response', { success: false, error: 'Sunucu bulunamadı.' });
    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (!acc || (acc.walletBalance ?? 0) < deps.BOOST_COST_COINS) {
      return socket.emit('boost_server_response', {
        success: false,
        error: `Sunucu takviyesi için ${deps.BOOST_COST_COINS} Coin gerekir. Mevcut bakiyeniz: ${acc?.walletBalance ?? 0} Coin.`,
      });
    }
    acc.walletBalance = (acc.walletBalance ?? 0) - deps.BOOST_COST_COINS;
    user.walletBalance = acc.walletBalance;
    const now = Date.now();
    if (!s.boosts) s.boosts = [];
    s.boosts.push({
      id: `bst-${now}-${Math.random().toString(36).slice(2, 6)}`,
      username: user.username,
      coinsSpent: deps.BOOST_COST_COINS,
      boostedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + deps.BOOST_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    });
    saveAccounts?.(registeredAccounts);
    saveServers(servers);
    emitUserUpdated(user);
    emitServerUpdatedToMembers(s);
    const summary = deps.computeServerBoostSummary(s);
    addAuditLog('SUNUCU_TAKVIYE', `${user.username}, "${s.name}" sunucusunu takviye etti (Seviye ${summary.tier}, ${summary.activeBoostCount} Boost).`, 'info');
    deps.onServerBoosted?.({ server: s, user, tier: summary.tier, activeBoostCount: summary.activeBoostCount });
    socket.emit('boost_server_response', {
      success: true,
      serverId: s.id,
      tier: summary.tier,
      activeBoostCount: summary.activeBoostCount,
      walletBalance: acc.walletBalance,
    });
  });

  socket.on(
    'create_server_event',
    ({ serverId, title, description, startTime, voiceChannelId }: { serverId: string; title: string; description?: string; startTime: string; voiceChannelId?: string | null }) => {
      const user = activeUsers.get(socket.id);
      if (!user || !serverId) return;
      const s = servers.find((srv) => srv.id === serverId);
      if (!s || !checkServerPermission(user, s, 'manage_channels')) {
        return socket.emit('server_action_error', { message: 'Etkinlik oluşturmak için yetkiniz yok.' });
      }
      const cleanTitle = sanitizeText(title).trim().slice(0, 100);
      if (!cleanTitle || !startTime) return;
      if (!s.events) s.events = [];
      s.events.unshift({
        id: `evt-${Date.now()}`,
        title: cleanTitle,
        description: sanitizeText(description || '').trim().slice(0, 400),
        startTime: sanitizeText(startTime).trim().slice(0, 64),
        voiceChannelId: voiceChannelId || null,
        createdBy: user.username,
        rsvps: [user.username],
      });
      if (s.events.length > 30) s.events = s.events.slice(0, 30);
      saveServers(servers);
      emitServerUpdatedToMembers(s);
    }
  );

  socket.on('rsvp_server_event', ({ serverId, eventId }: { serverId: string; eventId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !serverId || !eventId) return;
    const s = servers.find((srv) => srv.id === serverId);
    const ev = s?.events?.find((e) => e.id === eventId);
    if (!s || !ev) return;
    const idx = ev.rsvps.findIndex((u) => u.toLowerCase() === user.username.toLowerCase());
    if (idx === -1) ev.rsvps.push(user.username);
    else ev.rsvps.splice(idx, 1);
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });

  socket.on('delete_server_event', ({ serverId, eventId }: { serverId: string; eventId: string }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !serverId || !eventId) return;
    const s = servers.find((srv) => srv.id === serverId);
    const ev = s?.events?.find((e) => e.id === eventId);
    if (!s || !ev) return;
    const canDelete = ev.createdBy.toLowerCase() === user.username.toLowerCase() || checkServerPermission(user, s, 'manage_server');
    if (!canDelete) return;
    s.events = (s.events || []).filter((e) => e.id !== eventId);
    saveServers(servers);
    emitServerUpdatedToMembers(s);
  });
}
