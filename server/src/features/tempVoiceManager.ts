import type { Channel, Server } from '../types.js';

export function createTempVoiceRoomForUser(
  server: Server,
  hubChannel: Channel,
  user: { id: string; username: string }
): Channel {
  const tempChannelId = `ch-temp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const tempChannel: Channel = {
    id: tempChannelId,
    name: `🔊 ${user.username} Odası`,
    type: 'voice',
    serverId: server.id,
    categoryId: hubChannel.categoryId ?? null,
    isTemporary: true,
    createdByUserId: user.id,
    tempOwnerUsername: user.username,
    bitrateKbps: hubChannel.bitrateKbps || server.bitrateKbps || 128,
    userLimit: hubChannel.userLimit || 0,
  };
  server.channels.push(tempChannel);
  return tempChannel;
}

export function pruneEmptyTempVoiceRooms(
  serversList: Server[],
  occupiedChannelIds: Set<string>
): boolean {
  let changed = false;
  for (const server of serversList) {
    const before = server.channels.length;
    server.channels = server.channels.filter(
      (ch) => !ch.isTemporary || occupiedChannelIds.has(ch.id)
    );
    if (server.channels.length !== before) {
      changed = true;
    }
  }
  return changed;
}

export function updateTempVoiceRoomByOwner(
  server: Server,
  channelId: string,
  requester: { id: string; username: string },
  isAdmin: boolean,
  updates: { name?: string; userLimit?: number; password?: string | null }
): { ok: true; channel: Channel } | { ok: false; error: string } {
  const channel = server.channels.find((c) => c.id === channelId);
  if (!channel || !channel.isTemporary) {
    return { ok: false, error: 'Geçici ses odası bulunamadı.' };
  }
  const isOwner =
    (channel.createdByUserId && channel.createdByUserId === requester.id) ||
    (channel.tempOwnerUsername &&
      channel.tempOwnerUsername.toLowerCase() === requester.username.toLowerCase());
  if (!isOwner && !isAdmin) {
    return { ok: false, error: 'Bu geçici odayı yalnızca oda sahibi veya yönetici düzenleyebilir.' };
  }

  if (typeof updates.name === 'string' && updates.name.trim()) {
    channel.name = updates.name.trim().slice(0, 48);
  }
  if (typeof updates.userLimit === 'number' && Number.isFinite(updates.userLimit)) {
    channel.userLimit = Math.max(0, Math.min(99, Math.round(updates.userLimit)));
  }
  if (updates.password !== undefined) {
    const pwd = typeof updates.password === 'string' ? updates.password.trim() : '';
    channel.password = pwd || undefined;
    channel.isLocked = Boolean(pwd);
  }

  return { ok: true, channel };
}
