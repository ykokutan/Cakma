import crypto from 'crypto';
import type express from 'express';
import { verifyLicenseKey, type LicenseData } from '../licenseValidator.js';
import type {
  DedicatedChannelCategory,
  DedicatedStoredAccount,
  DedicatedStoredChannel,
} from '../storage.js';
import type {
  DedicatedFriendRequest,
  DedicatedMessage,
  DedicatedRuntimeConfig,
  DedicatedServerContext,
  DedicatedStreamThumbnail,
  DedicatedUser,
  DedicatedUserBadge,
} from '../types.js';

export const DEDICATED_DRAW_WORDS = [
  'araba', 'kedi', 'kopek', 'gunes', 'ev', 'agac', 'balik', 'roket',
  'kulaklik', 'klavye', 'fare', 'mikrofon', 'gemi', 'ucak', 'dag', 'deniz',
  'yildiz', 'kalp', 'elma', 'kahve', 'pizza', 'gitar', 'kitap', 'saat',
];

export const DEFAULT_DEDICATED_ROLES = [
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

export async function resolveAndVerifyLicenseAtStartup(
  config: DedicatedRuntimeConfig,
  masterServerUrl: string
): Promise<LicenseData> {
  let licenseResult = verifyLicenseKey(config.licenseKey, config.licensePublicKey);
  const urls = Array.from(new Set([masterServerUrl, 'http://127.0.0.1:4000', 'http://localhost:4000']));

  if (!licenseResult.valid && licenseResult.needsOnlineVerification && config.licenseKey.startsWith('LIC2-')) {
    for (const u of urls) {
      try {
        const pkRes = await fetch(`${u}/api/dedicated/public-key`, { signal: AbortSignal.timeout(2000) });
        const pkJson = (await pkRes.json().catch(() => ({}))) as { publicKeyPem?: string };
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
      const data = (await res.json().catch(() => ({}))) as {
        revoked?: boolean;
        status?: string;
        error?: string;
        valid?: boolean;
        data?: LicenseData;
      };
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

export function getDedicatedBadges(role: string, username: string): DedicatedUserBadge[] {
  const badges: DedicatedUserBadge[] = [];
  if (role === 'admin') {
    badges.push({
      id: 'badge-admin',
      name: 'Sistem Yöneticisi',
      icon: '🛡️',
      description: 'Dedicated sunucu yöneticisi',
      color: 'from-amber-500 to-yellow-400',
    });
    badges.push({
      id: 'badge-owner',
      name: 'Dedicated Sunucu Sahibi',
      icon: '👑',
      description: 'Lisanslı bağımsız Dedicated ses sunucusu sahibi',
      color: 'from-orange-500 to-amber-400',
    });
  }
  if (role === 'admin' || username.toLowerCase() === 'ahmet') {
    badges.push({
      id: 'badge-vip',
      name: 'VIP Destekçi',
      icon: '💎',
      description: 'Özel yetkili topluluk destekçisi',
      color: 'from-purple-500 to-pink-500',
    });
  }
  badges.push({
    id: 'badge-beta',
    name: 'Beta Tester',
    icon: '🚀',
    description: 'Erken erişim test kullanıcısı',
    color: 'from-blue-500 to-cyan-400',
  });
  badges.push({
    id: 'badge-lowlatency',
    name: 'TS Ultra HD Ses',
    icon: '⚡',
    description: 'Ultra düşük gecikmeli TeamSpeak tarzı Opus HD ses motoru',
    color: 'from-emerald-500 to-teal-400',
  });
  return badges;
}

export function createDedicatedTokenHelpers(
  secret: string,
  registeredAccounts: Map<string, DedicatedStoredAccount>
) {
  function generateDedicatedToken(username: string): string {
    const payload = Buffer.from(
      JSON.stringify({ u: username, iat: Date.now(), exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyDedicatedToken(token: string): string | null {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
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

  return { generateDedicatedToken, verifyDedicatedToken, extractDedicatedToken };
}

export function getActiveDedicatedMessagesSnapshot(
  messages: Record<string, DedicatedMessage[]>
): Record<string, DedicatedMessage[]> {
  const nowMs = Date.now();
  const out: Record<string, DedicatedMessage[]> = {};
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

export function buildDedicatedServerPayloadFromState(params: {
  serverName: string;
  registeredAccounts: Map<string, DedicatedStoredAccount>;
  serverNicknames: Record<string, string>;
  serverCategories: DedicatedChannelCategory[];
  serverChannels: DedicatedStoredChannel[];
  antiRaidConfig: DedicatedServerContext['getAntiRaidConfig'];
  raidLockdownUntil: DedicatedServerContext['getRaidLockdownUntil'];
}) {
  const members = Array.from(params.registeredAccounts.values()).map((acc) => {
    const unameLower = acc.username.toLowerCase();
    const nick = params.serverNicknames[unameLower];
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

  const lockdown = params.raidLockdownUntil();
  return {
    id: 'dedicated-server-root',
    name: params.serverName,
    icon: '🛡️',
    ownerId: 'usr-admin',
    categories: params.serverCategories,
    channels: params.serverChannels,
    roles: DEFAULT_DEDICATED_ROLES,
    members,
    antiRaidConfig: params.antiRaidConfig(),
    ...(lockdown ? { raidLockdownUntil: lockdown } : {}),
  };
}

export function buildDedicatedFriendsData(
  username: string,
  registeredAccounts: Map<string, DedicatedStoredAccount>,
  connectedUsers: Map<string, DedicatedUser>,
  pendingDedicatedFriendRequests: Map<string, DedicatedFriendRequest>
) {
  const account = registeredAccounts.get(username.toLowerCase());
  const friendUsernames = account?.friends || [];

  const friends = friendUsernames.map((fName) => {
    const fAcc = registeredAccounts.get(fName.toLowerCase());
    let onlineUser: DedicatedUser | undefined;
    for (const u of connectedUsers.values()) {
      if (u.username.toLowerCase() === fName.toLowerCase()) {
        onlineUser = u;
        break;
      }
    }

    return {
      id: onlineUser ? onlineUser.id : fAcc?.username || fName,
      username: fAcc?.username || fName,
      avatar: fAcc?.avatar || '👤',
      status: onlineUser ? onlineUser.status : 'offline',
      statusMessage: onlineUser?.statusMessage || fAcc?.statusMessage,
      role: fAcc?.role || 'user',
      currentVoiceChannelId: onlineUser?.currentVoiceChannelId,
      addedAt: 'Arkadaş',
    };
  });

  const incomingRequests: DedicatedFriendRequest[] = [];
  const outgoingRequests: DedicatedFriendRequest[] = [];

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

export function pruneAndListDedicatedThumbnails(
  thumbnails: Map<string, DedicatedStreamThumbnail>,
  channelId: string
) {
  const now = Date.now();
  const out: Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }> = [];
  for (const [k, item] of thumbnails.entries()) {
    if (now - item.updatedAt > 45_000) {
      thumbnails.delete(k);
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

export function clearDedicatedUserThumbnails(
  thumbnails: Map<string, DedicatedStreamThumbnail>,
  userId: string
): void {
  for (const [k, item] of thumbnails.entries()) {
    if (item.userId === userId) {
      thumbnails.delete(k);
    }
  }
}

export function normDrawGuess(input: string): string {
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

export function maskDrawGuessWord(word: string, revealFirst = false): string {
  return Array.from(word)
    .map((ch, idx) => (ch === ' ' ? ' ' : revealFirst && idx === 0 ? ch : '_'))
    .join(' ');
}
