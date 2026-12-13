import crypto from 'node:crypto';
import express, { type Express, type Request, type RequestHandler, type Response } from 'express';
import type { RegisteredAccount, Server, SocialPostAttachment, SocialPostRecord, User } from '../../types.js';
import type { AuthenticatedRequest } from '../../utils/adminAuth.js';
import { checkAutoModContent } from '../../utils/security.js';
import { isUserMemberOfServer } from '../../utils/serverDiscovery.js';
import type { SystemConfig } from '../../storage.js';
import {
  createSocialCommentBodySchema,
  createSocialPostBodySchema,
  pollVoteSocialBodySchema,
  validateBody,
} from '../../validation/index.js';
import {
  SocialService,
  extractHashtags,
  extractMentions,
  isSafeSocialUrl,
} from './socialService.js';
import type { SocialPlatformStore } from './socialStore.js';

export interface SocialPostsRoutesDeps {
  requireAuth: RequestHandler;
  store: SocialPlatformStore;
  service: SocialService;
  servers: Server[];
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  registeredAccounts: Map<string, RegisteredAccount>;
  sanitizeText: (input: string) => string;
  getSystemConfig: () => SystemConfig;
  searchFtsPostIds?: (query: string, limit?: number) => string[];
}

export function registerSocialPostsRoutes(app: Express, deps: SocialPostsRoutesDeps): void {
  const { requireAuth, store, service, servers, registeredAccounts, saveAccounts, sanitizeText, getSystemConfig } = deps;
  const json32 = express.json({ limit: '32kb' });

  app.get('/api/social/feed', requireAuth, (req: Request, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const viewer = authUser.account;
    const tab = String(req.query.tab || 'discover').toLowerCase();
    const hashtag = String(req.query.hashtag || '').trim().toLowerCase().replace(/^#/, '');
    const q = String(req.query.q || '').trim().toLowerCase();
    const cursor = String(req.query.cursor || '').trim();
    const limit = Math.max(1, Math.min(40, Number(req.query.limit) || 20));

    const visiblePosts = store.state.posts.filter((p) => service.canViewPost(viewer, p));
    let filtered = visiblePosts;

    if (tab === 'following') {
      const vLower = viewer.username.toLowerCase();
      filtered = filtered.filter(
        (p) => p.authorUsername.toLowerCase() === vLower || service.isEffectiveFollowing(vLower, p.authorUsername)
      );
    } else if (tab === 'servers') {
      const viewerUser = { id: viewer.id, username: viewer.username, role: viewer.role } as User;
      const myServerIds = new Set(servers.filter((s) => isUserMemberOfServer(viewerUser, s)).map((s) => s.id));
      filtered = filtered.filter((p) => p.visibility === 'server' && p.serverId && myServerIds.has(p.serverId));
    } else if (tab === 'bookmarks') {
      const vLower = viewer.username.toLowerCase();
      filtered = filtered.filter((p) => p.bookmarks.some((u) => u.toLowerCase() === vLower));
    }

    if (hashtag) {
      filtered = filtered.filter((p) => p.hashtags.includes(hashtag));
    }
    if (q) {
      const ftsHits = deps.searchFtsPostIds?.(q, 100) || [];
      const ftsSet = new Set(ftsHits);
      filtered = filtered.filter(
        (p) =>
          ftsSet.has(p.id) ||
          p.content.toLowerCase().includes(q) ||
          p.authorUsername.toLowerCase().includes(q) ||
          p.hashtags.some((h) => h.includes(q.replace(/^#/, '')))
      );
    }

    const nowMs = Date.now();
    const commentCounts = new Map<string, number>();
    for (const c of store.state.comments) {
      commentCounts.set(c.postId, (commentCounts.get(c.postId) || 0) + 1);
    }

    const sorted = [...filtered].sort((a, b) => {
      if (tab === 'discover' && !q && !hashtag) {
        const scoreDiff =
          service.computeDiscoverScore(b, commentCounts.get(b.id) || 0, nowMs) -
          service.computeDiscoverScore(a, commentCounts.get(a.id) || 0, nowMs);
        if (Math.abs(scoreDiff) > 0.05) return scoreDiff;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });

    const startIdx = cursor ? Math.max(0, sorted.findIndex((p) => p.id === cursor) + 1) : 0;
    const page = sorted.slice(startIdx, startIdx + limit);
    const nextCursor = startIdx + limit < sorted.length ? page[page.length - 1]?.id || null : null;

    res.json({
      ok: true,
      posts: page.map((p) => service.toPublicPost(p, viewer)),
      nextCursor,
      trendingHashtags: service.buildTrendingHashtags(visiblePosts, 8),
      suggestedUsers: service.buildSuggestedUsers(viewer, 5),
      liveVoiceRooms: service.buildLiveVoiceSnapshot(viewer, 5),
    });
  });

  app.post('/api/social/posts', requireAuth, json32, validateBody(createSocialPostBodySchema), (req: Request, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const acc = authUser.account;
    const body = req.body as {
      content?: string;
      visibility: 'public' | 'followers' | 'friends' | 'server';
      serverId?: string;
      attachments?: Array<{ id?: string; url: string; name?: string; type: 'image' | 'video' | 'gif' }>;
      poll?: { question: string; options: string[]; expiresHours?: number };
      voiceInvite?: { serverId: string; serverName: string; channelId: string; channelName: string };
      chatShare?: { serverName?: string; channelName?: string; originalAuthor: string; excerpt: string };
      quotePostId?: string;
    };

    const cleanContent = sanitizeText(String(body.content || '')).trim().slice(0, 2200);
    const cleanAttachments: SocialPostAttachment[] = (body.attachments || [])
      .filter((att) => isSafeSocialUrl(att.url))
      .slice(0, 4)
      .map((att, idx) => ({
        id: (att.id || `satt-${Date.now()}-${idx}`).slice(0, 80),
        url: att.url.trim(),
        name: sanitizeText(att.name || 'media').slice(0, 140) || 'media',
        type: att.type,
      }));

    if (!cleanContent && cleanAttachments.length === 0 && !body.poll && !body.voiceInvite && !body.chatShare && !body.quotePostId) {
      return res.status(400).json({ ok: false, error: 'Paylaşım için metin, medya, anket veya kart gerekli.' });
    }

    const sysCfg = getSystemConfig();
    const modCheck = checkAutoModContent(cleanContent, {
      bannedWords: sysCfg.globalBannedWords,
    });
    if (modCheck.blocked) {
      return res.status(400).json({ ok: false, error: modCheck.reason || 'Gönderi moderasyon filtresine takıldı.' });
    }

    if (body.visibility === 'server') {
      const targetSrv = servers.find((s) => s.id === body.serverId);
      const userObj = { id: acc.id, username: acc.username, role: acc.role } as User;
      if (!targetSrv || (acc.role !== 'admin' && !isUserMemberOfServer(userObj, targetSrv))) {
        return res.status(403).json({ ok: false, error: 'Seçili sunucuda paylaşım yetkiniz yok.' });
      }
    }

    const post: SocialPostRecord = {
      id: `sp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      authorUsername: acc.username,
      content: cleanContent,
      visibility: body.visibility || 'public',
      ...(body.visibility === 'server' && body.serverId ? { serverId: body.serverId } : {}),
      attachments: cleanAttachments,
      hashtags: extractHashtags(cleanContent),
      mentions: extractMentions(cleanContent),
      ...(body.poll
        ? {
            poll: {
              question: sanitizeText(body.poll.question).trim().slice(0, 200),
              options: body.poll.options.slice(0, 4).map((opt, idx) => ({
                id: `opt-${idx + 1}`,
                text: sanitizeText(opt).trim().slice(0, 80),
                votes: [],
              })),
              expiresAt: body.poll.expiresHours
                ? new Date(Date.now() + body.poll.expiresHours * 3_600_000).toISOString()
                : undefined,
            },
          }
        : {}),
      ...(body.voiceInvite
        ? {
            voiceInvite: {
              serverId: body.voiceInvite.serverId,
              serverName: sanitizeText(body.voiceInvite.serverName).slice(0, 100),
              channelId: body.voiceInvite.channelId,
              channelName: sanitizeText(body.voiceInvite.channelName).slice(0, 100),
            },
          }
        : {}),
      ...(body.chatShare
        ? {
            chatShare: {
              serverName: body.chatShare.serverName ? sanitizeText(body.chatShare.serverName).slice(0, 100) : undefined,
              channelName: body.chatShare.channelName ? sanitizeText(body.chatShare.channelName).slice(0, 100) : undefined,
              originalAuthor: sanitizeText(body.chatShare.originalAuthor).slice(0, 64),
              excerpt: sanitizeText(body.chatShare.excerpt).slice(0, 800),
            },
          }
        : {}),
      ...(body.quotePostId ? { quotePostId: body.quotePostId } : {}),
      likes: [],
      reposts: [],
      bookmarks: [],
      tipsTotalTry: 0,
      tipsCount: 0,
      createdAt: new Date().toISOString(),
    };

    store.state.posts.unshift(post);
    if (store.state.posts.length > 5000) store.state.posts.length = 5000;
    store.save();

    for (const mentioned of post.mentions) {
      const targetAcc = service.getAccount(mentioned);
      if (targetAcc && service.canViewPost(targetAcc, post)) {
        service.notifyUser(targetAcc.username, {
          type: 'mention',
          fromUsername: acc.username,
          title: 'Gönderide bahsedildin',
          body: `${acc.username}: "${cleanContent.slice(0, 90)}"`,
          postId: post.id,
        });
      }
    }

    return res.status(201).json({ ok: true, post: service.toPublicPost(post, acc) });
  });

  app.get('/api/social/posts/:postId', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const post = store.state.posts.find((p) => p.id === req.params.postId);
    if (!post || !service.canViewPost(viewer, post)) {
      return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı veya erişim izniniz yok.' });
    }
    return res.json({ ok: true, post: service.toPublicPost(post, viewer) });
  });

  app.delete('/api/social/posts/:postId', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const idx = store.state.posts.findIndex((p) => p.id === req.params.postId);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
    const post = store.state.posts[idx];
    if (viewer.role !== 'admin' && post.authorUsername.toLowerCase() !== viewer.username.toLowerCase()) {
      return res.status(403).json({ ok: false, error: 'Bu gönderiyi silme yetkiniz yok.' });
    }
    store.state.posts.splice(idx, 1);
    store.state.comments = store.state.comments.filter((c) => c.postId !== post.id);
    const authorAcc = service.getAccount(post.authorUsername);
    if (authorAcc?.pinnedSocialPostId === post.id) {
      authorAcc.pinnedSocialPostId = undefined;
      saveAccounts(registeredAccounts);
    }
    store.save();
    return res.json({ ok: true });
  });

  app.post('/api/social/posts/:postId/pin', requireAuth, (req: Request, res: Response) => {
    const acc = (req as AuthenticatedRequest).authUser!.account;
    const post = store.state.posts.find((p) => p.id === req.params.postId);
    if (!post || post.authorUsername.toLowerCase() !== acc.username.toLowerCase()) {
      return res.status(404).json({ ok: false, error: 'Yalnızca kendi gönderinizi sabitleyebilirsiniz.' });
    }
    const pinned = acc.pinnedSocialPostId !== post.id;
    acc.pinnedSocialPostId = pinned ? post.id : undefined;
    saveAccounts(registeredAccounts);
    return res.json({ ok: true, pinned, pinnedSocialPostId: acc.pinnedSocialPostId || null });
  });

  app.post('/api/social/posts/:postId/like', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const post = store.state.posts.find((p) => p.id === req.params.postId);
    if (!post || !service.canViewPost(viewer, post)) {
      return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
    }
    const vLower = viewer.username.toLowerCase();
    const existingIdx = post.likes.findIndex((u) => u.toLowerCase() === vLower);
    let liked = false;
    if (existingIdx >= 0) {
      post.likes.splice(existingIdx, 1);
    } else {
      post.likes.push(viewer.username);
      liked = true;
      service.notifyUser(post.authorUsername, {
        type: 'like',
        fromUsername: viewer.username,
        title: 'Gönderini beğendi',
        body: `${viewer.username} gönderini beğendi.`,
        postId: post.id,
      });
    }
    store.save();
    return res.json({ ok: true, liked, likesCount: post.likes.length });
  });

  app.post('/api/social/posts/:postId/repost', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const post = store.state.posts.find((p) => p.id === req.params.postId);
    if (!post || !service.canViewPost(viewer, post)) {
      return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
    }
    const vLower = viewer.username.toLowerCase();
    const existingIdx = post.reposts.findIndex((u) => u.toLowerCase() === vLower);
    let reposted = false;
    if (existingIdx >= 0) {
      post.reposts.splice(existingIdx, 1);
    } else {
      post.reposts.push(viewer.username);
      reposted = true;
      service.notifyUser(post.authorUsername, {
        type: 'repost',
        fromUsername: viewer.username,
        title: 'Gönderini paylaştı',
        body: `${viewer.username} gönderini yeniden paylaştı.`,
        postId: post.id,
      });
    }
    store.save();
    return res.json({ ok: true, reposted, repostsCount: post.reposts.length });
  });

  app.post('/api/social/posts/:postId/bookmark', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const post = store.state.posts.find((p) => p.id === req.params.postId);
    if (!post || !service.canViewPost(viewer, post)) {
      return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
    }
    const vLower = viewer.username.toLowerCase();
    const existingIdx = post.bookmarks.findIndex((u) => u.toLowerCase() === vLower);
    let bookmarked = false;
    if (existingIdx >= 0) {
      post.bookmarks.splice(existingIdx, 1);
    } else {
      post.bookmarks.push(viewer.username);
      bookmarked = true;
    }
    store.save();
    return res.json({ ok: true, bookmarked });
  });

  app.post(
    '/api/social/posts/:postId/poll-vote',
    requireAuth,
    json32,
    validateBody(pollVoteSocialBodySchema),
    (req: Request, res: Response) => {
      const viewer = (req as AuthenticatedRequest).authUser!.account;
      const post = store.state.posts.find((p) => p.id === req.params.postId);
      if (!post || !post.poll || !service.canViewPost(viewer, post)) {
        return res.status(404).json({ ok: false, error: 'Anket bulunamadı.' });
      }
      if (post.poll.expiresAt && Date.parse(post.poll.expiresAt) <= Date.now()) {
        return res.status(400).json({ ok: false, error: 'Bu anketin oylama süresi dolmuştur.' });
      }
      const { optionId } = req.body as { optionId: string };
      const targetOpt = post.poll.options.find((o) => o.id === optionId);
      if (!targetOpt) return res.status(400).json({ ok: false, error: 'Geçersiz anket seçeneği.' });

      const vLower = viewer.username.toLowerCase();
      for (const opt of post.poll.options) {
        opt.votes = opt.votes.filter((u) => u.toLowerCase() !== vLower);
      }
      targetOpt.votes.push(viewer.username);
      store.save();
      return res.json({ ok: true, post: service.toPublicPost(post, viewer) });
    }
  );

  app.get('/api/social/posts/:postId/comments', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const post = store.state.posts.find((p) => p.id === req.params.postId);
    if (!post || !service.canViewPost(viewer, post)) {
      return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
    }
    const comments = store.state.comments
      .filter((c) => c.postId === post.id && !service.isBlockedBetween(viewer.username, c.authorUsername))
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((c) => service.toPublicComment(c, viewer));
    return res.json({ ok: true, comments });
  });

  app.post(
    '/api/social/posts/:postId/comments',
    requireAuth,
    json32,
    validateBody(createSocialCommentBodySchema),
    (req: Request, res: Response) => {
      const viewer = (req as AuthenticatedRequest).authUser!.account;
      const post = store.state.posts.find((p) => p.id === req.params.postId);
      if (!post || !service.canViewPost(viewer, post)) {
        return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
      }
      const body = req.body as { content: string; parentCommentId?: string };
      const clean = sanitizeText(body.content).trim().slice(0, 1000);
      if (!clean) return res.status(400).json({ ok: false, error: 'Yorum boş olamaz.' });

      const mod = checkAutoModContent(clean, { bannedWords: getSystemConfig().globalBannedWords });
      if (mod.blocked) return res.status(400).json({ ok: false, error: mod.reason || 'Yorum engellendi.' });

      const comment = {
        id: `sc-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        postId: post.id,
        ...(body.parentCommentId ? { parentCommentId: body.parentCommentId } : {}),
        authorUsername: viewer.username,
        content: clean,
        likes: [] as string[],
        createdAt: new Date().toISOString(),
      };
      store.state.comments.push(comment);
      store.save();

      service.notifyUser(post.authorUsername, {
        type: 'comment',
        fromUsername: viewer.username,
        title: 'Gönderine yorum yaptı',
        body: `${viewer.username}: "${clean.slice(0, 90)}"`,
        postId: post.id,
      });

      return res.status(201).json({ ok: true, comment: service.toPublicComment(comment, viewer) });
    }
  );

  app.delete('/api/social/posts/:postId/comments/:commentId', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const idx = store.state.comments.findIndex(
      (c) => c.id === req.params.commentId && c.postId === req.params.postId
    );
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Yorum bulunamadı.' });
    const comment = store.state.comments[idx];
    if (viewer.role !== 'admin' && comment.authorUsername.toLowerCase() !== viewer.username.toLowerCase()) {
      return res.status(403).json({ ok: false, error: 'Bu yorumu silme yetkiniz yok.' });
    }
    store.state.comments.splice(idx, 1);
    store.save();
    return res.json({ ok: true });
  });
}
