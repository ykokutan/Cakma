import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '../sqliteStore.js';
import { registerSocialPlatformRoutes } from '../features/social/index.js';
import { adsSettingsUpdateSchema } from '../validation/index.js';
import { VALID_AD_SLOTS } from '../features/adsService.js';
import type { ContentReport, Message, RegisteredAccount, Server, User } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { SystemConfig } from '../storage.js';

function makeAccount(
  id: string,
  username: string,
  role: 'admin' | 'user' = 'user',
  extra: Partial<RegisteredAccount> = {}
): RegisteredAccount {
  return {
    id,
    username,
    email: `${username}@example.com`,
    password: 'hashed-password',
    avatar: '👤',
    role,
    createdAt: '2026-01-01T00:00:00.000Z',
    friends: [],
    blockedUsers: [],
    walletBalance: 500,
    ...extra,
  };
}

test('v5.0.0 Social Platform: SQLite v3, posts/polls/comments, visibility, follows/privacy, 24h stories, tips, 5651 mod & AdSlot', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-v500-social-'));
  const sqlite = new SqliteStore(tmpDir);
  await sqlite.init();

  const alice = makeAccount('u-alice', 'Alice', 'user', { walletBalance: 500, friends: ['Bob'] });
  const bob = makeAccount('u-bob', 'Bob', 'user', { walletBalance: 100, friends: ['Alice'] });
  const carol = makeAccount('u-carol', 'Carol', 'user', { walletBalance: 50, isPrivateSocial: true });
  const admin = makeAccount('u-admin', 'ModAdmin', 'admin', { walletBalance: 1000 });

  const accounts = new Map<string, RegisteredAccount>([
    ['alice', alice],
    ['bob', bob],
    ['carol', carol],
    ['modadmin', admin],
  ]);

  const servers: Server[] = [
    {
      id: 'srv-main',
      name: 'Oyun Lobisi',
      icon: '🎮',
      ownerId: 'Alice',
      channels: [{ id: 'ch-genel', serverId: 'srv-main', name: 'genel', type: 'text' }],
      roles: [],
      members: [
        { userId: 'u-alice', username: 'Alice', avatar: '👤', roleIds: [], joinedAt: '2026-01-01T00:00:00.000Z' },
        { userId: 'u-bob', username: 'Bob', avatar: '👤', roleIds: [], joinedAt: '2026-01-01T00:00:00.000Z' },
      ],
    },
  ];

  const messages: Record<string, Message[]> = {};
  const contentReports: ContentReport[] = [];
  const emittedEvents: Array<{ username: string; event: string; payload: unknown }> = [];
  const sysConfig: SystemConfig = {
    globalBannedWords: ['yasakkelime'],
    customAds: [],
  } as unknown as SystemConfig;

  const app = express();
  app.use(express.json());

  const requireAuth: express.RequestHandler = (req, res, next) => {
    const uname = String(req.headers['x-test-user'] || '').toLowerCase();
    const acc = accounts.get(uname);
    if (!acc) return res.status(401).json({ ok: false, error: 'Unauthorized' });
    (req as AuthenticatedRequest).authUser = {
      username: acc.username,
      role: acc.role,
      adminTier: acc.role === 'admin' ? 'super_admin' : null,
      account: acc,
    };
    next();
  };
  const requireAdminPerm = () => requireAuth;

  const { store } = registerSocialPlatformRoutes(app, {
    persistentDir: tmpDir,
    sqliteBackend: sqlite.asKvBackend(),
    syncFts: (posts) => sqlite.syncSocialPostsFts(posts),
    searchFtsPostIds: (q, limit) => sqlite.searchSocialPostsFts(q, limit),
    requireAuth,
    requireAdminPermission: requireAdminPerm,
    registeredAccounts: accounts,
    activeUsers: new Map<string, User>(),
    servers,
    messages,
    contentReports,
    saveAccounts: () => {},
    saveContentReports: () => {},
    saveChannelMessageUpsert: () => {},
    emitToUserSockets: (username, event, payload) => {
      emittedEvents.push({ username, event, payload });
    },
    sanitizeText: (input) => String(input ?? ''),
    getSystemConfig: () => sysConfig,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const reqJson = async (user: string, method: string, urlPath: string, body?: unknown) => {
    const r = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        'content-type': 'application/json',
        'x-test-user': user,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const json = (await r.json()) as Record<string, unknown>;
    return { status: r.status, json };
  };

  try {
    // 1. AdSlot & Zod validation check
    assert.ok(VALID_AD_SLOTS.includes('social_feed'));
    const adValidation = adsSettingsUpdateSchema.safeParse({
      adsense: {
        enabled: true,
        publisherId: 'ca-pub-1234567890123456',
        slots: {
          discover_spotlight: 's1',
          friends_sidebar: 's2',
          auth_showcase: '',
          social_feed: 's3',
        },
      },
    });
    assert.equal(adValidation.success, true);

    const invalidEmptyPost = await reqJson('alice', 'POST', '/api/social/posts', {
      content: '   ',
      visibility: 'public',
    });
    assert.equal(invalidEmptyPost.status, 400);

    // 2. Post creation with #hashtag, @mention, 2-option Poll + FTS5 search
    const createdPostRes = await reqJson('alice', 'POST', '/api/social/posts', {
      content: 'Yeni oyun gecesi başlıyor #oyun500 @Bob katıl!',
      visibility: 'public',
      poll: {
        question: 'Hangi oyun?',
        options: ['Valorant', 'CS2'],
      },
    });
    assert.equal(createdPostRes.status, 201);
    const createdPost = createdPostRes.json.post as { id: string; hashtags: string[]; mentions: string[]; poll: { options: Array<{ id: string }> } };
    assert.ok(createdPost.hashtags.includes('oyun500'));
    assert.ok(createdPost.mentions.includes('Bob'));
    assert.ok(emittedEvents.some((e) => e.username === 'Bob' && e.event === 'social_notification'));

    const ftsIds = sqlite.searchSocialPostsFts('oyun500', 10);
    assert.ok(ftsIds.includes(createdPost.id));

    // Poll vote, like, repost, bookmark, pin & nested comments
    const voteRes = await reqJson('bob', 'POST', `/api/social/posts/${createdPost.id}/poll-vote`, {
      optionId: createdPost.poll.options[0].id,
    });
    assert.equal(voteRes.status, 200);

    const likeRes = await reqJson('bob', 'POST', `/api/social/posts/${createdPost.id}/like`);
    assert.equal(likeRes.status, 200);
    assert.equal(likeRes.json.liked, true);

    const repostRes = await reqJson('bob', 'POST', `/api/social/posts/${createdPost.id}/repost`);
    assert.equal(repostRes.status, 200);
    assert.equal(repostRes.json.reposted, true);

    const bmRes = await reqJson('bob', 'POST', `/api/social/posts/${createdPost.id}/bookmark`);
    assert.equal(bmRes.status, 200);
    assert.equal(bmRes.json.bookmarked, true);

    const pinRes = await reqJson('alice', 'POST', `/api/social/posts/${createdPost.id}/pin`);
    assert.equal(pinRes.status, 200);
    assert.equal(pinRes.json.pinned, true);

    const commentRes = await reqJson('bob', 'POST', `/api/social/posts/${createdPost.id}/comments`, {
      content: 'Harika fikir @Alice!',
    });
    assert.equal(commentRes.status, 201);
    const parentComment = commentRes.json.comment as { id: string };

    const nestedRes = await reqJson('alice', 'POST', `/api/social/posts/${createdPost.id}/comments`, {
      content: 'Hemen geliyoruz!',
      parentCommentId: parentComment.id,
    });
    assert.equal(nestedRes.status, 201);

    const commentsFetch = await reqJson('alice', 'GET', `/api/social/posts/${createdPost.id}/comments`);
    assert.equal((commentsFetch.json.comments as unknown[]).length, 2);

    // 3. Visibility enforcement (`server` + `friends` + `blockedUsers`)
    const serverOnlyPost = await reqJson('alice', 'POST', '/api/social/posts', {
      content: 'Sadece sunucu içi duyuru',
      visibility: 'server',
      serverId: 'srv-main',
    });
    assert.equal(serverOnlyPost.status, 201);
    const srvPostId = (serverOnlyPost.json.post as { id: string }).id;

    const bobSrvFeed = await reqJson('bob', 'GET', '/api/social/feed?tab=servers');
    assert.ok((bobSrvFeed.json.posts as Array<{ id: string }>).some((p) => p.id === srvPostId));

    const carolSrvFeed = await reqJson('carol', 'GET', '/api/social/feed?tab=discover');
    assert.equal((carolSrvFeed.json.posts as Array<{ id: string }>).some((p) => p.id === srvPostId), false);

    // 4. Follow graph: mutual friend auto-follow + private account pending/accept
    const bobProfile = await reqJson('alice', 'GET', '/api/social/profile/Bob');
    assert.equal((bobProfile.json.profile as { isFriend: boolean; isFollowing: boolean }).isFriend, true);
    assert.equal((bobProfile.json.profile as { isFollowing: boolean }).isFollowing, true);

    const reqPrivateFollow = await reqJson('bob', 'POST', '/api/social/follow/Carol');
    assert.equal(reqPrivateFollow.status, 200);
    assert.equal(reqPrivateFollow.json.status, 'pending');

    const pendingList = await reqJson('carol', 'GET', '/api/social/follow-requests');
    assert.equal((pendingList.json.requests as unknown[]).length, 1);

    const acceptRes = await reqJson('carol', 'POST', '/api/social/follow-requests/Bob/respond', { action: 'accept' });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.json.action, 'accept');
    const carolAfterAccept = await reqJson('bob', 'GET', '/api/social/profile/Carol');
    assert.equal((carolAfterAccept.json.profile as { isFollowing: boolean }).isFollowing, true);

    // Bidirectional blockedUsers isolation
    alice.blockedUsers = ['Carol'];
    const carolBlockedFeed = await reqJson('carol', 'GET', '/api/social/feed?tab=discover');
    assert.equal((carolBlockedFeed.json.posts as Array<{ id: string }>).some((p) => p.id === createdPost.id), false);
    alice.blockedUsers = [];

    // 5. 24h Stories: create, view tracking, DM reply, expiry filtering
    const storyRes = await reqJson('alice', 'POST', '/api/social/stories', {
      caption: 'Canlı yayındayız!',
      visibility: 'public',
    });
    assert.equal(storyRes.status, 201);
    const storyId = (storyRes.json.story as { id: string }).id;

    const viewStory = await reqJson('bob', 'POST', `/api/social/stories/${storyId}/view`);
    assert.equal(viewStory.status, 200);
    assert.equal(viewStory.json.viewersCount, 1);

    const replyStory = await reqJson('bob', 'POST', `/api/social/stories/${storyId}/reply`, {
      content: 'Geliyorum!',
    });
    assert.equal(replyStory.status, 200);
    const dmCh = String(replyStory.json.dmChannelId);
    assert.ok(messages[dmCh]?.some((m) => m.content.includes('[Hikaye Yanıtı] Geliyorum!')));

    // Expired story prune test
    store.state.stories.push({
      id: 'sst-expired',
      authorUsername: 'Alice',
      caption: 'Süresi dolmuş hikaye',
      visibility: 'public',
      bgGradient: 'from-indigo-600 via-purple-600 to-rose-500',
      viewers: [],
      createdAt: new Date(Date.now() - 26 * 3_600_000).toISOString(),
      expiresAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    });
    const storiesRes = await reqJson('bob', 'GET', '/api/social/stories');
    const storyIds = (storiesRes.json.groups as Array<{ stories: Array<{ id: string }> }>).flatMap((g) =>
      g.stories.map((s) => s.id)
    );
    assert.ok(storyIds.includes(storyId));
    assert.equal(storyIds.includes('sst-expired'), false);

    // 6. Atomic wallet tipping + guards
    const selfTip = await reqJson('alice', 'POST', `/api/social/posts/${createdPost.id}/tip`, { amountTry: 10 });
    assert.equal(selfTip.status, 400);

    const overTip = await reqJson('bob', 'POST', `/api/social/posts/${createdPost.id}/tip`, { amountTry: 500 });
    assert.equal(overTip.status, 400);

    const validTip = await reqJson('bob', 'POST', `/api/social/posts/${createdPost.id}/tip`, {
      amountTry: 25,
      message: 'Eline sağlık!',
    });
    assert.equal(validTip.status, 200);
    assert.equal(bob.walletBalance, 75);
    assert.equal(alice.walletBalance, 525);
    assert.equal(validTip.json.tipsTotalTry, 25);

    // 7. 5651 Report & Admin Social Moderation + Shadow Restrict
    const repRes = await reqJson('carol', 'POST', '/api/social/report', {
      targetType: 'post',
      targetId: createdPost.id,
      category: 'spam',
      reason: 'Deneme şikayet gerekçesi',
    });
    assert.equal(repRes.status, 201);
    assert.equal(contentReports.length, 1);

    const restrictRes = await reqJson('modadmin', 'POST', '/api/admin/social/users/Alice/restrict', {
      restricted: true,
    });
    assert.equal(restrictRes.status, 200);
    assert.equal(alice.socialShadowRestricted, true);

    // Non-follower Carol should no longer see Alice's public post in Discover when shadow-restricted
    const carolAfterRestrict = await reqJson('carol', 'GET', '/api/social/feed?tab=discover');
    assert.equal((carolAfterRestrict.json.posts as Array<{ id: string }>).some((p) => p.id === createdPost.id), false);

    const adminOverview = await reqJson('modadmin', 'GET', '/api/admin/social/overview');
    assert.equal(adminOverview.status, 200);
    assert.equal((adminOverview.json.stats as { restrictedUsersCount: number }).restrictedUsersCount, 1);

    const adminDelStory = await reqJson('modadmin', 'DELETE', `/api/admin/social/stories/${storyId}`);
    assert.equal(adminDelStory.status, 200);

    const adminDelPost = await reqJson('modadmin', 'DELETE', `/api/admin/social/posts/${createdPost.id}`);
    assert.equal(adminDelPost.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
