import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  registerInviteLandingRoute,
  renderInviteLandingHtml,
  resolveInviteTarget,
} from '../features/inviteLandingRoute.js';
import {
  BookmarksStore,
  MAX_BOOKMARKS_PER_USER,
  MissedCallsStore,
  registerUserProductivityRoutes,
} from '../features/userProductivityRoutes.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import type { Message, RegisteredAccount, Server } from '../types.js';

function makeDummyServer(): Server {
  return {
    id: 'srv-1',
    name: 'Oyun & Kod Topluluğu <Test>',
    description: 'Sesli sohbet ve yazılım odaları',
    icon: '🎮',
    ownerId: 'owner-1',
    channels: [],
    roles: [],
    members: [
      { userId: 'u1', username: 'alice', avatar: 'A', roleIds: [], joinedAt: '2026-01-01T00:00:00.000Z' },
      { userId: 'u2', username: 'bob', avatar: 'B', roleIds: [], joinedAt: '2026-01-01T00:00:00.000Z' },
    ],
    vanityCode: 'oyun-kod',
    invites: [
      {
        code: 'INV2026',
        serverId: 'srv-1',
        createdBy: 'alice',
        createdAt: '2026-01-01T00:00:00.000Z',
        uses: 1,
        maxUses: 10,
      },
      {
        code: 'EXPIRED1',
        serverId: 'srv-1',
        createdBy: 'alice',
        createdAt: '2026-01-01T00:00:00.000Z',
        expiresAt: 1000,
        uses: 0,
      },
      {
        code: 'FULL1',
        serverId: 'srv-1',
        createdBy: 'alice',
        createdAt: '2026-01-01T00:00:00.000Z',
        maxUses: 2,
        uses: 2,
      },
    ],
  };
}

describe('v4.0.0 Growth & Productivity Routes', () => {
  it('resolves valid invites & vanity codes, rejects expired/maxed codes, and escapes OpenGraph HTML', async () => {
    const servers = [makeDummyServer()];
    const byInvite = resolveInviteTarget(servers, 'INV2026', 2000);
    assert.equal(byInvite.valid, true);
    assert.equal(byInvite.server?.id, 'srv-1');

    const byVanity = resolveInviteTarget(servers, 'OYUN-KOD', 2000);
    assert.equal(byVanity.valid, true);
    assert.equal(byVanity.inviteCode, 'oyun-kod');

    const expired = resolveInviteTarget(servers, 'EXPIRED1', 2000);
    assert.equal(expired.valid, false);
    assert.equal(expired.reason, 'expired');

    const maxed = resolveInviteTarget(servers, 'FULL1', 2000);
    assert.equal(maxed.valid, false);
    assert.equal(maxed.reason, 'max_uses');

    const rendered = renderInviteLandingHtml({
      inviteCode: 'INV2026',
      serverName: servers[0].name,
      description: servers[0].description || '',
      icon: servers[0].icon,
      memberCount: 2,
      valid: true,
      baseUrl: 'https://ses.yahyakemalokutan.com',
    });
    assert.ok(rendered.includes('og:title'));
    assert.ok(rendered.includes('&lt;Test&gt;'));
    assert.ok(rendered.includes('/?invite=INV2026'));
    assert.ok(rendered.includes('cakma://invite/INV2026'));

    const app = express();
    registerInviteLandingRoute(app, { getServers: () => servers });
    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      const okRes = await fetch(`http://127.0.0.1:${port}/invite/INV2026`);
      assert.equal(okRes.status, 200);
      const okHtml = await okRes.text();
      assert.ok(okHtml.includes('og:description'));
      assert.ok(okHtml.includes('2 üye'));

      const missingRes = await fetch(`http://127.0.0.1:${port}/invite/NONEXISTENT`);
      assert.equal(missingRes.status, 404);
      const missingHtml = await missingRes.text();
      assert.ok(missingHtml.includes('DAVET GEÇERSİZ'));
    } finally {
      server.close();
    }
  });

  it('persists Bookmarks and Missed Calls per user over authenticated HTTP APIs', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-prod-'));
    try {
      const bookmarksStore = new BookmarksStore(path.join(tmpDir, 'bookmarks.json'));
      const missedCallsStore = new MissedCallsStore(path.join(tmpDir, 'missed.json'));
      const aliceAcc: RegisteredAccount = {
        id: 'acc-alice',
        username: 'alice',
        email: 'alice@example.com',
        avatar: 'A',
        role: 'user',
        password: 'x',
        walletBalance: 0,
        friends: [],
        createdAt: new Date().toISOString(),
      };
      const auth = createAuthMiddlewares({
        verifySessionTokenWithMeta: (t) => (t === 'tok-alice' ? { username: 'alice', iat: Date.now() } : null),
        getAccount: (u) => (u === 'alice' ? aliceAcc : undefined),
      });

      const app = express();
      app.use(express.json());
      registerUserProductivityRoutes(app, {
        bookmarksStore,
        missedCallsStore,
        requireAuth: auth.requireAuth,
      });

      const server = app.listen(0);
      const port = (server.address() as { port: number }).port;
      const base = `http://127.0.0.1:${port}`;
      const headers = { Authorization: 'Bearer tok-alice', 'Content-Type': 'application/json' };

      try {
        const unauthRes = await fetch(`${base}/api/bookmarks`);
        assert.equal(unauthRes.status, 401);

        const sampleMsg: Message = {
          id: 'm-1',
          serverId: 'srv-1',
          channelId: 'ch-1',
          author: { id: 'u2', username: 'bob', avatar: 'B' },
          content: 'Önemli not',
          timestamp: '10:00',
          reactions: {},
        };
        const putRes = await fetch(`${base}/api/bookmarks`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ message: sampleMsg, note: 'Sprint notu', tag: 'önemli' }),
        });
        assert.equal(putRes.status, 200);
        const putBody = (await putRes.json()) as { bookmarks: Array<{ message: Message; note?: string; tag?: string }> };
        assert.equal(putBody.bookmarks.length, 1);
        assert.equal(putBody.bookmarks[0].note, 'Sprint notu');

        const bulkRes = await fetch(`${base}/api/bookmarks`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            bookmarks: Array.from({ length: MAX_BOOKMARKS_PER_USER + 10 }, (_, idx) => ({
              message: { ...sampleMsg, id: `bulk-${idx}` },
            })),
          }),
        });
        assert.equal(bulkRes.status, 200);
        const bulkBody = (await bulkRes.json()) as { bookmarks: unknown[] };
        assert.equal(bulkBody.bookmarks.length, MAX_BOOKMARKS_PER_USER);

        const delRes = await fetch(`${base}/api/bookmarks/bulk-0`, {
          method: 'DELETE',
          headers,
        });
        assert.equal(delRes.status, 200);
        const delBody = (await delRes.json()) as { bookmarks: Array<{ message: { id: string } }> };
        assert.equal(delBody.bookmarks.some((b) => b.message.id === 'bulk-0'), false);

        missedCallsStore.recordMissedCall({
          callerUsername: 'bob',
          callerAvatar: 'B',
          targetUsername: 'alice',
          reason: 'timeout',
        });

        const missedRes = await fetch(`${base}/api/calls/missed`, { headers });
        assert.equal(missedRes.status, 200);
        const missedBody = (await missedRes.json()) as {
          calls: Array<{ id: string; callerUsername: string; acked: boolean }>;
          unreadCount: number;
        };
        assert.equal(missedBody.unreadCount, 1);
        assert.equal(missedBody.calls[0].callerUsername, 'bob');

        const ackRes = await fetch(`${base}/api/calls/missed/ack`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ ids: [missedBody.calls[0].id] }),
        });
        assert.equal(ackRes.status, 200);
        const ackBody = (await ackRes.json()) as { unreadCount: number };
        assert.equal(ackBody.unreadCount, 0);
      } finally {
        server.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
