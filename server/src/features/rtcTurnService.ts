import crypto from 'node:crypto';
import type { Express, RequestHandler } from 'express';
import type { SystemConfig } from '../storage.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface CoturnHmacCredentialResult {
  urls: string;
  username: string;
  credential: string;
  ttlSeconds: number;
  expiresAt: string;
}

export interface DynamicIceServersPayload {
  ok: true;
  mode: 'hmac-turn' | 'static-turn' | 'stun-only';
  ttlSeconds: number;
  expiresAt: string;
  iceServers: IceServerEntry[];
}

export function generateCoturnHmacCredentials(params: {
  turnUrl: string;
  sharedSecret: string;
  username?: string;
  ttlSeconds?: number;
  nowSec?: number;
}): CoturnHmacCredentialResult {
  const safeUser = String(params.username || 'cakma')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 48) || 'cakma';
  const ttlSeconds = Math.min(86_400, Math.max(60, Math.floor(params.ttlSeconds ?? 3600)));
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const expiry = nowSec + ttlSeconds;
  const turnUsername = `${expiry}:${safeUser}`;
  const credential = crypto
    .createHmac('sha1', params.sharedSecret)
    .update(turnUsername)
    .digest('base64');

  return {
    urls: params.turnUrl.trim(),
    username: turnUsername,
    credential,
    ttlSeconds,
    expiresAt: new Date(expiry * 1000).toISOString(),
  };
}

export function buildIceServersResponse(
  cfg: Partial<SystemConfig>,
  env: Record<string, string | undefined> = process.env,
  username?: string,
  nowSec?: number
): DynamicIceServersPayload {
  const iceServers: IceServerEntry[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  const turnUrl = String(cfg.turnUrl || env.TURN_URL || '').trim();
  const turnSecret = String(cfg.turnSecret || env.TURN_SECRET || '').trim();
  const staticUser = String(cfg.turnUsername || env.TURN_USERNAME || '').trim();
  const staticCred = String(cfg.turnCredential || env.TURN_CREDENTIAL || '').trim();
  const ttlSeconds = Math.min(86_400, Math.max(60, Number(cfg.turnCredentialTtlSeconds || env.TURN_TTL_SECONDS || 3600)));

  if (turnUrl && turnSecret) {
    const hmac = generateCoturnHmacCredentials({
      turnUrl,
      sharedSecret: turnSecret,
      username,
      ttlSeconds,
      nowSec,
    });
    iceServers.push({
      urls: hmac.urls,
      username: hmac.username,
      credential: hmac.credential,
    });
    return {
      ok: true,
      mode: 'hmac-turn',
      ttlSeconds: hmac.ttlSeconds,
      expiresAt: hmac.expiresAt,
      iceServers,
    };
  }

  if (turnUrl) {
    iceServers.push({
      urls: turnUrl,
      ...(staticUser ? { username: staticUser } : {}),
      ...(staticCred ? { credential: staticCred } : {}),
    });
    return {
      ok: true,
      mode: 'static-turn',
      ttlSeconds: 3600,
      expiresAt: new Date(((nowSec ?? Math.floor(Date.now() / 1000)) + 3600) * 1000).toISOString(),
      iceServers,
    };
  }

  return {
    ok: true,
    mode: 'stun-only',
    ttlSeconds: 3600,
    expiresAt: new Date(((nowSec ?? Math.floor(Date.now() / 1000)) + 3600) * 1000).toISOString(),
    iceServers,
  };
}

export function registerRtcTurnRoutes(
  app: Express,
  deps: {
    requireAuth: RequestHandler;
    getSystemConfig: () => SystemConfig;
  }
): void {
  app.get('/api/rtc/ice-servers', deps.requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const payload = buildIceServersResponse(
      deps.getSystemConfig(),
      process.env,
      authReq.authUser?.username
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(payload);
  });
}
