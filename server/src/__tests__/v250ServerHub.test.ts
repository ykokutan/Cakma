import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Socket } from 'socket.io';
import type { Server, User } from '../types.js';
import { buildDiscoverableServerSummaries } from '../utils/serverDiscovery.js';
import { registerServerAdminSocketHandlers } from '../features/serverAdminSocketHandlers.js';
import type { SocketEventRateLimiter } from '../utils/socketGuard.js';

function createUser(overrides: Partial<User> = {}): User {
  return {
    id: 'usr-1',
    accountId: 'acc-1',
    username: 'alice',
    avatar: 'A',
    status: 'online',
    role: 'user',
    isMuted: false,
    isDeafened: false,
    isSpeaking: false,
    isScreenSharing: false,
    ...overrides,
  };
}

describe('v2.5.0 Server Hub Backend Additions', () => {
  it('populates rules and publicChannels without private, temp-creator, or password leaks', () => {
    const serverId = 'srv-hub-1';
    const srv: Server = {
      id: serverId,
      name: 'Keşfet Hub',
      icon: '🚀',
      ownerId: 'acc-1',
      roles: [],
      members: [
        { userId: 'acc-1', username: 'alice', avatar: 'A', roleIds: [], joinedAt: '2026-01-01' },
      ],
      isPublic: true,
      category: 'tech',
      tags: ['typescript', 'sfu'],
      rules: ['Saygılı ol', '  ', 'Spam yasak'],
      channels: [
        { id: 'c1', serverId, name: 'genel', type: 'text', topic: 'Ana sohbet' },
        { id: 'c2', serverId, name: 'gizli-oda', type: 'text', isPrivate: true },
        { id: 'c3', serverId, name: 'sifreli-ses', type: 'voice', password: 'secret' },
        { id: 'c4', serverId, name: 'Oda Kur', type: 'voice', isTempCreatorChannel: true },
        { id: 'c5', serverId, name: 'Acik Ses', type: 'voice', topic: 'Takım sesi' },
      ],
    };

    const activeUsers: User[] = [
      createUser({ id: 's1', accountId: 'acc-1', username: 'alice', currentVoiceChannelId: 'c5' }),
      createUser({ id: 's2', accountId: 'acc-1', username: 'Alice', currentVoiceChannelId: 'c5' }),
    ];

    const summaries = buildDiscoverableServerSummaries([srv], activeUsers);
    assert.equal(summaries.length, 1);
    const s = summaries[0];
    assert.deepEqual(s.rules, ['Saygılı ol', 'Spam yasak']);
    assert.deepEqual(
      (s.publicChannels || []).map((c) => c.id),
      ['c1', 'c5']
    );
    assert.equal(s.publicChannels?.find((c) => c.id === 'c5')?.activeVoiceCount, 1);
    for (const c of s.publicChannels || []) {
      assert.equal('password' in c, false);
    }
  });

  it('persists sanitized description, bannerGradient, tags, and safe icon in create_server', () => {
    const handlers = new Map<string, (payload: unknown) => void>();
    const emitted: Array<{ event: string; payload: unknown }> = [];
    const fakeSocket = {
      id: 'sock-1',
      on: (event: string, fn: (payload: unknown) => void) => {
        handlers.set(event, fn);
      },
      emit: (event: string, payload: unknown) => {
        emitted.push({ event, payload });
      },
    } as unknown as Socket;

    const servers: Server[] = [];
    const user = createUser();
    const activeUsers = new Map<string, User>([['sock-1', user]]);

    registerServerAdminSocketHandlers(fakeSocket, {
      io: { to: () => ({ emit: () => {} }) } as never,
      activeUsers,
      registeredAccounts: new Map(),
      servers,
      messages: {},
      socketEventLimiter: { allow: () => true } as unknown as SocketEventRateLimiter,
      sanitizeText: (str: string) => str.replace(/</g, '&lt;').replace(/>/g, '&gt;'),
      isSafeImageMedia: (val: string) => val.startsWith('data:image/png;base64,'),
      isSafeEmojiOrShortIcon: (val: string) => val.length > 0 && val.length <= 16,
      checkServerPermission: () => true,
      addUserToServer: () => true,
      saveServers: () => {},
      saveChannelMessageBulkReplace: () => {},
      emitToServerMembers: () => {},
      emitServerUpdatedToMembers: () => {},
      emitServersUpdatedForAll: () => {},
      emitToUserSockets: (_uname, event, payload) => emitted.push({ event, payload }),
      emitToChannelAudience: () => {},
      emitUserUpdated: () => {},
      cleanupTemporaryChannels: () => {},
      getInitialMessagesForServers: () => ({ initialMessages: {}, hasMoreMessages: {} }),
      addAuditLog: () => {},
    });

    const createHandler = handlers.get('create_server');
    assert.ok(createHandler);

    createHandler({
      name: 'Yeni Topluluk',
      icon: 'data:image/png;base64,iVBORw0KGgo=',
      template: 'community',
      isPublic: true,
      category: 'tech',
      description: '  <script>alert(1)</script> Merhaba geliştiriciler!  ',
      bannerGradient: 'from-emerald-600 via-teal-600 to-cyan-600',
      tags: ['TypeScript', 'typescript', 'LiveKit', 'a', 'b', 'c', 'd', 'extra'],
    });

    assert.equal(servers.length, 1);
    const created = servers[0];
    assert.equal(created.icon, 'data:image/png;base64,iVBORw0KGgo=');
    assert.equal(created.bannerGradient, 'from-emerald-600 via-teal-600 to-cyan-600');
    assert.ok(created.description?.startsWith('&lt;script&gt;'));
    assert.deepEqual(created.tags, ['typescript', 'livekit', 'a', 'b', 'c', 'd']);

    createHandler({
      name: 'Güvensiz Resim Fallback',
      icon: 'javascript:alert(1)',
      template: 'gaming',
      bannerGradient: 'not;safe{gradient}',
    });

    assert.equal(servers.length, 2);
    assert.equal(servers[1].icon, '🎮');
    assert.equal(servers[1].bannerGradient, undefined);
  });
});
