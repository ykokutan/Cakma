import type { Express, RequestHandler } from 'express';
import type { ContentReport, Message, RegisteredAccount, Server, User } from '../../types.js';
import type { SystemConfig } from '../../storage.js';
import type { SqliteKvBackend } from '../../sqliteStore.js';
import type { AdminPermission } from '../../utils/adminPermissions.js';
import { registerSocialGraphAndStoriesRoutes } from './socialGraphAndStoriesRoutes.js';
import { registerSocialPostsRoutes } from './socialPostsRoutes.js';
import { SocialService } from './socialService.js';
import { SocialPlatformStore } from './socialStore.js';
import { registerSocialTipsAndModRoutes } from './socialTipsAndModRoutes.js';

export { SocialPlatformStore } from './socialStore.js';
export { SocialService } from './socialService.js';

export interface RegisterSocialPlatformDeps {
  persistentDir: string;
  sqliteBackend?: SqliteKvBackend;
  syncFts?: (posts: import('../../types.js').SocialPostRecord[]) => void;
  searchFtsPostIds?: (query: string, limit?: number) => string[];
  requireAuth: RequestHandler;
  requireAdminPermission: (perm: AdminPermission) => RequestHandler;
  registeredAccounts: Map<string, RegisteredAccount>;
  activeUsers: Map<string, User>;
  servers: Server[];
  messages: Record<string, Message[]>;
  contentReports: ContentReport[];
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  saveContentReports: (reports: ContentReport[]) => void;
  saveChannelMessageUpsert: (channelId: string, channelMessages: Message[], msg: Message) => void;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  addAuditLog?: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  sanitizeText: (input: string) => string;
  getSystemConfig: () => SystemConfig;
}

export function registerSocialPlatformRoutes(
  app: Express,
  deps: RegisterSocialPlatformDeps
): { store: SocialPlatformStore; service: SocialService } {
  const store = new SocialPlatformStore(deps.persistentDir, deps.sqliteBackend, deps.syncFts);
  const service = new SocialService({
    store,
    registeredAccounts: deps.registeredAccounts,
    activeUsers: deps.activeUsers,
    servers: deps.servers,
    searchFtsPostIds: deps.searchFtsPostIds,
    emitToUserSockets: deps.emitToUserSockets,
  });

  registerSocialPostsRoutes(app, {
    requireAuth: deps.requireAuth,
    store,
    service,
    servers: deps.servers,
    registeredAccounts: deps.registeredAccounts,
    saveAccounts: deps.saveAccounts,
    sanitizeText: deps.sanitizeText,
    getSystemConfig: deps.getSystemConfig,
    searchFtsPostIds: deps.searchFtsPostIds,
  });

  registerSocialGraphAndStoriesRoutes(app, {
    requireAuth: deps.requireAuth,
    store,
    service,
    registeredAccounts: deps.registeredAccounts,
    saveAccounts: deps.saveAccounts,
    messages: deps.messages,
    saveChannelMessageUpsert: deps.saveChannelMessageUpsert,
    emitToUserSockets: deps.emitToUserSockets,
    sanitizeText: deps.sanitizeText,
  });

  registerSocialTipsAndModRoutes(app, {
    requireAuth: deps.requireAuth,
    requireAdminPermission: deps.requireAdminPermission,
    store,
    service,
    registeredAccounts: deps.registeredAccounts,
    saveAccounts: deps.saveAccounts,
    contentReports: deps.contentReports,
    saveContentReports: deps.saveContentReports,
    emitToUserSockets: deps.emitToUserSockets,
    addAuditLog: deps.addAuditLog,
    sanitizeText: deps.sanitizeText,
  });

  return { store, service };
}
