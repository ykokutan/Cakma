import crypto from 'crypto';
import type { Express, Request, Response } from 'express';

export interface DedicatedIceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildDedicatedIceServers(opts: {
  stunUrls?: string[];
  turnUrls?: string[];
  turnSecret?: string;
  username?: string;
  ttlSeconds?: number;
  nowSec?: number;
}): {
  iceServers: DedicatedIceServer[];
  turnConfigured: boolean;
  expiresAt?: number;
} {
  const stun = opts.stunUrls && opts.stunUrls.length > 0 ? opts.stunUrls : ['stun:stun.l.google.com:19302'];
  const iceServers: DedicatedIceServer[] = [{ urls: stun }];
  const turnUrls = (opts.turnUrls || []).map((u) => u.trim()).filter(Boolean);
  const turnSecret = (opts.turnSecret || '').trim();

  if (turnUrls.length === 0 || !turnSecret) {
    return { iceServers, turnConfigured: false };
  }

  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const ttl = Math.min(Math.max(opts.ttlSeconds ?? 43_200, 60), 86_400);
  const expiry = nowSec + ttl;
  const cleanUser = (opts.username || 'guest').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 32) || 'guest';
  const coturnUser = `${expiry}:${cleanUser}`;
  const credential = crypto.createHmac('sha1', turnSecret).update(coturnUser).digest('base64');

  iceServers.push({
    urls: turnUrls,
    username: coturnUser,
    credential,
  });

  return {
    iceServers,
    turnConfigured: true,
    expiresAt: expiry,
  };
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

export function mintDedicatedLiveKitToken(opts: {
  apiKey: string;
  apiSecret: string;
  roomName: string;
  identity: string;
  participantName?: string;
  ttlSeconds?: number;
  nowSec?: number;
}): string {
  const now = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const ttl = Math.min(Math.max(opts.ttlSeconds ?? 3600, 60), 86_400);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: opts.apiKey,
    sub: opts.identity,
    name: opts.participantName || opts.identity,
    nbf: now,
    exp: now + ttl,
    video: {
      roomJoin: true,
      room: opts.roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    },
  };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signature = crypto.createHmac('sha256', opts.apiSecret).update(signingInput).digest('base64url');
  return `${signingInput}.${signature}`;
}

export function renderDedicatedInviteHtml(opts: {
  serverName: string;
  inviteCode: string;
  onlineUsers: number;
  maxSlots: number;
  hostUrl: string;
}): string {
  const safeName = escapeHtml(opts.serverName);
  const safeCode = escapeHtml(opts.inviteCode);
  const safeHost = escapeHtml(opts.hostUrl);
  const description = `${opts.onlineUsers} / ${opts.maxSlots} çevrimiçi — ${safeName} Dedicated sunucusuna katıl`;

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>${safeName} — Davet (${safeCode})</title>
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${safeName} — Çakma Dedicated Sunucu" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${safeHost}/invite/${safeCode}" />
  <meta name="theme-color" content="#3b82f6" />
  <meta http-equiv="refresh" content="2;url=/?invite=${encodeURIComponent(opts.inviteCode)}" />
</head>
<body style="font-family:system-ui,sans-serif;background:#090b10;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
  <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:20px;padding:28px;max-width:420px;text-align:center;">
    <h1 style="margin:0 0 8px;font-size:20px;">${safeName}</h1>
    <p style="margin:0 0 16px;color:rgba(255,255,255,0.68);font-size:14px;">${description}</p>
    <a href="/?invite=${encodeURIComponent(opts.inviteCode)}" style="display:inline-block;padding:10px 20px;border-radius:12px;background:#3b82f6;color:#fff;text-decoration:none;font-weight:700;font-size:13px;">Sunucuya Bağlan</a>
  </div>
</body>
</html>`;
}

export function computeDedicatedMos(input: {
  rttMs: number;
  jitterMs: number;
  packetLossPct: number;
}): { rFactor: number; mos: number; qualityLabel: 'excellent' | 'good' | 'fair' | 'poor' } {
  const rtt = Math.max(0, Math.min(2000, Number(input.rttMs) || 0));
  const jitter = Math.max(0, Math.min(500, Number(input.jitterMs) || 0));
  const loss = Math.max(0, Math.min(100, Number(input.packetLossPct) || 0));

  const effectiveLatency = rtt / 2 + jitter * 2 + 10;
  const delayImpairment =
    effectiveLatency > 160 ? 0.1 * (effectiveLatency - 160) : 0.024 * effectiveLatency;
  const lossImpairment = loss * 2.5 + 0.04 * (effectiveLatency / 10) * loss;
  const rFactor = Math.max(0, Math.min(100, 93.2 - delayImpairment - lossImpairment));

  let mos = 1.0;
  if (rFactor >= 100) {
    mos = 4.5;
  } else if (rFactor > 0) {
    mos = 1 + 0.035 * rFactor + 7e-6 * rFactor * (rFactor - 60) * (100 - rFactor);
  }
  const roundedMos = Math.round(Math.max(1, Math.min(4.5, mos)) * 100) / 100;
  const qualityLabel =
    roundedMos >= 4.0 ? 'excellent' : roundedMos >= 3.6 ? 'good' : roundedMos >= 3.0 ? 'fair' : 'poor';
  return { rFactor: Math.round(rFactor * 10) / 10, mos: roundedMos, qualityLabel };
}

export interface DedicatedMosSample {
  channelId: string;
  username: string;
  rttMs: number;
  jitterMs: number;
  packetLossPct: number;
  mos: number;
  ts: number;
}

export function registerDedicatedParityRoutes(
  app: Express,
  deps: {
    getServerName: () => string;
    getVersion: () => string;
    getStorageEngine: () => string;
    getOnlineCount: () => number;
    getMaxSlots: () => number;
    authenticateRequest: (req: Request) => { username: string; role: string } | null;
  }
): void {
  const mosSamples: DedicatedMosSample[] = [];

  app.get('/api/health', (_req: Request, res: Response) => {
    const turnUrls = (process.env.TURN_URLS || process.env.TURN_URL || '').trim();
    const turnSecret = (process.env.TURN_SECRET || '').trim();
    const livekitKey = (process.env.LIVEKIT_API_KEY || '').trim();
    const livekitSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
    return res.json({
      ok: true,
      mode: 'dedicated',
      version: deps.getVersion(),
      serverName: deps.getServerName(),
      storageEngine: deps.getStorageEngine(),
      onlineUsers: deps.getOnlineCount(),
      maxSlots: deps.getMaxSlots(),
      turnConfigured: Boolean(turnUrls && turnSecret),
      livekitConfigured: Boolean(livekitKey && livekitSecret),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  app.get('/api/rtc/ice-servers', (req: Request, res: Response) => {
    const auth = deps.authenticateRequest(req);
    const turnUrlsRaw = (process.env.TURN_URLS || process.env.TURN_URL || '').trim();
    const turnSecret = (process.env.TURN_SECRET || '').trim();
    const stunRaw = (process.env.STUN_URLS || '').trim();
    const result = buildDedicatedIceServers({
      stunUrls: stunRaw ? stunRaw.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      turnUrls: turnUrlsRaw ? turnUrlsRaw.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      turnSecret,
      username: auth?.username || 'guest',
    });
    return res.json({ ok: true, ...result });
  });

  app.post('/api/voice/livekit-token', (req: Request, res: Response) => {
    const auth = deps.authenticateRequest(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    }
    const livekitUrl = (process.env.LIVEKIT_URL || '').trim();
    const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
    if (!livekitUrl || !apiKey || !apiSecret) {
      return res.status(503).json({
        ok: false,
        error: 'LiveKit SFU bu Dedicated sunucuda yapılandırılmamış.',
      });
    }
    const channelId = String(req.body?.channelId || 'voice-general').trim().slice(0, 80);
    const token = mintDedicatedLiveKitToken({
      apiKey,
      apiSecret,
      roomName: channelId,
      identity: auth.username,
      participantName: auth.username,
    });
    return res.json({
      ok: true,
      url: livekitUrl,
      token,
      roomName: channelId,
      simulcast: true,
    });
  });

  app.get('/invite/:code', (req: Request, res: Response) => {
    const code = String(req.params.code || 'dedicated').trim().slice(0, 48);
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers.host || 'localhost:5000';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(
      renderDedicatedInviteHtml({
        serverName: deps.getServerName(),
        inviteCode: code,
        onlineUsers: deps.getOnlineCount(),
        maxSlots: deps.getMaxSlots(),
        hostUrl: `${proto}://${host}`,
      })
    );
  });

  app.post('/api/telemetry/voice-mos', (req: Request, res: Response) => {
    const auth = deps.authenticateRequest(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    }
    const channelId = String(req.body?.channelId || 'voice').slice(0, 80);
    const rttMs = Number(req.body?.rttMs || 0);
    const jitterMs = Number(req.body?.jitterMs || 0);
    const packetLossPct = Number(req.body?.packetLossPct || 0);
    const scored = computeDedicatedMos({ rttMs, jitterMs, packetLossPct });
    const sample: DedicatedMosSample = {
      channelId,
      username: auth.username,
      rttMs,
      jitterMs,
      packetLossPct,
      mos: scored.mos,
      ts: Date.now(),
    };
    mosSamples.unshift(sample);
    if (mosSamples.length > 300) mosSamples.length = 300;
    return res.json({ ok: true, ...scored, sample });
  });

  app.get('/api/telemetry/voice-mos/summary', (req: Request, res: Response) => {
    const auth = deps.authenticateRequest(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    }
    const avgMos =
      mosSamples.length > 0
        ? Math.round((mosSamples.reduce((sum, s) => sum + s.mos, 0) / mosSamples.length) * 100) / 100
        : 4.5;
    return res.json({
      ok: true,
      sampleCount: mosSamples.length,
      averageMos: avgMos,
      recentSamples: mosSamples.slice(0, 20),
    });
  });
}
