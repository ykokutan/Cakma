import dns from 'dns';
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {}

import express from 'express';
import http from 'http';
import crypto from 'crypto';
import { Server as SocketIOServer, Socket } from 'socket.io';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { verifyLicenseKey, OFFICIAL_CLIENT_SIGNATURE, type LicenseData } from './licenseValidator.js';
import {
  getDedicatedStorageEngineName,
  loadDedicatedState,
  scheduleDedicatedStateSave,
  flushDedicatedStateSync,
  type DedicatedChannelCategory,
  type DedicatedScheduledMessage,
  type DedicatedStoredAccount,
  type DedicatedStoredChannel,
  type DedicatedWebhook,
} from './storage.js';
import { registerDedicatedParityRoutes } from './parityFeatures.js';
import { hashPasswordAsync, verifyPasswordAsync } from './authCrypto.js';
import {
  DedicatedAntiRaidTracker,
  appendDedicatedEditHistory,
  clampDedicatedTtlSeconds,
  createDedicatedLfgData,
  normalizeDedicatedAntiRaidConfig,
  searchDedicatedMessages,
  sweepDedicatedExpiredMessages,
  toggleDedicatedLfgParticipant,
} from './parityHelpers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. CONFIGURATION LOADING
const configPath = path.resolve(__dirname, '../server.config.json');
if (!fs.existsSync(configPath)) {
  console.error('\n❌ [HATA]: server.config.json dosyası bulunamadı!');
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

// 2. CRYPTOGRAPHIC LICENSE VERIFICATION
console.log('\n============================================================');
console.log('🛡️  DEDICATED SES SUNUCUSU LİSANS DENETİMİ YAPILIYOR...');
console.log('============================================================');

const rawMaster = config.masterServerUrl || 'http://127.0.0.1:4000';
const MASTER_SERVER_URL = rawMaster.replace('localhost', '127.0.0.1');

let licenseResult = verifyLicenseKey(config.licenseKey, config.licensePublicKey);

async function resolveAndVerifyLicenseAtStartup(): Promise<LicenseData> {
  const urls = Array.from(new Set([MASTER_SERVER_URL, 'http://127.0.0.1:4000', 'http://localhost:4000']));

  // 1) If LIC2- Ed25519 without local public key, try fetching Master's Ed25519 public key
  if (!licenseResult.valid && licenseResult.needsOnlineVerification && config.licenseKey.startsWith('LIC2-')) {
    for (const u of urls) {
      try {
        const pkRes = await fetch(`${u}/api/dedicated/public-key`, { signal: AbortSignal.timeout(2000) });
        const pkJson: any = await pkRes.json().catch(() => ({}));
        if (pkRes.ok && pkJson?.publicKeyPem) {
          licenseResult = verifyLicenseKey(config.licenseKey, pkJson.publicKeyPem);
          if (licenseResult.valid && licenseResult.data) {
            break;
          }
        }
      } catch {}
    }
  }

  console.log('📡 Merkezi Lisans Sunucusu ile iletişim kuruluyor...');
  for (const u of urls) {
    try {
      const res = await fetch(`${u}/api/dedicated/verify-license?licenseKey=${encodeURIComponent(config.licenseKey)}`, {
        signal: AbortSignal.timeout(2000),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.status === 403 || data.revoked || data.status === 'revoked') {
        console.error('\n❌ ============================================================');
        console.error('🚨 [LİSANS İPTAL EDİLMİŞ]: SUNUCU BAŞLATILAMAZ!');
        console.error(`🚨 Sebep: ${data.error || 'Bu lisans anahtarı sistem yöneticisi tarafından feshedilmiştir.'}`);
        console.error('❌ ============================================================\n');
        process.exit(1);
      }
      if (res.ok && data.valid && data.data) {
        if (!licenseResult.valid) {
          licenseResult = { valid: true, data: data.data };
        }
        console.log('✓ MERKEZİ SUNUCU ONAYI: Lisans aktif ve onaylandı.');
        return licenseResult.data || data.data;
      }
    } catch {}
  }

  if (!licenseResult.valid || !licenseResult.data) {
    console.error('\n❌ ============================================================');
    console.error('❌ [LİSANS HATASI]: SUNUCU BAŞLATILAMADI!');
    console.error(`❌ Sebep: ${licenseResult.error || 'Geçersiz lisans anahtarı veya ana sunucuya ulaşılamadı.'}`);
    console.error('❌ Lütfen sunucu sahibinden geçerli bir lisans temin edin.');
    console.error('============================================================\n');
    process.exit(1);
  }

  return licenseResult.data;
}

const license = await resolveAndVerifyLicenseAtStartup();
console.log(`✓ LİSANS GEÇERLİ: ${license.licensee}`);
console.log(`✓ MAKSİMUM KAPASİTE: ${license.maxSlots} Kişi (Slots)`);
console.log(`✓ LİSANS PAKETİ: ${license.tier}`);
console.log(`✓ GEÇERLİLİK TARİHİ: ${license.expiresAt === 'lifetime' ? 'Ömür Boyu (Lifetime)' : new Date(license.expiresAt).toLocaleDateString('tr-TR')}`);
console.log('============================================================\n');

// 3. SERVER SETUP & SECURITY HARDENING
const app = express();
app.use((_req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: http: https:; media-src 'self' data: blob: http: https:; connect-src 'self' data: blob: ws: wss: http: https: https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net https://unpkg.com; frame-ancestors 'none';"
  );
  next();
});

const defaultAllowedOrigins = [
  'https://ses.yahyakemalokutan.com',
  'http://ses.yahyakemalokutan.com',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'tauri://localhost',
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'http://localhost:17420',
  'http://127.0.0.1:17420',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4000',
  'http://127.0.0.1:4000',
];
try {
  const mOrigin = new URL(MASTER_SERVER_URL).origin;
  if (!defaultAllowedOrigins.includes(mOrigin)) defaultAllowedOrigins.push(mOrigin);
} catch {}

const envOrigins = [process.env.CORS_ALLOWED_ORIGINS, process.env.ALLOWED_ORIGINS]
  .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
  .join(',')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const configOrigins = Array.isArray(config.allowedOrigins)
  ? config.allowedOrigins.map((s: any) => String(s).trim()).filter(Boolean)
  : [];
const allowedOriginsSet = new Set([...defaultAllowedOrigins, ...envOrigins, ...configOrigins]);
const allowAllOrigins = Boolean(config.allowAllOrigins === true || process.env.ALLOW_ALL_ORIGINS === 'true');
const corsWarnedAt = new Map<string, number>();

function warnBlockedCors(origin: string, host?: string) {
  const now = Date.now();
  const prev = corsWarnedAt.get(origin) || 0;
  if (now - prev < 60_000) return;
  if (corsWarnedAt.size >= 500) {
    const first = corsWarnedAt.keys().next().value;
    if (first) corsWarnedAt.delete(first);
  }
  corsWarnedAt.set(origin, now);
  console.warn(`⚠️ [CORS] Engellenen origin: ${origin}${host ? ` (host=${host})` : ''}`);
}

function isDedicatedOriginAllowed(origin: string | undefined, requestHost?: string): boolean {
  if (!origin || allowAllOrigins || allowedOriginsSet.has(origin)) return true;
  if (requestHost) {
    try {
      if (new URL(origin).host.toLowerCase() === requestHost.trim().toLowerCase()) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

const expressCorsDelegate: cors.CorsOptionsDelegate = (req, callback) => {
  const rawOrigin = req.headers.origin;
  const origin = typeof rawOrigin === 'string' ? rawOrigin : undefined;
  const rawHost = req.headers.host;
  const host = typeof rawHost === 'string' ? rawHost : undefined;
  if (isDedicatedOriginAllowed(origin, host)) {
    callback(null, { origin: true, credentials: true });
    return;
  }
  if (origin) warnBlockedCors(origin, host);
  callback(null, { origin: false, credentials: true });
};

const corsOriginValidator = (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
  if (isDedicatedOriginAllowed(origin)) {
    callback(null, true);
  } else {
    if (origin) warnBlockedCors(origin);
    callback(null, false);
  }
};

app.use(cors(expressCorsDelegate));
app.use(express.json({ limit: '1mb' }));

const apiRateLimits = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  const ip = req.socket?.remoteAddress || req.ip || 'unknown';
  const now = Date.now();
  const entry = apiRateLimits.get(ip);
  if (!entry || now >= entry.resetAt) {
    apiRateLimits.set(ip, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  entry.count += 1;
  if (entry.count > 120) {
    return res.status(429).json({ success: false, error: 'Çok fazla istek gönderildi.' });
  }
  next();
});
const rateLimitCleaner = setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of apiRateLimits.entries()) {
    if (now >= entry.resetAt) apiRateLimits.delete(ip);
  }
}, 5 * 60_000);
rateLimitCleaner.unref?.();

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: expressCorsDelegate,
});

const PORT = config.port || 4001;

// Internal state
interface DedicatedUserBadge {
  id: string;
  name: string;
  icon: string;
  description: string;
  color: string;
}

interface DedicatedUser {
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

interface Account {
  username: string;
  email: string;
  password: string;
  avatar: string;
  role: 'admin' | 'user';
  statusMessage?: string;
  bannerColor?: string;
  bio?: string;
  badges?: DedicatedUserBadge[];
  friends?: string[];
}

function getDedicatedBadges(role: string, username: string): DedicatedUserBadge[] {
  const badges: DedicatedUserBadge[] = [];
  if (role === 'admin') {
    badges.push({
      id: 'badge-admin',
      name: 'Sistem Yöneticisi',
      icon: '🛡️',
      description: 'Dedicated sunucu yöneticisi',
      color: 'from-amber-500 to-yellow-400'
    });
    badges.push({
      id: 'badge-owner',
      name: 'Dedicated Sunucu Sahibi',
      icon: '👑',
      description: 'Lisanslı bağımsız Dedicated ses sunucusu sahibi',
      color: 'from-orange-500 to-amber-400'
    });
  }
  if (role === 'admin' || username.toLowerCase() === 'ahmet') {
    badges.push({
      id: 'badge-vip',
      name: 'VIP Destekçi',
      icon: '💎',
      description: 'Özel yetkili topluluk destekçisi',
      color: 'from-purple-500 to-pink-500'
    });
  }
  badges.push({
    id: 'badge-beta',
    name: 'Beta Tester',
    icon: '🚀',
    description: 'Erken erişim test kullanıcısı',
    color: 'from-blue-500 to-cyan-400'
  });
  badges.push({
    id: 'badge-lowlatency',
    name: 'TS Ultra HD Ses',
    icon: '⚡',
    description: 'Ultra düşük gecikmeli TeamSpeak tarzı Opus HD ses motoru',
    color: 'from-emerald-500 to-teal-400'
  });
  return badges;
}

const defaultDedicatedChannels: DedicatedStoredChannel[] = (config.defaultChannels || [
  { name: 'genel-sohbet', type: 'text' },
  { name: 'Lobi Ses', type: 'voice' },
]).map((c: any, idx: number) => {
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
const serverCategories: DedicatedChannelCategory[] = initialDedicatedState.categories;
const dedicatedWebhooks: DedicatedWebhook[] = initialDedicatedState.webhooks;
const dedicatedScheduledMessages: DedicatedScheduledMessage[] = initialDedicatedState.scheduledMessages;
const serverNicknames: Record<string, string> = initialDedicatedState.nicknames;
const messages: Record<string, any[]> = initialDedicatedState.messages;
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

const DEDICATED_BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.msi', '.ps1', '.scr', '.vbs', '.js', '.sh', '.com', '.hta', '.jar',
]);

const DEDICATED_INLINE_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

function generateDedicatedToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({ u: username, iat: Date.now(), exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', DEDICATED_SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyDedicatedToken(token: string): string | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', DEDICATED_SESSION_SECRET).update(payload).digest('base64url');
  try {
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as { u?: string; exp?: number };
    if (!parsed.u || !parsed.exp || parsed.exp < Date.now()) return null;
    return registeredAccounts.has(parsed.u.toLowerCase()) ? parsed.u : null;
  } catch {
    return null;
  }
}

function extractDedicatedToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const tok = authHeader.slice(7).trim();
    if (tok && tok !== '__cookie__') return tok;
  }
  const cookieHeader = Array.isArray(req.headers.cookie) ? req.headers.cookie.join('; ') : req.headers.cookie;
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      if (part.slice(0, idx).trim() === 'cakma_session') {
        try {
          const val = decodeURIComponent(part.slice(idx + 1).trim());
          if (val && val !== '__cookie__') return val;
        } catch {}
      }
    }
  }
  return null;
}

function persistDedicatedState() {
  scheduleDedicatedStateSave(
    registeredAccounts,
    serverChannels,
    messages,
    pendingDedicatedFriendRequests,
    250,
    undefined,
    {
      categories: serverCategories,
      webhooks: dedicatedWebhooks,
      scheduledMessages: dedicatedScheduledMessages,
      nicknames: serverNicknames,
      antiRaidConfig,
      raidLockdownUntil,
    }
  );
}

function getActiveDedicatedMessagesSnapshot(): Record<string, any[]> {
  const nowMs = Date.now();
  const out: Record<string, any[]> = {};
  for (const [chId, list] of Object.entries(messages)) {
    if (!Array.isArray(list)) continue;
    out[chId] = list.filter((m) => {
      if (!m?.expiresAt) return true;
      const exp = Date.parse(m.expiresAt);
      return !Number.isFinite(exp) || exp > nowMs;
    });
  }
  return out;
}

const DEFAULT_DEDICATED_ROLES = [
  {
    id: 'role-admin',
    name: 'Yönetici',
    color: '#f59e0b',
    icon: '👑',
    position: 0,
    permissions: [
      'manage_server',
      'manage_roles',
      'manage_channels',
      'kick_members',
      'ban_members',
      'send_messages',
      'attach_files',
      'connect_voice',
      'speak_voice',
      'mute_members',
      'priority_speaker',
    ],
  },
  {
    id: 'role-member',
    name: '@everyone',
    color: '#94a3b8',
    position: 1,
    permissions: ['send_messages', 'attach_files', 'connect_voice', 'speak_voice'],
    isDefault: true,
  },
];

function buildDedicatedServerPayload() {
  const members = Array.from(registeredAccounts.values()).map((acc) => {
    const unameLower = acc.username.toLowerCase();
    const nick = serverNicknames[unameLower];
    return {
      userId: `usr-${unameLower}`,
      username: acc.username,
      avatar: acc.avatar || '🎮',
      ...(nick ? { nickname: nick } : {}),
      roleIds: acc.role === 'admin' ? ['role-admin'] : ['role-member'],
      joinedAt: 'Üye',
      isOwner: acc.role === 'admin',
    };
  });

  return {
    id: 'dedicated-server-root',
    name: config.serverName,
    icon: '🛡️',
    ownerId: 'usr-admin',
    categories: serverCategories,
    channels: serverChannels,
    roles: DEFAULT_DEDICATED_ROLES,
    members,
    antiRaidConfig,
    ...(raidLockdownUntil ? { raidLockdownUntil } : {}),
  };
}

function getDedicatedFriendsData(username: string) {
  const account = registeredAccounts.get(username.toLowerCase());
  const friendUsernames = account?.friends || [];

  const friends = friendUsernames.map(fName => {
    const fAcc = registeredAccounts.get(fName.toLowerCase());
    let onlineUser: any;
    for (const u of connectedUsers.values()) {
      if (u.username.toLowerCase() === fName.toLowerCase()) {
        onlineUser = u;
        break;
      }
    }

    return {
      id: onlineUser ? onlineUser.id : (fAcc?.username || fName),
      username: fAcc?.username || fName,
      avatar: fAcc?.avatar || '👤',
      status: onlineUser ? onlineUser.status : 'offline',
      statusMessage: onlineUser?.statusMessage || fAcc?.statusMessage,
      role: fAcc?.role || 'user',
      currentVoiceChannelId: onlineUser?.currentVoiceChannelId,
      addedAt: 'Arkadaş'
    };
  });

  const incomingRequests: any[] = [];
  const outgoingRequests: any[] = [];

  for (const req of pendingDedicatedFriendRequests.values()) {
    if (req.toUsername.toLowerCase() === username.toLowerCase()) {
      incomingRequests.push(req);
    }
    if (req.fromUsername.toLowerCase() === username.toLowerCase()) {
      outgoingRequests.push(req);
    }
  }

  return { friends, incomingRequests, outgoingRequests };
}

const connectedUsers = new Map<string, DedicatedUser>();

let isLicenseRevoked = false;
let isShuttingDown = false;

// 4. PROPRIETARY CLIENT & SECURITY HANDSHAKE (Sadece resmi uygulamadan girişe izin verilir)
io.use(async (socket, next) => {
  if (isLicenseRevoked || isShuttingDown) {
    return next(new Error('LİSANS_İPTAL: Sunucu lisansı iptal edildiği için bağlantı kurulamaz!'));
  }

  // Active check on every incoming connection attempt
  try {
    const res = await fetch(`${MASTER_SERVER_URL}/api/dedicated/verify-license?licenseKey=${encodeURIComponent(config.licenseKey)}`, {
      signal: AbortSignal.timeout(1500)
    });
    const data: any = await res.json().catch(() => ({}));
    if (res.status === 403 || data.revoked || data.status === 'revoked') {
      shutdownDueToLicenseRevocation(data.error || 'Lisans anahtarı sistem yöneticisi tarafından feshedilmiştir.');
      return next(new Error('LİSANS_İPTAL: Sunucu lisansı iptal edilmiştir!'));
    }
  } catch {}

  const auth = socket.handshake.auth || {};
  const clientSignature = auth.clientSignature || socket.handshake.headers['x-client-signature'];

  // Check proprietary client token
  if (clientSignature !== OFFICIAL_CLIENT_SIGNATURE) {
    console.warn(`[GÜVENLİK ENGELİ] Yabancı/korsan istemci bağlantısı reddedildi! IP: ${socket.handshake.address}`);
    return next(new Error('YETKISIZ_ISTEMCI: Bu sunucuya yalnızca resmi Discord/TeamSpeak uygulaması bağlanabilir!'));
  }

  // Check maximum slot capacity allowed by license
  if (connectedUsers.size >= license.maxSlots) {
    console.warn(`[KAPASİTE DOLDU] Bağlantı reddedildi. Max slot: ${license.maxSlots}`);
    return next(new Error(`SUNUCU_DOLU: Sunucu maksimum lisans kapasitesine (${license.maxSlots} kişi) ulaştı!`));
  }

  next();
});

// REST Healthcheck
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="tr">
    <head>
      <meta charset="UTF-8">
      <title>${config.serverName} - Dedicated Voice Server</title>
      <style>
        body { font-family: system-ui, sans-serif; background: #0c0d12; color: #fff; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
        .card { background: rgba(25, 27, 36, 0.85); backdrop-filter: blur(24px); border: 1px solid rgba(255,255,255,0.1); padding: 2.5rem; border-radius: 24px; text-align: center; max-width: 450px; box-shadow: 0 20px 50px rgba(0,0,0,0.6); }
        h1 { font-size: 20px; color: #3b82f6; margin-top: 0; }
        .badge { display: inline-block; background: #10b981; color: #fff; font-size: 11px; font-weight: 700; padding: 4px 12px; border-radius: 999px; margin-bottom: 12px; }
        .info { font-size: 13px; color: rgba(255,255,255,0.6); line-height: 1.6; }
        .protected { background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.3); color: #f59e0b; padding: 8px 14px; border-radius: 12px; font-size: 11px; font-weight: 600; margin-top: 16px; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="badge">● LİSANSLI SUNUCU AKTİF</div>
        <h1>${config.serverName}</h1>
        <p class="info">Lisans Sahibi: <b>${license.licensee}</b><br>Kapasite: <b>${connectedUsers.size} / ${license.maxSlots} Slot</b></p>
        <div class="protected">🔒 Korumalı Sunucu: Sadece resmi Discord / TeamSpeak uygulaması üzerinden doğrudan bağlanabilirsiniz.</div>
      </div>
    </body>
    </html>
  `);
});

app.get('/api/dedicated/telemetry', (_req, res) => {
  const mem = process.memoryUsage();
  const totalMessages = Object.values(messages).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );
  res.json({
    ok: true,
    serverName: config.serverName,
    version: '4.0.3',
    uptimeSeconds: Math.round(process.uptime()),
    memoryRssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
    memoryHeapMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
    onlineUsers: connectedUsers.size,
    maxSlots: license.maxSlots,
    totalChannels: serverChannels.length,
    totalMessages,
  });
});

app.get('/metrics', (req, res) => {
  const configuredToken = (process.env.METRICS_BEARER_TOKEN || process.env.METRICS_TOKEN)?.trim();
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const hasStaticToken =
    Boolean(configuredToken && bearer) &&
    crypto.timingSafeEqual(
      crypto.createHash('sha256').update(bearer).digest(),
      crypto.createHash('sha256').update(configuredToken!).digest()
    );
  const tokUser = extractDedicatedToken(req);
  const uname = tokUser ? verifyDedicatedToken(tokUser) : null;
  const isAdmin = Boolean(uname && registeredAccounts.get(uname.toLowerCase())?.role === 'admin');

  if (!hasStaticToken && !isAdmin) {
    return res.status(401).type('text/plain').send('Unauthorized\n');
  }

  const mem = process.memoryUsage();
  const voiceChannelIds = new Set<string>();
  let voiceParticipants = 0;
  for (const u of connectedUsers.values()) {
    if (u.currentVoiceChannelId) {
      voiceChannelIds.add(u.currentVoiceChannelId);
      voiceParticipants += 1;
    }
  }
  const lines = [
    '# HELP cakma_uptime_seconds Dedicated server uptime in seconds',
    '# TYPE cakma_uptime_seconds gauge',
    `cakma_uptime_seconds ${Math.round(process.uptime())}`,
    '# HELP cakma_online_users Connected dedicated users',
    '# TYPE cakma_online_users gauge',
    `cakma_online_users ${connectedUsers.size}`,
    '# HELP cakma_active_voice_rooms Active dedicated voice rooms',
    '# TYPE cakma_active_voice_rooms gauge',
    `cakma_active_voice_rooms ${voiceChannelIds.size}`,
    '# HELP cakma_voice_participants Active dedicated voice participants',
    '# TYPE cakma_voice_participants gauge',
    `cakma_voice_participants ${voiceParticipants}`,
    '# HELP cakma_memory_rss_mb Resident set size in MiB',
    '# TYPE cakma_memory_rss_mb gauge',
    `cakma_memory_rss_mb ${Math.round((mem.rss / (1024 * 1024)) * 10) / 10}`,
    '# HELP cakma_memory_heap_used_mb Heap used in MiB',
    '# TYPE cakma_memory_heap_used_mb gauge',
    `cakma_memory_heap_used_mb ${Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10}`,
  ];
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  return res.send(`${lines.join('\n')}\n`);
});

const DEDICATED_TRANSLATE_LANGS = new Set([
  'tr',
  'en',
  'de',
  'ru',
  'fr',
  'es',
  'ar',
  'ja',
  'ko',
  'zh',
  'it',
  'pt',
  'auto',
]);

app.post('/api/translate', express.json({ limit: '64kb' }), async (req, res) => {
  const token = extractDedicatedToken(req);
  const verifiedUser = token ? verifyDedicatedToken(token) : null;
  if (!verifiedUser) {
    return res.status(401).json({ ok: false, error: 'Çeviri için oturum doğrulaması gereklidir.' });
  }
  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const targetLang = String(req.body?.targetLang || 'tr').trim().toLowerCase();
  const sourceLang = String(req.body?.sourceLang || 'auto').trim().toLowerCase();
  if (!rawText || rawText.length > 2500) {
    return res.status(400).json({ ok: false, error: 'Çeviri metni 1 ile 2500 karakter arasında olmalıdır.' });
  }
  if (!DEDICATED_TRANSLATE_LANGS.has(targetLang) || targetLang === 'auto') {
    return res.status(400).json({ ok: false, error: 'Geçersiz hedef dil.' });
  }
  const normalizedSource = DEDICATED_TRANSLATE_LANGS.has(sourceLang) ? sourceLang : 'auto';
  try {
    const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      normalizedSource
    )}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(rawText)}`;
    const upstream = await fetch(gtxUrl, {
      headers: { 'User-Agent': 'CakmaDedicated/4.0.3' },
      signal: AbortSignal.timeout(5000),
    });
    if (!upstream.ok) {
      return res.status(502).json({ ok: false, error: 'Çeviri servisine ulaşılamadı.' });
    }
    const json: any = await upstream.json().catch(() => null);
    const segments = Array.isArray(json?.[0]) ? json[0] : [];
    const translatedText = segments
      .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    if (!translatedText) {
      return res.status(502).json({ ok: false, error: 'Boş çeviri yanıtı.' });
    }
    const detectedSourceLang = typeof json?.[2] === 'string' ? json[2] : undefined;
    return res.json({ ok: true, translatedText, detectedSourceLang, targetLang });
  } catch {
    return res.status(504).json({ ok: false, error: 'Çeviri zaman aşımına uğradı.' });
  }
});

app.get('/api/storage/usage', (_req, res) => {
  let totalBytes = 0;
  let fileCount = 0;
  try {
    if (fs.existsSync(UPLOADS_DIR)) {
      for (const name of fs.readdirSync(UPLOADS_DIR)) {
        const full = path.join(UPLOADS_DIR, name);
        try {
          const st = fs.statSync(full);
          if (st.isFile()) {
            totalBytes += st.size;
            fileCount += 1;
          }
        } catch {}
      }
    }
  } catch {}
  const quotaBytes = (Number(process.env.MAX_UPLOADS_DISK_MB) || 2048) * 1024 * 1024;
  const usagePercent = Math.min(100, Math.round((totalBytes / Math.max(1, quotaBytes)) * 1000) / 10);
  res.json({ ok: true, totalBytes, fileCount, quotaBytes, usagePercent });
});

const dedicatedWatchRooms = new Map<string, any>();
const dedicatedStreamThumbnails = new Map<
  string,
  { channelId: string; userId: string; username: string; dataUrl: string; updatedAt: number }
>();

function pruneAndListDedicatedThumbnails(channelId: string) {
  const now = Date.now();
  const out: Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }> = [];
  for (const [k, item] of dedicatedStreamThumbnails.entries()) {
    if (now - item.updatedAt > 45_000) {
      dedicatedStreamThumbnails.delete(k);
      continue;
    }
    if (item.channelId === channelId) {
      out.push({
        userId: item.userId,
        username: item.username,
        dataUrl: item.dataUrl,
        updatedAt: item.updatedAt,
      });
    }
  }
  return out;
}

function clearDedicatedUserThumbnails(userId: string) {
  for (const [k, item] of dedicatedStreamThumbnails.entries()) {
    if (item.userId === userId) {
      dedicatedStreamThumbnails.delete(k);
    }
  }
}
const dedicatedMiniGames = new Map<string, any>();
const dedicatedDrawGuessRooms = new Map<string, any>();

const DEDICATED_DRAW_WORDS = [
  'araba', 'kedi', 'kopek', 'gunes', 'ev', 'agac', 'balik', 'roket',
  'kulaklik', 'klavye', 'fare', 'mikrofon', 'gemi', 'ucak', 'dag', 'deniz',
  'yildiz', 'kalp', 'elma', 'kahve', 'pizza', 'gitar', 'kitap', 'saat',
];

function normDrawGuess(input: string): string {
  return String(input || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/\s+/g, ' ')
    .trim();
}

function maskDrawGuessWord(word: string, revealFirst = false): string {
  return Array.from(word)
    .map((ch, idx) => (ch === ' ' ? ' ' : revealFirst && idx === 0 ? ch : '_'))
    .join(' ');
}

// Socket Events
io.on('connection', (socket: Socket) => {
  const auth = socket.handshake.auth || {};
  const reqUsername = auth.username?.trim();
  const matchedAccount = reqUsername ? registeredAccounts.get(reqUsername.toLowerCase()) : undefined;

  const initialRole = matchedAccount ? matchedAccount.role : (reqUsername?.toLowerCase() === 'admin' ? 'admin' : 'user');
  const initialEmail = matchedAccount ? matchedAccount.email : (reqUsername ? `${reqUsername}@dedicated.local` : undefined);
  const initialAvatar = matchedAccount ? matchedAccount.avatar : (auth.avatar || '🎮');
  const initialUsername = matchedAccount ? matchedAccount.username : (reqUsername || `Kullanıcı_${socket.id.substring(0, 4)}`);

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
    friends: matchedAccount?.friends || []
  };

  connectedUsers.set(socket.id, user);
  console.log(`[Yeni Bağlantı] ${user.username} (${user.role}) sunucuya girdi (${connectedUsers.size}/${license.maxSlots})`);

  // Send Initial dedicated server info
  socket.emit('init_data', {
    currentUser: user,
    servers: [buildDedicatedServerPayload()],
    onlineUsers: Array.from(connectedUsers.values()),
    messages: getActiveDedicatedMessagesSnapshot()
  });
  socket.emit('friends_data', getDedicatedFriendsData(user.username));

  socket.broadcast.emit('user_connected', user);

  // 1. AUTH LOGIN
  socket.on('auth_login', async ({ usernameOrEmail, password }: any) => {
    if (isLicenseRevoked || isShuttingDown) {
      return socket.emit('auth_response', { success: false, error: 'LİSANS İPTAL: Bu sunucunun lisansı feshedilmiştir. Giriş yapılamaz!' });
    }

    const query = typeof usernameOrEmail === 'string' ? usernameOrEmail.trim().toLowerCase() : '';
    if (!query || typeof password !== 'string' || !password) {
      return socket.emit('auth_response', { success: false, error: 'Kullanıcı adı ve şifre zorunludur.' });
    }

    let foundAccount: Account | undefined;
    for (const acc of registeredAccounts.values()) {
      if (acc.username.toLowerCase() === query || acc.email.toLowerCase() === query) {
        foundAccount = acc;
        break;
      }
    }

    if (!foundAccount || !(await verifyPasswordAsync(password, foundAccount.password))) {
      return socket.emit('auth_response', { success: false, error: 'Kullanıcı adı veya şifre hatalı!' });
    }

    user.username = foundAccount.username;
    user.email = foundAccount.email;
    user.role = foundAccount.role;
    user.avatar = foundAccount.avatar;

    connectedUsers.set(socket.id, user);
    console.log(`[Giriş Başarılı] ${user.username} (${user.role}) yetkilendirildi.`);

    const token = generateDedicatedToken(user.username);
    socket.emit('auth_response', { success: true, user, token, mediaToken: token });
    socket.emit('init_data', {
      currentUser: user,
      servers: [buildDedicatedServerPayload()],
      onlineUsers: Array.from(connectedUsers.values()),
      messages: getActiveDedicatedMessagesSnapshot()
    });

    io.emit('user_updated', user);
  });

  // 2. AUTH REGISTER
  socket.on('auth_register', async ({ username, email, password, avatar, acceptedTerms }: any) => {
    if (acceptedTerms !== true) {
      return socket.emit('auth_response', {
        success: false,
        error: "Kayıt olabilmek için Kullanıcı Sözleşmesi, Gizlilik Politikası ve KVKK Aydınlatma Metni'ni kabul etmeniz zorunludur.",
      });
    }
    const nowMs = Date.now();
    if (raidLockdownUntil && raidLockdownUntil > nowMs) {
      const remMin = Math.max(1, Math.ceil((raidLockdownUntil - nowMs) / 60_000));
      return socket.emit('auth_response', {
        success: false,
        error: `Raid Kalkanı aktif: Yeni kayıtlar güvenlik nedeniyle ${remMin} dakika boyunca kilitlendi.`,
      });
    }
    const raidEval = antiRaidTracker.recordJoinAndCheck(antiRaidConfig, nowMs);
    if (raidEval.triggered && raidEval.lockdownUntil) {
      raidLockdownUntil = raidEval.lockdownUntil;
      persistDedicatedState();
      io.emit('servers_updated', [buildDedicatedServerPayload()]);
      return socket.emit('auth_response', {
        success: false,
        error: 'Otomatik Raid Kalkanı tetiklendi: Ani katılım artışı nedeniyle yeni kayıtlar geçici olarak kilitlendi.',
      });
    }
    const cleanUsername = typeof username === 'string' ? username.trim() : '';
    if (!cleanUsername || typeof password !== 'string' || !password) {
      return socket.emit('auth_response', { success: false, error: 'Kullanıcı adı ve şifre zorunludur.' });
    }

    if (registeredAccounts.has(cleanUsername.toLowerCase())) {
      return socket.emit('auth_response', { success: false, error: 'Bu kullanıcı adı zaten alınmış.' });
    }

    const role = cleanUsername.toLowerCase() === 'admin' ? 'admin' : 'user';
    const newAcc: Account = {
      username: cleanUsername,
      email: (typeof email === 'string' ? email.trim() : '') || `${cleanUsername.toLowerCase()}@dedicated.local`,
      password: await hashPasswordAsync(password),
      avatar: (typeof avatar === 'string' ? avatar : '') || '🎮',
      role
    };

    registeredAccounts.set(cleanUsername.toLowerCase(), newAcc);
    persistDedicatedState();
    user.username = newAcc.username;
    user.email = newAcc.email;
    user.role = newAcc.role;
    user.avatar = newAcc.avatar;

    connectedUsers.set(socket.id, user);
    console.log(`[Yeni Kayıt] ${user.username} (${user.role}) kaydoldu.`);

    const token = generateDedicatedToken(user.username);
    socket.emit('auth_response', { success: true, user, token, mediaToken: token, isNewUser: true });
    socket.emit('init_data', {
      currentUser: user,
      servers: [buildDedicatedServerPayload()],
      onlineUsers: Array.from(connectedUsers.values()),
      messages: getActiveDedicatedMessagesSnapshot()
    });

    io.emit('user_updated', user);
  });

  // 2.5 TOKEN LOGIN
  socket.on('auth_token_login', ({ token }: { token?: string }) => {
    const verifiedUsername = token ? verifyDedicatedToken(token) : null;
    if (!verifiedUsername) {
      return socket.emit('auth_response', {
        success: false,
        tokenExpired: true,
        error: 'Oturum süresi doldu, lütfen tekrar giriş yapın.',
      });
    }
    const foundAccount = registeredAccounts.get(verifiedUsername.toLowerCase());
    if (!foundAccount) {
      return socket.emit('auth_response', {
        success: false,
        tokenExpired: true,
        error: 'Hesap bulunamadı.',
      });
    }
    user.username = foundAccount.username;
    user.email = foundAccount.email;
    user.role = foundAccount.role;
    user.avatar = foundAccount.avatar;
    connectedUsers.set(socket.id, user);

    const refreshed = generateDedicatedToken(user.username);
    socket.emit('auth_response', { success: true, user, token: refreshed, mediaToken: refreshed });
    socket.emit('init_data', {
      currentUser: user,
      servers: [buildDedicatedServerPayload()],
      onlineUsers: Array.from(connectedUsers.values()),
      messages: getActiveDedicatedMessagesSnapshot(),
    });
    socket.emit('friends_data', getDedicatedFriendsData(user.username));
    io.emit('user_updated', user);
  });

  // Messaging (Supports text, announcement gating, forum/reply, rich polls & file attachments)
  socket.on('send_message', ({ channelId, content, attachments, forumPost, replyTo, poll, ttlSeconds }: any) => {
    const textContent = (content || '').trim();
    if (!textContent && (!attachments || attachments.length === 0) && !poll) return;
    const targetCh = serverChannels.find((c) => c.id === channelId);
    if (targetCh?.type === 'announcement' && user.role !== 'admin') {
      return socket.emit('server_action_error', {
        message: 'Bu duyuru kanalında yalnızca yöneticiler paylaşım yapabilir.',
      });
    }
    let cleanPoll: any;
    if (poll && typeof poll === 'object' && typeof poll.question === 'string' && Array.isArray(poll.options)) {
      const q = poll.question.trim().slice(0, 200);
      const opts = poll.options
        .filter((o: any) => o && typeof o.text === 'string' && o.text.trim())
        .slice(0, 10)
        .map((o: any, idx: number) => ({
          id: typeof o.id === 'string' && o.id.trim() ? o.id.trim().slice(0, 64) : `opt-${idx + 1}-${Date.now()}`,
          text: o.text.trim().slice(0, 120),
          votes: [] as string[],
        }));
      if (q && opts.length >= 2) {
        cleanPoll = {
          question: q,
          options: opts,
          closed: false,
          totalVotes: 0,
          ...(poll.allowMultiple ? { allowMultiple: true } : {}),
          ...(poll.isAnonymous ? { isAnonymous: true } : {}),
          ...(typeof poll.closesAt === 'string' && poll.closesAt.trim() ? { closesAt: poll.closesAt.trim() } : {}),
        };
      }
    }
    const ttl = clampDedicatedTtlSeconds(ttlSeconds);
    const expiresAt = ttl ? new Date(Date.now() + ttl * 1000).toISOString() : undefined;
    const msg = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      serverId: 'dedicated-server-root',
      channelId,
      author: {
        id: user.id,
        username: user.username,
        avatar: user.avatar
      },
      content: textContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      attachments: attachments || [],
      ...(expiresAt ? { expiresAt } : {}),
      ...(cleanPoll ? { poll: cleanPoll } : {}),
      ...(forumPost && typeof forumPost === 'object' ? { forumPost } : {}),
      ...(replyTo && typeof replyTo === 'object' ? { replyTo } : {}),
    };

    if (!messages[channelId]) messages[channelId] = [];
    messages[channelId].push(msg);
    persistDedicatedState();

    io.emit('new_message', msg);
  });

  socket.on('edit_message', ({ channelId, messageId, newContent }: { channelId: string; messageId: string; newContent: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || msg.author?.username?.toLowerCase() !== user.username.toLowerCase()) return;
    const clean = String(newContent || '').trim().slice(0, 4000);
    if (!clean) return;
    if (clean !== msg.content) {
      msg.editHistory = appendDedicatedEditHistory(msg.editHistory, msg.content, new Date().toISOString(), 5);
    }
    msg.content = clean;
    msg.isEdited = true;
    persistDedicatedState();
    io.emit('message_edited', {
      channelId,
      messageId,
      content: msg.content,
      isEdited: true,
      ...(msg.editHistory ? { editHistory: msg.editHistory } : {}),
    });
  });

  socket.on('delete_message', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const idx = list.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const msg = list[idx];
    const isAuthor = msg.author?.username?.toLowerCase() === user.username.toLowerCase();
    if (!isAuthor && user.role !== 'admin') return;
    list.splice(idx, 1);
    persistDedicatedState();
    io.emit('message_deleted', { channelId, messageId });
  });

  socket.on('search_messages_server', ({ query, channelId }: { query?: string; channelId?: string }) => {
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) return socket.emit('server_search_results', { query: '', results: [] });
    const allowed = channelId ? new Set([channelId]) : undefined;
    const results = searchDedicatedMessages(messages, cleanQuery, allowed, 50);
    socket.emit('server_search_results', { query: cleanQuery, results });
  });

  socket.on('create_lfg_post', ({ channelId, game, title, rankOrNote, maxSlots, voiceChannelId }: any) => {
    if (!channelId) return;
    const voiceCh = voiceChannelId
      ? serverChannels.find((c) => c.id === voiceChannelId && (c.type === 'voice' || c.type === 'stage'))
      : undefined;
    const lfg = createDedicatedLfgData({
      game: String(game || ''),
      title: String(title || ''),
      rankOrNote: typeof rankOrNote === 'string' ? rankOrNote : undefined,
      maxSlots,
      voiceChannelId: voiceCh ? voiceCh.id : null,
      voiceChannelName: voiceCh?.name,
      creatorUsername: user.username,
      creatorAvatar: user.avatar,
    });
    if (!lfg) return;
    const msg = {
      id: `msg-lfg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      serverId: 'dedicated-server-root',
      channelId,
      author: { id: user.id, username: user.username, avatar: user.avatar },
      content: `🎮 **Takım Arama (${lfg.game}):** ${lfg.title}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      reactions: {},
      isPinned: false,
      lfg,
    };
    if (!messages[channelId]) messages[channelId] = [];
    messages[channelId].push(msg);
    persistDedicatedState();
    io.emit('new_message', msg);
  });

  socket.on('toggle_lfg_slot', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !msg.lfg) return;
    const result = toggleDedicatedLfgParticipant(msg.lfg, user.username, user.avatar);
    if (!result.updated) {
      if (result.reason) socket.emit('message_error', { message: result.reason });
      return;
    }
    msg.lfg = result.lfg;
    persistDedicatedState();
    io.emit('lfg_updated', { channelId, messageId, lfg: msg.lfg });
  });

  socket.on('close_lfg_post', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !msg.lfg || msg.lfg.closed) return;
    const isAuthor = msg.author?.username?.toLowerCase() === user.username.toLowerCase();
    if (!isAuthor && user.role !== 'admin') return;
    msg.lfg = { ...msg.lfg, closed: true };
    persistDedicatedState();
    io.emit('lfg_updated', { channelId, messageId, lfg: msg.lfg });
  });

  // Rich Poll Voting (v1.3.0 Parity)
  socket.on('vote_poll', ({ channelId, messageId, optionId }: any) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !msg.poll || msg.poll.closed) return;
    if (msg.poll.closesAt) {
      const closesMs = Date.parse(msg.poll.closesAt);
      if (Number.isFinite(closesMs) && Date.now() >= closesMs) {
        msg.poll.closed = true;
        persistDedicatedState();
        io.emit('poll_updated', { channelId, messageId, poll: msg.poll });
        return;
      }
    }
    const allowMultiple = Boolean(msg.poll.allowMultiple);
    msg.poll.options.forEach((opt: any) => {
      const idx = Array.isArray(opt.votes) ? opt.votes.indexOf(user.username) : -1;
      if (opt.id === optionId) {
        if (idx !== -1) opt.votes.splice(idx, 1);
        else opt.votes.push(user.username);
      } else if (!allowMultiple && idx !== -1) {
        opt.votes.splice(idx, 1);
      }
    });
    msg.poll.totalVotes = msg.poll.options.reduce((s: number, o: any) => s + (o.votes?.length || 0), 0);
    persistDedicatedState();
    io.emit('poll_updated', { channelId, messageId, poll: msg.poll });
  });

  // Server Nickname Update (v1.1.0 Parity)
  socket.on('update_server_nickname', ({ targetUsername, nickname }: any) => {
    const rawTarget = typeof targetUsername === 'string' && targetUsername.trim() ? targetUsername.trim() : user.username;
    const targetLower = rawTarget.toLowerCase();
    const isSelf = targetLower === user.username.toLowerCase();
    if (!isSelf && user.role !== 'admin') {
      return socket.emit('server_action_error', { message: 'Başkasının sunucu takma adını değiştirme yetkiniz yok.' });
    }
    if (!registeredAccounts.has(targetLower)) {
      return socket.emit('server_action_error', { message: 'Sunucu üyesi bulunamadı.' });
    }
    const cleanNick = typeof nickname === 'string'
      ? nickname.replace(/[<>]/g, '').trim().slice(0, 32)
      : '';
    if (cleanNick) {
      serverNicknames[targetLower] = cleanNick;
    } else {
      delete serverNicknames[targetLower];
    }
    persistDedicatedState();
    const updatedServer = buildDedicatedServerPayload();
    io.emit('server_updated', updatedServer);
    io.emit('servers_updated', [updatedServer]);
  });

  // Bulk Message Delete (v1.1.0 Moderator Parity)
  socket.on('bulk_delete_messages', ({ channelId, messageIds }: any, ack?: (res: any) => void) => {
    if (user.role !== 'admin') {
      ack?.({ ok: false, error: 'Toplu mesaj silmek için yönetici yetkisi gerekir.' });
      return socket.emit('server_action_error', { message: 'Toplu mesaj silmek için yönetici yetkisi gerekir.' });
    }
    if (!channelId || !Array.isArray(messageIds) || messageIds.length === 0) {
      ack?.({ ok: false, error: 'Geçersiz kanal veya mesaj listesi.' });
      return;
    }
    const idSet = new Set(
      messageIds
        .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
        .slice(0, 100)
    );
    const list = messages[channelId];
    if (!Array.isArray(list) || idSet.size === 0) {
      ack?.({ ok: true, deletedCount: 0 });
      return;
    }
    const removedIds: string[] = [];
    const remaining: any[] = [];
    for (const m of list) {
      if (idSet.has(m.id)) removedIds.push(m.id);
      else remaining.push(m);
    }
    if (removedIds.length > 0) {
      messages[channelId] = remaining;
      persistDedicatedState();
      io.emit('messages_bulk_deleted', {
        serverId: 'dedicated-server-root',
        channelId,
        messageIds: removedIds,
      });
    }
    ack?.({ ok: true, deletedCount: removedIds.length });
  });

  // Forum Post Solved Toggle (v1.2.0 Parity)
  socket.on('toggle_forum_solved', ({ channelId, messageId }: { channelId: string; messageId: string }) => {
    if (!channelId || !messageId) return;
    const list = messages[channelId];
    if (!Array.isArray(list)) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !msg.forumPost) return;
    const isAuthor = msg.author?.username?.toLowerCase() === user.username.toLowerCase();
    if (!isAuthor && user.role !== 'admin') {
      return socket.emit('server_action_error', {
        message: 'Bu forum konusunun çözüm durumunu yalnızca konu sahibi veya yönetici değiştirebilir.',
      });
    }
    const nextSolved = !msg.forumPost.solved;
    msg.forumPost = {
      ...msg.forumPost,
      solved: nextSolved,
      solvedAt: nextSolved ? new Date().toISOString() : undefined,
      solvedBy: nextSolved ? user.username : undefined,
    };
    persistDedicatedState();
    io.emit('forum_post_updated', {
      channelId,
      messageId,
      forumPost: msg.forumPost,
    });
  });

  // Channel & Category Admin Management (Parity v1.0.0)
  socket.on('create_channel', ({ name, type, categoryId, topic, isLocked, password, collabMode }: any) => {
    if (user.role !== 'admin') {
      return socket.emit('server_action_error', { message: 'Kanal oluşturmak için yönetici yetkisi gerekir.' });
    }
    const cleanName = String(name || '').trim().slice(0, 48);
    if (!cleanName) return;
    const chType: DedicatedStoredChannel['type'] =
      type === 'voice' ||
      type === 'announcement' ||
      type === 'forum' ||
      type === 'stage' ||
      type === 'wiki' ||
      type === 'kanban'
        ? type
        : 'text';
    const validCatId =
      typeof categoryId === 'string' && serverCategories.some((c) => c.id === categoryId) ? categoryId : null;
    const newCh: DedicatedStoredChannel = {
      id: `ch-${chType}-${Date.now()}`,
      name: chType === 'voice' || chType === 'stage' ? cleanName : cleanName.toLowerCase().replace(/\s+/g, '-').slice(0, 32),
      type: chType,
      serverId: 'dedicated-server-root',
      categoryId: validCatId,
      position: serverChannels.length,
      ...(typeof topic === 'string' && topic.trim() ? { topic: topic.trim().slice(0, 100) } : {}),
      ...(isLocked ? { isLocked: true } : {}),
      ...(typeof password === 'string' && password.trim() ? { password: password.trim() } : {}),
      ...((chType === 'wiki' || chType === 'kanban')
        ? {
            collabMode: collabMode === 'admins_only' ? 'admins_only' : 'members',
            ...(chType === 'wiki' ? { wikiPages: [] } : { kanbanCards: [] }),
          }
        : {}),
    };
    serverChannels.push(newCh);
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('wiki_page_upsert', (raw: any) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'wiki') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') {
      return socket.emit('server_action_error', { message: 'Bu Wiki kanalını yalnızca yöneticiler düzenleyebilir.' });
    }
    const title = String(raw.title || '').trim().slice(0, 100);
    const content = String(raw.content || '').slice(0, 40_000);
    if (!title) return;
    if (!Array.isArray(ch.wikiPages)) ch.wikiPages = [];
    const now = new Date().toISOString();
    const existing = raw.pageId ? ch.wikiPages.find((p) => p.id === String(raw.pageId)) : undefined;
    if (existing) {
      if (existing.content !== content) {
        existing.revisions = [
          {
            id: `rev-${Date.now()}`,
            content: existing.content,
            editedBy: existing.updatedBy,
            editedAt: existing.updatedAt,
            summary: raw.summary ? String(raw.summary).slice(0, 120) : undefined,
          },
          ...(existing.revisions || []),
        ].slice(0, 15);
      }
      existing.title = title;
      existing.content = content;
      existing.updatedBy = user.username;
      existing.updatedAt = now;
    } else {
      ch.wikiPages.push({
        id: `wiki-${Date.now()}`,
        title,
        slug: title.toLowerCase().replace(/\s+/g, '-').slice(0, 60),
        content,
        updatedBy: user.username,
        updatedAt: now,
        revisions: [],
      });
    }
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('wiki_page_delete', (raw: any) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'wiki') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    ch.wikiPages = (ch.wikiPages || []).filter((p) => p.id !== String(raw.pageId || ''));
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('wiki_page_restore_revision', (raw: any) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'wiki') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    const page = (ch.wikiPages || []).find((p) => p.id === String(raw.pageId || ''));
    const rev = page?.revisions?.find((r) => r.id === String(raw.revisionId || ''));
    if (!page || !rev) return;
    page.revisions = [
      {
        id: `rev-${Date.now()}`,
        content: page.content,
        editedBy: page.updatedBy,
        editedAt: page.updatedAt,
        summary: 'Sürüm geri alma öncesi yedek',
      },
      ...(page.revisions || []),
    ].slice(0, 15);
    page.content = rev.content;
    page.updatedBy = user.username;
    page.updatedAt = new Date().toISOString();
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('kanban_card_upsert', (raw: any) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'kanban') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    const title = String(raw.title || '').trim().slice(0, 140);
    if (!title) return;
    const columnId = raw.columnId === 'in_progress' || raw.columnId === 'done' ? raw.columnId : 'todo';
    if (!Array.isArray(ch.kanbanCards)) ch.kanbanCards = [];
    const now = new Date().toISOString();
    const existing = raw.cardId ? ch.kanbanCards.find((c) => c.id === String(raw.cardId)) : undefined;
    if (existing) {
      existing.title = title;
      existing.description = raw.description ? String(raw.description).slice(0, 2000) : undefined;
      existing.columnId = columnId;
      existing.assigneeUsername = raw.assigneeUsername ? String(raw.assigneeUsername).slice(0, 48) : undefined;
      existing.dueDate = raw.dueDate ? String(raw.dueDate).slice(0, 24) : undefined;
      existing.labels = Array.isArray(raw.labels) ? raw.labels.map(String).slice(0, 5) : undefined;
      existing.updatedAt = now;
    } else {
      ch.kanbanCards.push({
        id: `kbn-${Date.now()}`,
        title,
        description: raw.description ? String(raw.description).slice(0, 2000) : undefined,
        columnId,
        assigneeUsername: raw.assigneeUsername ? String(raw.assigneeUsername).slice(0, 48) : undefined,
        dueDate: raw.dueDate ? String(raw.dueDate).slice(0, 24) : undefined,
        labels: Array.isArray(raw.labels) ? raw.labels.map(String).slice(0, 5) : undefined,
        position: ch.kanbanCards.filter((c) => c.columnId === columnId).length,
        createdBy: user.username,
        updatedAt: now,
      });
    }
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('kanban_card_move', (raw: any) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'kanban') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    const card = (ch.kanbanCards || []).find((c) => c.id === String(raw.cardId || ''));
    if (!card) return;
    card.columnId = raw.toColumnId === 'in_progress' || raw.toColumnId === 'done' ? raw.toColumnId : 'todo';
    card.position = typeof raw.toPosition === 'number' ? raw.toPosition : card.position;
    card.updatedAt = new Date().toISOString();
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('kanban_card_delete', (raw: any) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'kanban') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    ch.kanbanCards = (ch.kanbanCards || []).filter((c) => c.id !== String(raw.cardId || ''));
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('delete_channel', ({ channelId }: { channelId: string }) => {
    if (user.role !== 'admin' || !channelId) return;
    const idx = serverChannels.findIndex((c) => c.id === channelId);
    if (idx === -1) return;
    serverChannels.splice(idx, 1);
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('create_category', ({ name }: { name: string }) => {
    if (user.role !== 'admin') return;
    const cleanName = String(name || '').trim().slice(0, 40);
    if (!cleanName || serverCategories.length >= 25) return;
    serverCategories.push({
      id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      position: serverCategories.length,
    });
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('rename_category', ({ categoryId, name }: { categoryId: string; name: string }) => {
    if (user.role !== 'admin') return;
    const cat = serverCategories.find((c) => c.id === categoryId);
    const cleanName = String(name || '').trim().slice(0, 40);
    if (!cat || !cleanName) return;
    cat.name = cleanName;
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('delete_category', ({ categoryId }: { categoryId: string }) => {
    if (user.role !== 'admin') return;
    const idx = serverCategories.findIndex((c) => c.id === categoryId);
    if (idx === -1) return;
    serverCategories.splice(idx, 1);
    serverChannels.forEach((ch) => {
      if (ch.categoryId === categoryId) ch.categoryId = null;
    });
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('reorder_channels', ({ updates, categoryOrder }: any) => {
    if (user.role !== 'admin') return;
    if (Array.isArray(updates)) {
      const validCats = new Set(serverCategories.map((c) => c.id));
      for (const upd of updates) {
        if (!upd || typeof upd.channelId !== 'string') continue;
        const ch = serverChannels.find((c) => c.id === upd.channelId);
        if (!ch) continue;
        if (upd.categoryId === null || upd.categoryId === '') ch.categoryId = null;
        else if (typeof upd.categoryId === 'string' && validCats.has(upd.categoryId)) ch.categoryId = upd.categoryId;
        if (typeof upd.position === 'number' && Number.isFinite(upd.position)) {
          ch.position = Math.max(0, Math.floor(upd.position));
        }
      }
      serverChannels.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    }
    if (Array.isArray(categoryOrder)) {
      const orderMap = new Map<string, number>();
      categoryOrder.forEach((id: string, i: number) => orderMap.set(id, i));
      serverCategories.forEach((cat) => {
        if (orderMap.has(cat.id)) cat.position = orderMap.get(cat.id)!;
      });
      serverCategories.sort((a, b) => a.position - b.position);
    }
    persistDedicatedState();
    io.emit('servers_updated', [buildDedicatedServerPayload()]);
  });

  socket.on('dedicated_list_webhooks', () => {
    if (user.role !== 'admin') return;
    socket.emit('dedicated_webhooks_list', dedicatedWebhooks);
  });

  socket.on('dedicated_create_webhook', ({ channelId, name, avatar }: { channelId: string; name: string; avatar?: string }) => {
    if (user.role !== 'admin') return;
    const ch = serverChannels.find((c) => c.id === channelId && c.type !== 'voice' && c.type !== 'stage');
    const cleanName = String(name || '').trim().slice(0, 48);
    if (!ch || !cleanName || dedicatedWebhooks.length >= 25) return;
    const wh: DedicatedWebhook = {
      id: `dwh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channelId: ch.id,
      name: cleanName,
      avatar: avatar || '🔗',
      token: crypto.randomBytes(20).toString('base64url'),
      createdBy: user.username,
      createdAt: new Date().toISOString(),
    };
    dedicatedWebhooks.push(wh);
    persistDedicatedState();
    socket.emit('dedicated_webhooks_list', dedicatedWebhooks);
  });

  socket.on('dedicated_delete_webhook', ({ webhookId }: { webhookId: string }) => {
    if (user.role !== 'admin') return;
    const idx = dedicatedWebhooks.findIndex((w) => w.id === webhookId);
    if (idx === -1) return;
    dedicatedWebhooks.splice(idx, 1);
    persistDedicatedState();
    socket.emit('dedicated_webhooks_list', dedicatedWebhooks);
  });

  socket.on('dedicated_list_scheduled_messages', () => {
    if (user.role !== 'admin') return;
    socket.emit('dedicated_scheduled_messages_list', dedicatedScheduledMessages.filter((m) => m.status !== 'cancelled'));
  });

  socket.on('dedicated_create_scheduled_message', ({ channelId, content, scheduledFor, repeatIntervalMinutes }: any) => {
    if (user.role !== 'admin') return;
    const ch = serverChannels.find((c) => c.id === channelId && c.type !== 'voice' && c.type !== 'stage');
    const cleanContent = String(content || '').trim().slice(0, 2000);
    const parsed = new Date(String(scheduledFor || ''));
    if (!ch || !cleanContent || !Number.isFinite(parsed.getTime())) return;
    const repeat = Number(repeatIntervalMinutes);
    const entry: DedicatedScheduledMessage = {
      id: `dsched-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channelId: ch.id,
      authorUsername: user.username,
      authorAvatar: user.avatar || '⏰',
      content: cleanContent,
      scheduledFor: parsed.toISOString(),
      ...(Number.isFinite(repeat) && repeat >= 5 ? { repeatIntervalMinutes: Math.min(43_200, Math.floor(repeat)) } : {}),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    dedicatedScheduledMessages.push(entry);
    persistDedicatedState();
    socket.emit('dedicated_scheduled_messages_list', dedicatedScheduledMessages.filter((m) => m.status !== 'cancelled'));
  });

  socket.on('dedicated_delete_scheduled_message', ({ id }: { id: string }) => {
    if (user.role !== 'admin') return;
    const item = dedicatedScheduledMessages.find((m) => m.id === id);
    if (!item) return;
    item.status = 'cancelled';
    persistDedicatedState();
    socket.emit('dedicated_scheduled_messages_list', dedicatedScheduledMessages.filter((m) => m.status !== 'cancelled'));
  });

  // Profile Update (Status message, bio, banner, avatar)
  socket.on('update_profile', ({ statusMessage, bio, bannerColor, avatar }: any) => {
    if (statusMessage !== undefined) user.statusMessage = statusMessage;
    if (bio !== undefined) user.bio = bio;
    if (bannerColor !== undefined) user.bannerColor = bannerColor;
    if (avatar !== undefined) user.avatar = avatar;

    const acc = registeredAccounts.get(user.username.toLowerCase());
    if (acc) {
      if (statusMessage !== undefined) acc.statusMessage = statusMessage;
      if (bio !== undefined) acc.bio = bio;
      if (bannerColor !== undefined) acc.bannerColor = bannerColor;
      if (avatar !== undefined) acc.avatar = avatar;
      persistDedicatedState();
    }

    io.emit('user_updated', user);
    socket.emit('profile_updated', user);
  });

  // Direct 1-on-1 Voice Calling Relay
  socket.on('direct_call_start', ({ targetUserId }: { targetUserId: string }) => {
    let targetSocketId: string | null = null;
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.id === targetUserId || u.username.toLowerCase() === targetUserId.toLowerCase()) {
        targetSocketId = sId;
        break;
      }
    }

    if (targetSocketId) {
      io.to(targetSocketId).emit('direct_call_incoming', { callerUser: user });
    } else {
      socket.emit('direct_call_declined', { reason: 'Kullanıcı şu anda çevrimdışı.' });
    }
  });

  socket.on('direct_call_accept', ({ callerUserId }: { callerUserId: string }) => {
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.id === callerUserId || u.username.toLowerCase() === callerUserId.toLowerCase()) {
        io.to(sId).emit('direct_call_accepted', { targetUser: user });
        break;
      }
    }
  });

  socket.on('direct_call_decline', ({ callerUserId }: { callerUserId: string }) => {
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.id === callerUserId || u.username.toLowerCase() === callerUserId.toLowerCase()) {
        io.to(sId).emit('direct_call_declined', { reason: 'Arama reddedildi.' });
        break;
      }
    }
  });

  socket.on('direct_call_end', ({ targetUserId }: { targetUserId: string }) => {
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.id === targetUserId || u.username.toLowerCase() === targetUserId.toLowerCase()) {
        io.to(sId).emit('direct_call_ended');
        break;
      }
    }
  });

  // Friends System Events on Dedicated Server
  socket.on('get_friends_data', () => {
    socket.emit('friends_data', getDedicatedFriendsData(user.username));
  });

  socket.on('send_friend_request', ({ targetUsername }: { targetUsername: string }) => {
    const cleanTarget = targetUsername?.trim()?.toLowerCase();
    if (!cleanTarget) {
      return socket.emit('friend_request_response', { success: false, error: 'Lütfen bir kullanıcı adı girin.' });
    }

    if (cleanTarget === user.username.toLowerCase()) {
      return socket.emit('friend_request_response', { success: false, error: 'Kendinize arkadaşlık isteği gönderemezsiniz.' });
    }

    const targetAccount = registeredAccounts.get(cleanTarget);
    if (!targetAccount) {
      return socket.emit('friend_request_response', { success: false, error: `"${targetUsername}" adlı kullanıcı bulunamadı.` });
    }

    const senderAccount = registeredAccounts.get(user.username.toLowerCase());
    if (!senderAccount) return;

    if (senderAccount.friends?.map(f => f.toLowerCase()).includes(targetAccount.username.toLowerCase())) {
      return socket.emit('friend_request_response', { success: false, error: `"${targetAccount.username}" ile zaten arkadaşsınız.` });
    }

    for (const req of pendingDedicatedFriendRequests.values()) {
      if (req.fromUsername.toLowerCase() === user.username.toLowerCase() &&
          req.toUsername.toLowerCase() === targetAccount.username.toLowerCase()) {
        return socket.emit('friend_request_response', { success: false, error: 'Bu kullanıcıya zaten bekleyen bir istek gönderdiniz.' });
      }
      if (req.fromUsername.toLowerCase() === targetAccount.username.toLowerCase() &&
          req.toUsername.toLowerCase() === user.username.toLowerCase()) {
        if (!senderAccount.friends) senderAccount.friends = [];
        if (!targetAccount.friends) targetAccount.friends = [];
        senderAccount.friends.push(targetAccount.username.toLowerCase());
        targetAccount.friends.push(user.username.toLowerCase());
        pendingDedicatedFriendRequests.delete(req.id);
        persistDedicatedState();

        socket.emit('friend_request_response', { success: true, message: `${targetAccount.username} ile arkadaş oldunuz!` });
        socket.emit('friends_data', getDedicatedFriendsData(user.username));

        for (const [sId, u] of connectedUsers.entries()) {
          if (u.username.toLowerCase() === targetAccount.username.toLowerCase()) {
            io.to(sId).emit('friends_data', getDedicatedFriendsData(targetAccount.username));
            io.to(sId).emit('friend_request_accepted', { friendUsername: user.username });
          }
        }
        return;
      }
    }

    const newReq = {
      id: `freq-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      fromUserId: socket.id,
      fromUsername: user.username,
      fromAvatar: user.avatar,
      toUserId: targetAccount.username,
      toUsername: targetAccount.username,
      createdAt: new Date().toLocaleDateString('tr-TR')
    };

    pendingDedicatedFriendRequests.set(newReq.id, newReq);
    persistDedicatedState();
    socket.emit('friend_request_response', { success: true, message: `${targetAccount.username} adlı kullanıcıya arkadaşlık isteği gönderildi!` });
    socket.emit('friends_data', getDedicatedFriendsData(user.username));

    for (const [sId, u] of connectedUsers.entries()) {
      if (u.username.toLowerCase() === targetAccount.username.toLowerCase()) {
        io.to(sId).emit('friend_request_received', newReq);
        io.to(sId).emit('friends_data', getDedicatedFriendsData(targetAccount.username));
      }
    }
  });

  socket.on('accept_friend_request', ({ requestId }: { requestId: string }) => {
    const req = pendingDedicatedFriendRequests.get(requestId);
    if (!req) return;

    const userAccount = registeredAccounts.get(user.username.toLowerCase());
    const senderAccount = registeredAccounts.get(req.fromUsername.toLowerCase());

    if (userAccount && senderAccount) {
      if (!userAccount.friends) userAccount.friends = [];
      if (!senderAccount.friends) senderAccount.friends = [];

      if (!userAccount.friends.map(f => f.toLowerCase()).includes(senderAccount.username.toLowerCase())) {
        userAccount.friends.push(senderAccount.username.toLowerCase());
      }
      if (!senderAccount.friends.map(f => f.toLowerCase()).includes(userAccount.username.toLowerCase())) {
        senderAccount.friends.push(userAccount.username.toLowerCase());
      }

      pendingDedicatedFriendRequests.delete(requestId);
      persistDedicatedState();
      socket.emit('friends_data', getDedicatedFriendsData(user.username));

      for (const [sId, u] of connectedUsers.entries()) {
        if (u.username.toLowerCase() === senderAccount.username.toLowerCase()) {
          io.to(sId).emit('friends_data', getDedicatedFriendsData(senderAccount.username));
          io.to(sId).emit('friend_request_accepted', { friendUsername: user.username });
        }
      }
    }
  });

  socket.on('decline_friend_request', ({ requestId }: { requestId: string }) => {
    const req = pendingDedicatedFriendRequests.get(requestId);
    if (req) {
      pendingDedicatedFriendRequests.delete(requestId);
      persistDedicatedState();
      socket.emit('friends_data', getDedicatedFriendsData(user.username));

      for (const [sId, u] of connectedUsers.entries()) {
        if (u.username.toLowerCase() === req.fromUsername.toLowerCase()) {
          io.to(sId).emit('friends_data', getDedicatedFriendsData(req.fromUsername));
        }
      }
    }
  });

  socket.on('cancel_friend_request', ({ requestId }: { requestId: string }) => {
    const req = pendingDedicatedFriendRequests.get(requestId);
    if (req) {
      pendingDedicatedFriendRequests.delete(requestId);
      persistDedicatedState();
      socket.emit('friends_data', getDedicatedFriendsData(user.username));

      for (const [sId, u] of connectedUsers.entries()) {
        if (u.username.toLowerCase() === req.toUsername.toLowerCase()) {
          io.to(sId).emit('friends_data', getDedicatedFriendsData(req.toUsername));
        }
      }
    }
  });

  socket.on('remove_friend', ({ targetUsername }: { targetUsername: string }) => {
    const userAccount = registeredAccounts.get(user.username.toLowerCase());
    const targetAccount = registeredAccounts.get(targetUsername.toLowerCase());

    if (userAccount && targetAccount) {
      userAccount.friends = (userAccount.friends || []).filter(f => f.toLowerCase() !== targetUsername.toLowerCase());
      targetAccount.friends = (targetAccount.friends || []).filter(f => f.toLowerCase() !== user.username.toLowerCase());
      persistDedicatedState();

      socket.emit('friends_data', getDedicatedFriendsData(user.username));

      for (const [sId, u] of connectedUsers.entries()) {
        if (u.username.toLowerCase() === targetAccount.username.toLowerCase()) {
          io.to(sId).emit('friends_data', getDedicatedFriendsData(targetAccount.username));
        }
      }
    }
  });

  // Voice Join
  socket.on('join_voice', ({ channelId }: any) => {
    if (user.currentVoiceChannelId && user.currentVoiceChannelId !== channelId) {
      socket.leave(user.currentVoiceChannelId);
      io.to(user.currentVoiceChannelId).emit('user_left_voice', { userId: socket.id, channelId: user.currentVoiceChannelId });
    }

    user.currentVoiceChannelId = channelId;
    socket.join(channelId);

    const peersInRoom: any[] = [];
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.currentVoiceChannelId === channelId && sId !== socket.id) {
        peersInRoom.push(u);
      }
    }

    socket.emit('voice_room_users', { channelId, peers: peersInRoom });
    socket.to(channelId).emit('user_joined_voice', { user, channelId });

    io.emit('voice_state_update', {
      userId: socket.id,
      channelId,
      isMuted: user.isMuted,
      isDeafened: user.isDeafened
    });
  });

  // Move user between voice channels
  socket.on('move_voice_user', ({ targetUserId, targetChannelId }: { targetUserId: string; targetChannelId: string }) => {
    const targetUser = connectedUsers.get(targetUserId);
    if (!targetUser) return;

    const targetChannel = serverChannels.find((c: any) => c.id === targetChannelId);
    if (!targetChannel || (targetChannel.type !== 'voice' && targetChannel.type !== 'stage')) return;

    const isSelf = targetUserId === socket.id;
    const isAdmin = user.role === 'admin';
    if (!isSelf && !isAdmin) return;
    if (targetUser.currentVoiceChannelId === targetChannelId) return;

    const targetSock = io.sockets.sockets.get(targetUserId);
    if (!targetSock) return;

    if (targetUser.currentVoiceChannelId) {
      const oldCh = targetUser.currentVoiceChannelId;
      targetSock.leave(oldCh);
      io.to(oldCh).emit('user_left_voice', { userId: targetUserId, channelId: oldCh });
    }

    targetUser.currentVoiceChannelId = targetChannelId;
    targetSock.join(targetChannelId);

    const peersInRoom: any[] = [];
    for (const [sId, u] of connectedUsers.entries()) {
      if (u.currentVoiceChannelId === targetChannelId && sId !== targetUserId) {
        peersInRoom.push(u);
      }
    }

    targetSock.emit('moved_to_voice_channel', {
      channelId: targetChannelId,
      channelName: targetChannel.name,
      movedBy: user.username,
      isSelf
    });
    targetSock.emit('voice_room_users', { channelId: targetChannelId, peers: peersInRoom });
    targetSock.to(targetChannelId).emit('user_joined_voice', { user: targetUser, channelId: targetChannelId });

    io.emit('voice_state_update', {
      userId: targetUserId,
      channelId: targetChannelId,
      isMuted: targetUser.isMuted,
      isDeafened: targetUser.isDeafened
    });
  });

  // Voice Leave
  socket.on('leave_voice', () => {
    if (!user.currentVoiceChannelId) return;
    const oldCh = user.currentVoiceChannelId;
    socket.leave(oldCh);
    user.currentVoiceChannelId = undefined;
    user.isScreenSharing = false;
    clearDedicatedUserThumbnails(socket.id);

    socket.to(oldCh).emit('user_left_voice', { userId: socket.id, channelId: oldCh });
    io.emit('voice_state_update', { userId: socket.id, channelId: null, isMuted: user.isMuted, isDeafened: user.isDeafened });
  });

  // WebRTC Signal Relay
  socket.on('webrtc_signal', ({ targetUserId, signal, type }: any) => {
    io.to(targetUserId).emit('webrtc_signal', {
      senderUserId: socket.id,
      signal,
      type
    });
  });

  socket.on('user_speaking', ({ isSpeaking }: any) => {
    user.isSpeaking = isSpeaking;
    if (user.currentVoiceChannelId) {
      io.to(user.currentVoiceChannelId).emit('user_speaking_change', { userId: socket.id, isSpeaking });
    }
  });

  socket.on('screen_share_status', ({ isSharing }: any) => {
    user.isScreenSharing = isSharing;
    if (!isSharing) {
      clearDedicatedUserThumbnails(socket.id);
    }
    if (user.currentVoiceChannelId) {
      io.to(user.currentVoiceChannelId).emit('screen_share_change', { userId: socket.id, isSharing });
    }
  });

  socket.on('publish_stream_thumbnail', (payload: any) => {
    const channelId = String(payload?.channelId || user.currentVoiceChannelId || '').trim();
    const dataUrl = typeof payload?.dataUrl === 'string' ? payload.dataUrl.trim() : '';
    if (!channelId || !user.isScreenSharing) return;
    if (!/^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 220_000) {
      return;
    }
    if (dedicatedStreamThumbnails.size >= 60) {
      const firstKey = dedicatedStreamThumbnails.keys().next().value;
      if (firstKey) dedicatedStreamThumbnails.delete(firstKey);
    }
    dedicatedStreamThumbnails.set(`${channelId}:${socket.id}`, {
      channelId,
      userId: socket.id,
      username: user.username,
      dataUrl,
      updatedAt: Date.now(),
    });
  });

  socket.on('clear_stream_thumbnail', (payload: any) => {
    const channelId = typeof payload?.channelId === 'string' ? payload.channelId.trim() : '';
    if (channelId) {
      dedicatedStreamThumbnails.delete(`${channelId}:${socket.id}`);
    } else {
      clearDedicatedUserThumbnails(socket.id);
    }
  });

  socket.on('get_channel_stream_thumbnails', (payload: any, ack?: (res: any) => void) => {
    const channelId = String(payload?.channelId || '').trim();
    const thumbnails = channelId ? pruneAndListDedicatedThumbnails(channelId) : [];
    if (typeof ack === 'function') {
      ack({ ok: true, channelId, thumbnails });
    }
  });

  socket.on('voice_meeting_notes_state', (payload: any) => {
    if (!user.currentVoiceChannelId) return;
    const channelId = String(payload?.channelId || user.currentVoiceChannelId).trim();
    if (!channelId || channelId !== user.currentVoiceChannelId) return;
    io.to(channelId).emit('voice_meeting_notes_state', {
      channelId,
      active: Boolean(payload?.active),
      startedBy: user.username,
      updatedAt: new Date().toISOString(),
    });
  });

  // Priority Speaker, Live Captions, Whiteboard, Watch Together & Mini Games (v1.4.0 Parity)
  socket.on('priority_speaker_toggle', ({ active }: { active: boolean }) => {
    if (!user.currentVoiceChannelId) return;
    io.to(user.currentVoiceChannelId).emit('priority_speaker_active', {
      userId: socket.id,
      username: user.username,
      active: Boolean(active),
    });
  });

  socket.on('voice_caption_emit', (payload: any) => {
    if (!user.currentVoiceChannelId) return;
    const channelId = String(payload?.channelId || '').trim();
    if (!channelId || user.currentVoiceChannelId !== channelId) return;
    const text = String(payload?.text || '').trim().slice(0, 400);
    if (!text) return;
    const translatedText =
      typeof payload?.translatedText === 'string' && payload.translatedText.trim()
        ? payload.translatedText.trim().slice(0, 500)
        : undefined;
    const source = payload?.source === 'stream' ? 'stream' : 'user';
    const sourceLabel =
      typeof payload?.sourceLabel === 'string' && payload.sourceLabel.trim()
        ? payload.sourceLabel.trim().slice(0, 80)
        : undefined;
    socket.to(channelId).emit('voice_caption_received', {
      id: String(payload?.id || `cap-${Date.now()}`),
      channelId,
      author: user.username,
      source,
      sourceLabel,
      text,
      translatedText,
      sourceLang: typeof payload?.sourceLang === 'string' ? payload.sourceLang : 'auto',
      targetLang: typeof payload?.targetLang === 'string' ? payload.targetLang : null,
      time: typeof payload?.time === 'string' ? payload.time : new Date().toLocaleTimeString(),
    });
  });

  socket.on('whiteboard_draw', (data: any) => {
    if (!user.currentVoiceChannelId) return;
    socket.to(user.currentVoiceChannelId).emit('whiteboard_draw', data);
  });

  socket.on('whiteboard_clear', () => {
    if (!user.currentVoiceChannelId) return;
    socket.to(user.currentVoiceChannelId).emit('whiteboard_clear');
  });

  socket.on('watch_together_start', ({ channelId, videoId, title }: { channelId: string; videoId: string; title: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = {
      channelId,
      active: true,
      videoId,
      title: title || 'YouTube Video',
      isPlaying: true,
      currentTime: 0,
      startedBy: user.username,
      queue: [] as any[],
      skipVotes: [] as string[],
    };
    dedicatedWatchRooms.set(channelId, roomState);
    io.to(channelId).emit('watch_together_update', roomState);
  });

  socket.on('watch_together_enqueue', ({ channelId, videoId, title }: { channelId: string; videoId: string; title?: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = dedicatedWatchRooms.get(channelId);
    if (!roomState || !roomState.active) return;
    const queue = Array.isArray(roomState.queue) ? roomState.queue : [];
    const lastVideoId = queue.length > 0 ? queue[queue.length - 1]?.videoId : roomState.videoId;
    if (queue.length < 25 && lastVideoId !== videoId) {
      roomState.queue = [
        ...queue,
        {
          id: `wtq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          videoId,
          title: title || 'Sıradaki Video',
          addedBy: user.username,
        },
      ];
      io.to(channelId).emit('watch_together_update', roomState);
    }
  });

  socket.on('watch_together_skip_vote', ({ channelId }: { channelId: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = dedicatedWatchRooms.get(channelId);
    if (!roomState || !roomState.active) return;
    const existingVotes: string[] = Array.isArray(roomState.skipVotes) ? roomState.skipVotes : [];
    const nextVotes = existingVotes.includes(user.username)
      ? existingVotes.filter((v) => v !== user.username)
      : [...existingVotes, user.username];
    roomState.skipVotes = nextVotes;
    const participantCount = Array.from(connectedUsers.values()).filter(
      (u) => u.currentVoiceChannelId === channelId
    ).length;
    const threshold = Math.max(1, Math.ceil(participantCount / 2));
    if (nextVotes.length >= threshold) {
      const [nextItem, ...restQueue] = roomState.queue || [];
      if (!nextItem) {
        dedicatedWatchRooms.delete(channelId);
        io.to(channelId).emit('watch_together_ended');
        return;
      }
      roomState.videoId = nextItem.videoId;
      roomState.title = nextItem.title;
      roomState.currentTime = 0;
      roomState.isPlaying = true;
      roomState.queue = restQueue;
      roomState.skipVotes = [];
    }
    io.to(channelId).emit('watch_together_update', roomState);
  });

  socket.on('watch_together_next', ({ channelId }: { channelId: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = dedicatedWatchRooms.get(channelId);
    if (!roomState || !roomState.active) return;
    const [nextItem, ...restQueue] = roomState.queue || [];
    if (!nextItem) {
      dedicatedWatchRooms.delete(channelId);
      io.to(channelId).emit('watch_together_ended');
      return;
    }
    roomState.videoId = nextItem.videoId;
    roomState.title = nextItem.title;
    roomState.currentTime = 0;
    roomState.isPlaying = true;
    roomState.queue = restQueue;
    roomState.skipVotes = [];
    io.to(channelId).emit('watch_together_update', roomState);
  });

  socket.on('watch_together_action', ({ channelId, action, currentTime }: { channelId: string; action: 'play' | 'pause' | 'seek'; currentTime: number }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    const roomState = dedicatedWatchRooms.get(channelId);
    if (!roomState) return;
    if (action === 'play') roomState.isPlaying = true;
    if (action === 'pause') roomState.isPlaying = false;
    roomState.currentTime = currentTime;
    socket.to(channelId).emit('watch_together_sync', { action, currentTime, isPlaying: roomState.isPlaying });
  });

  socket.on('watch_together_stop', ({ channelId }: { channelId: string }) => {
    if (user.currentVoiceChannelId !== channelId) return;
    dedicatedWatchRooms.delete(channelId);
    io.to(channelId).emit('watch_together_ended');
  });

  socket.on('watch_together_get', ({ channelId }: { channelId: string }) => {
    const roomState = dedicatedWatchRooms.get(channelId);
    if (roomState) {
      socket.emit('watch_together_update', roomState);
    }
  });

  socket.on('minigame_start', ({ channelId, game }: { channelId: string; game: 'xox' | 'typeracer' }) => {
    const state = {
      channelId,
      game,
      board: Array(9).fill(null),
      turn: 'X',
      winner: null as string | null,
      players: { X: socket.id, O: '' },
      playerNames: { X: user.username || 'Oyuncu 1', O: 'Bekleniyor...' },
    };
    dedicatedMiniGames.set(channelId, state);
    io.to(channelId).emit('minigame_update', state);
  });

  socket.on('minigame_join', ({ channelId }: { channelId: string }) => {
    const state = dedicatedMiniGames.get(channelId);
    if (state && !state.players?.O && state.players?.X !== socket.id) {
      state.players.O = socket.id;
      state.playerNames.O = user.username || 'Oyuncu 2';
      io.to(channelId).emit('minigame_update', state);
    }
  });

  socket.on('minigame_move', ({ channelId, index }: { channelId: string; index: number }) => {
    const state = dedicatedMiniGames.get(channelId);
    if (!state || state.winner || !state.board) return;
    const currentSymbol = state.turn || 'X';
    if (state.board[index] !== null) return;
    state.board[index] = currentSymbol;
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    let won = false;
    for (const [a, b, c] of lines) {
      if (state.board[a] && state.board[a] === state.board[b] && state.board[a] === state.board[c]) {
        state.winner = currentSymbol;
        won = true;
        break;
      }
    }
    if (!won && state.board.every((cell: any) => cell !== null)) {
      state.winner = 'draw';
    } else if (!won) {
      state.turn = currentSymbol === 'X' ? 'O' : 'X';
    }
    io.to(channelId).emit('minigame_update', state);
  });

  socket.on('minigame_reset', ({ channelId }: { channelId: string }) => {
    const state = dedicatedMiniGames.get(channelId);
    if (!state) return;
    state.board = Array(9).fill(null);
    state.turn = 'X';
    state.winner = null;
    io.to(channelId).emit('minigame_update', state);
  });

  socket.on('minigame_stop', ({ channelId }: { channelId: string }) => {
    dedicatedMiniGames.delete(channelId);
    io.to(channelId).emit('minigame_ended');
  });

  socket.on('drawguess_start', ({ channelId }: { channelId: string }) => {
    const cleanChannelId = String(channelId || '').trim();
    if (!cleanChannelId) return;
    const secretWord = DEDICATED_DRAW_WORDS[Math.floor(Math.random() * DEDICATED_DRAW_WORDS.length)];
    const room = {
      channelId: cleanChannelId,
      drawerSocketId: socket.id,
      drawerName: user.username || 'Oyuncu',
      secretWord,
      maskedWord: maskDrawGuessWord(secretWord, false),
      revealedWord: undefined as string | undefined,
      round: 1,
      scores: {} as Record<string, number>,
      guesses: [] as Array<{ author: string; text: string; correct: boolean }>,
      winnerName: null as string | null,
    };
    dedicatedDrawGuessRooms.set(cleanChannelId, room);
    const { secretWord: _s, ...pub } = room;
    io.to(cleanChannelId).emit('drawguess_clear', { channelId: cleanChannelId });
    io.to(cleanChannelId).emit('drawguess_state', pub);
    socket.emit('drawguess_secret', { channelId: cleanChannelId, word: secretWord });
  });

  socket.on('drawguess_get', ({ channelId }: { channelId: string }) => {
    const room = dedicatedDrawGuessRooms.get(String(channelId || '').trim());
    if (!room) return;
    const { secretWord, ...pub } = room;
    socket.emit('drawguess_state', pub);
    if (room.drawerSocketId === socket.id) {
      socket.emit('drawguess_secret', { channelId: room.channelId, word: secretWord });
    }
  });

  socket.on('drawguess_stroke', ({ channelId, stroke }: { channelId: string; stroke: any }) => {
    const cleanChannelId = String(channelId || '').trim();
    const room = dedicatedDrawGuessRooms.get(cleanChannelId);
    if (!room || room.drawerSocketId !== socket.id || room.winnerName) return;
    socket.to(cleanChannelId).emit('drawguess_stroke', { channelId: cleanChannelId, stroke });
  });

  socket.on('drawguess_clear', ({ channelId }: { channelId: string }) => {
    const cleanChannelId = String(channelId || '').trim();
    const room = dedicatedDrawGuessRooms.get(cleanChannelId);
    if (!room || room.drawerSocketId !== socket.id) return;
    io.to(cleanChannelId).emit('drawguess_clear', { channelId: cleanChannelId });
  });

  socket.on('drawguess_guess', ({ channelId, text }: { channelId: string; text: string }) => {
    const cleanChannelId = String(channelId || '').trim();
    const room = dedicatedDrawGuessRooms.get(cleanChannelId);
    const cleanText = String(text || '').trim();
    if (!room || !cleanText || room.winnerName) return;
    const authorName = user.username || 'Oyuncu';
    const correct = socket.id !== room.drawerSocketId && normDrawGuess(cleanText) === normDrawGuess(room.secretWord);
    if (correct) {
      room.scores[authorName] = (room.scores[authorName] || 0) + 15;
      room.scores[room.drawerName] = (room.scores[room.drawerName] || 0) + 10;
      room.winnerName = authorName;
      room.revealedWord = room.secretWord;
      room.guesses = [...room.guesses.slice(-19), { author: authorName, text: '🎯 Doğru bildi!', correct: true }];
    } else {
      room.guesses = [...room.guesses.slice(-19), { author: authorName, text: cleanText.slice(0, 80), correct: false }];
    }
    const { secretWord: _s, ...pub } = room;
    io.to(cleanChannelId).emit('drawguess_state', pub);
  });

  socket.on('drawguess_next_round', ({ channelId }: { channelId: string }) => {
    const cleanChannelId = String(channelId || '').trim();
    const room = dedicatedDrawGuessRooms.get(cleanChannelId);
    if (!room) return;
    const participants = Array.from(connectedUsers.entries())
      .filter(([, u]) => u.currentVoiceChannelId === cleanChannelId)
      .map(([sid, u]) => ({ sid, username: u.username }));
    let nextSid = socket.id;
    let nextName = user.username || room.drawerName;
    if (participants.length > 0) {
      const curIdx = participants.findIndex((p) => p.sid === room.drawerSocketId);
      const nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % participants.length;
      nextSid = participants[nextIdx].sid;
      nextName = participants[nextIdx].username;
    }
    const nextRound = room.round + 1;
    const nextWord = DEDICATED_DRAW_WORDS[Math.floor(Math.random() * DEDICATED_DRAW_WORDS.length)];
    room.drawerSocketId = nextSid;
    room.drawerName = nextName;
    room.secretWord = nextWord;
    room.round = nextRound;
    room.maskedWord = maskDrawGuessWord(nextWord, nextRound % 2 === 0);
    room.revealedWord = undefined;
    room.winnerName = null;
    room.guesses = [];
    const { secretWord: _s, ...pub } = room;
    io.to(cleanChannelId).emit('drawguess_clear', { channelId: cleanChannelId });
    io.to(cleanChannelId).emit('drawguess_state', pub);
    io.to(nextSid).emit('drawguess_secret', { channelId: cleanChannelId, word: nextWord });
  });

  // 4. Dedicated Trivia, Word Chain & Tournament Parity
  const dedTriviaQ = [
    { category: 'Oyun', question: 'CS serisindeki meşhur bomba haritası hangisidir?', options: ['de_dust2', 'de_portal', 'gm_construct', 'fy_snow'], correctIndex: 0 },
    { category: 'Teknoloji', question: 'Opus kodeği ne için kullanılır?', options: ['Yüksek kaliteli düşük gecikmeli ses', '3D Model', 'SQL Sorgu', 'Görsel Sıkıştırma'], correctIndex: 0 },
    { category: 'Bilim', question: 'Güneş sistemindeki en büyük gezegen hangisidir?', options: ['Satürn', 'Jüpiter', 'Mars', 'Neptün'], correctIndex: 1 },
    { category: 'Genel', question: 'Satranç tahtasında kaç kare vardır?', options: ['48', '56', '64', '72'], correctIndex: 2 },
  ];
  const dedTour = (cid: string) => {
    let t = (globalThis as any).__dedTours?.get(cid);
    if (!t) {
      if (!(globalThis as any).__dedTours) (globalThis as any).__dedTours = new Map();
      t = { channelId: cid, scoreboard: {}, bracket: [], champion: null };
      (globalThis as any).__dedTours.set(cid, t);
    }
    return t;
  };
  socket.on('trivia_start', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    if (!cid) return;
    if (!(globalThis as any).__dedTrivia) (globalThis as any).__dedTrivia = new Map();
    const room = {
      channelId: cid,
      round: 1,
      totalRounds: dedTriviaQ.length,
      questions: [...dedTriviaQ],
      answers: {} as Record<string, number>,
      revealed: false,
      scores: {} as Record<string, number>,
      finished: false,
      winnerName: null as string | null,
    };
    (globalThis as any).__dedTrivia.set(cid, room);
    const q = room.questions[0];
    io.to(cid).emit('trivia_state', {
      channelId: cid, round: 1, totalRounds: room.totalRounds, category: q.category, question: q.question, options: q.options, revealed: false, answeredUsers: [], scores: {}, finished: false, winnerName: null,
    });
  });
  socket.on('trivia_get', ({ channelId }: { channelId: string }) => {
    const r = (globalThis as any).__dedTrivia?.get(String(channelId || '').trim());
    if (!r) return;
    const q = r.questions[r.round - 1];
    socket.emit('trivia_state', {
      channelId: r.channelId, round: r.round, totalRounds: r.totalRounds, category: q.category, question: q.question, options: q.options, revealed: r.revealed, ...(r.revealed ? { correctIndex: q.correctIndex } : {}), answeredUsers: Object.keys(r.answers), scores: r.scores, finished: r.finished, winnerName: r.winnerName,
    });
  });
  socket.on('trivia_answer', ({ channelId, optionIndex }: { channelId: string; optionIndex: number }) => {
    const cid = String(channelId || '').trim();
    const r = (globalThis as any).__dedTrivia?.get(cid);
    if (!r || r.finished || r.revealed || user.username in r.answers) return;
    const q = r.questions[r.round - 1];
    r.answers[user.username] = Number(optionIndex);
    if (Number(optionIndex) === q.correctIndex) {
      r.scores[user.username] = (r.scores[user.username] || 0) + 10;
      const t = dedTour(cid);
      const cur = t.scoreboard[user.username] || { points: 0, wins: 0 };
      cur.points += 10;
      t.scoreboard[user.username] = cur;
      io.to(cid).emit('tournament_state', t);
    } else if (!(user.username in r.scores)) {
      r.scores[user.username] = 0;
    }
    io.to(cid).emit('trivia_state', {
      channelId: cid, round: r.round, totalRounds: r.totalRounds, category: q.category, question: q.question, options: q.options, revealed: r.revealed, answeredUsers: Object.keys(r.answers), scores: r.scores, finished: r.finished, winnerName: r.winnerName,
    });
  });
  socket.on('trivia_next', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    const r = (globalThis as any).__dedTrivia?.get(cid);
    if (!r) return;
    if (!r.revealed) {
      r.revealed = true;
    } else if (r.round >= r.totalRounds) {
      r.finished = true;
      const sorted = Object.entries(r.scores as Record<string, number>).sort((a, b) => b[1] - a[1]);
      r.winnerName = sorted.length > 0 && sorted[0][1] > 0 ? sorted[0][0] : null;
    } else {
      r.round += 1;
      r.answers = {};
      r.revealed = false;
    }
    const q = r.questions[r.round - 1];
    io.to(cid).emit('trivia_state', {
      channelId: cid, round: r.round, totalRounds: r.totalRounds, category: q.category, question: q.question, options: q.options, revealed: r.revealed, ...(r.revealed ? { correctIndex: q.correctIndex } : {}), answeredUsers: Object.keys(r.answers), scores: r.scores, finished: r.finished, winnerName: r.winnerName,
    });
  });
  socket.on('wordchain_start', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    if (!cid) return;
    if (!(globalThis as any).__dedWordChain) (globalThis as any).__dedWordChain = new Map();
    const st = { channelId: cid, currentWord: 'elma', requiredChar: 'a', lastAuthor: user.username, usedWords: ['elma'], scores: { [user.username]: 0 } };
    (globalThis as any).__dedWordChain.set(cid, st);
    io.to(cid).emit('wordchain_state', st);
  });
  socket.on('wordchain_get', ({ channelId }: { channelId: string }) => {
    const st = (globalThis as any).__dedWordChain?.get(String(channelId || '').trim());
    if (st) socket.emit('wordchain_state', st);
  });
  socket.on('wordchain_submit', ({ channelId, word }: { channelId: string; word: string }) => {
    const cid = String(channelId || '').trim();
    const st = (globalThis as any).__dedWordChain?.get(cid);
    if (!st) return;
    const clean = String(word || '').trim().toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü]/g, '');
    if (clean.length < 2) return socket.emit('wordchain_error', { channelId: cid, error: 'En az 2 harf girin.' });
    if (!clean.startsWith(st.requiredChar)) return socket.emit('wordchain_error', { channelId: cid, error: `"${st.requiredChar}" ile başlamalı!` });
    if (st.usedWords.includes(clean)) return socket.emit('wordchain_error', { channelId: cid, error: 'Bu kelime kullanıldı!' });
    const lastCh = clean[clean.length - 1];
    st.currentWord = clean;
    st.requiredChar = lastCh === 'ğ' ? 'g' : lastCh;
    st.lastAuthor = user.username;
    st.usedWords.push(clean);
    st.scores[user.username] = (st.scores[user.username] || 0) + clean.length;
    io.to(cid).emit('wordchain_state', st);
  });
  socket.on('tournament_get', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    if (cid) socket.emit('tournament_state', dedTour(cid));
  });
  socket.on('tournament_create_bracket', ({ channelId }: { channelId: string }) => {
    const cid = String(channelId || '').trim();
    if (!cid) return;
    const t = dedTour(cid);
    const list = Array.from(connectedUsers.values()).filter((u) => u.currentVoiceChannelId === cid).map((u) => u.username);
    const bracket: any[] = [];
    for (let i = 0; i < list.length; i += 2) {
      bracket.push({ id: `m-r1-${i / 2 + 1}`, round: 1, playerA: list[i] || null, playerB: list[i + 1] || null, winner: list[i] && !list[i + 1] ? list[i] : null });
    }
    t.bracket = bracket;
    t.champion = null;
    io.to(cid).emit('tournament_state', t);
  });
  socket.on('tournament_report_winner', ({ channelId, matchId, winner }: { channelId: string; matchId: string; winner: string }) => {
    const cid = String(channelId || '').trim();
    if (!cid) return;
    const t = dedTour(cid);
    const m = t.bracket.find((x: any) => x.id === matchId);
    if (m) m.winner = winner;
    io.to(cid).emit('tournament_state', t);
  });

  // Admin Request Data on Dedicated Server
  socket.on('admin_request_data', async () => {
    let masterDedicatedServers: any[] = [];
    let masterLicenses: any[] = [];
    let masterStoreSettings: any = null;

    try {
      const [resDed, resLic, resStore] = await Promise.all([
        fetch(`${MASTER_SERVER_URL}/api/dedicated/list`).catch(() => null),
        fetch(`${MASTER_SERVER_URL}/api/master/licenses`).catch(() => null),
        fetch(`${MASTER_SERVER_URL}/api/master/store-settings`).catch(() => null)
      ]);

      if (resDed && resDed.ok) {
        const json: any = await resDed.json();
        masterDedicatedServers = json.servers || [];
      }
      if (resLic && resLic.ok) {
        const json: any = await resLic.json();
        masterLicenses = json.licenses || [];
      }
      if (resStore && resStore.ok) {
        masterStoreSettings = await resStore.json();
      }
    } catch {}

    // If master list is empty or unreachable, include this dedicated server itself
    if (masterDedicatedServers.length === 0) {
      masterDedicatedServers = [{
        id: DEDICATED_SERVER_ID,
        serverName: config.serverName,
        host: config.host || `localhost:${PORT}`,
        port: PORT,
        licenseKey: config.licenseKey,
        licensee: license.licensee,
        tier: license.tier,
        maxSlots: license.maxSlots,
        onlineCount: connectedUsers.size,
        channelsCount: serverChannels.length,
        uptimeSeconds: Math.floor((Date.now() - START_TIME) / 1000),
        lastHeartbeat: new Date().toISOString(),
        status: isLicenseRevoked ? 'revoked' : 'online'
      }];
    }

    // Ensure this dedicated server's own license is in the licenses list
    const hasOwnLicense = masterLicenses.some((l: any) => l.licenseKey === config.licenseKey || l.licensee === license.licensee);
    if (!hasOwnLicense) {
      masterLicenses.unshift({
        id: 'lic-dedicated-current',
        licenseKey: config.licenseKey,
        licensee: license.licensee,
        assignedUsername: 'admin',
        maxSlots: license.maxSlots,
        tier: license.tier,
        status: isLicenseRevoked ? 'revoked' : 'active',
        issuedAt: license.issuedAt || new Date().toISOString(),
        expiresAt: license.expiresAt,
        source: 'admin',
        activeServerHost: config.host || `localhost:${PORT}`
      });
    }

    socket.emit('admin_data_response', {
      stats: {
        uptime: Math.floor((Date.now() - START_TIME) / 1000),
        memoryMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        totalRegisteredUsers: registeredAccounts.size,
        activeSocketsCount: connectedUsers.size,
        activeVoiceRoomsCount: 0,
        totalMessagesCount: 0,
        totalDedicatedServersCount: Math.max(1, masterDedicatedServers.length)
      },
      registeredUsers: Array.from(registeredAccounts.values()).map(acc => ({
        id: `usr-${acc.username}`,
        username: acc.username,
        email: acc.email,
        role: acc.role,
        avatar: acc.avatar,
        status: Array.from(connectedUsers.values()).some(u => u.username === acc.username) ? 'online' : 'offline',
        createdAt: 'Bugün'
      })),
      servers: [buildDedicatedServerPayload()],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          action: 'DEDICATED_PANEL',
          details: `Dedicated sunucu yönetim paneli senkronize edildi. Lisans: ${license.licensee} (${license.maxSlots} Slot)`,
          timestamp: new Date().toLocaleTimeString('tr-TR'),
          type: 'info'
        }
      ],
      dedicatedServers: masterDedicatedServers,
      issuedLicenses: masterLicenses,
      storeSettings: masterStoreSettings
    });
  });

  // Admin Actions Forwarding to Master
  socket.on('admin_revoke_license', async ({ licenseId, reason }: any) => {
    try {
      await fetch(`${MASTER_SERVER_URL}/api/master/license/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseId, reason })
      });
    } catch {}

    // Check if this dedicated server's license was revoked
    if (licenseId === 'lic-dedicated-current' || licenseId === 'lic-init-1') {
      shutdownDueToLicenseRevocation(reason || 'Lisans sistem yöneticisi tarafından feshedildi.');
    } else {
      // Re-verify own license
      try {
        const checkRes = await fetch(`${MASTER_SERVER_URL}/api/dedicated/verify-license?licenseKey=${encodeURIComponent(config.licenseKey)}`);
        const d: any = await checkRes.json();
        if (checkRes.status === 403 || d.revoked || d.status === 'revoked') {
          shutdownDueToLicenseRevocation(reason || 'Lisans iptal edildi.');
        }
      } catch {}
    }

    // Refresh licenses to connected clients
    try {
      const res = await fetch(`${MASTER_SERVER_URL}/api/master/licenses`);
      if (res.ok) {
        const j: any = await res.json();
        io.emit('admin_licenses_list', j.licenses || []);
      }
    } catch {}
    socket.emit('admin_action_success', 'Lisans başarıyla iptal edildi.');
  });

  socket.on('admin_extend_license', async ({ licenseId, addDays }: any) => {
    try {
      const res = await fetch(`${MASTER_SERVER_URL}/api/master/license/extend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseId, addDays })
      });
      if (res.ok) {
        const licRes = await fetch(`${MASTER_SERVER_URL}/api/master/licenses`);
        if (licRes.ok) {
          const j: any = await licRes.json();
          io.emit('admin_licenses_list', j.licenses || []);
        }
        socket.emit('admin_action_success', 'Lisans süresi başarıyla uzatıldı.');
      }
    } catch {}
  });

  socket.on('admin_generate_license', async (data: any) => {
    try {
      const res = await fetch(`${MASTER_SERVER_URL}/api/master/license/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const json: any = await res.json();
      if (json.license) {
        socket.emit('admin_license_generated', json.license);
        const licRes = await fetch(`${MASTER_SERVER_URL}/api/master/licenses`);
        if (licRes.ok) {
          const j: any = await licRes.json();
          io.emit('admin_licenses_list', j.licenses || []);
        }
      }
    } catch {}
  });

  socket.on('admin_update_store_settings', async (newSettings: any) => {
    try {
      const res = await fetch(`${MASTER_SERVER_URL}/api/master/store-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings)
      });
      if (res.ok) {
        io.emit('store_settings_updated', newSettings);
        socket.emit('admin_action_success', 'Mağaza ayarları kaydedildi.');
      }
    } catch {}
  });

  // Store & User License Events on Dedicated Server
  socket.on('get_my_licenses', async () => {
    try {
      const res = await fetch(`${MASTER_SERVER_URL}/api/master/user-licenses?username=${encodeURIComponent(user.username)}`);
      if (res.ok) {
        const j: any = await res.json();
        socket.emit('my_licenses_response', j.licenses || []);
        return;
      }
    } catch {}

    // Fallback: If user is admin, show the server's own license
    if (user.role === 'admin' || user.username.toLowerCase() === 'admin') {
      socket.emit('my_licenses_response', [{
        id: 'lic-dedicated-current',
        licenseKey: config.licenseKey,
        licensee: license.licensee,
        assignedUsername: user.username,
        maxSlots: license.maxSlots,
        tier: license.tier,
        status: isLicenseRevoked ? 'revoked' : 'active',
        issuedAt: license.issuedAt || new Date().toISOString(),
        expiresAt: license.expiresAt,
        source: 'admin',
        activeServerHost: config.host || `localhost:${PORT}`
      }]);
    } else {
      socket.emit('my_licenses_response', []);
    }
  });

  socket.on('get_store_settings', async () => {
    try {
      const res = await fetch(`${MASTER_SERVER_URL}/api/master/store-settings`);
      if (res.ok) {
        const j = await res.json();
        socket.emit('store_settings_response', j);
      }
    } catch {}
  });

  socket.on('disconnect', () => {
    clearDedicatedUserThumbnails(socket.id);
    if (user.currentVoiceChannelId) {
      socket.to(user.currentVoiceChannelId).emit('user_left_voice', { userId: socket.id, channelId: user.currentVoiceChannelId });
    }
    connectedUsers.delete(socket.id);
    io.emit('user_disconnected', socket.id);
    console.log(`[Ayrıldı] ${user.username} çıktı (${connectedUsers.size}/${license.maxSlots})`);
  });
});

const START_TIME = Date.now();
const DEDICATED_SERVER_ID = config.serverId || `ded-${PORT}-${Buffer.from(config.licenseKey).subarray(0, 8).toString('hex')}`;

function shutdownDueToLicenseRevocation(reason: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  isLicenseRevoked = true;

  console.log('\n============================================================');
  console.log('🚨 [DEDICATED SES SUNUCUSU LİSANSI İPTAL EDİLDİ]');
  console.log(`Sebep: ${reason}`);
  console.log('Sistem yöneticisi bu sunucunun lisansını uzaktan feshetti.');
  console.log('Tüm kullanıcı bağlantıları derhal kesiliyor ve sunucu kapatılıyor...');
  console.log('============================================================\n');

  // Notify all connected clients with a termination event
  try {
    io.emit('dedicated_server_terminated', {
      title: 'Sunucu Lisansı İptal Edildi',
      reason: reason || 'Sistem yöneticisi bu özel sunucunun lisansını feshetti.',
      action: 'disconnect'
    });
  } catch {}

  // Disconnect all sockets immediately and close server
  setTimeout(() => {
    try {
      io.disconnectSockets(true);
      server.close();
    } catch {}
    console.log('⛔ Dedicated ses sunucusu tamamen durduruldu.');
    process.exit(1);
  }, 400);
}

// Binary Stream Upload & Authenticated Media Serving (v1.1.0 Parity)
app.post(
  '/api/upload/stream',
  express.raw({ type: '*/*', limit: '25mb' }),
  async (req, res) => {
    const token = extractDedicatedToken(req);
    const verifiedUser = token ? verifyDedicatedToken(token) : null;
    if (!verifiedUser) {
      return res.status(401).json({ ok: false, error: 'Dosya yüklemek için oturum doğrulaması gereklidir.' });
    }
    const rawNameHeader = String(req.headers['x-file-name'] || '').trim();
    let decodedName: string;
    try {
      decodedName = decodeURIComponent(rawNameHeader);
    } catch {
      decodedName = rawNameHeader;
    }
    const cleanName = path.basename(decodedName || 'dosya').replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').slice(0, 120);
    const ext = path.extname(cleanName).toLowerCase();
    if (DEDICATED_BLOCKED_EXTENSIONS.has(ext)) {
      return res.status(400).json({ ok: false, error: 'Çalıştırılabilir veya tehlikeli dosya uzantıları engellenmiştir.' });
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ ok: false, error: 'Geçersiz ikili dosya yükleme isteği.' });
    }
    const maxBytes = 25 * 1024 * 1024;
    if (req.body.length > maxBytes) {
      return res.status(413).json({ ok: false, error: 'Dosya boyutu 25 MB sınırını aşıyor.' });
    }

    const mimeType = String(req.headers['x-file-type'] || '').trim() || 'application/octet-stream';
    const safeExt = /^[a-z0-9.]{1,12}$/i.test(ext) ? ext : '';
    const storedName = `upl-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`;
    const destPath = path.join(UPLOADS_DIR, storedName);
    await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.promises.writeFile(destPath, req.body);

    const attachment = {
      id: `att-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name: cleanName,
      size: req.body.length,
      type: mimeType,
      url: `/uploads/${storedName}`,
    };
    return res.json({
      ok: true,
      attachment,
      url: attachment.url,
      name: attachment.name,
      type: attachment.type,
      size: attachment.size,
    });
  }
);

app.get('/uploads/:filename', (req, res) => {
  const token = extractDedicatedToken(req);
  const queryMt = typeof req.query?.mt === 'string' ? req.query.mt.trim() : '';
  const authorized = (token && verifyDedicatedToken(token)) || (queryMt && verifyDedicatedToken(queryMt));
  if (!authorized) {
    return res.status(401).json({ ok: false, error: 'Bu dosyayı görüntülemek için oturum açmalısınız.' });
  }
  const safeName = path.basename(String(req.params.filename || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return res.status(400).json({ ok: false, error: 'Geçersiz dosya adı.' });
  }
  const filePath = path.join(UPLOADS_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ ok: false, error: 'Dosya bulunamadı.' });
  }
  const ext = path.extname(safeName).toLowerCase();
  const inlineMime = DEDICATED_INLINE_MIME[ext];
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (inlineMime) {
    res.setHeader('Content-Type', inlineMime);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  } else {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  }
  return res.sendFile(filePath);
});

// Incoming Webhook Endpoint on Dedicated Server
app.post('/api/webhooks/:webhookId/:token', (req, res) => {
  const wh = dedicatedWebhooks.find((w) => w.id === req.params.webhookId);
  const provided = String(req.params.token || '').trim();
  if (!wh || !provided) {
    return res.status(401).json({ success: false, error: 'Geçersiz webhook kimliği.' });
  }
  const providedDigest = crypto.createHash('sha256').update(provided).digest();
  const expectedDigest = crypto.createHash('sha256').update(wh.token).digest();
  if (!crypto.timingSafeEqual(providedDigest, expectedDigest)) {
    return res.status(401).json({ success: false, error: 'Geçersiz webhook belirteci.' });
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
  let content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content && Array.isArray(body.commits) && body.repository?.full_name) {
    const repo = String(body.repository.full_name);
    content = `📦 **[${repo}]** ${body.commits.length} yeni commit pushlandı.`;
  } else if (!content && Array.isArray(body.embeds) && body.embeds[0]) {
    const emb = body.embeds[0];
    content = [emb.title ? `**${emb.title}**` : '', emb.description || ''].filter(Boolean).join('\n');
  }
  if (!content) {
    return res.status(400).json({ success: false, error: 'Webhook içeriği boş.' });
  }

  const msg = {
    id: `msg-wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    serverId: 'dedicated-server-root',
    channelId: wh.channelId,
    author: {
      id: `webhook-${wh.id}`,
      username: typeof body.username === 'string' && body.username.trim() ? body.username.trim() : `${wh.name} [Webhook]`,
      avatar: wh.avatar || '🔗',
    },
    content: content.slice(0, 2000),
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    reactions: {},
  };

  if (!messages[wh.channelId]) messages[wh.channelId] = [];
  messages[wh.channelId].push(msg);
  wh.lastUsedAt = new Date().toISOString();
  persistDedicatedState();
  io.emit('new_message', msg);
  res.json({ success: true, messageId: msg.id });
});

// Anti-Raid Shield Parity Endpoint
app.post('/api/servers/:serverId/anti-raid', (req, res) => {
  const token = extractDedicatedToken(req);
  const username = token ? verifyDedicatedToken(token) : null;
  const acc = username ? registeredAccounts.get(username.toLowerCase()) : undefined;
  if (!acc || acc.role !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Raid kalkanı ayarları için yönetici yetkisi gerekir.' });
  }
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  if (body.config && typeof body.config === 'object') {
    antiRaidConfig = normalizeDedicatedAntiRaidConfig(body.config as Record<string, unknown>);
  }
  if (typeof body.manualLockdown === 'boolean') {
    const mins = Number(body.lockdownDurationMinutes) || antiRaidConfig.lockdownDurationMinutes || 15;
    raidLockdownUntil = body.manualLockdown ? Date.now() + mins * 60_000 : null;
  }
  persistDedicatedState();
  const updated = buildDedicatedServerPayload();
  io.emit('server_updated', updated);
  io.emit('servers_updated', [updated]);
  return res.json({ ok: true, antiRaidConfig, raidLockdownUntil });
});

// Remote revocation webhook endpoint (authenticated with the dedicated server licenseKey)
app.post('/api/license/revoked', (req, res) => {
  const providedKey = String(req.body?.licenseKey || req.headers['x-license-key'] || '').trim();
  const expectedKey = String(config.licenseKey || '').trim();
  const providedDigest = crypto.createHash('sha256').update(providedKey).digest();
  const expectedDigest = crypto.createHash('sha256').update(expectedKey).digest();
  if (!providedKey || !expectedKey || !crypto.timingSafeEqual(providedDigest, expectedDigest)) {
    return res.status(401).json({ success: false, error: 'Yetkisiz iptal sinyali: Geçersiz lisans anahtarı.' });
  }
  const { reason } = req.body || {};
  res.json({ success: true, message: 'Revocation signal received. Shutting down...' });
  shutdownDueToLicenseRevocation(reason || 'Sistem yöneticisi tarafından lisans iptal edildi.');
});

registerDedicatedParityRoutes(app, {
  getServerName: () => String(config.serverName || 'Çakma Dedicated'),
  getVersion: () => '4.0.3',
  getStorageEngine: () => getDedicatedStorageEngineName(),
  getOnlineCount: () => connectedUsers.size,
  getMaxSlots: () => Number(license.maxSlots || 50),
  authenticateRequest: (req) => {
    const tok = extractDedicatedToken(req);
    const uname = tok ? verifyDedicatedToken(tok) : null;
    if (!uname) return null;
    const acc = registeredAccounts.get(uname.toLowerCase());
    return acc ? { username: acc.username, role: acc.role } : null;
  },
});

let hasReportedHeartbeat = false;
async function sendMasterHeartbeat() {
  if (isShuttingDown || isLicenseRevoked) return;

  const payload = {
    id: DEDICATED_SERVER_ID,
    serverName: config.serverName,
    host: config.host || `127.0.0.1:${PORT}`,
    port: PORT,
    licenseKey: config.licenseKey,
    channelsCount: serverChannels.length,
    onlineCount: connectedUsers.size,
    uptimeSeconds: Math.floor((Date.now() - START_TIME) / 1000)
  };

  const urlsToTry = Array.from(new Set([
    'http://127.0.0.1:4000',
    MASTER_SERVER_URL,
    'http://localhost:4000'
  ]));

  for (const masterUrl of urlsToTry) {
    try {
      const res = await fetch(`${masterUrl}/api/dedicated/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.status === 403) {
        const resData: any = await res.json().catch(() => ({}));
        shutdownDueToLicenseRevocation(resData.error || 'Lisans anahtarı iptal edilmiştir veya geçersizdir.');
        return;
      }

      if (res.ok) {
        if (!hasReportedHeartbeat) {
          hasReportedHeartbeat = true;
          console.log(`✓ [MASTER SENKRON]: Ana sunucuya (${masterUrl}) başarıyla bağlandı ve tescil edildi.\n`);
        }
        return;
      }
    } catch {
      // Continue to next master URL attempt
    }
  }
}

async function notifyMasterShutdown() {
  try {
    await fetch(`${MASTER_SERVER_URL}/api/dedicated/shutdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: DEDICATED_SERVER_ID, licenseKey: config.licenseKey })
    });
  } catch {}
}

process.on('SIGINT', async () => {
  console.log('\n🛑 Sunucu kapatılıyor...');
  flushDedicatedStateSync();
  await notifyMasterShutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  flushDedicatedStateSync();
  await notifyMasterShutdown();
  process.exit(0);
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('❌ [HTTP Error]:', err instanceof Error ? err.message : String(err));
  if (res.headersSent) return;
  res.status(500).json({ success: false, error: 'Sunucu içi hata oluştu.' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 [LİSANSLI SUNUCU AKTİF]: ${config.serverName}`);
  console.log(`🌐 Port: ${PORT} | Kapasite: ${license.maxSlots} Slot | WebRTC HD Ses Hazır!\n`);

  // Master sunucuya anlık kayıt ve 2.5 saniyede bir kalp atışı (heartbeat)
  sendMasterHeartbeat();
  setInterval(sendMasterHeartbeat, 2500);

  // Dedicated zamanlanmış mesaj göndericisi (15s)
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
        author: {
          id: `scheduled-${item.id}`,
          username: item.authorUsername,
          avatar: item.authorAvatar || '⏰',
        },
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
    if (dirty) persistDedicatedState();
  }, 15_000);
  schedTimer.unref?.();
});
