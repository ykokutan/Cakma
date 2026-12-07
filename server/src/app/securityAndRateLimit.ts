import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type { Socket } from 'socket.io';
import { generateEd25519KeyPair } from '../licenseGenerator.js';
import { getPersistentDir, type SystemConfig } from '../storage.js';
import type { MessageAttachment, RegisteredAccount } from '../types.js';
import { DistributedRateLimiter } from '../utils/distributedRateLimiter.js';
import { validateAttachmentSafety } from '../utils/security.js';
import { generateVapidKeyPair, type VapidKeys } from '../utils/webPush.js';

export interface ServerSecretsStore {
  masterApiKey?: string;
  sessionSecret?: string;
  licensePrivateKeyPem?: string;
  licensePublicKeyPem?: string;
  vapidPublicKey?: string;
  vapidPrivateKeyPem?: string;
  vapidSubject?: string;
}

export interface LoadedServerSecrets {
  masterApiKey: string;
  sessionSecret: string;
  licensePrivateKeyPem: string;
  licensePublicKeyPem: string;
  vapidKeys: VapidKeys;
}

export function sanitizeText(input: string): string {
  if (!input) return '';
  return input.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function isSafeImageMedia(val: string): boolean {
  if (val.startsWith('data:image/')) {
    const match = val.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=\r\n]+)$/);
    if (!match || val.length > 3_500_000) return false;
    const fmt = match[1];
    try {
      const head = Buffer.from(match[2].slice(0, 32), 'base64');
      if (head.length < 4) return false;
      if (fmt === 'png') {
        return head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      }
      if (fmt === 'jpeg' || fmt === 'jpg') {
        return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      }
      if (fmt === 'gif') {
        return head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38;
      }
      if (fmt === 'webp') {
        return (
          head.length >= 12 &&
          head.subarray(0, 4).toString('ascii') === 'RIFF' &&
          head.subarray(8, 12).toString('ascii') === 'WEBP'
        );
      }
    } catch {
      return false;
    }
    return false;
  }
  if (val.startsWith('https://') || val.startsWith('http://')) {
    return val.length <= 600 && !/[<>"']/.test(val);
  }
  return false;
}

export function isSafeEmojiOrShortIcon(val: string): boolean {
  return val.length > 0 && val.length <= 16 && !/[:/<>"']/.test(val);
}

export function getClientIp(socket: Socket): string {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return socket.handshake.address || socket.id;
}

export function extractClientIp(socket: Socket): string {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  let ip: string;
  if (typeof forwarded === 'string') {
    ip = forwarded.split(',')[0].trim();
  } else if (Array.isArray(forwarded) && forwarded.length > 0) {
    ip = forwarded[0].trim();
  } else {
    const conn = socket.conn as unknown as { remoteAddress?: string } | undefined;
    ip = socket.handshake.address || conn?.remoteAddress || '127.0.0.1';
  }
  if (ip.startsWith('::ffff:')) {
    ip = ip.replace('::ffff:', '');
  }
  if (ip === '::1' || ip === '127.0.0.1') {
    return '127.0.0.1 (Yerel/Localhost)';
  }
  return ip;
}

export function parseUserAgent(ua?: string): string {
  if (!ua) return 'Bilinmiyor';
  let os = 'Masaüstü';
  if (ua.includes('Windows NT 10.0') || ua.includes('Windows')) os = 'Windows PC';
  else if (ua.includes('Macintosh') || ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone')) os = 'iPhone';
  else if (ua.includes('iPad')) os = 'iPad';

  let browser = '';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';

  return browser ? `${os} · ${browser}` : os;
}

export function loadOrCreateServerSecrets(legacyDataDir?: string): LoadedServerSecrets {
  const secretsDir = getPersistentDir();
  const secretsFile = path.join(secretsDir, '.secrets.json');
  const legacySecretsFile = legacyDataDir ? path.join(legacyDataDir, '.secrets.json') : '';

  let stored: ServerSecretsStore = {};
  try {
    if (fs.existsSync(secretsFile)) {
      stored = JSON.parse(fs.readFileSync(secretsFile, 'utf-8')) as ServerSecretsStore;
    } else if (legacySecretsFile && fs.existsSync(legacySecretsFile)) {
      stored = JSON.parse(fs.readFileSync(legacySecretsFile, 'utf-8')) as ServerSecretsStore;
    }
  } catch {}

  const envMaster = process.env.MASTER_API_KEY?.trim();
  const envSession = process.env.SESSION_SECRET?.trim();
  const envLicPriv = process.env.LICENSE_PRIVATE_KEY?.trim();
  const envLicPub = process.env.LICENSE_PUBLIC_KEY?.trim();
  const envVapidPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envVapidPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const envVapidSub = process.env.VAPID_SUBJECT?.trim();

  const masterApiKey = envMaster || stored.masterApiKey || crypto.randomBytes(32).toString('hex');
  const sessionSecret = envSession || stored.sessionSecret || crypto.randomBytes(32).toString('hex');

  let licensePrivateKeyPem = envLicPriv || stored.licensePrivateKeyPem || '';
  let licensePublicKeyPem = envLicPub || stored.licensePublicKeyPem || '';
  if (!licensePrivateKeyPem || !licensePublicKeyPem) {
    const pair = generateEd25519KeyPair();
    licensePrivateKeyPem = licensePrivateKeyPem || pair.privateKeyPem;
    licensePublicKeyPem = licensePublicKeyPem || pair.publicKeyPem;
  }

  let vapidPublicKey = envVapidPub || stored.vapidPublicKey || '';
  let vapidPrivateKeyPem = envVapidPriv || stored.vapidPrivateKeyPem || '';
  const vapidSubject = envVapidSub || stored.vapidSubject || 'mailto:admin@ses.yahyakemalokutan.com';
  if (!vapidPublicKey || !vapidPrivateKeyPem) {
    const generated = generateVapidKeyPair(vapidSubject);
    vapidPublicKey = vapidPublicKey || generated.publicKey;
    vapidPrivateKeyPem = vapidPrivateKeyPem || generated.privateKeyPem;
  }

  const nextStore: ServerSecretsStore = {
    masterApiKey,
    sessionSecret,
    licensePrivateKeyPem,
    licensePublicKeyPem,
    vapidPublicKey,
    vapidPrivateKeyPem,
    vapidSubject,
  };

  if (
    !fs.existsSync(secretsFile) ||
    !stored.masterApiKey ||
    !stored.sessionSecret ||
    !stored.licensePrivateKeyPem ||
    !stored.licensePublicKeyPem ||
    !stored.vapidPublicKey ||
    !stored.vapidPrivateKeyPem
  ) {
    try {
      fs.mkdirSync(secretsDir, { recursive: true });
      fs.writeFileSync(secretsFile, JSON.stringify(nextStore, null, 2), { mode: 0o600 });
    } catch {}
  }

  return {
    masterApiKey,
    sessionSecret,
    licensePrivateKeyPem,
    licensePublicKeyPem,
    vapidKeys: {
      publicKey: vapidPublicKey,
      privateKeyPem: vapidPrivateKeyPem,
      subject: vapidSubject,
    },
  };
}

export function createRateLimitAndSecurityHelpers(deps: {
  sessionSecret: string;
  masterApiKey: string;
  registeredAccounts: Map<string, RegisteredAccount>;
  getSystemConfig: () => SystemConfig;
}) {
  const loginRateLimiter = new DistributedRateLimiter({ namespace: 'login', kvKey: 'ratelimit_login_v1' });
  const registerRateLimiter = new DistributedRateLimiter({ namespace: 'register', kvKey: 'ratelimit_register_v1' });
  const messageRateLimits = new Map<string, number[]>();

  function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSeconds?: number } {
    return loginRateLimiter.check(ip);
  }

  function recordFailedLogin(ip: string): void {
    const cfg = deps.getSystemConfig();
    const maxAttempts = cfg?.maxLoginAttempts ? Math.min(Math.max(cfg.maxLoginAttempts, 3), 20) : 5;
    const lockoutMins = cfg?.loginLockoutMinutes ? Math.min(Math.max(cfg.loginLockoutMinutes, 1), 120) : 15;
    loginRateLimiter.recordFailure(ip, maxAttempts, lockoutMins * 60 * 1000);
  }

  function clearLoginRateLimit(ip: string): void {
    loginRateLimiter.clear(ip);
  }

  function checkRegisterRateLimit(ip: string): { allowed: boolean; retryAfterSeconds?: number } {
    return registerRateLimiter.check(ip);
  }

  function recordRegisterAttempt(ip: string): void {
    registerRateLimiter.recordFailure(ip, 3, 10 * 60 * 1000);
  }

  function generateSessionToken(username: string): string {
    const payload = Buffer.from(
      JSON.stringify({
        u: username,
        iat: Date.now(),
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', deps.sessionSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function generateMediaToken(username: string): string {
    const payload = Buffer.from(
      JSON.stringify({
        p: 'media-v1',
        u: username,
        iat: Date.now(),
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', deps.sessionSecret).update(`media-v1:${payload}`).digest('base64url');
    return `${payload}.${sig}`;
  }

  function isAccountSessionValid(username: string, iat: number): RegisteredAccount | null {
    const acc = deps.registeredAccounts.get(String(username || '').trim().toLowerCase());
    if (!acc) return null;
    if (acc.isBanned && (!acc.bannedUntil || Date.now() < acc.bannedUntil)) {
      return null;
    }
    if (acc.minTokenIssuedAt && iat < acc.minTokenIssuedAt) {
      return null;
    }
    return acc;
  }

  function verifyMediaToken(token: string): string | null {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', deps.sessionSecret)
      .update(`media-v1:${payload}`)
      .digest('base64url');
    try {
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null;
      }
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
        p?: string;
        u?: string;
        iat?: number;
        exp?: number;
      };
      if (parsed.p !== 'media-v1' || !parsed.u || !parsed.exp || parsed.exp < Date.now()) {
        return null;
      }
      const acc = isAccountSessionValid(String(parsed.u), Number(parsed.iat || 0));
      return acc ? acc.username : null;
    } catch {
      return null;
    }
  }

  function verifySessionTokenWithMeta(token: string): { username: string; iat: number } | null {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', deps.sessionSecret).update(payload).digest('base64url');
    try {
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null;
      }
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
        u?: string;
        iat?: number;
        exp?: number;
      };
      if (!parsed.u || !parsed.exp || parsed.exp < Date.now()) {
        return null;
      }
      return { username: parsed.u, iat: parsed.iat || 0 };
    } catch {
      return null;
    }
  }

  function verifySessionToken(token: string): string | null {
    const meta = verifySessionTokenWithMeta(token);
    if (!meta) return null;
    const acc = isAccountSessionValid(meta.username, meta.iat);
    return acc ? acc.username : null;
  }

  function generateRegisterChallenge(): { token: string; question: string } {
    const a = Math.floor(Math.random() * 9) + 2;
    const b = Math.floor(Math.random() * 9) + 2;
    const ans = a + b;
    const payload = Buffer.from(
      JSON.stringify({
        ans,
        exp: Date.now() + 5 * 60_000,
        nonce: crypto.randomBytes(6).toString('hex'),
      })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', deps.sessionSecret).update(payload).digest('base64url');
    return { token: `${payload}.${sig}`, question: `${a} + ${b} = ?` };
  }

  function verifyRegisterChallenge(token: string, answer: string | number): boolean {
    if (!token || typeof token !== 'string' || !token.includes('.')) return false;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expectedSig = crypto.createHmac('sha256', deps.sessionSecret).update(payload).digest('base64url');
    try {
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return false;
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
        exp?: number;
        ans?: number;
      };
      if (!parsed.exp || parsed.exp < Date.now()) return false;
      return Number(answer) === Number(parsed.ans);
    } catch {
      return false;
    }
  }

  function generatePending2faToken(username: string): string {
    const payload = Buffer.from(
      JSON.stringify({
        u: username,
        purpose: '2fa',
        exp: Date.now() + 5 * 60 * 1000,
      })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', deps.sessionSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyPending2faToken(token: string): string | null {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', deps.sessionSecret).update(payload).digest('base64url');
    try {
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null;
      }
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
        u?: string;
        purpose?: string;
        exp?: number;
      };
      if (!parsed.u || parsed.purpose !== '2fa' || !parsed.exp || parsed.exp < Date.now()) {
        return null;
      }
      return parsed.u;
    } catch {
      return null;
    }
  }

  function isMasterRequest(req: express.Request): boolean {
    const authHeader = req.headers['authorization'];
    const adminKey = req.headers['x-admin-key'];
    const token =
      adminKey || (typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader);
    if (typeof token === 'string' && token.length > 0) {
      const tokenDigest = crypto.createHash('sha256').update(token).digest();
      const expectedDigest = crypto.createHash('sha256').update(deps.masterApiKey).digest();
      return crypto.timingSafeEqual(tokenDigest, expectedDigest);
    }
    return false;
  }

  function isMessageFlooding(userId: string): boolean {
    const now = Date.now();
    const timestamps = (messageRateLimits.get(userId) || []).filter((t) => now - t < 3000);
    if (timestamps.length >= 5) {
      return true;
    }
    timestamps.push(now);
    messageRateLimits.set(userId, timestamps);
    return false;
  }

  function hasDangerousAttachment(attachments?: MessageAttachment[]): boolean {
    if (!attachments || attachments.length === 0) return false;
    const maxMb = deps.getSystemConfig().maxUploadSizeMb || 5;
    return attachments.some((att) => {
      const check = validateAttachmentSafety(att, maxMb);
      if (!check.ok && (check.error || '').includes('Çalıştırılabilir')) return true;
      const lowerType = (att.type || '').toLowerCase();
      return (
        lowerType.includes('executable') ||
        lowerType.includes('x-msdownload') ||
        lowerType.includes('x-sh') ||
        lowerType.includes('x-bat')
      );
    });
  }

  return {
    loginRateLimiter,
    registerRateLimiter,
    messageRateLimits,
    checkLoginRateLimit,
    recordFailedLogin,
    clearLoginRateLimit,
    checkRegisterRateLimit,
    recordRegisterAttempt,
    generateSessionToken,
    generateMediaToken,
    isAccountSessionValid,
    verifyMediaToken,
    verifySessionTokenWithMeta,
    verifySessionToken,
    generateRegisterChallenge,
    verifyRegisterChallenge,
    generatePending2faToken,
    verifyPending2faToken,
    isMasterRequest,
    isMessageFlooding,
    hasDangerousAttachment,
  };
}
