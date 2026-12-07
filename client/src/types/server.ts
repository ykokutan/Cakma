import type { ChannelStickyNotice, KanbanCard, WikiPage } from './chat';

export type ServerPermission =
  | 'manage_server'
  | 'manage_roles'
  | 'manage_channels'
  | 'kick_members'
  | 'ban_members'
  | 'send_messages'
  | 'attach_files'
  | 'connect_voice'
  | 'speak_voice'
  | 'mute_members'
  | 'priority_speaker';

export interface ServerRole {
  id: string;
  name: string;
  color: string;
  icon?: string;
  position: number;
  permissions: ServerPermission[];
  isDefault?: boolean;
}

export interface ServerMember {
  userId: string;
  username: string;
  avatar: string;
  nickname?: string;
  roleIds: string[];
  joinedAt: string;
  isOwner?: boolean;
  rulesAcceptedAt?: string;
}

export type ChannelOverridePerm =
  | 'view_channel'
  | 'send_messages'
  | 'attach_files'
  | 'connect_voice'
  | 'speak_voice';

export interface ChannelPermissionOverride {
  targetType: 'role' | 'user';
  targetId: string;
  allow: ChannelOverridePerm[];
  deny: ChannelOverridePerm[];
}

export interface StageChannelState {
  topic?: string;
  speakerUsernames: string[];
  raisedHands: string[];
}

export interface ServerAuditEntry {
  id: string;
  serverId: string;
  actorUsername: string;
  action: string;
  targetLabel?: string;
  details: string;
  timestamp: string;
}

export type ModerationCaseAction = 'warn' | 'timeout' | 'kick' | 'ban' | 'untimeout';

export interface ServerModerationCase {
  id: string;
  serverId: string;
  targetUsername: string;
  moderatorUsername: string;
  action: ModerationCaseAction;
  reason: string;
  durationMinutes?: number;
  createdAt: string;
}

export interface ServerOnboardingConfig {
  enabled: boolean;
  welcomePrompt?: string;
  requireRulesAccept?: boolean;
  minAccountAgeMinutes?: number;
  blockLinksForNewMembersMinutes?: number;
  selfAssignableRoleIds: string[];
}

export interface ScheduledMessage {
  id: string;
  serverId: string;
  channelId: string;
  authorUsername: string;
  authorAvatar: string;
  content: string;
  scheduledFor: string;
  repeatIntervalMinutes?: number;
  status: 'pending' | 'sent' | 'cancelled';
  createdAt: string;
  lastSentAt?: string;
}

export interface ServerSoundClip {
  id: string;
  name: string;
  emoji: string;
  dataUrl: string;
  uploadedBy: string;
  createdAt: string;
}

export interface ServerSticker {
  id: string;
  name: string;
  imageUrl: string;
  tags?: string[];
  uploadedBy: string;
  createdAt: string;
}

export type BotEventType = 'message_create' | 'member_join' | 'reaction_add';

export interface BotSlashCommand {
  name: string;
  description: string;
  responseTemplate?: string;
}

export interface ServerBotPublic {
  id: string;
  serverId: string;
  name: string;
  avatar: string;
  tokenPrefix: string;
  webhookUrl?: string;
  events: BotEventType[];
  slashCommands: BotSlashCommand[];
  enabled: boolean;
  createdBy: string;
  createdAt: string;
  lastUsedAt?: string;
}

export type AutomationTriggerType =
  | 'message_contains'
  | 'spam_burst'
  | 'member_join'
  | 'link_posted'
  | 'server_boosted'
  | 'ticket_created'
  | 'lfg_created';

export type AutomationActionType =
  | 'delete_message'
  | 'timeout_user'
  | 'assign_role'
  | 'send_channel_notice'
  | 'warn_member'
  | 'send_dm'
  | 'trigger_webhook';

export interface AutomationRuleConditions {
  channelId?: string;
  requiredRoleId?: string;
  minAccountAgeDays?: number;
  keywordRegex?: string;
}

export interface AutomationRuleActionStep {
  actionType: AutomationActionType;
  timeoutMinutes?: number;
  roleId?: string;
  noticeChannelId?: string;
  noticeTemplate?: string;
  webhookUrl?: string;
}

export interface ServerAutomationRule {
  id: string;
  serverId: string;
  name: string;
  enabled: boolean;
  triggerType: AutomationTriggerType;
  keywords?: string[];
  spamCount?: number;
  spamWindowSeconds?: number;
  conditions?: AutomationRuleConditions;
  actionType: AutomationActionType;
  actions?: AutomationRuleActionStep[];
  timeoutMinutes?: number;
  roleId?: string;
  noticeChannelId?: string;
  noticeTemplate?: string;
  webhookUrl?: string;
  createdBy: string;
  createdAt: string;
}

export interface ChannelCategory {
  id: string;
  name: string;
  position: number;
  collapsedByDefault?: boolean;
}

export interface ServerWebhook {
  id: string;
  serverId: string;
  channelId: string;
  name: string;
  avatar?: string;
  token: string;
  createdBy: string;
  createdAt: string;
  lastUsedAt?: string;
}

export type BridgePlatform = 'telegram' | 'discord';
export type BridgeDirection = 'both' | 'inbound' | 'outbound';

export interface PublicChannelBridgeView {
  id: string;
  serverId: string;
  channelId: string;
  platform: BridgePlatform;
  name: string;
  enabled: boolean;
  direction: BridgeDirection;
  inboundPath: string;
  telegramChatId?: string;
  telegramMode?: 'polling' | 'webhook';
  hasTelegramBotToken: boolean;
  discordChannelId?: string;
  hasDiscordWebhook: boolean;
  hasDiscordBotToken: boolean;
  createdBy: string;
  createdAt: string;
  lastSyncAt?: string;
  lastError?: string;
}

export interface Channel {
  id: string;
  name: string;
  type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban';
  collabMode?: 'members' | 'admins_only';
  wikiPages?: WikiPage[];
  kanbanCards?: KanbanCard[];
  serverId: string;
  categoryId?: string | null;
  position?: number;
  topic?: string;
  bitrateKbps?: number;
  userLimit?: number;
  allowedRoleIds?: string[];
  isPrivate?: boolean;
  permissionOverrides?: ChannelPermissionOverride[];
  stageState?: StageChannelState;
  slowmodeSeconds?: number;
  isTemporary?: boolean;
  isTempCreatorChannel?: boolean;
  createdByUserId?: string;
  tempOwnerUsername?: string;
  isLocked?: boolean;
  password?: string;
  stickyNotice?: ChannelStickyNotice | null;
}

export interface ServerInvite {
  code: string;
  serverId: string;
  createdBy: string;
  createdAt: string;
  expiresAt?: number | null;
  maxUses?: number;
  uses: number;
  sourceLabel?: string;
  recentJoiners?: Array<{ username: string; joinedAt: string }>;
}

export type ServerCategory = 'gaming' | 'community' | 'tech' | 'music' | 'education' | 'other';

export interface DiscoverableServerSummary {
  id: string;
  name: string;
  icon: string;
  bannerGradient?: string;
  bannerImage?: string;
  description: string;
  category: ServerCategory;
  tags: string[];
  memberCount: number;
  onlineCount: number;
  voiceActiveCount: number;
  textChannelCount: number;
  voiceChannelCount: number;
  channelPreview: Array<{ id: string; name: string; type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban' }>;
  rules?: string[];
  publicChannels?: Array<{
    id: string;
    name: string;
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban';
    topic?: string;
    activeVoiceCount?: number;
  }>;
  bitrateKbps: number;
  sfuMode: 'auto' | 'p2p' | 'sfu';
  isJoined: boolean;
  isOwner: boolean;
}

export interface AntiRaidConfig {
  enabled: boolean;
  maxJoinsInWindow: number;
  windowSeconds: number;
  lockdownDurationMinutes: number;
  pauseInvites: boolean;
  autoSlowmodeSeconds: number;
}

export interface SupportTicket {
  id: string;
  number: number;
  serverId: string;
  channelId: string;
  creatorUsername: string;
  category: string;
  subject: string;
  status: 'open' | 'closed';
  assignedTo?: string;
  createdAt: string;
  closedAt?: string;
  closedBy?: string;
  transcriptMarkdown?: string;
}

export interface ServerApplicationForm {
  id: string;
  serverId: string;
  title: string;
  description?: string;
  questions: string[];
  approveRoleId?: string | null;
  enabled: boolean;
  createdAt: string;
}

export interface ServerApplicationSubmission {
  id: string;
  formId: string;
  serverId: string;
  applicantUsername: string;
  answers: string[];
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
}

export interface ServerBoostEntry {
  id: string;
  username: string;
  coinsSpent: number;
  boostedAt: string;
  expiresAt: string;
}

export interface ServerEvent {
  id: string;
  title: string;
  description?: string;
  startTime: string;
  voiceChannelId?: string | null;
  createdBy: string;
  rsvps: string[];
}

export interface MemberLevelData {
  userId: string;
  username: string;
  avatar: string;
  xp: number;
  level: number;
  messageCount: number;
  voiceMinutes: number;
}

export interface ServerAnalyticsData {
  totalMembers: number;
  onlineMembers: number;
  totalMessages: number;
  totalVoiceMinutes: number;
  channelMessageCounts: { channelName: string; count: number }[];
  popularVoiceChannels: { channelName: string; userCount: number }[];
  tierDistribution: { tier: string; count: number }[];
}

export interface Server {
  id: string;
  name: string;
  icon?: string;
  bannerGradient?: string;
  bannerImage?: string;
  description?: string;
  isPublic?: boolean;
  category?: ServerCategory;
  tags?: string[];
  ownerId: string;
  categories?: ChannelCategory[];
  channels: Channel[];
  roles: ServerRole[];
  members: ServerMember[];
  invites?: ServerInvite[];
  timeouts?: Record<string, number>;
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
  rules?: string[];
  welcomeChannelId?: string | null;
  welcomeMessage?: string;
  welcomeEnabled?: boolean;
  autoRoleId?: string | null;
  customEmojis?: { id: string; name: string; url: string }[];
  autoModConfig?: { blockLinks?: boolean; antiSpam?: boolean; bannedWords?: string[] };
  events?: ServerEvent[];
  onboarding?: ServerOnboardingConfig;
  serverSounds?: ServerSoundClip[];
  stickers?: ServerSticker[];
  boosts?: ServerBoostEntry[];
  antiRaidConfig?: AntiRaidConfig;
  raidLockdownUntil?: number | null;
}
