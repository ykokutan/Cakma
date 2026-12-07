import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { Message, RegisteredAccount, Server, ServerPermission, User } from '../types.js';
import { getDefaultRoles } from '../mockData.js';
import type { SocketEventRateLimiter } from '../utils/socketGuard.js';
import { BOOST_COST_COINS, BOOST_DURATION_DAYS, computeServerBoostSummary } from '../utils/serverBoosts.js';
import type { AntiRaidTracker } from '../utils/antiRaidShield.js';
import { registerServerAdminChannelsAndServers } from './serverAdminChannelsAndServers.js';
import { registerServerAdminRolesMembersAndEvents } from './serverAdminRolesMembersAndEvents.js';

export interface ServerAdminHandlerDeps {
  io: Pick<SocketIOServer, 'to'>;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  servers: Server[];
  messages: Record<string, Message[]>;
  socketEventLimiter: SocketEventRateLimiter;
  sanitizeText: (input: string) => string;
  isSafeImageMedia: (val: string) => boolean;
  isSafeEmojiOrShortIcon: (val: string) => boolean;
  checkServerPermission: (user: User, server: Server, permission: ServerPermission) => boolean;
  addUserToServer: (user: User, srv: Server, invitedBy?: string) => boolean;
  saveServers: (servers: Server[]) => void;
  saveAccounts?: (accounts: Map<string, RegisteredAccount>) => void;
  saveChannelMessageBulkReplace: (channelId: string, channelMessages: Message[]) => void;
  purgeLastNChannelMessages?: (
    channelId: string,
    messagesMap: Record<string, Message[]>,
    count: number
  ) => { deletedCount: number; remaining: Message[] };
  deleteChannelMessagesCompletely?: (channelId: string, messagesMap?: Record<string, Message[]>) => void;
  emitToServerMembers: (srv: Server, event: string, payload: unknown) => void;
  emitServerUpdatedToMembers: (srv: Server) => void;
  emitServersUpdatedForAll: () => void;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  emitToChannelAudience: (
    channelId: string,
    serverId: string | undefined,
    event: string,
    payload: unknown,
    excludeSocketId?: string
  ) => void;
  emitUserUpdated: (user: User) => void;
  cleanupTemporaryChannels: () => void;
  getInitialMessagesForServers: (
    userServers: Server[],
    username: string,
    userId?: string
  ) => { initialMessages: Record<string, Message[]>; hasMoreMessages: Record<string, boolean> };
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  onModerationEvent?: (
    serverId: string,
    entry: { targetUsername: string; moderatorUsername: string; action: 'kick' | 'timeout' | 'untimeout'; reason: string; durationMinutes?: number }
  ) => void;
  antiRaidTracker?: AntiRaidTracker;
  onAntiRaidTriggered?: (server: Server, slowmodeApplied: number) => void;
  onServerBoosted?: (ctx: {
    server: Server;
    user: User;
    tier: number;
    activeBoostCount: number;
  }) => void;
  getDefaultRoles: typeof getDefaultRoles;
  BOOST_COST_COINS: number;
  BOOST_DURATION_DAYS: number;
  computeServerBoostSummary: typeof computeServerBoostSummary;
}

export type ExternalServerAdminHandlerDeps = Omit<
  ServerAdminHandlerDeps,
  'getDefaultRoles' | 'BOOST_COST_COINS' | 'BOOST_DURATION_DAYS' | 'computeServerBoostSummary'
>;

export function registerServerAdminSocketHandlers(socket: Socket, deps: ExternalServerAdminHandlerDeps): void {
  const fullDeps: ServerAdminHandlerDeps = {
    ...deps,
    getDefaultRoles,
    BOOST_COST_COINS,
    BOOST_DURATION_DAYS,
    computeServerBoostSummary,
  };
  registerServerAdminChannelsAndServers(socket, fullDeps);
  registerServerAdminRolesMembersAndEvents(socket, fullDeps);
}
