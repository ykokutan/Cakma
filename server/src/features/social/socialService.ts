import type {
  RegisteredAccount,
  Server,
  SocialAuthorSummary,
  SocialCommentRecord,
  SocialPostAttachment,
  SocialPostRecord,
  SocialStoryRecord,
  User,
} from '../../types.js';
import { isUserMemberOfServer } from '../../utils/serverDiscovery.js';
import { SocialPlatformStore } from './socialStore.js';

export interface SocialServiceDeps {
  store: SocialPlatformStore;
  registeredAccounts: Map<string, RegisteredAccount>;
  activeUsers: Map<string, User>;
  servers: Server[];
  searchFtsPostIds?: (query: string, limit?: number) => string[];
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
}

export interface PublicSocialPost {
  id: string;
  authorUsername: string;
  author: SocialAuthorSummary;
  content: string;
  visibility: SocialPostRecord['visibility'];
  serverId?: string;
  serverName?: string;
  attachments: SocialPostAttachment[];
  hashtags: string[];
  mentions: string[];
  poll?: {
    question: string;
    totalVotes: number;
    options: Array<{ id: string; text: string; votesCount: number; votedByMe: boolean }>;
    expiresAt?: string;
  };
  voiceInvite?: SocialPostRecord['voiceInvite'];
  chatShare?: SocialPostRecord['chatShare'];
  quotedPost?: {
    id: string;
    authorUsername: string;
    authorAvatar: string;
    content: string;
    createdAt: string;
    attachmentsCount: number;
  } | null;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  tipsTotalTry: number;
  tipsCount: number;
  likedByMe: boolean;
  repostedByMe: boolean;
  bookmarkedByMe: boolean;
  isPinnedOnProfile: boolean;
  canDelete: boolean;
  canPin: boolean;
  createdAt: string;
}

const HASHTAG_RE = /(?:^|[\s(])#([a-zA-Z0-9_ğüşıöçĞÜŞİÖÇ]{2,32})/g;
const MENTION_RE = /(?:^|[\s(])@([a-zA-Z0-9_ğüşıöçĞÜŞİÖÇ.-]{2,32})/g;

export function extractHashtags(text: string): string[] {
  const tags = new Set<string>();
  const re = new RegExp(HASHTAG_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const clean = match[1]?.trim().toLowerCase();
    if (clean) tags.add(clean);
    if (tags.size >= 12) break;
  }
  return Array.from(tags);
}

export function extractMentions(text: string): string[] {
  const users = new Set<string>();
  const re = new RegExp(MENTION_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const clean = match[1]?.trim();
    if (clean) users.add(clean);
    if (users.size >= 12) break;
  }
  return Array.from(users);
}

export function isSafeSocialUrl(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (trimmed.startsWith('/uploads/') && !trimmed.includes('..')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export class SocialService {
  constructor(private readonly deps: SocialServiceDeps) {}

  getAccount(username: string): RegisteredAccount | undefined {
    return this.deps.registeredAccounts.get(username.trim().toLowerCase());
  }

  isBlockedBetween(userA: string, userB: string): boolean {
    const aLower = userA.trim().toLowerCase();
    const bLower = userB.trim().toLowerCase();
    if (!aLower || !bLower || aLower === bLower) return false;
    const accA = this.deps.registeredAccounts.get(aLower);
    const accB = this.deps.registeredAccounts.get(bLower);
    const aBlocksB = Boolean(accA?.blockedUsers?.some((u) => u.toLowerCase() === bLower));
    const bBlocksA = Boolean(accB?.blockedUsers?.some((u) => u.toLowerCase() === aLower));
    return aBlocksB || bBlocksA;
  }

  areFriends(userA: string, userB: string): boolean {
    const aLower = userA.trim().toLowerCase();
    const bLower = userB.trim().toLowerCase();
    if (!aLower || !bLower || aLower === bLower) return false;
    const accA = this.deps.registeredAccounts.get(aLower);
    return Boolean(accA?.friends?.some((f) => f.toLowerCase() === bLower));
  }

  getFollowStatus(follower: string, following: string): 'accepted' | 'pending' | 'none' {
    const fLower = follower.trim().toLowerCase();
    const tLower = following.trim().toLowerCase();
    if (!fLower || !tLower || fLower === tLower) return 'none';
    if (this.areFriends(fLower, tLower)) return 'accepted';
    const rec = this.deps.store.state.follows.find(
      (r) => r.follower.toLowerCase() === fLower && r.following.toLowerCase() === tLower
    );
    return rec ? rec.status : 'none';
  }

  isEffectiveFollowing(follower: string, following: string): boolean {
    return this.getFollowStatus(follower, following) === 'accepted';
  }

  canViewAuthorPosts(viewer: RegisteredAccount, authorUsername: string): boolean {
    const vLower = viewer.username.toLowerCase();
    const aLower = authorUsername.toLowerCase();
    if (vLower === aLower) return true;
    if (this.isBlockedBetween(vLower, aLower)) return false;
    const authorAcc = this.deps.registeredAccounts.get(aLower);
    if (!authorAcc || authorAcc.isBanned) return false;
    if (authorAcc.socialShadowRestricted && viewer.role !== 'admin') return false;
    if (authorAcc.isPrivateSocial && viewer.role !== 'admin') {
      return this.isEffectiveFollowing(vLower, aLower);
    }
    return true;
  }

  canViewPost(viewer: RegisteredAccount, post: SocialPostRecord): boolean {
    const vLower = viewer.username.toLowerCase();
    const aLower = post.authorUsername.toLowerCase();
    if (vLower === aLower) return true;
    if (this.isBlockedBetween(vLower, aLower)) return false;

    const authorAcc = this.deps.registeredAccounts.get(aLower);
    if (!authorAcc || authorAcc.isBanned) return false;
    if (authorAcc.socialShadowRestricted && viewer.role !== 'admin') return false;
    if (authorAcc.isPrivateSocial && viewer.role !== 'admin' && !this.isEffectiveFollowing(vLower, aLower)) {
      return false;
    }

    if (post.visibility === 'friends') {
      return viewer.role === 'admin' || this.areFriends(vLower, aLower);
    }
    if (post.visibility === 'followers') {
      return viewer.role === 'admin' || this.isEffectiveFollowing(vLower, aLower);
    }
    if (post.visibility === 'server') {
      if (viewer.role === 'admin') return true;
      const srv = this.deps.servers.find((s) => s.id === post.serverId);
      if (!srv) return false;
      const viewerUser = { id: viewer.id, username: viewer.username, role: viewer.role } as User;
      return isUserMemberOfServer(viewerUser, srv);
    }
    return true;
  }

  canViewStory(viewer: RegisteredAccount, story: SocialStoryRecord): boolean {
    if (Date.parse(story.expiresAt) <= Date.now()) return false;
    const vLower = viewer.username.toLowerCase();
    const aLower = story.authorUsername.toLowerCase();
    if (vLower === aLower) return true;
    if (this.isBlockedBetween(vLower, aLower)) return false;
    const authorAcc = this.deps.registeredAccounts.get(aLower);
    if (!authorAcc || authorAcc.isBanned) return false;
    if (authorAcc.socialShadowRestricted && viewer.role !== 'admin') return false;
    if (story.visibility === 'friends') return this.areFriends(vLower, aLower);
    if (story.visibility === 'followers' || authorAcc.isPrivateSocial) {
      return this.isEffectiveFollowing(vLower, aLower);
    }
    return true;
  }

  buildAuthorSummary(username: string): SocialAuthorSummary {
    const acc = this.getAccount(username);
    return {
      username: acc?.username || username,
      avatar: acc?.avatar || '👤',
      avatarFrame: acc?.avatarFrame,
      nameGradient: acc?.nameGradient,
      badges: acc?.badges,
      role: acc?.role,
    };
  }

  toPublicPost(post: SocialPostRecord, viewer: RegisteredAccount): PublicSocialPost {
    const vLower = viewer.username.toLowerCase();
    const authorAcc = this.getAccount(post.authorUsername);
    const commentsCount = this.deps.store.state.comments.filter((c) => c.postId === post.id).length;
    const srv = post.serverId ? this.deps.servers.find((s) => s.id === post.serverId) : undefined;
    const quotedRaw = post.quotePostId
      ? this.deps.store.state.posts.find((p) => p.id === post.quotePostId)
      : undefined;
    const quotedPost =
      quotedRaw && this.canViewPost(viewer, quotedRaw)
        ? {
            id: quotedRaw.id,
            authorUsername: quotedRaw.authorUsername,
            authorAvatar: this.getAccount(quotedRaw.authorUsername)?.avatar || '👤',
            content: quotedRaw.content,
            createdAt: quotedRaw.createdAt,
            attachmentsCount: quotedRaw.attachments.length,
          }
        : null;

    return {
      id: post.id,
      authorUsername: authorAcc?.username || post.authorUsername,
      author: this.buildAuthorSummary(post.authorUsername),
      content: post.content,
      visibility: post.visibility,
      serverId: post.serverId,
      serverName: srv?.name,
      attachments: post.attachments,
      hashtags: post.hashtags,
      mentions: post.mentions,
      poll: post.poll
        ? {
            question: post.poll.question,
            totalVotes: post.poll.options.reduce((sum, opt) => sum + opt.votes.length, 0),
            expiresAt: post.poll.expiresAt,
            options: post.poll.options.map((opt) => ({
              id: opt.id,
              text: opt.text,
              votesCount: opt.votes.length,
              votedByMe: opt.votes.some((u) => u.toLowerCase() === vLower),
            })),
          }
        : undefined,
      voiceInvite: post.voiceInvite,
      chatShare: post.chatShare,
      quotedPost,
      likesCount: post.likes.length,
      commentsCount,
      repostsCount: post.reposts.length,
      tipsTotalTry: post.tipsTotalTry,
      tipsCount: post.tipsCount,
      likedByMe: post.likes.some((u) => u.toLowerCase() === vLower),
      repostedByMe: post.reposts.some((u) => u.toLowerCase() === vLower),
      bookmarkedByMe: post.bookmarks.some((u) => u.toLowerCase() === vLower),
      isPinnedOnProfile: authorAcc?.pinnedSocialPostId === post.id,
      canDelete: viewer.role === 'admin' || post.authorUsername.toLowerCase() === vLower,
      canPin: post.authorUsername.toLowerCase() === vLower,
      createdAt: post.createdAt,
    };
  }

  toPublicComment(comment: SocialCommentRecord, viewer: RegisteredAccount) {
    const vLower = viewer.username.toLowerCase();
    return {
      id: comment.id,
      postId: comment.postId,
      parentCommentId: comment.parentCommentId,
      authorUsername: this.getAccount(comment.authorUsername)?.username || comment.authorUsername,
      author: this.buildAuthorSummary(comment.authorUsername),
      content: comment.content,
      likesCount: comment.likes.length,
      likedByMe: comment.likes.some((u) => u.toLowerCase() === vLower),
      canDelete: viewer.role === 'admin' || comment.authorUsername.toLowerCase() === vLower,
      createdAt: comment.createdAt,
    };
  }

  computeDiscoverScore(post: SocialPostRecord, commentsCount: number, nowMs: number): number {
    const createdMs = Date.parse(post.createdAt) || nowMs;
    const ageHours = Math.max(0, (nowMs - createdMs) / 3_600_000);
    const engagement =
      post.likes.length * 2 + commentsCount * 3 + post.reposts.length * 4 + post.tipsCount * 5 + 1;
    return engagement / Math.pow(ageHours + 2, 1.35);
  }

  getFollowersCount(username: string): number {
    const tLower = username.toLowerCase();
    const set = new Set<string>();
    const acc = this.deps.registeredAccounts.get(tLower);
    for (const f of acc?.friends || []) set.add(f.toLowerCase());
    for (const r of this.deps.store.state.follows) {
      if (r.following.toLowerCase() === tLower && r.status === 'accepted') {
        set.add(r.follower.toLowerCase());
      }
    }
    return set.size;
  }

  getFollowingCount(username: string): number {
    const fLower = username.toLowerCase();
    const set = new Set<string>();
    const acc = this.deps.registeredAccounts.get(fLower);
    for (const f of acc?.friends || []) set.add(f.toLowerCase());
    for (const r of this.deps.store.state.follows) {
      if (r.follower.toLowerCase() === fLower && r.status === 'accepted') {
        set.add(r.following.toLowerCase());
      }
    }
    return set.size;
  }

  buildTrendingHashtags(visiblePosts: SocialPostRecord[], limit = 8): Array<{ tag: string; count: number }> {
    const counts = new Map<string, number>();
    for (const p of visiblePosts) {
      for (const tag of p.hashtags) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, limit);
  }

  buildSuggestedUsers(viewer: RegisteredAccount, limit = 5) {
    const vLower = viewer.username.toLowerCase();
    const out: Array<{
      username: string;
      avatar: string;
      avatarFrame?: RegisteredAccount['avatarFrame'];
      bio?: string;
      followersCount: number;
      isFollowing: boolean;
      followStatus: 'accepted' | 'pending' | 'none';
    }> = [];
    for (const acc of this.deps.registeredAccounts.values()) {
      const uLower = acc.username.toLowerCase();
      if (uLower === vLower || acc.isBanned || acc.socialShadowRestricted) continue;
      if (this.isBlockedBetween(vLower, uLower)) continue;
      const status = this.getFollowStatus(vLower, uLower);
      if (status === 'accepted') continue;
      out.push({
        username: acc.username,
        avatar: acc.avatar || '👤',
        avatarFrame: acc.avatarFrame,
        bio: acc.bio,
        followersCount: this.getFollowersCount(acc.username),
        isFollowing: false,
        followStatus: status,
      });
    }
    return out.sort((a, b) => b.followersCount - a.followersCount).slice(0, limit);
  }

  buildLiveVoiceSnapshot(viewer: RegisteredAccount, limit = 5) {
    const viewerUser = { id: viewer.id, username: viewer.username, role: viewer.role } as User;
    const roomCounts = new Map<string, number>();
    for (const u of this.deps.activeUsers.values()) {
      if (u.currentVoiceChannelId) {
        roomCounts.set(u.currentVoiceChannelId, (roomCounts.get(u.currentVoiceChannelId) || 0) + 1);
      }
    }
    const list: Array<{
      serverId: string;
      serverName: string;
      channelId: string;
      channelName: string;
      participantsCount: number;
    }> = [];
    for (const srv of this.deps.servers) {
      if (srv.id === 'direct-messages') continue;
      if (viewer.role !== 'admin' && !isUserMemberOfServer(viewerUser, srv)) continue;
      for (const ch of srv.channels) {
        if (ch.type !== 'voice') continue;
        const cnt = roomCounts.get(ch.id) || 0;
        if (cnt > 0) {
          list.push({
            serverId: srv.id,
            serverName: srv.name,
            channelId: ch.id,
            channelName: ch.name,
            participantsCount: cnt,
          });
        }
      }
    }
    return list.sort((a, b) => b.participantsCount - a.participantsCount).slice(0, limit);
  }

  notifyUser(
    targetUsername: string,
    payload: {
      type: 'like' | 'comment' | 'repost' | 'follow' | 'follow_request' | 'mention' | 'tip' | 'story_reply';
      fromUsername: string;
      title: string;
      body: string;
      postId?: string;
    }
  ): void {
    if (targetUsername.toLowerCase() === payload.fromUsername.toLowerCase()) return;
    if (this.isBlockedBetween(targetUsername, payload.fromUsername)) return;
    this.deps.emitToUserSockets(targetUsername, 'social_notification', {
      id: `sn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      ...payload,
    });
  }
}
