import type { Socket } from 'socket.io-client';
import type {
  AvatarFrameId,
  FriendRequest,
  FriendUser,
  GroupDmRoom,
  Message,
  NameGradientId,
  User,
  UserActivity,
} from '../../types';
import type { MissedCallRecord } from '../hooks/useBookmarkAndSyncState';

export interface SocketAuthAndSocialSlice {
  socket: Socket | null;
  socketId: string | null;
  currentUser: User | null;
  isAuthenticated: boolean;
  onlineUsers: User[];
  connectionState: 'connected' | 'reconnecting' | 'disconnected';
  newIpAlert: { ip: string; timestamp: string } | null;
  dismissNewIpAlert: () => void;

  login: (usernameOrEmail: string, password: string) => Promise<{ success: boolean; requires2fa?: boolean; pending2faToken?: string; error?: string }>;
  verify2faLogin: (pending2faToken: string, code: string) => Promise<{ success: boolean; error?: string }>;
  loginWithSessionToken: (token: string, mediaToken?: string) => Promise<{ success: boolean; error?: string }>;
  register: (data: {
    username: string;
    email: string;
    password: string;
    avatar: string;
    inviteCode?: string;
    emailCode?: string;
    challengeToken?: string;
    challengeAnswer?: string;
    honeypot?: string;
    acceptedTerms?: boolean;
    acceptedTermsVersion?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  requestRegisterChallenge: () => Promise<{
    token: string;
    question: string;
    inviteOnly: boolean;
    requireStrongPasswords: boolean;
    requireEmailVerification: boolean;
  } | null>;
  sendRegisterEmailCode: (email: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  logout: () => void;

  requestPasswordResetCode: (email: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  requestEmailChangeCode: (currentPassword: string, newEmail: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  confirmEmailChange: (code: string) => Promise<{ success: boolean; email?: string; message?: string; error?: string }>;
  revokeSingleSession: (targetSocketId: string) => Promise<{ success: boolean; error?: string }>;
  deleteMyAccount: (currentPassword: string, confirmText: string, totpCode?: string) => Promise<{ success: boolean; error?: string }>;
  acceptLatestTerms: (version?: string) => Promise<{ success: boolean; error?: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  updateProfile: (username: string, avatar: string) => void;
  updateProfileDetails: (details: {
    statusMessage?: string;
    bio?: string;
    bannerColor?: string;
    bannerImage?: string;
    bannerPosition?: 'top' | 'center' | 'bottom';
    avatarFrame?: AvatarFrameId;
    nameGradient?: NameGradientId;
    pinnedBadgeId?: string;
    socialLinks?: { steam?: string; github?: string; website?: string };
    avatar?: string;
    status?: 'online' | 'idle' | 'dnd' | 'offline';
    readReceiptsEnabled?: boolean;
  }) => void;
  updateUserActivity: (activity: UserActivity | null) => void;
  transferWalletBalance: (
    targetUsername: string,
    amount: number
  ) => Promise<{ success: boolean; message?: string; error?: string; newBalance?: number }>;

  friends: FriendUser[];
  incomingFriendRequests: FriendRequest[];
  outgoingFriendRequests: FriendRequest[];
  sendFriendRequest: (targetUsername: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  acceptFriendRequest: (requestId: string) => void;
  declineFriendRequest: (requestId: string) => void;
  cancelFriendRequest: (requestId: string) => void;
  removeFriend: (targetUsername: string) => void;
  fetchFriendsData: () => void;
  blockUser: (targetUsername: string) => void;
  unblockUser: (targetUsername: string) => void;

  activeDMUser: User | null;
  openDirectMessage: (user: User) => void;
  closeDirectMessage: () => void;
  unreadDMByUser: Record<string, number>;
  dmReadReceipts: Record<string, number>;
  gdmReadReceipts: Record<string, Record<string, number>>;
  markDmRead: (partnerUsername: string) => void;
  sendFileToDirectPartner: (file: File) => Promise<void>;
  sendScreenshotToDirectPartner: (dataUrl: string) => void;

  groupDms: GroupDmRoom[];
  activeGroupDm: GroupDmRoom | null;
  openGroupDm: (groupId: string) => void;
  createGroupDm: (name: string, memberUsernames: string[], icon?: string) => void;
  addGroupDmMember: (groupId: string, username: string) => void;
  removeGroupDmMember: (groupId: string, username: string) => void;
  leaveGroupDm: (groupId: string) => void;
  renameGroupDm: (groupId: string, name: string, icon?: string) => void;
  joinGroupDmVoice: (group: GroupDmRoom) => void;
  groupE2eeReadyEpochs: Record<string, number>;
  groupE2eeVersion: number;
  enableOrRotateGroupE2ee: (groupId: string, forcedEpoch?: number) => Promise<boolean>;
  requestGroupE2eeKeys: (groupId: string) => void;

  userNotes: Record<string, string>;
  setUserNote: (username: string, note: string) => void;
  bookmarkedMessages: Message[];
  toggleBookmarkMessage: (msg: Message) => void;
  showcaseBadges: string[];
  setShowcaseBadges: (badgeIds: string[]) => void;
  bookmarkMeta: Record<string, { note?: string; tag?: string }>;
  setBookmarkMeta: (messageId: string, meta: { note?: string; tag?: string }) => void;
  missedCalls: MissedCallRecord[];
  unreadMissedCallCount: number;
  ackMissedCalls: (ids?: string[]) => Promise<void>;
  personalNotes: Array<{ id: string; text: string; pinned: boolean; createdAt: string }>;
  addPersonalNote: (text: string) => void;
  togglePinPersonalNote: (id: string) => void;
  deletePersonalNote: (id: string) => void;
  keywordAlerts: string[];
  setKeywordAlerts: (keywords: string[]) => void;
  reminders: Array<{ id: string; text: string; triggerAt: number }>;
  addReminder: (text: string, delayMs: number) => void;
  removeReminder: (id: string) => void;
}
