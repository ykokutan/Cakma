import cors from 'cors';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type { AuditLog } from '../types.js';
import type { createAuthMiddlewares } from '../utils/adminAuth.js';
import { createCorsOptionsDelegate } from '../utils/corsConfig.js';
import { createRequestIdMiddleware, logger, type RequestWithId } from '../utils/logger.js';
import { setAuthCookieSchema, validateBody } from '../validation/index.js';
import { ALLOWED_ORIGINS } from './appDefaults.js';

export function registerHttpSecurityAndRateLimit(app: express.Express): Map<string, { count: number; resetAt: number }> {
  app.use(createRequestIdMiddleware());

  app.use((_req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net https://unpkg.com https://www.youtube.com https://s.ytimg.com; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https: http:; connect-src 'self' data: blob: https: http: wss: ws:; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://open.spotify.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
    );
    res.setHeader('Permissions-Policy', 'geolocation=(), payment=(), usb=(), camera=(self), microphone=(self)');
    next();
  });

  app.use(cors(createCorsOptionsDelegate(ALLOWED_ORIGINS)));

  const apiRateLimits = new Map<string, { count: number; resetAt: number }>();
  app.use('/api', (req, res, next) => {
    if (req.method === 'OPTIONS') return next();
    const fwd = req.headers['x-forwarded-for'];
    const ip =
      process.env.TRUST_PROXY === 'true' && typeof fwd === 'string'
        ? fwd.split(',')[0].trim()
        : req.socket?.remoteAddress || req.ip || 'unknown';
    const now = Date.now();
    const entry = apiRateLimits.get(ip);
    if (!entry || now >= entry.resetAt) {
      apiRateLimits.set(ip, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    const maxApiReqPerMin = Math.max(300, parseInt(process.env.API_RATE_LIMIT_MAX || '300', 10) || 300);
    entry.count += 1;
    if (entry.count > maxApiReqPerMin) {
      return res.status(429).json({ success: false, error: 'Çok fazla istek gönderildi. Lütfen kısa süre sonra tekrar deneyin.' });
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  return apiRateLimits;
}

export function registerAuthCookieAndSiemRoutes(
  app: express.Express,
  deps: {
    verifySessionToken: (token: string) => string | null;
    requireAdminPermission: ReturnType<typeof createAuthMiddlewares>['requireAdminPermission'];
    auditLogs: AuditLog[];
  }
): void {
  app.post('/api/auth/set-cookie', validateBody(setAuthCookieSchema), (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const verified = deps.verifySessionToken(token);
    if (!verified) {
      return res.status(401).json({ success: false, error: 'Geçersiz oturum tokeni.' });
    }
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const attrs = [
      `cakma_session=${encodeURIComponent(token)}`,
      'HttpOnly',
      'SameSite=Lax',
      'Path=/',
      'Max-Age=604800',
      ...(isHttps ? ['Secure'] : []),
    ];
    res.setHeader('Set-Cookie', attrs.join('; '));
    return res.json({ success: true });
  });

  app.post('/api/auth/logout', (req, res) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const attrs = [
      'cakma_session=',
      'HttpOnly',
      'SameSite=Lax',
      'Path=/',
      'Max-Age=0',
      ...(isHttps ? ['Secure'] : []),
    ];
    res.setHeader('Set-Cookie', attrs.join('; '));
    return res.json({ success: true });
  });

  app.get('/api/admin/audit/siem', deps.requireAdminPermission('manage_system_config'), (req, res) => {
    const format = req.query.format === 'json' ? 'json' : 'jsonl';
    const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 500));
    const records = deps.auditLogs.slice(0, limit).map((l) => ({
      service: 'cakma',
      id: l.id,
      timestamp: l.timestamp,
      action: l.action,
      details: l.details,
      type: l.type,
    }));
    if (format === 'json') {
      return res.json({ ok: true, count: records.length, events: records });
    }
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="cakma-siem-audit.jsonl"');
    return res.send(records.map((r) => JSON.stringify(r)).join('\n') + (records.length ? '\n' : ''));
  });
}

export function registerStaticDownloadsAndErrorHandler(app: express.Express, baseDir: string): void {
  const downloadsDirCandidates = [
    path.resolve(baseDir, '../../downloads'),
    path.resolve(baseDir, '../downloads'),
    path.resolve(process.cwd(), 'downloads'),
    path.resolve(process.cwd(), '../downloads'),
  ];

  let activeDownloadsDir: string | null = null;
  for (const cand of downloadsDirCandidates) {
    if (fs.existsSync(cand)) {
      activeDownloadsDir = cand;
      break;
    }
  }

  if (activeDownloadsDir) {
    app.use(
      '/downloads',
      express.static(activeDownloadsDir, {
        setHeaders: (res, filePath) => {
          if (filePath.toLowerCase().endsWith('.apk')) {
            res.setHeader('Content-Type', 'application/vnd.android.package-archive');
            res.setHeader('Content-Disposition', 'attachment; filename="Cakma.apk"');
          }
        },
      })
    );
    logger.info(`[İndirmeler] Masaüstü/Mobil paketleri yayında: ${activeDownloadsDir}`);
  }

  const clientDistCandidates = [
    path.resolve(baseDir, '../../client/dist'),
    path.resolve(baseDir, '../client/dist'),
    path.resolve(baseDir, '../public'),
    path.resolve(process.cwd(), 'client/dist'),
    path.resolve(process.cwd(), '../client/dist'),
  ];

  let activeStaticDir: string | null = null;
  for (const cand of clientDistCandidates) {
    if (fs.existsSync(cand) && fs.existsSync(path.join(cand, 'index.html'))) {
      activeStaticDir = cand;
      break;
    }
  }

  if (activeStaticDir) {
    app.use(express.static(activeStaticDir));
    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api') ||
        req.path.startsWith('/socket.io') ||
        req.path.startsWith('/downloads') ||
        req.path.startsWith('/uploads')
      ) {
        return next();
      }
      res.sendFile(path.join(activeStaticDir!, 'index.html'));
    });
    logger.info(`[Web Arayüzü] Statik React arayüzü tek port üzerinden yayında: ${activeStaticDir}`);
  } else {
    logger.warn(`[Web Arayüzü] 'client/dist' bulunamadı! 'client' klasöründe 'npm run build' çalıştırın.`);
    app.get('/', (_req, res) => {
      res.send(`
      <!DOCTYPE html>
      <html lang="tr">
      <head><meta charset="UTF-8"><title>Discord Clone Backend</title>
      <style>body { font-family: sans-serif; background: #121318; color: #dbdee1; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; } .card { background: #1c1d24; padding: 2rem; border-radius: 12px; text-align: center; }</style>
      </head>
      <body>
        <div class="card">
          <h2>⚠️ Web Arayüzü Henüz Derlenmemiş</h2>
          <p>client/dist klasörü bulunamadı. Lütfen 'npm run build' komutu ile derleyin.</p>
        </div>
      </body>
      </html>
    `);
    });
  }

  app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const reqId = (req as RequestWithId).requestId;
    logger.error('UNHANDLED_HTTP_ERROR', {
      requestId: reqId,
      method: req.method,
      path: req.path,
      error: err instanceof Error ? err.message : String(err),
    });
    if (res.headersSent) return;
    res.status(500).json({
      success: false,
      error: 'Sunucu içi hata oluştu.',
      ...(reqId ? { requestId: reqId } : {}),
    });
  });
}
