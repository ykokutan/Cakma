import type { AvatarFrameId, NameGradientId, UserBadge } from './auth';

export type SocialPostVisibility = 'public' | 'followers' | 'friends' | 'server';
export type SocialFeedTab = 'discover' | 'following' | 'servers' | 'bookmarks';
export type SocialFollowStatus = 'accepted' | 'pending';

export interface SocialAuthorSummary {
  username: string;
  avatar: string;
  avatarFrame?: AvatarFrameId;
  nameGradient?: NameGradientId;
  badges?: UserBadge[];
  role?: 'admin' | 'user';
}

export interface SocialPostAttachment {
  id: string;
  url: string;
  name: string;
  type: 'image' | 'video' | 'gif';
}

export interface SocialPostPollOption {
  id: string;
  text: string;
  votes: string[];
}

export interface SocialPostPoll {
  question: string;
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

export interface SocialPostRecord {
  id: string;
  authorUsername: string;
  content: string;
  visibility: SocialPostVisibility;
  serverId?: string;
  attachments: SocialPostAttachment[];
  hashtags: string[];
  mentions: string[];
  poll?: SocialPostPoll;
  voiceInvite?: SocialVoiceInvite;
  chatShare?: SocialChatShare;
  quotePostId?: string;
  likes: string[];
  reposts: string[];
  bookmarks: string[];
  tipsTotalTry: number;
  tipsCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface SocialCommentRecord {
  id: string;
  postId: string;
  parentCommentId?: string;
  authorUsername: string;
  content: string;
  likes: string[];
  createdAt: string;
}

export interface SocialFollowRecord {
  follower: string;
  following: string;
  status: SocialFollowStatus;
  createdAt: string;
}

export interface SocialStoryRecord {
  id: string;
  authorUsername: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  caption?: string;
  bgGradient: string;
  visibility: 'public' | 'followers' | 'friends';
  viewers: string[];
  createdAt: string;
  expiresAt: string;
}

export interface SocialTipRecord {
  id: string;
  postId: string;
  fromUsername: string;
  toUsername: string;
  amountTry: number;
  message?: string;
  createdAt: string;
}
