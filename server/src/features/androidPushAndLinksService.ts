import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, RequestHandler } from 'express';
import type { SystemConfig } from '../storage.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import type { SqliteKvBackend } from '../sqliteStore.js';

export const DEFAULT_ANDROID_APP_LINK_SHA256 =
  '81:C7:23:EB:C9:0C:5B:AF:3C:20:52:F4:9A:2F:50:3C:52:A6:6E:82:97:39:4D:32:A4:16:76:3E:53:77:42:67';

export interface FcmTokenRecord {
  username: string;
  token: string;
  platform: 'android' | 'web';
  deviceLabel?: string;
  updatedAt: string;
}

export function buildAssetLinksStatement(sha256Fingerprint: string = DEFAULT_ANDROID_APP_LINK_SHA256): Array<{
  relation: string[];
  target: {
    namespace: string;
    package_name: string;
    sha256_cert_fingerprints: string[];
  };
}> {
  const cleanPrint = (sha256Fingerprint || DEFAULT_ANDROID_APP_LINK_SHA256).trim().toUpperCase();
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.cakma.app',
        sha256_cert_fingerprints: [cleanPrint],
      },
    },
  ];
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function createGoogleOAuthJwtAssertion(params: {
  clientEmail: string;
  privateKeyPem: string;
  nowSec?: number;
}): string {
  const iat = params.nowSec ?? Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: params.clientEmail.trim(),
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const normalizedPem = params.privateKeyPem.replace(/\\n/g, '\n');
  const signature = crypto
    .createSign('RSA-SHA256')
    .update(signingInput)
    .sign(normalizedPem);
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

const FCM_TOKENS_KV_KEY = 'store:fcm_tokens';

export class FcmTokenStore {
  private readonly filePath: string;
  private kvBackend?: SqliteKvBackend;
  private tokens: FcmTokenRecord[];

  constructor(filePath: string, kvBackend?: SqliteKvBackend) {
    this.filePath = filePath;
    this.kvBackend = kvBackend;
    this.tokens = this.load();
  }

  attachKvBackend(kvBackend: SqliteKvBackend): void {
    this.kvBackend = kvBackend;
    if (!kvBackend.isActive()) return;
    const fromSql =
      kvBackend.get<FcmTokenRecord[]>(FCM_TOKENS_KV_KEY) ??
      kvBackend.importLegacy?.<FcmTokenRecord[]>(FCM_TOKENS_KV_KEY, this.filePath);
    if (Array.isArray(fromSql)) {
      this.tokens = fromSql;
    } else {
      kvBackend.set(FCM_TOKENS_KV_KEY, this.tokens);
    }
  }

  private load(): FcmTokenRecord[] {
    if (this.kvBackend?.isActive()) {
      const fromSql =
        this.kvBackend.get<FcmTokenRecord[]>(FCM_TOKENS_KV_KEY) ??
        this.kvBackend.importLegacy?.<FcmTokenRecord[]>(FCM_TOKENS_KV_KEY, this.filePath);
      if (Array.isArray(fromSql)) return fromSql;
    }
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown;
        return Array.isArray(parsed) ? (parsed as FcmTokenRecord[]) : [];
      }
    } catch {
      // ignore invalid file
    }
    return [];
  }

  private persist(): void {
    if (this.kvBackend?.isActive()) {
      this.kvBackend.set(FCM_TOKENS_KV_KEY, this.tokens);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.tokens, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // ignore disk errors
    }
  }

  registerToken(params: {
    username: string;
    token: string;
    platform?: 'android' | 'web';
    deviceLabel?: string;
  }): FcmTokenRecord {
    const cleanToken = params.token.trim().slice(0, 512);
    const uname = params.username.trim();
    const record: FcmTokenRecord = {
      username: uname,
      token: cleanToken,
      platform: params.platform === 'web' ? 'web' : 'android',
      deviceLabel: params.deviceLabel?.trim().slice(0, 80),
      updatedAt: new Date().toISOString(),
    };
    this.tokens = [
      record,
      ...this.tokens.filter((t) => !(t.username.toLowerCase() === uname.toLowerCase() && t.token === cleanToken)),
    ].slice(0, 2000);
    this.persist();
    return record;
  }

  removeToken(username: string, token?: string): number {
    const uname = username.toLowerCase();
    const before = this.tokens.length;
    this.tokens = this.tokens.filter((t) => {
      if (t.username.toLowerCase() !== uname) return true;
      if (token) return t.token !== token;
      return false;
    });
    const removed = before - this.tokens.length;
    if (removed > 0) this.persist();
    return removed;
  }

  getTokensForUser(username: string): FcmTokenRecord[] {
    const uname = username.toLowerCase();
    return this.tokens.filter((t) => t.username.toLowerCase() === uname);
  }

  count(): number {
    return this.tokens.length;
  }
}

export async function sendFcmV1Push(params: {
  cfg: Partial<SystemConfig>;
  deviceToken: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const enabled = Boolean(params.cfg.fcmEnabled || process.env.FCM_ENABLED === 'true');
  const projectId = String(params.cfg.fcmProjectId || process.env.FCM_PROJECT_ID || '').trim();
  const clientEmail = String(params.cfg.fcmClientEmail || process.env.FCM_CLIENT_EMAIL || '').trim();
  const privateKeyPem = String(params.cfg.fcmPrivateKey || process.env.FCM_PRIVATE_KEY || '').trim();

  if (!enabled || !projectId || !clientEmail || !privateKeyPem) {
    return {
      ok: false,
      skipped: true,
      error: 'FCM HTTP v1 yapılandırılmamış (fcmProjectId, fcmClientEmail veya fcmPrivateKey eksik).',
    };
  }

  try {
    const assertion = createGoogleOAuthJwtAssertion({ clientEmail, privateKeyPem });
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!tokenRes.ok) {
      return { ok: false, error: `Google OAuth token hatası (HTTP ${tokenRes.status}).` };
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return { ok: false, error: 'Google OAuth access_token alınamadı.' };
    }

    const sendRes = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenJson.access_token}`,
        },
        body: JSON.stringify({
          message: {
            token: params.deviceToken,
            notification: {
              title: params.title.slice(0, 100),
              body: params.body.slice(0, 240),
            },
            data: params.data || {},
            android: {
              priority: 'HIGH',
            },
          },
        }),
      }
    );
    if (!sendRes.ok) {
      return { ok: false, error: `FCM API HTTP ${sendRes.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'FCM gönderim hatası' };
  }
}

export function registerAndroidPushAndLinksRoutes(
  app: Express,
  deps: {
    store: FcmTokenStore;
    requireAuth: RequestHandler;
    requireAdminPermission: (permission: AdminPermission) => RequestHandler;
    getSystemConfig: () => SystemConfig;
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  }
): void {
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const fingerprint = process.env.ANDROID_APP_LINK_SHA256 || DEFAULT_ANDROID_APP_LINK_SHA256;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(buildAssetLinksStatement(fingerprint));
  });

  app.get('/api/push/fcm/status', deps.requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const cfg = deps.getSystemConfig();
    const userTokens = deps.store.getTokensForUser(authReq.authUser!.username);
    res.json({
      ok: true,
      fcmConfigured: Boolean(
        (cfg.fcmEnabled || process.env.FCM_ENABLED === 'true') &&
          (cfg.fcmProjectId || process.env.FCM_PROJECT_ID) &&
          (cfg.fcmClientEmail || process.env.FCM_CLIENT_EMAIL) &&
          (cfg.fcmPrivateKey || process.env.FCM_PRIVATE_KEY)
      ),
      registeredCount: userTokens.length,
    });
  });

  app.post('/api/push/fcm/register', deps.requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const token = String(body.token || '').trim();
    if (token.length < 12) {
      return res.status(400).json({ ok: false, error: 'Geçerli bir FCM cihaz tokenı gereklidir.' });
    }
    const saved = deps.store.registerToken({
      username: authReq.authUser!.username,
      token,
      platform: body.platform === 'web' ? 'web' : 'android',
      deviceLabel: typeof body.deviceLabel === 'string' ? body.deviceLabel : undefined,
    });
    return res.status(201).json({ ok: true, record: saved });
  });

  app.delete('/api/push/fcm/register', deps.requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const token = typeof body.token === 'string' ? body.token.trim() : undefined;
    const removed = deps.store.removeToken(authReq.authUser!.username, token);
    return res.json({ ok: true, removed });
  });

  app.post('/api/admin/push/fcm/test', deps.requireAdminPermission('manage_system_config'), async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const targetUsername = String(body.username || authReq.authUser!.username).trim();
    const tokens = deps.store.getTokensForUser(targetUsername);
    if (tokens.length === 0) {
      return res.status(404).json({ ok: false, error: 'Bu kullanıcı için kayıtlı Android FCM tokenı bulunamadı.' });
    }
    const result = await sendFcmV1Push({
      cfg: deps.getSystemConfig(),
      deviceToken: tokens[0].token,
      title: 'Çakma FCM Test',
      body: 'Kapalı uygulama Push bildirimi bağlantısı doğrulandı!',
      data: { type: 'test' },
    });
    deps.addAuditLog('FCM_TEST_GONDERIMI', `${targetUsername}: ${result.ok ? 'Başarılı' : result.error}`, 'info');
    return res.status(result.ok ? 200 : 400).json(result);
  });
}
