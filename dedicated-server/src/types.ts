import type { Server as SocketIOServer } from 'socket.io';
import type { LicenseData } from './licenseValidator.js';
import type {
  DedicatedAntiRaidConfig,
} from './parityHelpers.js';
import type {
  DedicatedChannelCategory,
  DedicatedScheduledMessage,
  DedicatedStoredAccount,
  DedicatedStoredChannel,
  DedicatedWebhook,
} from './storage.js';

export interface DedicatedUserBadge {
  id: string;
  name: string;
  icon: string;
  description: string;
  color: string;
}

export interface DedicatedUser {
  id: string;
  username: string;
  email?: string;
  avatar: string;
  status: string;
  isMuted: boolean;
  isDeafened: boolean;
  isSpeaking: boolean;
  role: string;
  currentVoiceChannelId?: string;
  isScreenSharing?: boolean;
  statusMessage?: string;
  bannerColor?: string;
  bio?: string;
  badges?: DedicatedUserBadge[];
  friends?: string[];
}

export interface DedicatedFriendRequest {
  id: string;
  fromUserId: string;
  fromUsername: string;
  fromAvatar: string;
  toUserId: string;
  toUsername: string;
  createdAt: string;
}

export interface DedicatedPollOption {
  id: string;
  text: string;
  votes: string[];
}

export interface DedicatedPoll {
  question: string;
  options: DedicatedPollOption[];
  closed: boolean;
  totalVotes: number;
  allowMultiple?: boolean;
  isAnonymous?: boolean;
  closesAt?: string;
}

export interface DedicatedForumPost {
  title?: string;
  tags?: string[];
  solved?: boolean;
  solvedAt?: string;
  solvedBy?: string;
}

export interface DedicatedMessageAttachment {
  id?: string;
  name?: string;
  url?: string;
  type?: string;
  size?: number;
  e2ee?: {
    origName?: string;
    origType?: string;
  };
}

export interface DedicatedMessage {
  id: string;
  serverId?: string;
  channelId?: string;
  author?: {
    id?: string;
    username: string;
    avatar?: string;
  };
  content: string;
  timestamp?: string;
  attachments?: DedicatedMessageAttachment[];
  expiresAt?: string;
  isPinned?: boolean;
  isEdited?: boolean;
  editHistory?: Array<{ content: string; editedAt: string }>;
  poll?: DedicatedPoll;
  forumPost?: DedicatedForumPost;
  replyTo?: Record<string, unknown>;
  lfg?: import('./parityHelpers.js').DedicatedLfgPostData;
  reactions?: Record<string, string[]>;
}

export interface DedicatedRuntimeConfig {
  serverId?: string;
  serverName: string;
  host?: string;
  port?: number;
  masterServerUrl?: string;
  licenseKey: string;
  licensePublicKey?: string;
  allowedOrigins?: unknown[];
  allowAllOrigins?: boolean;
  defaultChannels?: Array<{ name?: string; type?: string }>;
}

export interface DedicatedWatchQueueItem {
  id: string;
  videoId: string;
  title: string;
  addedBy: string;
}

export interface DedicatedWatchRoom {
  channelId: string;
  active: boolean;
  videoId: string;
  title: string;
  isPlaying: boolean;
  currentTime: number;
  startedBy: string;
  queue: DedicatedWatchQueueItem[];
  skipVotes: string[];
}

export interface DedicatedStreamThumbnail {
  channelId: string;
  userId: string;
  username: string;
  dataUrl: string;
  updatedAt: number;
}

export interface DedicatedMiniGameState {
  channelId: string;
  game: 'xox' | 'typeracer';
  board: Array<string | null>;
  turn: 'X' | 'O';
  winner: string | null;
  players: { X: string; O: string };
  playerNames: { X: string; O: string };
}

export interface DedicatedDrawGuessRoom {
  channelId: string;
  drawerSocketId: string;
  drawerName: string;
  secretWord: string;
  maskedWord: string;
  revealedWord?: string;
  round: number;
  scores: Record<string, number>;
  guesses: Array<{ author: string; text: string; correct: boolean }>;
  winnerName: string | null;
}

export interface DedicatedTriviaRoom {
  channelId: string;
  round: number;
  totalRounds: number;
  questions: Array<{ category: string; question: string; options: string[]; correctIndex: number }>;
  answers: Record<string, number>;
  revealed: boolean;
  scores: Record<string, number>;
  finished: boolean;
  winnerName: string | null;
}

export interface DedicatedWordChainState {
  channelId: string;
  currentWord: string;
  requiredChar: string;
  lastAuthor: string;
  usedWords: string[];
  scores: Record<string, number>;
}

export interface DedicatedTournamentMatch {
  id: string;
  round: number;
  playerA: string | null;
  playerB: string | null;
  winner: string | null;
}

export interface DedicatedTournamentState {
  channelId: string;
  scoreboard: Record<string, { points: number; wins: number }>;
  bracket: DedicatedTournamentMatch[];
  champion: string | null;
}

export interface DedicatedServerContext {
  io: SocketIOServer;
  config: DedicatedRuntimeConfig;
  license: LicenseData;
  port: number;
  startTime: number;
  dedicatedServerId: string;
  masterServerUrl: string;
  uploadsDir: string;
  dedicatedSessionSecret: string;
  registeredAccounts: Map<string, DedicatedStoredAccount>;
  pendingDedicatedFriendRequests: Map<string, DedicatedFriendRequest>;
  serverChannels: DedicatedStoredChannel[];
  serverCategories: DedicatedChannelCategory[];
  dedicatedWebhooks: DedicatedWebhook[];
  dedicatedScheduledMessages: DedicatedScheduledMessage[];
  serverNicknames: Record<string, string>;
  messages: Record<string, DedicatedMessage[]>;
  connectedUsers: Map<string, DedicatedUser>;
  antiRaidTracker: import('./parityHelpers.js').DedicatedAntiRaidTracker;
  getAntiRaidConfig: () => DedicatedAntiRaidConfig;
  setAntiRaidConfig: (cfg: DedicatedAntiRaidConfig) => void;
  getRaidLockdownUntil: () => number | null;
  setRaidLockdownUntil: (until: number | null) => void;
  isLicenseRevoked: () => boolean;
  isShuttingDown: () => boolean;
  shutdownDueToLicenseRevocation: (reason: string) => void;
  persistDedicatedState: () => void;
  buildDedicatedServerPayload: () => Record<string, unknown>;
  getActiveDedicatedMessagesSnapshot: () => Record<string, DedicatedMessage[]>;
  getDedicatedFriendsData: (username: string) => {
    friends: Array<Record<string, unknown>>;
    incomingRequests: DedicatedFriendRequest[];
    outgoingRequests: DedicatedFriendRequest[];
  };
  generateDedicatedToken: (username: string) => string;
  verifyDedicatedToken: (token: string) => string | null;
  extractDedicatedToken: (req: import('express').Request) => string | null;
  dedicatedWatchRooms: Map<string, DedicatedWatchRoom>;
  dedicatedStreamThumbnails: Map<string, DedicatedStreamThumbnail>;
  dedicatedMiniGames: Map<string, DedicatedMiniGameState>;
  dedicatedDrawGuessRooms: Map<string, DedicatedDrawGuessRoom>;
  dedicatedTriviaRooms: Map<string, DedicatedTriviaRoom>;
  dedicatedWordChainRooms: Map<string, DedicatedWordChainState>;
  dedicatedTournaments: Map<string, DedicatedTournamentState>;
}
