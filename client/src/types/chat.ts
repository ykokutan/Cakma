import type { GroupE2eeKeyEnvelope } from './voice';

export interface EncryptedAttachmentMeta {
  iv: string;
  origName: string;
  origType: string;
  origSize: number;
  v: 1;
}

export interface MessageAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  spoiler?: boolean;
  e2ee?: EncryptedAttachmentMeta;
  groupE2ee?: {
    epoch: number;
    ivBase64: string;
    origName: string;
    origType: string;
    origSize: number;
  };
}

export interface PollOption {
  id: string;
  text: string;
  votes: string[]; // usernames who voted
}

export interface PollData {
  question: string;
  options: PollOption[];
  closed?: boolean;
  totalVotes?: number;
  allowMultiple?: boolean;
  isAnonymous?: boolean;
  closesAt?: string;
}

export interface GroupDmRoom {
  id: string;
  name: string;
  icon?: string;
  ownerUsername: string;
  members: string[];
  createdAt: string;
  voiceChannelId?: string;
  e2eeEnabled?: boolean;
  e2eeEpoch?: number;
  e2eeKeyEnvelopes?: GroupE2eeKeyEnvelope[];
}

export interface ForwardedFromMeta {
  authorUsername: string;
  channelName?: string;
  serverName?: string;
  timestamp?: string;
}

export interface ForumPostMeta {
  title: string;
  tags?: string[];
  pinned?: boolean;
  locked?: boolean;
  solved?: boolean;
  solvedAt?: string;
  solvedBy?: string;
}

export interface ChannelStickyNotice {
  text: string;
  author: string;
  updatedAt: string;
}

export interface WikiRevision {
  id: string;
  content: string;
  editedBy: string;
  editedAt: string;
  summary?: string;
}

export interface WikiPage {
  id: string;
  title: string;
  slug: string;
  content: string;
  updatedBy: string;
  updatedAt: string;
  revisions: WikiRevision[];
}

export interface KanbanCard {
  id: string;
  title: string;
  description?: string;
  columnId: 'todo' | 'in_progress' | 'done';
  assigneeUsername?: string;
  labels?: string[];
  dueDate?: string;
  position: number;
  createdBy: string;
  updatedAt: string;
}

export interface LfgParticipant {
  username: string;
  avatar: string;
  joinedAt: string;
}

export interface LfgPostData {
  id: string;
  game: string;
  title: string;
  rankOrNote?: string;
  maxSlots: number;
  voiceChannelId?: string | null;
  voiceChannelName?: string;
  participants: LfgParticipant[];
  closed?: boolean;
  createdAt: string;
}

export interface WatchTogetherQueueItem {
  id: string;
  videoId: string;
  title: string;
  addedBy: string;
}

export interface WatchTogetherState {
  channelId: string;
  active: boolean;
  videoId: string;
  title: string;
  isPlaying: boolean;
  currentTime: number;
  startedBy: string;
  queue?: WatchTogetherQueueItem[];
  skipVotes?: string[];
}

export interface MiniGameState {
  channelId: string;
  game: 'xox' | 'typeracer';
  board?: (string | null)[];
  turn?: 'X' | 'O';
  winner?: string | null;
  players?: { X: string; O: string };
  playerNames?: { X: string; O: string };
}

export interface MessageActionButton {
  customId: string;
  label: string;
  style?: 'primary' | 'secondary' | 'success' | 'danger';
  botId?: string;
}

export interface GiveawayData {
  id: string;
  serverId: string;
  channelId: string;
  messageId: string;
  prize: string;
  hostUsername: string;
  winnerCount: number;
  entries: string[];
  endsAt: number;
  ended: boolean;
  winners: string[];
  createdAt: number;
}

export interface ThreadMessage {
  id: string;
  author: {
    id: string;
    username: string;
    avatar: string;
  };
  content: string;
  timestamp: string;
}

export interface Message {
  id: string;
  serverId: string;
  channelId: string;
  author: {
    id: string;
    username: string;
    avatar: string;
  };
  content: string;
  timestamp: string;
  attachments?: MessageAttachment[];
  reactions?: Record<string, string[]>; // emoji -> array of usernames
  isPinned?: boolean;
  isEdited?: boolean;
  expiresAt?: string;
  editHistory?: Array<{ content: string; editedAt: string }>;
  poll?: PollData;
  transcript?: string;
  replyTo?: { id: string; username: string; content: string };
  forwardedFrom?: ForwardedFromMeta;
  forumPost?: ForumPostMeta;
  lfg?: LfgPostData;
  giveaway?: GiveawayData;
  components?: MessageActionButton[];
  threadMessages?: ThreadMessage[];
}
