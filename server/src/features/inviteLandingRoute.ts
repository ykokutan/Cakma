import type { Express, Request, Response } from 'express';
import type { Server } from '../types.js';

export interface ResolvedInviteTarget {
  valid: boolean;
  reason?: 'missing' | 'not_found' | 'expired' | 'max_uses';
  inviteCode: string;
  server?: Server;
}

export function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveInviteTarget(
  servers: Server[],
  rawCode: string,
  nowMs: number = Date.now()
): ResolvedInviteTarget {
  const cleanCode = String(rawCode || '').trim();
  if (!cleanCode) {
    return { valid: false, reason: 'missing', inviteCode: '' };
  }
  const lowerCode = cleanCode.toLowerCase();

  for (const srv of servers) {
    if ((srv.vanityCode || '').trim().toLowerCase() === lowerCode) {
      return { valid: true, inviteCode: srv.vanityCode!.trim(), server: srv };
    }
    const invites = Array.isArray(srv.invites) ? srv.invites : [];
    const matched = invites.find(
      (inv) => inv.code === cleanCode || inv.code.toLowerCase() === lowerCode
    );
    if (matched) {
      if (typeof matched.expiresAt === 'number' && matched.expiresAt > 0 && matched.expiresAt <= nowMs) {
        return { valid: false, reason: 'expired', inviteCode: matched.code, server: srv };
      }
      if (typeof matched.maxUses === 'number' && matched.maxUses > 0 && matched.uses >= matched.maxUses) {
        return { valid: false, reason: 'max_uses', inviteCode: matched.code, server: srv };
      }
      return { valid: true, inviteCode: matched.code, server: srv };
    }
  }

  return { valid: false, reason: 'not_found', inviteCode: cleanCode };
}

export interface InviteLandingHtmlParams {
  inviteCode: string;
  serverName: string;
  description: string;
  icon?: string;
  memberCount: number;
  valid: boolean;
  reason?: ResolvedInviteTarget['reason'];
  baseUrl?: string;
}

export function renderInviteLandingHtml(params: InviteLandingHtmlParams): string {
  const cleanCode = encodeURIComponent(params.inviteCode);
  const baseUrl = (params.baseUrl || '').replace(/\/+$/, '');
  const webJoinHref = params.inviteCode ? `/?invite=${cleanCode}` : '/';
  const appDeepHref = params.inviteCode ? `cakma://invite/${cleanCode}` : 'cakma://';
  const canonicalUrl = baseUrl ? `${baseUrl}/invite/${cleanCode}` : `/invite/${cleanCode}`;

  const rawIcon = (params.icon || '').trim();
  const isImageUrl = /^https?:\/\//i.test(rawIcon) || rawIcon.startsWith('/');
  const ogImageUrl = isImageUrl
    ? rawIcon.startsWith('/') && baseUrl
      ? `${baseUrl}${rawIcon}`
      : rawIcon
    : baseUrl
      ? `${baseUrl}/favicon.ico`
      : '/favicon.ico';

  const titleText = params.valid
    ? `${params.serverName} — Çakma Sunucu Daveti`
    : 'Geçersiz veya Süresi Dolmuş Davet — Çakma';
  const descText = params.valid
    ? params.description || `${params.serverName} topluluğuna katıl (${params.memberCount} üye).`
    : 'Bu davet bağlantısı artık aktif değil veya kullanım sınırına ulaşmış.';

  const avatarMarkup = isImageUrl
    ? `<img src="${escapeHtml(rawIcon)}" alt="${escapeHtml(params.serverName)}" class="srv-img" />`
    : `<span class="srv-emoji">${escapeHtml(rawIcon || params.serverName.slice(0, 2).toUpperCase() || '💬')}</span>`;

  const actionMarkup = params.valid
    ? `<div class="actions">
        <a class="btn primary" href="${escapeHtml(webJoinHref)}">Çakma Web'de Katıl</a>
        <a class="btn secondary" href="${escapeHtml(appDeepHref)}">Uygulamada Aç</a>
      </div>`
    : `<div class="actions">
        <a class="btn primary" href="/">Çakma Ana Sayfaya Dön</a>
      </div>`;

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(titleText)}</title>
  <meta name="description" content="${escapeHtml(descText)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Çakma" />
  <meta property="og:title" content="${escapeHtml(titleText)}" />
  <meta property="og:description" content="${escapeHtml(descText)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(ogImageUrl)}" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${escapeHtml(titleText)}" />
  <meta name="twitter:description" content="${escapeHtml(descText)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at top, #1b2838 0%, #0b0f17 65%, #06090e 100%);
      color: #f3f6fb;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: rgba(19, 25, 36, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 20px;
      padding: 32px 28px;
      text-align: center;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    }
    .badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #5eead4;
      background: rgba(94, 234, 212, 0.12);
      border: 1px solid rgba(94, 234, 212, 0.25);
      padding: 4px 10px;
      border-radius: 999px;
      margin-bottom: 18px;
    }
    .badge.invalid {
      color: #fca5a5;
      background: rgba(248, 113, 113, 0.12);
      border-color: rgba(248, 113, 113, 0.28);
    }
    .avatar {
      width: 84px;
      height: 84px;
      margin: 0 auto 16px;
      border-radius: 22px;
      background: linear-gradient(135deg, #2563eb, #0d9488);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      font-size: 36px;
      font-weight: 800;
      box-shadow: 0 10px 24px rgba(13, 148, 136, 0.28);
    }
    .srv-img { width: 100%; height: 100%; object-fit: cover; }
    h1 { font-size: 22px; line-height: 1.3; margin-bottom: 10px; color: #ffffff; }
    p { font-size: 14px; line-height: 1.55; color: #a7b4c8; margin-bottom: 18px; }
    .meta {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: #cbd5e1;
      background: rgba(255, 255, 255, 0.05);
      padding: 6px 12px;
      border-radius: 10px;
      margin-bottom: 22px;
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; }
    .actions { display: flex; flex-direction: column; gap: 10px; }
    .btn {
      display: block;
      width: 100%;
      padding: 13px 16px;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 700;
      text-decoration: none;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }
    .btn:hover { transform: translateY(-1px); opacity: 0.95; }
    .btn.primary { background: linear-gradient(135deg, #10b981, #059669); color: #052e16; }
    .btn.secondary { background: rgba(255, 255, 255, 0.08); color: #e2e8f0; border: 1px solid rgba(255, 255, 255, 0.12); }
    .code-foot { margin-top: 18px; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge ${params.valid ? '' : 'invalid'}">${params.valid ? 'SUNUCU DAVETİ' : 'DAVET GEÇERSİZ'}</div>
    <div class="avatar">${avatarMarkup}</div>
    <h1>${escapeHtml(params.valid ? params.serverName : 'Davet Bulunamadı')}</h1>
    <p>${escapeHtml(descText)}</p>
    ${
      params.valid
        ? `<div class="meta"><span class="dot"></span><span>${params.memberCount} üye toplulukta</span></div>`
        : ''
    }
    ${actionMarkup}
    <div class="code-foot">Davet Kodu: ${escapeHtml(params.inviteCode || '—')}</div>
  </main>
</body>
</html>`;
}

export function registerInviteLandingRoute(
  app: Express,
  deps: {
    getServers: () => Server[];
    getPublicBaseUrl?: (req: Request) => string;
  }
): void {
  app.get('/invite/:code', (req: Request, res: Response) => {
    const rawCode = String(req.params.code || '').trim();
    const resolved = resolveInviteTarget(deps.getServers(), rawCode);
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
    const host = req.get('host') || '';
    const derivedBaseUrl = host ? `${proto}://${host}` : '';
    const baseUrl = deps.getPublicBaseUrl ? deps.getPublicBaseUrl(req) : derivedBaseUrl;

    const srv = resolved.server;
    const html = renderInviteLandingHtml({
      inviteCode: resolved.inviteCode || rawCode,
      serverName: srv?.name || 'Çakma Sunucusu',
      description:
        srv?.description ||
        (srv ? `${srv.name} ses ve sohbet topluluğuna katıl.` : 'Bu davet bağlantısı geçersiz veya süresi dolmuş.'),
      icon: srv?.icon,
      memberCount: Array.isArray(srv?.members) ? srv.members.length : 0,
      valid: resolved.valid,
      reason: resolved.reason,
      baseUrl,
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(resolved.valid ? 200 : 404).send(html);
  });
}
