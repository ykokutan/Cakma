import type { AvatarFrameId, NameGradientId, UserBadge } from './auth';

export type SocialPostVisibility = 'public' | 'followers' | 'friends' | 'server';
export type SocialFeedTab = 'discover' | 'following' | 'servers' | 'bookmarks';
export type SocialFollowStatus = 'accepted' | 'pending';

export interface SocialPostAttachment {
  id: string;
  url: string;
  name: string;
  type: 'image' | 'video' | 'gif';
}

export interface SocialPostPollOption {
  id: string;
  text: string;
  votesCount: number;
  votedByMe: boolean;
}

export interface SocialPostPollView {
  question: string;
  totalVotes: number;
  options: SocialPostPollOption[];
  expiresAt?: string;
}

export interface SocialVoiceInvite {
  serverId: string;
  serverName: string;
  channelId: string;
  channelName: string;
}

export interface SocialChatShare {
  serverName?: string;
  channelName?: string;
  originalAuthor: string;
  excerpt: string;
}

export interface SocialAuthorSummary {
  username: string;
  avatar: string;
  avatarFrame?: AvatarFrameId;
  nameGradient?: NameGradientId;
  badges?: UserBadge[];
  role?: 'admin' | 'user';
}

export interface SocialQuotedPostPreview {
  id: string;
  authorUsername: string;
  authorAvatar: string;
  content: string;
  createdAt: string;
  attachmentsCount: number;
}

export interface SocialPostView {
  id: string;
  authorUsername: string;
  author: SocialAuthorSummary;
  content: string;
  visibility: SocialPostVisibility;
  serverId?: string;
  serverName?: string;
  attachments: SocialPostAttachment[];
  hashtags: string[];
  mentions: string[];
  poll?: SocialPostPollView;
  voiceInvite?: SocialVoiceInvite;
  chatShare?: SocialChatShare;
  quotedPost?: SocialQuotedPostPreview | null;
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

export interface SocialCommentView {
  id: string;
  postId: string;
  parentCommentId?: string;
  authorUsername: string;
  author: SocialAuthorSummary;
  content: string;
  likesCount: number;
  likedByMe: boolean;
  canDelete: boolean;
  createdAt: string;
}

export interface SocialStoryItemView {
  id: string;
  authorUsername: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  caption?: string;
  bgGradient: string;
  visibility: 'public' | 'followers' | 'friends';
  viewersCount: number;
  viewers?: string[];
  viewedByMe: boolean;
  canDelete: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface SocialStoryAuthorGroup {
  author: SocialAuthorSummary;
  hasUnviewed: boolean;
  latestAt: string;
  stories: SocialStoryItemView[];
}

export interface SocialTrendingHashtag {
  tag: string;
  count: number;
}

export interface SocialSuggestedUser {
  username: string;
  avatar: string;
  avatarFrame?: AvatarFrameId;
  bio?: string;
  followersCount: number;
  isFollowing: boolean;
  followStatus: SocialFollowStatus | 'none';
}

export interface SocialLiveVoiceSnapshot {
  serverId: string;
  serverName: string;
  channelId: string;
  channelName: string;
  participantsCount: number;
}

export interface SocialProfileView {
  username: string;
  avatar: string;
  bannerColor?: string;
  bannerImage?: string;
  bannerPosition?: 'top' | 'center' | 'bottom';
  avatarFrame?: AvatarFrameId;
  nameGradient?: NameGradientId;
  bio?: string;
  statusMessage?: string;
  badges?: UserBadge[];
  socialLinks?: { steam?: string; github?: string; website?: string };
  role?: 'admin' | 'user';
  createdAt?: string;
  isPrivateSocial: boolean;
  pinnedSocialPostId?: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isMe: boolean;
  isFriend: boolean;
  isFollowing: boolean;
  followsMe: boolean;
  followStatus: SocialFollowStatus | 'none';
  canViewPosts: boolean;
}
