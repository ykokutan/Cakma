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

export interface PasskeyCredential {
  id: string;
  publicKeySpkiBase64: string;
  counter: number;
  label: string;
  transports?: string[];
  createdAt: string;
  lastUsedAt?: string;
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
  isBanned?: boolean;
  bannedReason?: string;
  bannedUntil?: number | null;
  twoFactorEnabled?: boolean;
  e2eePublicKey?: string;
  acceptedTermsAt?: string;
  acceptedTermsVersion?: string;
  readReceiptsEnabled?: boolean;
  serverFolders?: ServerFolderEntry[];
  isPrivateSocial?: boolean;
  pinnedSocialPostId?: string;
  socialShadowRestricted?: boolean;
}

export interface RegisteredAccount {
  id: string;
  username: string;
  email: string;
  password: string;
  avatar: string;
  role: 'admin' | 'user';
  adminTier?: AdminTier;
  createdAt: string;
  walletBalance: number;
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
  friends: string[];
  blockedUsers?: string[];
  activity?: UserActivity;
  level?: number;
  xp?: number;
  isBanned?: boolean;
  bannedReason?: string;
  bannedUntil?: number | null;
  twoFactorEnabled?: boolean;
  twoFactorSecret?: string;
  pendingTwoFactorSecret?: string;
  twoFactorBackupCodes?: string[];
  minTokenIssuedAt?: number;
  failedLoginCount?: number;
  lockedUntil?: number;
  knownLoginIps?: string[];
  e2eePublicKey?: string;
  readCursors?: Record<string, string>;
  passkeys?: PasskeyCredential[];
  acceptedTermsAt?: string;
  acceptedTermsVersion?: string;
  readReceiptsEnabled?: boolean;
  serverFolders?: ServerFolderEntry[];
  isPrivateSocial?: boolean;
  pinnedSocialPostId?: string;
  socialShadowRestricted?: boolean;
  e2eeKeyVault?: {
    envelopeJson: string;
    updatedAt: string;
    hint?: string;
  };
}

export interface DirectCallState {
  partner: User;
  status: 'calling' | 'incoming' | 'connected' | 'ended';
  isMuted: boolean;
  isDeafened: boolean;
  isServerMuted?: boolean;
  isServerDeafened?: boolean;
  durationSeconds: number;
}
