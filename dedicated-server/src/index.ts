import dns from 'dns';
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {}

import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { fileURLToPath } from 'url';
import { hashPasswordAsync } from './authCrypto.js';
import { OFFICIAL_CLIENT_SIGNATURE } from './licenseValidator.js';
import {
  DedicatedAntiRaidTracker,
  normalizeDedicatedAntiRaidConfig,
  sweepDedicatedExpiredMessages,
} from './parityHelpers.js';
import {
  flushDedicatedStateSync,
  loadDedicatedState,
  scheduleDedicatedStateSave,
  type DedicatedStoredChannel,
} from './storage.js';
import type {
  DedicatedDrawGuessRoom,
  DedicatedMiniGameState,
  DedicatedRuntimeConfig,
  DedicatedServerContext,
  DedicatedStreamThumbnail,
  DedicatedTournamentState,
  DedicatedTriviaRoom,
  DedicatedUser,
  DedicatedWatchRoom,
  DedicatedWordChainState,
} from './types.js';
import {
  buildDedicatedFriendsData,
  buildDedicatedServerPayloadFromState,
  createDedicatedTokenHelpers,
  getActiveDedicatedMessagesSnapshot,
  getDedicatedBadges,
  resolveAndVerifyLicenseAtStartup,
} from './app/stateAndAuth.js';
import {
  createDedicatedCorsMiddleware,
  registerDedicatedHttpMiddleware,
  registerDedicatedHttpRoutes,
} from './app/httpRoutes.js';
import { registerDedicatedAuthAndChatHandlers } from './app/socketAuthAndChatHandlers.js';
import { registerDedicatedChannelsAndCollabHandlers } from './app/socketChannelsAndCollabHandlers.js';
import { registerDedicatedVoiceAndGamesHandlers } from './app/socketVoiceAndGamesHandlers.js';
import {
  createMasterHeartbeatController,
  registerDedicatedAdminAndMasterHandlers,
} from './app/socketAdminAndMaster.js';
import { logger } from './utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.resolve(__dirname, '../server.config.json');
if (!fs.existsSync(configPath)) {
  logger.error('DEDICATED_CONFIG_MISSING', { configPath });
  console.error('\n❌ [HATA]: server.config.json dosyası bulunamadı!');
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as DedicatedRuntimeConfig;

console.log('\n============================================================');
console.log('🛡️  DEDICATED SES SUNUCUSU LİSANS DENETİMİ YAPILIYOR...');
console.log('============================================================');

const rawMaster = config.masterServerUrl || 'http://127.0.0.1:4000';
const MASTER_SERVER_URL = rawMaster.replace('localhost', '127.0.0.1');
const license = await resolveAndVerifyLicenseAtStartup(config, MASTER_SERVER_URL);

console.log(`✓ LİSANS GEÇERLİ: ${license.licensee}`);
console.log(`✓ MAKSİMUM KAPASİTE: ${license.maxSlots} Kişi (Slots)`);
console.log(`✓ LİSANS PAKETİ: ${license.tier}`);
console.log(
  `✓ GEÇERLİLİK TARİHİ: ${license.expiresAt === 'lifetime' ? 'Ömür Boyu (Lifetime)' : new Date(license.expiresAt).toLocaleDateString('tr-TR')}`
);
console.log('============================================================\n');

const app = express();
const expressCorsDelegate = createDedicatedCorsMiddleware(config, MASTER_SERVER_URL);
registerDedicatedHttpMiddleware(app, expressCorsDelegate);

const server = http.createServer(app);
const io = new SocketIOServer(server, { cors: expressCorsDelegate });
const PORT = config.port || 4001;
const START_TIME = Date.now();
const DEDICATED_SERVER_ID =
  config.serverId || `ded-${PORT}-${Buffer.from(config.licenseKey).subarray(0, 8).toString('hex')}`;

const defaultDedicatedChannels: DedicatedStoredChannel[] = (
  config.defaultChannels || [
    { name: 'genel-sohbet', type: 'text' },
    { name: 'Lobi Ses', type: 'voice' },
  ]
).map((c, idx) => {
  const chType: DedicatedStoredChannel['type'] =
    c.type === 'voice' || c.type === 'announcement' || c.type === 'forum' || c.type === 'stage' ? c.type : 'text';
  return {
    id: `ch-${chType}-${idx + 1}`,
    name: String(c.name || `kanal-${idx + 1}`),
    type: chType,
    serverId: 'dedicated-server-root',
    position: idx,
  };
});

const initialDedicatedState = await loadDedicatedState({
  defaultChannels: defaultDedicatedChannels,
  hashPassword: hashPasswordAsync,
  getBadges: getDedicatedBadges,
});

const registeredAccounts = initialDedicatedState.accounts;
const pendingDedicatedFriendRequests = initialDedicatedState.friendRequests;
const serverChannels = initialDedicatedState.channels;
const serverCategories = initialDedicatedState.categories;
const dedicatedWebhooks = initialDedicatedState.webhooks;
const dedicatedScheduledMessages = initialDedicatedState.scheduledMessages;
const serverNicknames = initialDedicatedState.nicknames;
const messages = initialDedicatedState.messages;
let antiRaidConfig = normalizeDedicatedAntiRaidConfig(initialDedicatedState.antiRaidConfig);
let raidLockdownUntil: number | null = initialDedicatedState.raidLockdownUntil ?? null;
const antiRaidTracker = new DedicatedAntiRaidTracker();

const DEDICATED_SESSION_SECRET = crypto
  .createHash('sha256')
  .update(String(config.licenseKey || process.env.DEDICATED_SESSION_SECRET || 'dedicated-fallback-secret'))
  .digest('hex');

const UPLOADS_DIR = path.resolve(__dirname, '../data/uploads');
try {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
} catch {}

const connectedUsers = new Map<string, DedicatedUser>();
const tokenHelpers = createDedicatedTokenHelpers(DEDICATED_SESSION_SECRET, registeredAccounts);

let licenseRevokedFlag = false;
let shuttingDownFlag = false;

function shutdownDueToLicenseRevocation(reason: string): void {
  if (shuttingDownFlag) return;
  shuttingDownFlag = true;
  licenseRevokedFlag = true;

  console.log('\n============================================================');
  console.log('🚨 [DEDICATED SES SUNUCUSU LİSANSI İPTAL EDİLDİ]');
  console.log(`Sebep: ${reason}`);
  console.log('Sistem yöneticisi bu sunucunun lisansını uzaktan feshetti.');
  console.log('Tüm kullanıcı bağlantıları derhal kesiliyor ve sunucu kapatılıyor...');
  console.log('============================================================\n');

  try {
    io.emit('dedicated_server_terminated', {
      title: 'Sunucu Lisansı İptal Edildi',
      reason: reason || 'Sistem yöneticisi bu özel sunucunun lisansını feshetti.',
      action: 'disconnect',
    });
  } catch {}

  setTimeout(() => {
    try {
      io.disconnectSockets(true);
      server.close();
    } catch {}
    console.log('⛔ Dedicated ses sunucusu tamamen durduruldu.');
    process.exit(1);
  }, 400);
}

const ctx: DedicatedServerContext = {
  io,
  config,
  license,
  port: PORT,
  startTime: START_TIME,
  dedicatedServerId: DEDICATED_SERVER_ID,
  masterServerUrl: MASTER_SERVER_URL,
  uploadsDir: UPLOADS_DIR,
  dedicatedSessionSecret: DEDICATED_SESSION_SECRET,
  registeredAccounts,
  pendingDedicatedFriendRequests,
  serverChannels,
  serverCategories,
  dedicatedWebhooks,
  dedicatedScheduledMessages,
  serverNicknames,
  messages,
  connectedUsers,
  antiRaidTracker,
  getAntiRaidConfig: () => antiRaidConfig,
  setAntiRaidConfig: (cfg) => {
    antiRaidConfig = cfg;
  },
  getRaidLockdownUntil: () => raidLockdownUntil,
  setRaidLockdownUntil: (until) => {
    raidLockdownUntil = until;
  },
  isLicenseRevoked: () => licenseRevokedFlag,
  isShuttingDown: () => shuttingDownFlag,
  shutdownDueToLicenseRevocation,
  persistDedicatedState: () => {
    scheduleDedicatedStateSave(registeredAccounts, serverChannels, messages, pendingDedicatedFriendRequests, 250, undefined, {
      categories: serverCategories,
      webhooks: dedicatedWebhooks,
      scheduledMessages: dedicatedScheduledMessages,
      nicknames: serverNicknames,
      antiRaidConfig,
      raidLockdownUntil,
    });
  },
  buildDedicatedServerPayload: () =>
    buildDedicatedServerPayloadFromState({
      serverName: config.serverName,
      registeredAccounts,
      serverNicknames,
      serverCategories,
      serverChannels,
      antiRaidConfig: () => antiRaidConfig,
      raidLockdownUntil: () => raidLockdownUntil,
    }),
  getActiveDedicatedMessagesSnapshot: () => getActiveDedicatedMessagesSnapshot(messages),
  getDedicatedFriendsData: (username) =>
    buildDedicatedFriendsData(username, registeredAccounts, connectedUsers, pendingDedicatedFriendRequests),
  generateDedicatedToken: tokenHelpers.generateDedicatedToken,
  verifyDedicatedToken: tokenHelpers.verifyDedicatedToken,
  extractDedicatedToken: tokenHelpers.extractDedicatedToken,
  dedicatedWatchRooms: new Map<string, DedicatedWatchRoom>(),
  dedicatedStreamThumbnails: new Map<string, DedicatedStreamThumbnail>(),
  dedicatedMiniGames: new Map<string, DedicatedMiniGameState>(),
  dedicatedDrawGuessRooms: new Map<string, DedicatedDrawGuessRoom>(),
  dedicatedTriviaRooms: new Map<string, DedicatedTriviaRoom>(),
  dedicatedWordChainRooms: new Map<string, DedicatedWordChainState>(),
  dedicatedTournaments: new Map<string, DedicatedTournamentState>(),
};

io.use(async (socket, next) => {
  if (licenseRevokedFlag || shuttingDownFlag) {
    return next(new Error('LİSANS_İPTAL: Sunucu lisansı iptal edildiği için bağlantı kurulamaz!'));
  }
  try {
    const res = await fetch(`${MASTER_SERVER_URL}/api/dedicated/verify-license?licenseKey=${encodeURIComponent(config.licenseKey)}`, {
      signal: AbortSignal.timeout(1500),
    });
    const data = (await res.json().catch(() => ({}))) as { revoked?: boolean; status?: string; error?: string };
    if (res.status === 403 || data.revoked || data.status === 'revoked') {
      shutdownDueToLicenseRevocation(data.error || 'Lisans anahtarı sistem yöneticisi tarafından feshedilmiştir.');
      return next(new Error('LİSANS_İPTAL: Sunucu lisansı iptal edilmiştir!'));
    }
  } catch {}

  const auth = socket.handshake.auth || {};
  const clientSignature = auth.clientSignature || socket.handshake.headers['x-client-signature'];
  if (clientSignature !== OFFICIAL_CLIENT_SIGNATURE) {
    console.warn(`[GÜVENLİK ENGELİ] Yabancı/korsan istemci bağlantısı reddedildi! IP: ${socket.handshake.address}`);
    return next(new Error('YETKISIZ_ISTEMCI: Bu sunucuya yalnızca resmi Discord/TeamSpeak uygulaması bağlanabilir!'));
  }
  if (connectedUsers.size >= license.maxSlots) {
    console.warn(`[KAPASİTE DOLDU] Bağlantı reddedildi. Max slot: ${license.maxSlots}`);
    return next(new Error(`SUNUCU_DOLU: Sunucu maksimum lisans kapasitesine (${license.maxSlots} kişi) ulaştı!`));
  }
  next();
});

registerDedicatedHttpRoutes(app, ctx);

io.on('connection', (socket: Socket) => {
  const auth = socket.handshake.auth || {};
  const reqUsername = typeof auth.username === 'string' ? auth.username.trim() : undefined;
  const matchedAccount = reqUsername ? registeredAccounts.get(reqUsername.toLowerCase()) : undefined;

  const initialRole = matchedAccount ? matchedAccount.role : reqUsername?.toLowerCase() === 'admin' ? 'admin' : 'user';
  const initialEmail = matchedAccount ? matchedAccount.email : reqUsername ? `${reqUsername}@dedicated.local` : undefined;
  const initialAvatar = matchedAccount ? matchedAccount.avatar : typeof auth.avatar === 'string' ? auth.avatar : '🎮';
  const initialUsername = matchedAccount ? matchedAccount.username : reqUsername || `Kullanıcı_${socket.id.substring(0, 4)}`;

  const user: DedicatedUser = {
    id: socket.id,
    username: initialUsername,
    email: initialEmail,
    avatar: initialAvatar,
    status: 'online',
    isMuted: false,
    isDeafened: false,
    isSpeaking: false,
    role: initialRole,
    statusMessage: matchedAccount?.statusMessage || 'Çevrimiçi',
    bannerColor: matchedAccount?.bannerColor || 'from-indigo-600 to-purple-600',
    bio: matchedAccount?.bio || 'Dedicated ses sunucusu üyesi.',
    badges: matchedAccount?.badges || getDedicatedBadges(initialRole, initialUsername),
    friends: matchedAccount?.friends || [],
  };

  connectedUsers.set(socket.id, user);
  console.log(`[Yeni Bağlantı] ${user.username} (${user.role}) sunucuya girdi (${connectedUsers.size}/${license.maxSlots})`);

  socket.emit('init_data', {
    currentUser: user,
    servers: [ctx.buildDedicatedServerPayload()],
    onlineUsers: Array.from(connectedUsers.values()),
    messages: ctx.getActiveDedicatedMessagesSnapshot(),
  });
  socket.emit('friends_data', ctx.getDedicatedFriendsData(user.username));
  socket.broadcast.emit('user_connected', user);

  registerDedicatedAuthAndChatHandlers(socket, user, ctx);
  registerDedicatedChannelsAndCollabHandlers(socket, user, ctx);
  registerDedicatedVoiceAndGamesHandlers(socket, user, ctx);
  registerDedicatedAdminAndMasterHandlers(socket, user, ctx);
});

const masterCtrl = createMasterHeartbeatController(ctx);

process.on('SIGINT', async () => {
  logger.info('DEDICATED_SERVER_SHUTDOWN', { signal: 'SIGINT' });
  console.log('\n🛑 Sunucu kapatılıyor...');
  flushDedicatedStateSync();
  await masterCtrl.notifyMasterShutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('DEDICATED_SERVER_SHUTDOWN', { signal: 'SIGTERM' });
  flushDedicatedStateSync();
  await masterCtrl.notifyMasterShutdown();
  process.exit(0);
});

server.listen(PORT, '0.0.0.0', () => {
  logger.info('DEDICATED_SERVER_STARTED', {
    serverName: config.serverName,
    port: PORT,
    maxSlots: license.maxSlots,
    tier: license.tier,
  });
  console.log(`🚀 [LİSANSLI SUNUCU AKTİF]: ${config.serverName}`);
  console.log(`🌐 Port: ${PORT} | Kapasite: ${license.maxSlots} Slot | WebRTC HD Ses Hazır!\n`);

  void masterCtrl.sendMasterHeartbeat();
  setInterval(() => void masterCtrl.sendMasterHeartbeat(), 2500);

  const schedTimer = setInterval(() => {
    const nowMs = Date.now();
    let dirty = false;
    for (const item of dedicatedScheduledMessages) {
      if (item.status !== 'pending') continue;
      const dueMs = new Date(item.scheduledFor).getTime();
      if (!Number.isFinite(dueMs) || dueMs > nowMs) continue;
      const msg = {
        id: `msg-dsched-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        serverId: 'dedicated-server-root',
        channelId: item.channelId,
        author: { id: `scheduled-${item.id}`, username: item.authorUsername, avatar: item.authorAvatar || '⏰' },
        content: item.content,
        timestamp: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
      };
      if (!messages[item.channelId]) messages[item.channelId] = [];
      messages[item.channelId].push(msg);
      io.emit('new_message', msg);
      item.lastSentAt = new Date(nowMs).toISOString();
      if (item.repeatIntervalMinutes && item.repeatIntervalMinutes >= 5) {
        const step = item.repeatIntervalMinutes * 60_000;
        let nextMs = dueMs + step;
        while (nextMs <= nowMs) nextMs += step;
        item.scheduledFor = new Date(nextMs).toISOString();
      } else {
        item.status = 'sent';
      }
      dirty = true;
    }
    const swept = sweepDedicatedExpiredMessages(
      messages,
      (channelId, messageId) => {
        io.emit('message_deleted', { channelId, messageId });
      },
      nowMs
    );
    if (swept > 0) dirty = true;
    if (dirty) ctx.persistDedicatedState();
  }, 15_000);
  schedTimer.unref?.();
});
