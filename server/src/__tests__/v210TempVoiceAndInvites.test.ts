import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createTempVoiceRoomForUser,
  pruneEmptyTempVoiceRooms,
  updateTempVoiceRoomByOwner,
} from '../features/tempVoiceManager.js';
import type { Channel, Server } from '../types.js';

function makeServer(): { server: Server; hub: Channel } {
  const hub: Channel = {
    id: 'ch-hub',
    name: '➕ Oda Kur',
    type: 'voice',
    serverId: 'srv-1',
    categoryId: 'cat-1',
    isTempCreatorChannel: true,
    bitrateKbps: 128,
    userLimit: 5,
  };
  const server: Server = {
    id: 'srv-1',
    name: 'Test Sunucu',
    ownerId: 'u-owner',
    channels: [hub],
    roles: [],
    members: [],
  };
  return { server, hub };
}

describe('v2.1.0 dynamic temporary voice channel lifecycle', () => {
  it('spawns a user-owned temp room from hub, allows owner updates, and prunes when empty', () => {
    const { server, hub } = makeServer();
    const room = createTempVoiceRoomForUser(server, hub, { id: 'sock-1', username: 'yusuf' });

    assert.equal(room.isTemporary, true);
    assert.equal(room.categoryId, 'cat-1');
    assert.equal(room.createdByUserId, 'sock-1');
    assert.equal(room.tempOwnerUsername, 'yusuf');
    assert.equal(server.channels.length, 2);

    // Non-owner non-admin rejected
    const deny = updateTempVoiceRoomByOwner(
      server,
      room.id,
      { id: 'sock-2', username: 'other' },
      false,
      { name: 'Hack' }
    );
    assert.equal(deny.ok, false);

    // Owner updates room name, limit & password
    const updated = updateTempVoiceRoomByOwner(
      server,
      room.id,
      { id: 'sock-1', username: 'yusuf' },
      false,
      { name: 'Ekip Odası', userLimit: 4, password: 'secret' }
    );
    assert.equal(updated.ok, true);
    if (updated.ok) {
      assert.equal(updated.channel.name, 'Ekip Odası');
      assert.equal(updated.channel.userLimit, 4);
      assert.equal(updated.channel.isLocked, true);
      assert.equal(updated.channel.password, 'secret');
    }

    // Occupied room survives prune
    const changedWhenOccupied = pruneEmptyTempVoiceRooms([server], new Set([room.id]));
    assert.equal(changedWhenOccupied, false);
    assert.equal(server.channels.length, 2);

    // Empty temp room is pruned cleanly while hub stays
    const changedWhenEmpty = pruneEmptyTempVoiceRooms([server], new Set());
    assert.equal(changedWhenEmpty, true);
    assert.equal(server.channels.length, 1);
    assert.equal(server.channels[0].id, hub.id);
  });
});
