import type {
  Channel,
  DiscoverableServerSummary,
  ForumPostMeta,
  MemberLevelData,
  Message,
  MessageAttachment,
  Server,
  ServerAnalyticsData,
  ServerCategory,
  ServerInvite,
  ServerMember,
  ServerPermission,
  ServerRole,
} from '../../types';
import type { MessageContextResponse, MessageSearchHit, OfflineQueuedMessage } from '../../sharedContracts';
import type { ModerationNoticeBanner, useServerGovernanceAndStage } from '../../hooks/useServerGovernanceAndStage';

export interface SocketChatAndServerSlice {
  servers: Server[];
  activeServer: Server | null;
  activeChannel: Channel | null;
  messages: Message[];
  messagesMap: Record<string, Message[]>;
  selectServer: (serverId: string) => void;
  selectChannel: (channelId: string) => void;
  sendMessage: (
    content: string,
    attachments?: MessageAttachment[],
    replyTo?: { id: string; username: string; content: string },
    options?: { forumPost?: ForumPostMeta; ttlSeconds?: number }
  ) => void;
  forwardMessage: (sourceChannelId: string, messageId: string, targetChannelId: string, targetServerId?: string) => void;
  editMessage: (messageId: string, newContent: string) => void;
  deleteMessage: (messageId: string) => void;
  bulkDeleteMessages: (channelId: string, messageIds: string[]) => void;
  sendTyping: (isTyping: boolean) => void;
  unreadCounts: Record<string, number>;
  mentionCounts: Record<string, number>;
  readCursors: Record<string, string>;
  markChannelRead: (channelId: string, lastMessageId: string) => void;
  hasMoreMessages: Record<string, boolean>;
  isLoadingOlderMessages: boolean;
  requestOlderMessages: (channelId: string) => void;
  offlineQueue: OfflineQueuedMessage[];
  pendingJumpTarget: { channelId: string; messageId: string } | null;
  clearPendingJumpTarget: () => void;
  searchServerMessages: (query: string, channelId?: string) => Promise<MessageSearchHit[]>;
  requestMessageContext: (channelId: string, messageId: string, radius?: number) => Promise<MessageContextResponse>;
  jumpToMessage: (channelId: string, messageId: string) => Promise<boolean>;
  retryQueuedMessage: (localId: string) => void;
  cancelQueuedMessage: (localId: string) => void;
  sendThreadMessage: (channelId: string, parentMessageId: string, content: string) => void;
  clearChannelMessages: (serverId: string, channelId: string, count: number) => void;

  addReaction: (messageId: string, emoji: string) => void;
  togglePinMessage: (messageId: string) => void;
  toggleForumSolved: (channelId: string, messageId: string) => void;
  createPoll: (
    question: string,
    options: string[],
    config?: { allowMultiple?: boolean; isAnonymous?: boolean; durationMinutes?: number }
  ) => void;
  votePoll: (messageId: string, optionId: string) => void;
  createLfgPost: (payload: {
    game: string;
    title: string;
    rankOrNote?: string;
    maxSlots?: number;
    voiceChannelId?: string | null;
  }) => void;
  toggleLfgSlot: (messageId: string) => void;
  closeLfgPost: (messageId: string) => void;
  createGiveaway: (prize: string, durationMs: number, winnerCount?: number) => void;
  toggleGiveawayEntry: (giveawayId: string) => void;
  rerollGiveaway: (giveawayId: string) => void;

  createServer: (
    name: string,
    icon?: string,
    template?: 'empty' | 'gaming' | 'friends' | 'work' | 'community' | 'study',
    options?: {
      isPublic?: boolean;
      category?: ServerCategory;
      description?: string;
      bannerGradient?: string;
      tags?: string[];
    }
  ) => void;
  shouldAutoOpenExplore: boolean;
  consumeAutoOpenExplore: () => void;
  fetchDiscoverableServers: () => Promise<DiscoverableServerSummary[]>;
  joinPublicServer: (serverId: string) => Promise<{ success: boolean; server?: Server; error?: string }>;
  leaveServer: (serverId: string) => Promise<{ success: boolean; error?: string }>;
  createChannel: (
    name: string,
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban',
    options?: {
      categoryId?: string | null;
      isLocked?: boolean;
      password?: string;
      topic?: string;
      bitrateKbps?: number;
      userLimit?: number;
      isTempCreatorChannel?: boolean;
      collabMode?: 'members' | 'admins_only';
    }
  ) => void;
  createCategory: (serverId: string, name: string) => void;
  renameCategory: (serverId: string, categoryId: string, name: string) => void;
  deleteCategory: (serverId: string, categoryId: string) => void;
  reorderChannel: (serverId: string, channelId: string, direction: 'up' | 'down') => void;
  reorderChannelsBatch: (
    serverId: string,
    updates: Array<{ channelId: string; categoryId?: string | null; position: number }>,
    categoryOrder?: string[]
  ) => void;
  updateChannelSettings: (serverId: string, channelId: string, patch: { bitrateKbps?: number; userLimit?: number; topic?: string }) => void;
  updateChannelNotice: (serverId: string, channelId: string, notice?: string | null, topic?: string) => void;
  boostServer: (serverId: string) => void;
  addServerEmoji: (serverId: string, name: string, url: string) => void;
  deleteServerEmoji: (serverId: string, emojiId: string) => void;
  updateServerSettings: (data: {
    serverId: string;
    name?: string;
    icon?: string;
    bannerGradient?: string;
    bannerImage?: string;
    description?: string;
    afkChannelId?: string | null;
    afkTimeoutMinutes?: number;
    bitrateKbps?: number;
    voiceRegion?: string;
    sfuMode?: 'auto' | 'p2p' | 'sfu';
    systemChannelId?: string | null;
    verificationLevel?: 'none' | 'low' | 'medium' | 'high';
    defaultNotification?: 'all' | 'mentions';
    autoModEnabled?: boolean;
    vanityCode?: string;
    welcomeChannelId?: string | null;
    welcomeMessage?: string;
    welcomeEnabled?: boolean;
    autoRoleId?: string | null;
    isPublic?: boolean;
    category?: ServerCategory;
    tags?: string[];
  }) => void;
  restoreServerBackup: (serverId: string, backupData: Record<string, unknown>) => void;
  createServerRole: (data: { serverId: string; name: string; color: string; icon?: string; permissions: ServerPermission[] }) => void;
  updateServerRole: (data: { serverId: string; roleId: string; name: string; color: string; icon?: string; permissions: ServerPermission[]; position?: number }) => void;
  deleteServerRole: (serverId: string, roleId: string) => void;
  toggleMemberRole: (serverId: string, targetUserId: string, roleId: string) => void;
  updateServerNickname: (serverId: string, nickname: string, targetUsername?: string) => void;
  kickServerMember: (serverId: string, targetUserId: string) => void;
  timeoutMember: (serverId: string, targetUsername: string, durationMinutes: number) => void;
  deleteServer: (serverId: string) => void;
  hasServerPermission: (permission: ServerPermission) => boolean;
  getServerMemberHighestRole: (member: ServerMember, server: Server) => ServerRole | null;
  createServerInvite: (serverId: string, maxUses?: number, expireMinutes?: number) => Promise<ServerInvite | null>;
  previewServerInvite: (code: string) => Promise<{
    success: boolean;
    server?: {
      id: string;
      name: string;
      icon: string;
      bannerGradient?: string;
      bannerImage?: string;
      description?: string;
      memberCount: number;
    };
    error?: string;
  }>;
  joinServerByInvite: (code: string) => Promise<{ success: boolean; serverId?: string; serverName?: string; error?: string }>;
  createServerEvent: (serverId: string, data: { title: string; description?: string; startTime: string; voiceChannelId?: string | null }) => void;
  rsvpServerEvent: (serverId: string, eventId: string) => void;
  deleteServerEvent: (serverId: string, eventId: string) => void;
  leaderboardData: Record<string, MemberLevelData[]>;
  fetchLeaderboard: (serverId: string) => void;
  serverAnalyticsData: ServerAnalyticsData | null;
  fetchServerAnalytics: (serverId: string) => void;

  latestModerationNotice: ModerationNoticeBanner | null;
  dismissModerationNotice: () => void;
  updateChannelPermissions: ReturnType<typeof useServerGovernanceAndStage>['updateChannelPermissions'];
  updateServerOnboarding: ReturnType<typeof useServerGovernanceAndStage>['updateServerOnboarding'];
  acceptServerOnboarding: ReturnType<typeof useServerGovernanceAndStage>['acceptServerOnboarding'];
  toggleSelfRole: ReturnType<typeof useServerGovernanceAndStage>['toggleSelfRole'];
  addServerSound: ReturnType<typeof useServerGovernanceAndStage>['addServerSound'];
  deleteServerSound: ReturnType<typeof useServerGovernanceAndStage>['deleteServerSound'];
  addServerSticker: ReturnType<typeof useServerGovernanceAndStage>['addServerSticker'];
  deleteServerSticker: ReturnType<typeof useServerGovernanceAndStage>['deleteServerSticker'];
  stageRequestSpeak: ReturnType<typeof useServerGovernanceAndStage>['stageRequestSpeak'];
  stageCancelSpeak: ReturnType<typeof useServerGovernanceAndStage>['stageCancelSpeak'];
  stagePromoteSpeaker: ReturnType<typeof useServerGovernanceAndStage>['stagePromoteSpeaker'];
  stageDemoteSpeaker: ReturnType<typeof useServerGovernanceAndStage>['stageDemoteSpeaker'];
  stageSetTopic: ReturnType<typeof useServerGovernanceAndStage>['stageSetTopic'];
  sendVoiceScreenAnnotation: ReturnType<typeof useServerGovernanceAndStage>['sendVoiceScreenAnnotation'];
  subscribeVoiceScreenAnnotations: ReturnType<typeof useServerGovernanceAndStage>['subscribeVoiceScreenAnnotations'];
  executeCustomCommand: ReturnType<typeof useServerGovernanceAndStage>['executeCustomCommand'];
  fetchServerAuditLogs: ReturnType<typeof useServerGovernanceAndStage>['fetchServerAuditLogs'];
  fetchServerCases: ReturnType<typeof useServerGovernanceAndStage>['fetchServerCases'];
  createServerModCase: ReturnType<typeof useServerGovernanceAndStage>['createServerModCase'];
  fetchScheduledMessages: ReturnType<typeof useServerGovernanceAndStage>['fetchScheduledMessages'];
  createScheduledMessage: ReturnType<typeof useServerGovernanceAndStage>['createScheduledMessage'];
  deleteScheduledMessage: ReturnType<typeof useServerGovernanceAndStage>['deleteScheduledMessage'];
  fetchServerBots: ReturnType<typeof useServerGovernanceAndStage>['fetchServerBots'];
  createServerBot: ReturnType<typeof useServerGovernanceAndStage>['createServerBot'];
  updateServerBot: ReturnType<typeof useServerGovernanceAndStage>['updateServerBot'];
  deleteServerBot: ReturnType<typeof useServerGovernanceAndStage>['deleteServerBot'];
  fetchServerAutomations: ReturnType<typeof useServerGovernanceAndStage>['fetchServerAutomations'];
  createServerAutomation: ReturnType<typeof useServerGovernanceAndStage>['createServerAutomation'];
  updateServerAutomation: ReturnType<typeof useServerGovernanceAndStage>['updateServerAutomation'];
  deleteServerAutomation: ReturnType<typeof useServerGovernanceAndStage>['deleteServerAutomation'];
}
