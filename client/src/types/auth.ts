export type UserStatus = 'online' | 'idle' | 'dnd' | 'offline';

export type UserRole = 'admin' | 'user';

export type AdminTier = 'super_admin' | 'operator' | 'moderator';

export interface UserActivity {
  type: 'playing' | 'listening' | 'streaming' | 'custom';
  name: string;
  details?: string;
  emoji?: string;
  startedAt?: number;
  expiresAt?: number;
}

export interface UserBadge {
  id: string;
  name: string;
  icon: string;
  description: string;
  color: string;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  fromUsername: string;
  fromAvatar: string;
  toUserId: string;
  toUsername: string;
  createdAt: string;
}

export interface FriendUser {
  id: string;
  username: string;
  avatar: string;
  status: UserStatus;
  statusMessage?: string;
  role: UserRole;
  currentVoiceChannelId?: string;
  addedAt?: string;
  e2eePublicKey?: string;
}

export type AvatarFrameId =
  | 'none'
  | 'gold'
  | 'neon'
  | 'emerald'
  | 'crimson'
  | 'rainbow'
  | 'aurora'
  | 'cyberpunk'
  | 'phoenix'
  | 'diamond';

export type NameGradientId = 'none' | 'gold' | 'ocean' | 'sunset' | 'matrix' | 'royal';

export interface ServerFolderEntry {
  id: string;
  name: string;
  color: string;
  serverIds: string[];
  collapsed: boolean;
}

export type VerifiedProviderId = 'steam' | 'github' | 'google';

export interface VerifiedConnection {
  provider: VerifiedProviderId;
  externalId: string;
  username: string;
  displayName?: string;
  profileUrl?: string;
  avatarUrl?: string;
  metadata?: {
    gameCount?: number;
    currentGame?: string;
    publicRepos?: number;
    email?: string;
  };
  showOnProfile: boolean;
  verifiedAt: string;
}

export interface User {
  id: string;
  accountId?: string;
  username: string;
  email?: string;
  role: UserRole;
  adminTier?: AdminTier;
  avatar: string;
  status: UserStatus;
  currentVoiceChannelId?: string;
  isMuted: boolean;
  isDeafened: boolean;
  isServerMuted?: boolean;
  isServerDeafened?: boolean;
  isSpeaking: boolean;
  isHandRaised?: boolean;
  isScreenSharing?: boolean;
  createdAt?: string;
  walletBalance?: number;
  statusMessage?: string;
  bannerColor?: string;
  bannerImage?: string;
  bannerPosition?: 'top' | 'center' | 'bottom';
  avatarFrame?: AvatarFrameId;
  nameGradient?: NameGradientId;
  unlockedCosmetics?: string[];
  pinnedBadgeId?: string;
  socialLinks?: { steam?: string; github?: string; website?: string };
  verifiedConnections?: VerifiedConnection[];
  bio?: string;
  badges?: UserBadge[];
  friends?: string[];
  blockedUsers?: string[];
  activity?: UserActivity;
  level?: number;
  xp?: number;
  twoFactorEnabled?: boolean;
  e2eePublicKey?: string;
  acceptedTermsAt?: string;
  acceptedTermsVersion?: string;
  readReceiptsEnabled?: boolean;
  serverFolders?: ServerFolderEntry[];
  isPrivateSocial?: boolean;
  pinnedSocialPostId?: string;
}

export interface PasskeyInfo {
  id: string;
  label: string;
  transports?: string[];
  createdAt: string;
  lastUsedAt?: string;
}

export type ContentReportCategory = 'harassment' | 'spam' | 'illegal' | 'malware' | 'other';
export type ContentReportStatus = 'open' | 'resolved' | 'dismissed';

export interface ContentReport {
  id: string;
  reporterUsername: string;
  targetUsername: string;
  serverId?: string;
  channelId?: string;
  messageId?: string;
  messageExcerpt?: string;
  category: ContentReportCategory;
  reason: string;
  status: ContentReportStatus;
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}
