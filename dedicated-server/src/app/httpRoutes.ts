import cors from 'cors';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { registerDedicatedParityRoutes } from '../parityFeatures.js';
import { normalizeDedicatedAntiRaidConfig } from '../parityHelpers.js';
import { getDedicatedStorageEngineName } from '../storage.js';
import type { DedicatedRuntimeConfig, DedicatedServerContext } from '../types.js';
import { logger } from '../utils/logger.js';
import {
  dedicatedRevokeLicenseBodySchema,
  dedicatedTranslateBodySchema,
  validateBody,
} from '../validation/index.js';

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

const DEDICATED_TRANSLATE_LANGS = new Set([
  'tr', 'en', 'de', 'ru', 'fr', 'es', 'ar', 'ja', 'ko', 'zh', 'it', 'pt', 'auto',
]);

export function createDedicatedCorsMiddleware(config: DedicatedRuntimeConfig, masterServerUrl: string) {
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
    const mOrigin = new URL(masterServerUrl).origin;
    if (!defaultAllowedOrigins.includes(mOrigin)) defaultAllowedOrigins.push(mOrigin);
  } catch {}

  const envOrigins = [process.env.CORS_ALLOWED_ORIGINS, process.env.ALLOWED_ORIGINS]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const configOrigins = Array.isArray(config.allowedOrigins)
    ? config.allowedOrigins.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const allowedOriginsSet = new Set([...defaultAllowedOrigins, ...envOrigins, ...configOrigins]);
  const allowAllOrigins = Boolean(config.allowAllOrigins === true || process.env.ALLOW_ALL_ORIGINS === 'true');
  const corsWarnedAt = new Map<string, number>();

  function warnBlockedCors(origin: string, host?: string): void {
    const now = Date.now();
    const prev = corsWarnedAt.get(origin) || 0;
    if (now - prev < 60_000) return;
    if (corsWarnedAt.size >= 500) {
      const first = corsWarnedAt.keys().next().value;
      if (first) corsWarnedAt.delete(first);
    }
    corsWarnedAt.set(origin, now);
    logger.warn(`[CORS] Engellenen origin: ${origin}${host ? ` (host=${host})` : ''}`);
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

  return expressCorsDelegate;
}

export function registerDedicatedHttpMiddleware(
  app: express.Express,
  expressCorsDelegate: cors.CorsOptionsDelegate
): void {
  app.use((_req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: http: https:; media-src 'self' data: blob: http: https:; connect-src 'self' data: blob: ws: wss: http: https: https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net https://unpkg.com; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://open.spotify.com; frame-ancestors 'none';"
    );
    next();
  });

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
}

export function registerDedicatedHttpRoutes(app: express.Express, ctx: DedicatedServerContext): void {
  const { config, license, connectedUsers, registeredAccounts, serverChannels, messages, dedicatedWebhooks, uploadsDir } = ctx;

  app.get('/', (_req, res) => {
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
    const totalMessages = Object.values(messages).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
    res.json({
      ok: true,
      serverName: config.serverName,
      version: '4.0.7',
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
    const tokUser = ctx.extractDedicatedToken(req);
    const uname = tokUser ? ctx.verifyDedicatedToken(tokUser) : null;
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

  app.post('/api/translate', express.json({ limit: '64kb' }), validateBody(dedicatedTranslateBodySchema), async (req, res) => {
    const token = ctx.extractDedicatedToken(req);
    const verifiedUser = token ? ctx.verifyDedicatedToken(token) : null;
    if (!verifiedUser) {
      return res.status(401).json({ ok: false, error: 'Çeviri için oturum doğrulaması gereklidir.' });
    }
    const rawText = String(req.body.text || '').trim();
    const targetLang = String(req.body.targetLang || 'tr').trim().toLowerCase();
    const sourceLang = String(req.body.sourceLang || 'auto').trim().toLowerCase();
    if (!DEDICATED_TRANSLATE_LANGS.has(targetLang) || targetLang === 'auto') {
      return res.status(400).json({ ok: false, error: 'Geçersiz hedef dil.' });
    }
    const normalizedSource = DEDICATED_TRANSLATE_LANGS.has(sourceLang) ? sourceLang : 'auto';
    try {
      const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
        normalizedSource
      )}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(rawText)}`;
      const upstream = await fetch(gtxUrl, {
        headers: { 'User-Agent': 'CakmaDedicated/4.0.7' },
        signal: AbortSignal.timeout(5000),
      });
      if (!upstream.ok) {
        return res.status(502).json({ ok: false, error: 'Çeviri servisine ulaşılamadı.' });
      }
      const json = (await upstream.json().catch(() => null)) as unknown[] | null;
      const segments = Array.isArray(json?.[0]) ? (json[0] as unknown[]) : [];
      const translatedText = segments
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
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
      if (fs.existsSync(uploadsDir)) {
        for (const name of fs.readdirSync(uploadsDir)) {
          const full = path.join(uploadsDir, name);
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

  app.post('/api/upload/stream', express.raw({ type: '*/*', limit: '25mb' }), async (req, res) => {
    const token = ctx.extractDedicatedToken(req);
    const verifiedUser = token ? ctx.verifyDedicatedToken(token) : null;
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
    const destPath = path.join(uploadsDir, storedName);
    await fs.promises.mkdir(uploadsDir, { recursive: true });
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
  });

  app.get('/uploads/:filename', (req, res) => {
    const token = ctx.extractDedicatedToken(req);
    const queryMt = typeof req.query?.mt === 'string' ? req.query.mt.trim() : '';
    const authorized = (token && ctx.verifyDedicatedToken(token)) || (queryMt && ctx.verifyDedicatedToken(queryMt));
    if (!authorized) {
      return res.status(401).json({ ok: false, error: 'Bu dosyayı görüntülemek için oturum açmalısınız.' });
    }
    const safeName = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      return res.status(400).json({ ok: false, error: 'Geçersiz dosya adı.' });
    }
    const filePath = path.join(uploadsDir, safeName);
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

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    let content = typeof body.content === 'string' ? body.content.trim() : '';
    const repository =
      body.repository && typeof body.repository === 'object' ? (body.repository as Record<string, unknown>) : null;
    if (!content && Array.isArray(body.commits) && repository?.full_name) {
      const repo = String(repository.full_name);
      content = `📦 **[${repo}]** ${body.commits.length} yeni commit pushlandı.`;
    } else if (!content && Array.isArray(body.embeds) && body.embeds[0] && typeof body.embeds[0] === 'object') {
      const emb = body.embeds[0] as Record<string, unknown>;
      content = [
        typeof emb.title === 'string' && emb.title ? `**${emb.title}**` : '',
        typeof emb.description === 'string' ? emb.description : '',
      ]
        .filter(Boolean)
        .join('\n');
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
    ctx.persistDedicatedState();
    ctx.io.emit('new_message', msg);
    res.json({ success: true, messageId: msg.id });
  });

  app.post('/api/servers/:serverId/anti-raid', (req, res) => {
    const token = ctx.extractDedicatedToken(req);
    const username = token ? ctx.verifyDedicatedToken(token) : null;
    const acc = username ? registeredAccounts.get(username.toLowerCase()) : undefined;
    if (!acc || acc.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'Raid kalkanı ayarları için yönetici yetkisi gerekir.' });
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (body.config && typeof body.config === 'object') {
      ctx.setAntiRaidConfig(normalizeDedicatedAntiRaidConfig(body.config as Record<string, unknown>));
    }
    const curCfg = ctx.getAntiRaidConfig();
    if (typeof body.manualLockdown === 'boolean') {
      const mins = Number(body.lockdownDurationMinutes) || curCfg.lockdownDurationMinutes || 15;
      ctx.setRaidLockdownUntil(body.manualLockdown ? Date.now() + mins * 60_000 : null);
    }
    ctx.persistDedicatedState();
    const updated = ctx.buildDedicatedServerPayload();
    ctx.io.emit('server_updated', updated);
    ctx.io.emit('servers_updated', [updated]);
    return res.json({ ok: true, antiRaidConfig: ctx.getAntiRaidConfig(), raidLockdownUntil: ctx.getRaidLockdownUntil() });
  });

  app.post('/api/license/revoked', validateBody(dedicatedRevokeLicenseBodySchema), (req, res) => {
    const providedKey = String(req.body?.licenseKey || req.headers['x-license-key'] || '').trim();
    const expectedKey = String(config.licenseKey || '').trim();
    const providedDigest = crypto.createHash('sha256').update(providedKey).digest();
    const expectedDigest = crypto.createHash('sha256').update(expectedKey).digest();
    if (!providedKey || !expectedKey || !crypto.timingSafeEqual(providedDigest, expectedDigest)) {
      return res.status(401).json({ success: false, error: 'Yetkisiz iptal sinyali: Geçersiz lisans anahtarı.' });
    }
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
    res.json({ success: true, message: 'Revocation signal received. Shutting down...' });
    ctx.shutdownDueToLicenseRevocation(reason || 'Sistem yöneticisi tarafından lisans iptal edildi.');
  });

  registerDedicatedParityRoutes(app, {
    getServerName: () => String(config.serverName || 'Çakma Dedicated'),
    getVersion: () => '4.0.7',
    getStorageEngine: () => getDedicatedStorageEngineName(),
    getOnlineCount: () => connectedUsers.size,
    getMaxSlots: () => Number(license.maxSlots || 50),
    authenticateRequest: (req) => {
      const tok = ctx.extractDedicatedToken(req);
      const uname = tok ? ctx.verifyDedicatedToken(tok) : null;
      if (!uname) return null;
      const acc = registeredAccounts.get(uname.toLowerCase());
      return acc ? { username: acc.username, role: acc.role } : null;
    },
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error('[HTTP Error]', { error: err instanceof Error ? err.message : String(err) });
    if (res.headersSent) return;
    res.status(500).json({ success: false, error: 'Sunucu içi hata oluştu.' });
  });
}
