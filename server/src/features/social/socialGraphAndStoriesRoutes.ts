import crypto from 'node:crypto';
import express, { type Express, type Request, type RequestHandler, type Response } from 'express';
import type { Message, RegisteredAccount, SocialStoryRecord } from '../../types.js';
import type { AuthenticatedRequest } from '../../utils/adminAuth.js';
import { buildPersistentDmChannelId } from '../../utils/channelAccess.js';
import {
  createSocialStoryBodySchema,
  followRequestRespondSchema,
  socialPrivacyPatchSchema,
  storyReplyBodySchema,
  validateBody,
} from '../../validation/index.js';
import { SocialService, isSafeSocialUrl } from './socialService.js';
import type { SocialPlatformStore } from './socialStore.js';

export interface SocialGraphAndStoriesDeps {
  requireAuth: RequestHandler;
  store: SocialPlatformStore;
  service: SocialService;
  registeredAccounts: Map<string, RegisteredAccount>;
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  messages: Record<string, Message[]>;
  saveChannelMessageUpsert: (channelId: string, channelMessages: Message[], msg: Message) => void;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  sanitizeText: (input: string) => string;
}

export function registerSocialGraphAndStoriesRoutes(
  app: Express,
  deps: SocialGraphAndStoriesDeps
): void {
  const {
    requireAuth,
    store,
    service,
    registeredAccounts,
    saveAccounts,
    messages,
    saveChannelMessageUpsert,
    emitToUserSockets,
    sanitizeText,
  } = deps;
  const json32 = express.json({ limit: '32kb' });

  app.post('/api/social/follow/:username', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const targetAcc = service.getAccount(String(req.params.username || ''));
    if (!targetAcc || targetAcc.isBanned) {
      return res.status(404).json({ ok: false, error: 'Kullanıcı bulunamadı.' });
    }
    const vLower = viewer.username.toLowerCase();
    const tLower = targetAcc.username.toLowerCase();
    if (vLower === tLower) {
      return res.status(400).json({ ok: false, error: 'Kendinizi takip edemezsiniz.' });
    }
    if (service.isBlockedBetween(vLower, tLower)) {
      return res.status(403).json({ ok: false, error: 'Engelleme nedeniyle takip işlemi yapılamaz.' });
    }

    const existing = store.state.follows.find(
      (f) => f.follower.toLowerCase() === vLower && f.following.toLowerCase() === tLower
    );
    const nextStatus = targetAcc.isPrivateSocial && !service.areFriends(vLower, tLower) ? 'pending' : 'accepted';

    if (existing) {
      if (existing.status === 'accepted') {
        return res.json({ ok: true, status: 'accepted', followersCount: service.getFollowersCount(targetAcc.username) });
      }
      existing.status = nextStatus;
    } else {
      store.state.follows.push({
        follower: viewer.username,
        following: targetAcc.username,
        status: nextStatus,
        createdAt: new Date().toISOString(),
      });
    }
    store.save();

    service.notifyUser(targetAcc.username, {
      type: nextStatus === 'pending' ? 'follow_request' : 'follow',
      fromUsername: viewer.username,
      title: nextStatus === 'pending' ? 'Takip isteği gönderdi' : 'Seni takip etmeye başladı',
      body:
        nextStatus === 'pending'
          ? `${viewer.username} gizli hesabını takip etmek istiyor.`
          : `${viewer.username} artık seni takip ediyor.`,
    });

    return res.json({
      ok: true,
      status: nextStatus,
      followersCount: service.getFollowersCount(targetAcc.username),
    });
  });

  app.delete('/api/social/follow/:username', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const target = String(req.params.username || '').trim().toLowerCase();
    const vLower = viewer.username.toLowerCase();
    store.state.follows = store.state.follows.filter(
      (f) => !(f.follower.toLowerCase() === vLower && f.following.toLowerCase() === target)
    );
    store.save();
    return res.json({
      ok: true,
      status: service.areFriends(vLower, target) ? 'accepted' : 'none',
      followersCount: service.getFollowersCount(target),
    });
  });

  app.get('/api/social/follow-requests', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const vLower = viewer.username.toLowerCase();
    const requests = store.state.follows
      .filter((f) => f.following.toLowerCase() === vLower && f.status === 'pending')
      .map((f) => {
        const acc = service.getAccount(f.follower);
        return {
          username: acc?.username || f.follower,
          avatar: acc?.avatar || '👤',
          bio: acc?.bio,
          createdAt: f.createdAt,
        };
      });
    return res.json({ ok: true, requests });
  });

  app.post(
    '/api/social/follow-requests/:username/respond',
    requireAuth,
    json32,
    validateBody(followRequestRespondSchema),
    (req: Request, res: Response) => {
      const viewer = (req as AuthenticatedRequest).authUser!.account;
      const vLower = viewer.username.toLowerCase();
      const requesterLower = String(req.params.username || '').trim().toLowerCase();
      const { action } = req.body as { action: 'accept' | 'decline' };

      const idx = store.state.follows.findIndex(
        (f) => f.following.toLowerCase() === vLower && f.follower.toLowerCase() === requesterLower && f.status === 'pending'
      );
      if (idx === -1) return res.status(404).json({ ok: false, error: 'Takip isteği bulunamadı.' });

      const reqRec = store.state.follows[idx];
      if (action === 'accept') {
        reqRec.status = 'accepted';
        service.notifyUser(reqRec.follower, {
          type: 'follow',
          fromUsername: viewer.username,
          title: 'Takip isteğini onayladı',
          body: `${viewer.username} takip isteğini kabul etti.`,
        });
      } else {
        store.state.follows.splice(idx, 1);
      }
      store.save();
      return res.json({ ok: true, action });
    }
  );

  app.patch(
    '/api/social/privacy',
    requireAuth,
    json32,
    validateBody(socialPrivacyPatchSchema),
    (req: Request, res: Response) => {
      const acc = (req as AuthenticatedRequest).authUser!.account;
      const { isPrivateSocial } = req.body as { isPrivateSocial: boolean };
      acc.isPrivateSocial = Boolean(isPrivateSocial);
      saveAccounts(registeredAccounts);
      return res.json({ ok: true, isPrivateSocial: Boolean(acc.isPrivateSocial) });
    }
  );

  app.get('/api/social/profile/:username', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const targetAcc = service.getAccount(String(req.params.username || ''));
    if (!targetAcc) return res.status(404).json({ ok: false, error: 'Kullanıcı bulunamadı.' });
    if (service.isBlockedBetween(viewer.username, targetAcc.username)) {
      return res.status(403).json({ ok: false, error: 'Bu profil görüntülenemiyor.' });
    }

    const tab = String(req.query.tab || 'posts').toLowerCase();
    const canView = service.canViewAuthorPosts(viewer, targetAcc.username);
    const tLower = targetAcc.username.toLowerCase();
    const vLower = viewer.username.toLowerCase();

    const authorPosts = store.state.posts.filter((p) => {
      if (!service.canViewPost(viewer, p)) return false;
      if (tab === 'likes') {
        return p.likes.some((u) => u.toLowerCase() === tLower);
      }
      if (tab === 'bookmarks') {
        return vLower === tLower && p.bookmarks.some((u) => u.toLowerCase() === vLower);
      }
      const isAuthorOrRepost =
        p.authorUsername.toLowerCase() === tLower ||
        p.reposts.some((u) => u.toLowerCase() === tLower);
      if (!isAuthorOrRepost) return false;
      if (tab === 'media') return p.attachments.length > 0;
      return true;
    });

    const sorted = [...authorPosts].sort((a, b) => {
      if (tab === 'posts') {
        if (targetAcc.pinnedSocialPostId === a.id && targetAcc.pinnedSocialPostId !== b.id) return -1;
        if (targetAcc.pinnedSocialPostId === b.id && targetAcc.pinnedSocialPostId !== a.id) return 1;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });

    const ownPostsCount = store.state.posts.filter((p) => p.authorUsername.toLowerCase() === tLower).length;

    return res.json({
      ok: true,
      profile: {
        username: targetAcc.username,
        avatar: targetAcc.avatar,
        bannerColor: targetAcc.bannerColor,
        bannerImage: targetAcc.bannerImage,
        bannerPosition: targetAcc.bannerPosition,
        avatarFrame: targetAcc.avatarFrame,
        nameGradient: targetAcc.nameGradient,
        bio: targetAcc.bio,
        statusMessage: targetAcc.statusMessage,
        badges: targetAcc.badges,
        socialLinks: targetAcc.socialLinks,
        role: targetAcc.role,
        createdAt: targetAcc.createdAt,
        isPrivateSocial: Boolean(targetAcc.isPrivateSocial),
        pinnedSocialPostId: targetAcc.pinnedSocialPostId,
        followersCount: service.getFollowersCount(targetAcc.username),
        followingCount: service.getFollowingCount(targetAcc.username),
        postsCount: ownPostsCount,
        isMe: vLower === tLower,
        isFriend: service.areFriends(vLower, tLower),
        isFollowing: service.isEffectiveFollowing(vLower, tLower),
        followsMe: service.isEffectiveFollowing(tLower, vLower),
        followStatus: service.getFollowStatus(vLower, tLower),
        canViewPosts: canView,
      },
      posts: canView ? sorted.slice(0, 60).map((p) => service.toPublicPost(p, viewer)) : [],
    });
  });

  app.get('/api/social/stories', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    store.pruneExpiredStories();
    const vLower = viewer.username.toLowerCase();
    const visible = store.state.stories.filter((s) => service.canViewStory(viewer, s));

    const groups = new Map<string, SocialStoryRecord[]>();
    for (const s of visible) {
      const key = s.authorUsername.toLowerCase();
      const arr = groups.get(key) || [];
      arr.push(s);
      groups.set(key, arr);
    }

    const result = Array.from(groups.entries()).map(([authorKey, stories]) => {
      stories.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      const latestAt = stories[stories.length - 1]?.createdAt || new Date().toISOString();
      const mapped = stories.map((st) => {
        const isOwner = authorKey === vLower;
        return {
          id: st.id,
          authorUsername: st.authorUsername,
          mediaUrl: st.mediaUrl,
          mediaType: st.mediaType,
          caption: st.caption,
          bgGradient: st.bgGradient,
          visibility: st.visibility,
          viewersCount: st.viewers.length,
          ...(isOwner ? { viewers: st.viewers } : {}),
          viewedByMe: st.viewers.some((u) => u.toLowerCase() === vLower),
          canDelete: viewer.role === 'admin' || isOwner,
          createdAt: st.createdAt,
          expiresAt: st.expiresAt,
        };
      });
      return {
        author: service.buildAuthorSummary(stories[0].authorUsername),
        hasUnviewed: mapped.some((m) => !m.viewedByMe),
        latestAt,
        stories: mapped,
      };
    });

    result.sort((a, b) => {
      if (a.author.username.toLowerCase() === vLower) return -1;
      if (b.author.username.toLowerCase() === vLower) return 1;
      if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
      return Date.parse(b.latestAt) - Date.parse(a.latestAt);
    });

    return res.json({ ok: true, groups: result });
  });

  app.post(
    '/api/social/stories',
    requireAuth,
    json32,
    validateBody(createSocialStoryBodySchema),
    (req: Request, res: Response) => {
      const viewer = (req as AuthenticatedRequest).authUser!.account;
      const body = req.body as {
        mediaUrl?: string;
        mediaType?: 'image' | 'video';
        caption?: string;
        bgGradient?: string;
        visibility: 'public' | 'followers' | 'friends';
      };

      const cleanCaption = body.caption ? sanitizeText(body.caption).trim().slice(0, 240) : undefined;
      const cleanMedia = body.mediaUrl && isSafeSocialUrl(body.mediaUrl) ? body.mediaUrl.trim() : undefined;
      if (!cleanCaption && !cleanMedia) {
        return res.status(400).json({ ok: false, error: 'Hikaye için metin veya medya gerekli.' });
      }

      const now = Date.now();
      const story: SocialStoryRecord = {
        id: `sst-${now}-${crypto.randomBytes(3).toString('hex')}`,
        authorUsername: viewer.username,
        ...(cleanMedia ? { mediaUrl: cleanMedia, mediaType: body.mediaType || 'image' } : {}),
        ...(cleanCaption ? { caption: cleanCaption } : {}),
        bgGradient: body.bgGradient || 'from-indigo-600 via-purple-600 to-rose-500',
        visibility: body.visibility || 'followers',
        viewers: [],
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 24 * 3_600_000).toISOString(),
      };
      store.state.stories.push(story);
      store.save();
      return res.status(201).json({ ok: true, story });
    }
  );

  app.post('/api/social/stories/:storyId/view', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const story = store.state.stories.find((s) => s.id === req.params.storyId);
    if (!story || !service.canViewStory(viewer, story)) {
      return res.status(404).json({ ok: false, error: 'Hikaye bulunamadı.' });
    }
    const vLower = viewer.username.toLowerCase();
    if (story.authorUsername.toLowerCase() !== vLower && !story.viewers.some((u) => u.toLowerCase() === vLower)) {
      story.viewers.push(viewer.username);
      store.save();
    }
    return res.json({ ok: true, viewersCount: story.viewers.length });
  });

  app.delete('/api/social/stories/:storyId', requireAuth, (req: Request, res: Response) => {
    const viewer = (req as AuthenticatedRequest).authUser!.account;
    const idx = store.state.stories.findIndex((s) => s.id === req.params.storyId);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Hikaye bulunamadı.' });
    const story = store.state.stories[idx];
    if (viewer.role !== 'admin' && story.authorUsername.toLowerCase() !== viewer.username.toLowerCase()) {
      return res.status(403).json({ ok: false, error: 'Bu hikayeyi silme yetkiniz yok.' });
    }
    store.state.stories.splice(idx, 1);
    store.save();
    return res.json({ ok: true });
  });

  app.post(
    '/api/social/stories/:storyId/reply',
    requireAuth,
    json32,
    validateBody(storyReplyBodySchema),
    (req: Request, res: Response) => {
      const viewer = (req as AuthenticatedRequest).authUser!.account;
      const story = store.state.stories.find((s) => s.id === req.params.storyId);
      if (!story || !service.canViewStory(viewer, story)) {
        return res.status(404).json({ ok: false, error: 'Hikaye bulunamadı.' });
      }
      if (story.authorUsername.toLowerCase() === viewer.username.toLowerCase()) {
        return res.status(400).json({ ok: false, error: 'Kendi hikayenize DM yanıtı gönderemezsiniz.' });
      }
      const { content } = req.body as { content: string };
      const clean = sanitizeText(content).trim().slice(0, 600);
      if (!clean) return res.status(400).json({ ok: false, error: 'Yanıt boş olamaz.' });

      const dmChannelId = buildPersistentDmChannelId(viewer.username, story.authorUsername);
      const dmMsg: Message = {
        id: `msg-story-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        serverId: 'direct-messages',
        channelId: dmChannelId,
        author: {
          id: viewer.id,
          username: viewer.username,
          avatar: viewer.avatar,
        },
        content: `[Hikaye Yanıtı] ${clean}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
      };
      if (!messages[dmChannelId]) messages[dmChannelId] = [];
      messages[dmChannelId].push(dmMsg);
      saveChannelMessageUpsert(dmChannelId, messages[dmChannelId], dmMsg);
      emitToUserSockets(story.authorUsername, 'new_message', dmMsg);
      emitToUserSockets(viewer.username, 'new_message', dmMsg);
      service.notifyUser(story.authorUsername, {
        type: 'story_reply',
        fromUsername: viewer.username,
        title: 'Hikayene yanıt verdi',
        body: `${viewer.username}: "${clean.slice(0, 90)}"`,
      });
      return res.json({ ok: true, dmChannelId });
    }
  );
}
