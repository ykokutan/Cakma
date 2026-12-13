import { authFetch } from './authFetch';
import type {
  SocialChatShare,
  SocialCommentView,
  SocialFeedTab,
  SocialFollowStatus,
  SocialLiveVoiceSnapshot,
  SocialPostAttachment,
  SocialPostView,
  SocialPostVisibility,
  SocialProfileView,
  SocialStoryAuthorGroup,
  SocialSuggestedUser,
  SocialTrendingHashtag,
  SocialVoiceInvite,
} from '../types';

export interface SocialFeedResponse {
  ok: boolean;
  posts: SocialPostView[];
  nextCursor: string | null;
  trendingHashtags: SocialTrendingHashtag[];
  suggestedUsers: SocialSuggestedUser[];
  liveVoiceRooms: SocialLiveVoiceSnapshot[];
  error?: string;
}

export interface CreateSocialPostPayload {
  content: string;
  visibility: SocialPostVisibility;
  serverId?: string;
  attachments?: Array<{ id?: string; url: string; name?: string; type: SocialPostAttachment['type'] }>;
  poll?: { question: string; options: string[]; expiresHours?: number };
  voiceInvite?: SocialVoiceInvite;
  chatShare?: SocialChatShare;
  quotePostId?: string;
}

export interface FollowRequestItem {
  username: string;
  avatar: string;
  bio?: string;
  createdAt: string;
}

export type SocialContentToken =
  | { type: 'text'; value: string }
  | { type: 'hashtag'; tag: string; raw: string }
  | { type: 'mention'; username: string; raw: string };

/** Splits post text into clickable hashtag, mention, and plain text segments safely. */
export function parseSocialContentTokens(text: string): SocialContentToken[] {
  if (!text) return [];
  const tokens: SocialContentToken[] = [];
  const re = /(#[a-zA-Z0-9_ğüşıöçĞÜŞİÖÇ]{2,32}|@[a-zA-Z0-9_ğüşıöçĞÜŞİÖÇ.-]{2,32})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const idx = match.index;
    if (idx > 0 && !/[\s(]/.test(text[idx - 1])) {
      continue;
    }
    if (idx > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, idx) });
    }
    const raw = match[0];
    if (raw.startsWith('#')) {
      tokens.push({ type: 'hashtag', tag: raw.slice(1).toLowerCase(), raw });
    } else {
      tokens.push({ type: 'mention', username: raw.slice(1), raw });
    }
    lastIndex = idx + raw.length;
  }
  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return tokens;
}

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export async function fetchSocialFeed(
  host: string,
  params: { tab: SocialFeedTab; hashtag?: string; q?: string; cursor?: string; limit?: number }
): Promise<SocialFeedResponse> {
  const sp = new URLSearchParams();
  sp.set('tab', params.tab);
  if (params.hashtag) sp.set('hashtag', params.hashtag);
  if (params.q) sp.set('q', params.q);
  if (params.cursor) sp.set('cursor', params.cursor);
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await authFetch(host, `/api/social/feed?${sp.toString()}`);
  return parseJson<SocialFeedResponse>(res);
}

export async function createSocialPost(
  host: string,
  payload: CreateSocialPostPayload
): Promise<{ ok: boolean; post?: SocialPostView; error?: string }> {
  const res = await authFetch(host, '/api/social/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ ok: boolean; post?: SocialPostView; error?: string }>(res);
}

export async function deleteSocialPost(host: string, postId: string): Promise<{ ok: boolean; error?: string }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' });
  return parseJson<{ ok: boolean; error?: string }>(res);
}

export async function togglePinSocialPost(
  host: string,
  postId: string
): Promise<{ ok: boolean; pinned?: boolean; error?: string }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}/pin`, { method: 'POST' });
  return parseJson<{ ok: boolean; pinned?: boolean; error?: string }>(res);
}

export async function toggleLikeSocialPost(
  host: string,
  postId: string
): Promise<{ ok: boolean; liked?: boolean; likesCount?: number }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}/like`, { method: 'POST' });
  return parseJson<{ ok: boolean; liked?: boolean; likesCount?: number }>(res);
}

export async function toggleRepostSocialPost(
  host: string,
  postId: string
): Promise<{ ok: boolean; reposted?: boolean; repostsCount?: number }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}/repost`, { method: 'POST' });
  return parseJson<{ ok: boolean; reposted?: boolean; repostsCount?: number }>(res);
}

export async function toggleBookmarkSocialPost(
  host: string,
  postId: string
): Promise<{ ok: boolean; bookmarked?: boolean }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}/bookmark`, { method: 'POST' });
  return parseJson<{ ok: boolean; bookmarked?: boolean }>(res);
}

export async function voteSocialPostPoll(
  host: string,
  postId: string,
  optionId: string
): Promise<{ ok: boolean; post?: SocialPostView; error?: string }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}/poll-vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ optionId }),
  });
  return parseJson<{ ok: boolean; post?: SocialPostView; error?: string }>(res);
}

export async function fetchSocialComments(
  host: string,
  postId: string
): Promise<{ ok: boolean; comments: SocialCommentView[] }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}/comments`);
  return parseJson<{ ok: boolean; comments: SocialCommentView[] }>(res);
}

export async function addSocialComment(
  host: string,
  postId: string,
  content: string,
  parentCommentId?: string
): Promise<{ ok: boolean; comment?: SocialCommentView; error?: string }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, parentCommentId }),
  });
  return parseJson<{ ok: boolean; comment?: SocialCommentView; error?: string }>(res);
}

export async function deleteSocialComment(
  host: string,
  postId: string,
  commentId: string
): Promise<{ ok: boolean }> {
  const res = await authFetch(
    host,
    `/api/social/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    { method: 'DELETE' }
  );
  return parseJson<{ ok: boolean }>(res);
}

export async function followSocialUser(
  host: string,
  username: string
): Promise<{ ok: boolean; status?: SocialFollowStatus; followersCount?: number; error?: string }> {
  const res = await authFetch(host, `/api/social/follow/${encodeURIComponent(username)}`, { method: 'POST' });
  return parseJson<{ ok: boolean; status?: SocialFollowStatus; followersCount?: number; error?: string }>(res);
}

export async function unfollowSocialUser(
  host: string,
  username: string
): Promise<{ ok: boolean; status?: SocialFollowStatus | 'none'; followersCount?: number }> {
  const res = await authFetch(host, `/api/social/follow/${encodeURIComponent(username)}`, { method: 'DELETE' });
  return parseJson<{ ok: boolean; status?: SocialFollowStatus | 'none'; followersCount?: number }>(res);
}

export async function fetchSocialFollowRequests(
  host: string
): Promise<{ ok: boolean; requests: FollowRequestItem[] }> {
  const res = await authFetch(host, '/api/social/follow-requests');
  return parseJson<{ ok: boolean; requests: FollowRequestItem[] }>(res);
}

export async function respondSocialFollowRequest(
  host: string,
  username: string,
  action: 'accept' | 'decline'
): Promise<{ ok: boolean }> {
  const res = await authFetch(
    host,
    `/api/social/follow-requests/${encodeURIComponent(username)}/respond`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    }
  );
  return parseJson<{ ok: boolean }>(res);
}

export async function updateSocialPrivacy(
  host: string,
  isPrivateSocial: boolean
): Promise<{ ok: boolean; isPrivateSocial: boolean }> {
  const res = await authFetch(host, '/api/social/privacy', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isPrivateSocial }),
  });
  return parseJson<{ ok: boolean; isPrivateSocial: boolean }>(res);
}

export async function fetchSocialProfile(
  host: string,
  username: string,
  tab: 'posts' | 'media' | 'likes' | 'bookmarks' = 'posts'
): Promise<{ ok: boolean; profile?: SocialProfileView; posts?: SocialPostView[]; error?: string }> {
  const res = await authFetch(
    host,
    `/api/social/profile/${encodeURIComponent(username)}?tab=${encodeURIComponent(tab)}`
  );
  return parseJson<{ ok: boolean; profile?: SocialProfileView; posts?: SocialPostView[]; error?: string }>(res);
}

export async function fetchSocialStories(host: string): Promise<{ ok: boolean; groups: SocialStoryAuthorGroup[] }> {
  const res = await authFetch(host, '/api/social/stories');
  return parseJson<{ ok: boolean; groups: SocialStoryAuthorGroup[] }>(res);
}

export async function createSocialStory(
  host: string,
  payload: {
    mediaUrl?: string;
    mediaType?: 'image' | 'video';
    caption?: string;
    bgGradient?: string;
    visibility: 'public' | 'followers' | 'friends';
  }
): Promise<{ ok: boolean; error?: string }> {
  const res = await authFetch(host, '/api/social/stories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ ok: boolean; error?: string }>(res);
}

export async function markStoryViewed(host: string, storyId: string): Promise<void> {
  await authFetch(host, `/api/social/stories/${encodeURIComponent(storyId)}/view`, { method: 'POST' });
}

export async function deleteSocialStory(host: string, storyId: string): Promise<{ ok: boolean }> {
  const res = await authFetch(host, `/api/social/stories/${encodeURIComponent(storyId)}`, { method: 'DELETE' });
  return parseJson<{ ok: boolean }>(res);
}

export async function replyToStory(
  host: string,
  storyId: string,
  content: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await authFetch(host, `/api/social/stories/${encodeURIComponent(storyId)}/reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  return parseJson<{ ok: boolean; error?: string }>(res);
}

export async function tipSocialPost(
  host: string,
  postId: string,
  amountTry: number,
  message?: string
): Promise<{ ok: boolean; walletBalance?: number; tipsTotalTry?: number; tipsCount?: number; error?: string }> {
  const res = await authFetch(host, `/api/social/posts/${encodeURIComponent(postId)}/tip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amountTry, message }),
  });
  return parseJson<{
    ok: boolean;
    walletBalance?: number;
    tipsTotalTry?: number;
    tipsCount?: number;
    error?: string;
  }>(res);
}

export async function reportSocialContent(
  host: string,
  payload: { targetType: 'post' | 'story' | 'comment'; targetId: string; category: string; reason: string }
): Promise<{ ok: boolean; error?: string }> {
  const res = await authFetch(host, '/api/social/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ ok: boolean; error?: string }>(res);
}
