import type { Server as SocketIOServer, Socket } from 'socket.io';
import type {
  GroupDmRoom,
  MemberLevelData,
  Message,
  MessageAttachment,
  RegisteredAccount,
  Server,
  ServerPermission,
  User,
} from '../types.js';
import type { SystemConfig } from '../storage.js';
import type { SocketEventRateLimiter } from '../utils/socketGuard.js';
import { registerChatSendAndForwardHandlers } from './chatSendAndSlashHandlers.js';
import { registerChatInteractionsAndReadHandlers } from './chatInteractionsAndReadHandlers.js';

export {
  registerQuickReplyRoute,
  registerVoiceTranscriptRoute,
  type QuickReplyRouteDeps,
  type VoiceTranscriptRouteDeps,
} from './chatHttpRoutes.js';

export interface ChatMessageHandlerDeps {
  io: Pick<SocketIOServer, 'to'>;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  servers: Server[];
  messages: Record<string, Message[]>;
  groupDms?: GroupDmRoom[];
  onMessageCreated?: () => void;
  serverLevels: Record<string, Record<string, MemberLevelData>>;
  socketEventLimiter: SocketEventRateLimiter;
  getSystemConfig: () => SystemConfig;
  sanitizeText: (input: string) => string;
  isMessageFlooding: (userId: string) => boolean;
  hasDangerousAttachment: (attachments?: MessageAttachment[]) => boolean;
  checkServerPermission: (user: User, server: Server, permission: ServerPermission) => boolean;
  addMemberXP: (serverId: string, user: User, amount: number, isMessage?: boolean) => void;
  generateAIResponse: (prompt: string, senderName: string) => string;
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  saveUserReadCursor: (
    username: string,
    channelId: string,
    lastMessageId: string,
    accounts: Map<string, RegisteredAccount>
  ) => void;
  saveChannelMessageUpsert: (channelId: string, channelMessages: Message[], msg: Message) => void;
  saveChannelMessageDelete: (channelId: string, channelMessages: Message[], messageId: string) => void;
  saveChannelMessagesBulkDelete?: (
    channelId: string,
    channelMessages: Message[],
    messageIds: string[]
  ) => void;
  recordServerAudit?: (
    serverId: string,
    actorUsername: string,
    action: string,
    details: string,
    targetLabel?: string
  ) => void;
  getChannelMessagesPageSmart: (
    allMessages: Record<string, Message[]>,
    channelId: string,
    beforeId?: string,
    limit?: number
  ) => { messages: Message[]; hasMore: boolean };
  getChannelMessageContextSmart: (
    allMessages: Record<string, Message[]>,
    channelId: string,
    messageId: string,
    radius?: number
  ) => { messages: Message[]; hasMoreBefore: boolean; hasMoreAfter: boolean; found: boolean };
  searchMessagesSmart: (
    allMessages: Record<string, Message[]>,
    query: string,
    allowedChannelIds?: Set<string>,
    limit?: number
  ) => Array<{ channelId: string; message: Message }>;
  findMessageById?: (channelId: string, messageId: string) => Message | undefined;
  emitToChannelAudience: (
    channelId: string,
    serverId: string | undefined,
    event: string,
    payload: unknown,
    excludeSocketId?: string
  ) => void;
  emitToRelevantUsers: (subjectUser: User, event: string, payload: unknown) => void;
  sendWebPushToUsername: (
    username: string,
    payload: { title: string; body: string; url?: string; channelId?: string; dmUsername?: string }
  ) => Promise<void>;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  onBeforeMessageBroadcast?: (ctx: {
    sender: User;
    server: Server | undefined;
    channelId: string;
    content: string;
  }) => { blocked: boolean; reason?: string } | void;
  onAfterMessageBroadcast?: (ctx: {
    sender: User;
    server: Server | undefined;
    message: Message;
  }) => void;
  onReactionAdded?: (ctx: {
    user: User;
    serverId: string;
    channelId: string;
    messageId: string;
    emoji: string;
  }) => void;
  onLfgCreated?: (ctx: {
    sender: User;
    server: Server;
    channelId: string;
    game: string;
    title: string;
  }) => void;
}

export function registerChatMessageHandlers(socket: Socket, deps: ChatMessageHandlerDeps): void {
  const isMessageActive = (m: Message, nowMs = Date.now()): boolean => {
    if (!m.expiresAt) return true;
    const expMs = Date.parse(m.expiresAt);
    return !Number.isFinite(expMs) || expMs > nowMs;
  };

  const resolveMsg = (channelId: string, messageId: string): Message | undefined =>
    deps.messages[channelId]?.find((m) => m.id === messageId) ?? deps.findMessageById?.(channelId, messageId);

  registerChatSendAndForwardHandlers(socket, deps, resolveMsg);
  registerChatInteractionsAndReadHandlers(socket, deps, isMessageActive, resolveMsg);
}
