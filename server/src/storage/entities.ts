import type {
  AuditLog,
  ChannelBridge,
  ContentReport,
  FriendRequest,
  GroupDmRoom,
  IssuedLicense,
  MemberLevelData,
  Message,
  RegisteredAccount,
  ScheduledMessage,
  Server,
  ServerAuditEntry,
  ServerAutomationRule,
  ServerBot,
  ServerModerationCase,
  ServerWebhook,
  StoreSettings,
  TicketsAndFormsStore,
  UserConnectionRecord,
} from '../types.js';
import {
  messageStore,
  readUnifiedJsonDoc,
  safeReadJson,
  safeWriteJson,
  scheduleWriteJson,
  sqliteStore,
  writeUnifiedJsonDoc,
} from './engine.js';
import { logger } from '../utils/logger.js';

export function loadAccounts(): Map<string, RegisteredAccount> {
  const map = new Map<string, RegisteredAccount>();
  const list = safeReadJson<RegisteredAccount[]>('users.json', []);
  list.forEach((acc) => {
    if (acc.username) map.set(acc.username.toLowerCase(), acc);
  });
  logger.info(`[Storage] ${map.size} kayıtlı kullanıcı veritabanından yüklendi.`);
  return map;
}

export function saveAccounts(accounts: Map<string, RegisteredAccount>) {
  scheduleWriteJson('users.json', Array.from(accounts.values()));
  if (sqliteStore.isActive()) sqliteStore.syncAccountsIndex(accounts);
}

export function saveUserReadCursor(
  username: string,
  channelId: string,
  lastMessageId: string,
  accounts: Map<string, RegisteredAccount>
) {
  if (sqliteStore.isActive()) {
    sqliteStore.upsertReadCursor(username, channelId, lastMessageId);
    return;
  }
  saveAccounts(accounts);
}

export function deleteUserReadCursors(username: string) {
  sqliteStore.deleteReadCursorsForUser(username);
}

export function loadServers(defaultServers: Server[]): Server[] {
  const loaded = safeReadJson<Server[]>('servers.json', []);
  if (loaded && loaded.length > 0) {
    logger.info(`[Storage] ${loaded.length} sunucu ve rol yapılandırması yüklendi.`);
    return loaded;
  }
  safeWriteJson('servers.json', defaultServers);
  return defaultServers;
}

export function saveServers(servers: Server[]) {
  scheduleWriteJson('servers.json', servers);
  if (sqliteStore.isActive()) sqliteStore.syncServersRelational(servers);
}

export function loadMessages(defaultMessages: Record<string, Message[]>): Record<string, Message[]> {
  return messageStore.loadAll(defaultMessages);
}

export function saveChannelMessages(channelId: string, channelMessages: Message[]) {
  if (sqliteStore.isActive()) {
    sqliteStore.replaceChannelMessages(channelId, channelMessages);
    return;
  }
  messageStore.scheduleSaveChannel(channelId, channelMessages);
}

export function saveChannelMessageUpsert(channelId: string, channelMessages: Message[], msg: Message) {
  if (sqliteStore.isActive()) {
    sqliteStore.upsertMessage(channelId, msg);
    return;
  }
  messageStore.scheduleSaveChannel(channelId, channelMessages);
}

export function saveChannelMessageDelete(channelId: string, channelMessages: Message[], messageId: string) {
  if (sqliteStore.isActive()) {
    sqliteStore.deleteMessage(messageId);
    return;
  }
  messageStore.scheduleSaveChannel(channelId, channelMessages);
}

export function saveChannelMessagesBulkDelete(channelId: string, channelMessages: Message[], messageIds: string[]) {
  if (sqliteStore.isActive()) {
    sqliteStore.deleteMessagesBulk(messageIds);
    return;
  }
  messageStore.scheduleSaveChannel(channelId, channelMessages);
}

export function saveChannelMessageBulkReplace(channelId: string, channelMessages: Message[]) {
  if (sqliteStore.isActive()) {
    sqliteStore.replaceChannelMessages(channelId, channelMessages);
    return;
  }
  messageStore.scheduleSaveChannel(channelId, channelMessages);
}

export function deleteChannelMessagesCompletely(channelId: string, messagesMap?: Record<string, Message[]>): void {
  if (!channelId) return;
  if (messagesMap) delete messagesMap[channelId];
  if (sqliteStore.isActive()) sqliteStore.deleteChannelMessages(channelId);
  messageStore.deleteChannel(channelId);
}

export function purgeLastNChannelMessages(
  channelId: string,
  messagesMap: Record<string, Message[]>,
  count: number
): { deletedCount: number; remaining: Message[] } {
  const safeCount = Math.min(Math.max(Math.floor(Number(count) || 10), 1), 1000);
  if (sqliteStore.isActive()) {
    const res = sqliteStore.deleteLastNChannelMessages(channelId, safeCount, 300);
    messagesMap[channelId] = res.remainingRecent;
    return { deletedCount: res.deletedIds.length, remaining: res.remainingRecent };
  }
  const list = messagesMap[channelId] || [];
  const next = list.slice(0, Math.max(0, list.length - safeCount));
  messagesMap[channelId] = next;
  messageStore.scheduleSaveChannel(channelId, next);
  return { deletedCount: list.length - next.length, remaining: next };
}

export function findChannelMessageSmart(
  messagesMap: Record<string, Message[]>,
  channelId: string,
  messageId: string
): Message | undefined {
  const cached = messagesMap[channelId]?.find((m) => m.id === messageId);
  if (cached) return cached;
  if (sqliteStore.isActive()) {
    const hit = sqliteStore.getMessageById(messageId);
    if (hit && hit.channelId === channelId) return hit.message;
  }
  return undefined;
}

export function indexChannelMessage(channelId: string, msg: Message) {
  if (!sqliteStore.isActive()) return;
  sqliteStore.indexMessage(channelId, msg);
}

export function removeIndexedMessage(id: string) {
  sqliteStore.removeMessage(id);
}

export function saveMessages(messages: Record<string, Message[]>) {
  if (sqliteStore.isActive()) {
    for (const [chId, list] of Object.entries(messages)) {
      if (Array.isArray(list)) sqliteStore.replaceChannelMessages(chId, list);
    }
    return;
  }
  for (const [chId, list] of Object.entries(messages)) {
    if (Array.isArray(list)) messageStore.scheduleSaveChannel(chId, list);
  }
}

export function loadLicenses(): Map<string, IssuedLicense> {
  const map = new Map<string, IssuedLicense>();
  for (const lic of readUnifiedJsonDoc<IssuedLicense[]>('licenses.json', [])) {
    if (lic.id) map.set(lic.id, lic);
  }
  return map;
}

export function saveLicenses(licenses: Map<string, IssuedLicense>) {
  writeUnifiedJsonDoc('licenses.json', Array.from(licenses.values()), true);
}

export function loadStoreSettings(defaultSettings: StoreSettings): StoreSettings {
  return readUnifiedJsonDoc<StoreSettings>('store.json', defaultSettings);
}

export function saveStoreSettings(settings: StoreSettings) {
  writeUnifiedJsonDoc('store.json', settings, true);
}

export function loadAuditLogs(defaultLogs: AuditLog[]): AuditLog[] {
  return readUnifiedJsonDoc<AuditLog[]>('audit.json', defaultLogs);
}

export function saveAuditLogs(logs: AuditLog[]) {
  writeUnifiedJsonDoc('audit.json', logs.slice(0, 500));
}

export function appendAuditLogRecord(entry: AuditLog, logs: AuditLog[]) {
  if (sqliteStore.isActive()) {
    sqliteStore.insertAuditLog(entry);
    return;
  }
  saveAuditLogs(logs);
}

export function loadFriendRequests(): Map<string, FriendRequest> {
  const map = new Map<string, FriendRequest>();
  for (const req of readUnifiedJsonDoc<FriendRequest[]>('friend_requests.json', [])) {
    if (req.id) map.set(req.id, req);
  }
  return map;
}

export function saveFriendRequests(requests: Map<string, FriendRequest>) {
  writeUnifiedJsonDoc('friend_requests.json', Array.from(requests.values()));
}

export function loadConnectionLogs(): UserConnectionRecord[] {
  return readUnifiedJsonDoc<UserConnectionRecord[]>('connection_logs.json', []);
}

export function saveConnectionLogs(logs: UserConnectionRecord[]) {
  writeUnifiedJsonDoc('connection_logs.json', logs.slice(0, 300));
}

export function loadServerLevels(): Record<string, Record<string, MemberLevelData>> {
  return readUnifiedJsonDoc<Record<string, Record<string, MemberLevelData>>>('server_levels.json', {});
}

export function saveServerLevels(levels: Record<string, Record<string, MemberLevelData>>) {
  writeUnifiedJsonDoc('server_levels.json', levels);
}

export interface PinnedBanner {
  message: string;
  sender: string;
  updatedAt: string;
}

export interface RegistrationInvite {
  code: string;
  createdBy: string;
  createdAt: string;
  maxUses: number;
  uses: number;
  expiresAt?: number | null;
}

export interface SystemConfig {
  registrationEnabled: boolean;
  inviteOnlyRegistration?: boolean;
  registrationInvites?: RegistrationInvite[];
  defaultWalletBalance?: number;
  maxAccountsPerIpPerDay?: number;
  requireUniqueEmail?: boolean;
  requireEmailVerification?: boolean;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  mailRelayUrl?: string;
  mailRelaySecret?: string;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  maxMessageLength: number;
  defaultSlowmodeSeconds: number;
  maxUploadSizeMb: number;
  requireStrongPasswords: boolean;
  requireAdmin2FA?: boolean;
  maxLoginAttempts?: number;
  loginLockoutMinutes?: number;
  globalBlockLinks?: boolean;
  globalBannedWords?: string[];
  pinnedBanner?: PinnedBanner | null;
  autoBackupEnabled?: boolean;
  autoBackupIntervalHours?: number;
  maxBackupsToKeep?: number;
  backupS3Enabled?: boolean;
  backupS3Endpoint?: string;
  backupS3Bucket?: string;
  backupS3Region?: string;
  backupS3AccessKey?: string;
  backupS3SecretKey?: string;
  backupS3Prefix?: string;
  backupS3AutoPush?: boolean;
  mediaS3Enabled?: boolean;
  mediaS3UseBackupCredentials?: boolean;
  mediaS3Endpoint?: string;
  mediaS3Bucket?: string;
  mediaS3Region?: string;
  mediaS3AccessKey?: string;
  mediaS3SecretKey?: string;
  mediaS3Prefix?: string;
  mediaS3PublicBaseUrl?: string;
  mediaS3MinSizeKb?: number;
  steamAuthEnabled?: boolean;
  steamWebApiKey?: string;
  githubClientId?: string;
  githubClientSecret?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  oauthPublicBaseUrl?: string;
  webhookUrl?: string;
  giphyApiKey?: string;
  aiSummaryProvider?: 'builtin' | 'gemini' | 'openai';
  aiSummaryApiKey?: string;
  aiSummaryModel?: string;
  sfuEnabled?: boolean;
  sfuThreshold?: number;
  livekitUrl?: string;
  livekitApiKey?: string;
  livekitApiSecret?: string;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
  turnSecret?: string;
  turnCredentialTtlSeconds?: number;
  fcmEnabled?: boolean;
  fcmProjectId?: string;
  fcmClientEmail?: string;
  fcmPrivateKey?: string;
  requireAdminStepUp?: boolean;
  alertWebhookUrl?: string;
  alertTelegramBotToken?: string;
  alertTelegramChatId?: string;
  siemWebhookUrl?: string;
  webhookEvents?: { security?: boolean; bans?: boolean; dedicated?: boolean; backups?: boolean };
}

export function loadSystemConfig(defaultConfig: SystemConfig): SystemConfig {
  return { ...defaultConfig, ...readUnifiedJsonDoc<Partial<SystemConfig>>('system_config.json', {}) };
}

export function saveSystemConfig(config: SystemConfig) {
  writeUnifiedJsonDoc('system_config.json', config, true);
}

export interface BannedIpRecord {
  ip: string;
  reason: string;
  bannedBy: string;
  bannedAt: string;
  expiresAt?: number | null;
}

export function loadBannedIps(): BannedIpRecord[] {
  return readUnifiedJsonDoc<BannedIpRecord[]>('banned_ips.json', []);
}

export function saveBannedIps(ips: BannedIpRecord[]) {
  writeUnifiedJsonDoc('banned_ips.json', ips, true);
}

export interface PushSubscriptionRecord {
  username: string;
  endpoint: string;
  subscription: Record<string, unknown>;
  updatedAt: string;
}

export const loadPushSubscriptions = (): PushSubscriptionRecord[] =>
  readUnifiedJsonDoc<PushSubscriptionRecord[]>('push_subscriptions.json', []);
export const savePushSubscriptions = (records: PushSubscriptionRecord[]) =>
  writeUnifiedJsonDoc('push_subscriptions.json', records);

export const loadGroupDms = (): GroupDmRoom[] => readUnifiedJsonDoc<GroupDmRoom[]>('group-dms.json', []);
export const saveGroupDms = (rooms: GroupDmRoom[]): void => writeUnifiedJsonDoc('group-dms.json', rooms);

export const loadWebhooks = (): ServerWebhook[] => readUnifiedJsonDoc<ServerWebhook[]>('webhooks.json', []);
export const saveWebhooks = (webhooks: ServerWebhook[]): void => writeUnifiedJsonDoc('webhooks.json', webhooks);

export const loadServerAuditLogs = (): Record<string, ServerAuditEntry[]> =>
  readUnifiedJsonDoc<Record<string, ServerAuditEntry[]>>('server-audit.json', {});
export const saveServerAuditLogs = (data: Record<string, ServerAuditEntry[]>): void =>
  writeUnifiedJsonDoc('server-audit.json', data);

export const loadServerModerationCases = (): Record<string, ServerModerationCase[]> =>
  readUnifiedJsonDoc<Record<string, ServerModerationCase[]>>('server-cases.json', {});
export const saveServerModerationCases = (data: Record<string, ServerModerationCase[]>): void =>
  writeUnifiedJsonDoc('server-cases.json', data);

export const loadScheduledMessages = (): ScheduledMessage[] =>
  readUnifiedJsonDoc<ScheduledMessage[]>('scheduled-messages.json', []);
export const saveScheduledMessages = (items: ScheduledMessage[]): void =>
  writeUnifiedJsonDoc('scheduled-messages.json', items);

export const loadServerBots = (): ServerBot[] => readUnifiedJsonDoc<ServerBot[]>('server-bots.json', []);
export const saveServerBots = (bots: ServerBot[]): void => writeUnifiedJsonDoc('server-bots.json', bots);

export const loadServerAutomations = (): ServerAutomationRule[] =>
  readUnifiedJsonDoc<ServerAutomationRule[]>('server-automations.json', []);
export const saveServerAutomations = (rules: ServerAutomationRule[]): void =>
  writeUnifiedJsonDoc('server-automations.json', rules);

export const loadContentReports = (): ContentReport[] => readUnifiedJsonDoc<ContentReport[]>('reports.json', []);
export function saveContentReports(reports: ContentReport[]): void {
  const bounded = Array.isArray(reports) ? reports.slice(0, 1000) : [];
  writeUnifiedJsonDoc('reports.json', bounded);
  if (sqliteStore.isActive()) sqliteStore.syncContentReports(bounded);
}

export interface S3UploadRecord {
  objectKey: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export const loadS3UploadsIndex = (): Record<string, S3UploadRecord> =>
  readUnifiedJsonDoc<Record<string, S3UploadRecord>>('s3_uploads_index.json', {});
export const saveS3UploadsIndex = (index: Record<string, S3UploadRecord>): void =>
  writeUnifiedJsonDoc('s3_uploads_index.json', index);

export const loadChannelBridges = (): ChannelBridge[] => readUnifiedJsonDoc<ChannelBridge[]>('channel_bridges.json', []);
export const saveChannelBridges = (bridges: ChannelBridge[]): void =>
  writeUnifiedJsonDoc('channel_bridges.json', bridges);

export const loadTicketsAndForms = (): TicketsAndFormsStore =>
  readUnifiedJsonDoc<TicketsAndFormsStore>('tickets_and_forms.json', { tickets: [], forms: [], submissions: [] });
export const saveTicketsAndForms = (store: TicketsAndFormsStore): void =>
  writeUnifiedJsonDoc('tickets_and_forms.json', store);
