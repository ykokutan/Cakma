import crypto from 'node:crypto';
import type { Request } from 'express';
import type { SystemConfig } from '../storage.js';
import type { VerifiedConnection, VerifiedProviderId } from '../types.js';

export interface OAuthAttemptRecord {
  attemptId: string;
  pollSecretHash: string;
  provider: VerifiedProviderId;
  intent: 'login' | 'link';
  linkUsername?: string;
  inviteCode?: string;
  createdAt: number;
  status: 'pending' | 'completed' | 'requires_2fa' | 'error';
  result?: {
    token?: string;
    mediaToken?: string;
    username?: string;
    pending2faToken?: string;
    connection?: VerifiedConnection;
    error?: string;
    code?: string;
  };
}

export function extractSteamIdFromClaimedId(claimedId: string): string | null {
  const m = String(claimedId || '').match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{15,22})\/?$/i);
  return m ? m[1] : null;
}

export function resolveOAuthBaseUrl(req: Request, cfg: SystemConfig): string {
  const configured = String(cfg.oauthPublicBaseUrl || process.env.OAUTH_PUBLIC_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const xfHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = xfHost || String(req.get('host') || 'localhost:4000');
  const proto = xfProto || req.protocol || (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export class OAuthAttemptStore {
  private readonly attempts = new Map<string, OAuthAttemptRecord>();
  private readonly ttlMs = 10 * 60_000;

  create(params: {
    provider: VerifiedProviderId;
    intent: 'login' | 'link';
    linkUsername?: string;
    inviteCode?: string;
  }): { attemptId: string; pollSecret: string } {
    this.prune();
    const attemptId = crypto.randomBytes(16).toString('hex');
    const pollSecret = crypto.randomBytes(24).toString('hex');
    const pollSecretHash = crypto.createHash('sha256').update(pollSecret).digest('hex');
    this.attempts.set(attemptId, {
      attemptId,
      pollSecretHash,
      provider: params.provider,
      intent: params.intent,
      linkUsername: params.linkUsername,
      inviteCode: params.inviteCode,
      createdAt: Date.now(),
      status: 'pending',
    });
    return { attemptId, pollSecret };
  }

  getPending(attemptId: string, expectedProvider?: VerifiedProviderId): OAuthAttemptRecord | null {
    this.prune();
    const rec = this.attempts.get(attemptId);
    if (!rec || rec.status !== 'pending') return null;
    if (expectedProvider && rec.provider !== expectedProvider) return null;
    return rec;
  }

  complete(
    attemptId: string,
    status: 'completed' | 'requires_2fa' | 'error',
    result: OAuthAttemptRecord['result']
  ): boolean {
    const rec = this.attempts.get(attemptId);
    if (!rec) return false;
    rec.status = status;
    rec.result = result;
    return true;
  }

  poll(
    attemptId: string,
    secret: string
  ):
    | { ok: true; status: 'pending' }
    | { ok: true; status: 'completed' | 'requires_2fa'; result: NonNullable<OAuthAttemptRecord['result']> }
    | { ok: false; status: 'error' | 'not_found'; error: string; code?: string } {
    this.prune();
    const rec = this.attempts.get(attemptId);
    if (!rec) {
      return { ok: false, status: 'not_found', error: 'OAuth oturumu bulunamadı veya süresi doldu.' };
    }
    const providedHash = crypto.createHash('sha256').update(String(secret || '')).digest('hex');
    if (
      providedHash.length !== rec.pollSecretHash.length ||
      !crypto.timingSafeEqual(Buffer.from(providedHash), Buffer.from(rec.pollSecretHash))
    ) {
      return { ok: false, status: 'error', error: 'Geçersiz doğrulama anahtarı.' };
    }
    if (rec.status === 'pending') return { ok: true, status: 'pending' };
    this.attempts.delete(attemptId);
    if (rec.status === 'error') {
      return {
        ok: false,
        status: 'error',
        error: rec.result?.error || 'Kimlik doğrulama tamamlanamadı.',
        code: rec.result?.code,
      };
    }
    return { ok: true, status: rec.status, result: rec.result || {} };
  }

  private prune() {
    const now = Date.now();
    for (const [id, rec] of this.attempts.entries()) {
      if (now - rec.createdAt > this.ttlMs) this.attempts.delete(id);
    }
  }
}

interface SteamSummariesResponse {
  response?: {
    players?: Array<{
      gameextrainfo?: string;
      personaname?: string;
      realname?: string;
      profileurl?: string;
      avatarfull?: string;
      avatarmedium?: string;
    }>;
  };
}

interface SteamOwnedGamesResponse {
  response?: { game_count?: number };
}

export async function fetchSteamProfileMetadata(
  steamId: string,
  steamWebApiKey?: string
): Promise<{
  username: string;
  displayName?: string;
  profileUrl: string;
  avatarUrl?: string;
  metadata: { gameCount?: number; currentGame?: string };
}> {
  const profileUrl = `https://steamcommunity.com/profiles/${steamId}`;
  const key = String(steamWebApiKey || process.env.STEAM_WEB_API_KEY || '').trim();
  const metadata: { gameCount?: number; currentGame?: string } = {};

  if (key) {
    try {
      const sumRes = await fetch(
        `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(key)}&steamids=${encodeURIComponent(steamId)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (sumRes.ok) {
        const sumData = (await sumRes.json()) as SteamSummariesResponse;
        const player = sumData?.response?.players?.[0];
        if (player) {
          if (typeof player.gameextrainfo === 'string' && player.gameextrainfo.trim()) {
            metadata.currentGame = player.gameextrainfo.trim().slice(0, 64);
          }
          try {
            const ownedRes = await fetch(
              `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(key)}&steamid=${encodeURIComponent(steamId)}&include_played_free_games=1`,
              { signal: AbortSignal.timeout(6000) }
            );
            if (ownedRes.ok) {
              const ownedData = (await ownedRes.json()) as SteamOwnedGamesResponse;
              if (typeof ownedData?.response?.game_count === 'number') {
                metadata.gameCount = ownedData.response.game_count;
              }
            }
          } catch {}
          return {
            username: String(player.personaname || `Steam-${steamId.slice(-4)}`).slice(0, 40),
            displayName: String(player.realname || player.personaname || '').slice(0, 48) || undefined,
            profileUrl: String(player.profileurl || profileUrl),
            avatarUrl: String(player.avatarfull || player.avatarmedium || '') || undefined,
            metadata,
          };
        }
      }
    } catch {}
  }

  try {
    const xmlRes = await fetch(`${profileUrl}/?xml=1`, { signal: AbortSignal.timeout(6000) });
    if (xmlRes.ok) {
      const xml = await xmlRes.text();
      const idMatch = xml.match(/<steamID><!\[CDATA\[(.*?)\]\]><\/steamID>/i);
      const avatarMatch = xml.match(/<avatarFull><!\[CDATA\[(.*?)\]\]><\/avatarFull>/i);
      const gameMatch = xml.match(/<inGameInfo>[\s\S]*?<gameName><!\[CDATA\[(.*?)\]\]><\/gameName>/i);
      if (gameMatch?.[1]) metadata.currentGame = gameMatch[1].trim().slice(0, 64);
      return {
        username: idMatch?.[1]?.trim().slice(0, 40) || `Steam-${steamId.slice(-4)}`,
        profileUrl,
        avatarUrl: avatarMatch?.[1]?.trim() || undefined,
        metadata,
      };
    }
  } catch {}

  return { username: `Steam-${steamId.slice(-4)}`, profileUrl, metadata };
}

export function renderOAuthCallbackHtml(params: { ok: boolean; title: string; subtitle: string; attemptId: string }): string {
  const color = params.ok ? '#34d399' : '#fb7185';
  const icon = params.ok ? '✅' : '⚠️';
  const esc = (s: string) =>
    String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(params.title)} — Çakma</title>
  <style>
    body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:#090b10; color:#fff; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; }
    .card { max-width:400px; width:100%; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.14); border-radius:20px; padding:24px; text-align:center; }
    h1 { font-size:18px; margin:12px 0 8px; color:${color}; }
    p { font-size:13px; color:rgba(255,255,255,0.72); line-height:1.5; margin:0 0 18px; }
    button { background:#3b82f6; color:#fff; border:none; border-radius:12px; padding:10px 18px; font-weight:700; cursor:pointer; font-size:13px; }
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size:34px">${icon}</div>
    <h1>${esc(params.title)}</h1>
    <p>${esc(params.subtitle)}</p>
    <button onclick="window.close()">Pencereyi Kapat</button>
  </div>
  <script>
    try {
      if (window.opener) {
        window.opener.postMessage({ type: 'cakma-oauth-done', attemptId: ${JSON.stringify(params.attemptId)}, ok: ${params.ok} }, '*');
      }
    } catch (e) {}
    setTimeout(function() { try { window.close(); } catch (e) {} }, 1200);
  </script>
</body>
</html>`;
}
