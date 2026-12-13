import express, { type Express, type RequestHandler } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { sqliteStore, type SystemConfig } from '../storage.js';
import {
  buildAwsSigV4PresignedGetUrl,
  fetchBufferFromS3,
  resolveEffectiveMediaS3Config,
  uploadBufferToS3,
} from '../utils/s3BackupUploader.js';
import { collectProtectedMediaUrls } from '../utils/uploadCleaner.js';
import { validateAttachmentSafety } from '../utils/security.js';
import { logger } from '../utils/logger.js';
import { AuthenticatedRequest, extractSessionToken } from '../utils/adminAuth.js';
import type { CloudSyncContext } from './cloudSyncAndEvents.js';

export function computeUploadsDirectoryStats(dir: string): { totalBytes: number; fileCount: number } {
  if (!fs.existsSync(dir)) return { totalBytes: 0, fileCount: 0 };
  let totalBytes = 0;
  let fileCount = 0;
  try {
    for (const name of fs.readdirSync(dir)) {
      try {
        const st = fs.statSync(path.join(dir, name));
        if (st.isFile()) {
          totalBytes += st.size;
          fileCount += 1;
        }
      } catch {}
    }
  } catch {}
  return { totalBytes, fileCount };
}

const SAFE_UPLOAD_EXTS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif',
  'mp3', 'wav', 'ogg', 'webm', 'mp4',
  'pdf', 'txt', 'csv', 'json', 'zip', 'rar', '7z',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'md',
]);

const INLINE_MEDIA_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.webm': 'audio/webm',
  '.mp4': 'video/mp4',
};

interface ChunkedUploadSession {
  uploadId: string;
  ownerLower: string;
  ownerUsername: string;
  ownerRole: string;
  fileName: string;
  mimeType: string;
  totalSize: number;
  totalChunks: number;
  sha256?: string;
  chunkDir: string;
  received: Set<number>;
  createdAt: number;
}

export function registerCloudUploadsRoutes(params: {
  app: Express;
  context?: CloudSyncContext;
  uploadsDir: string;
  ensureUploadsDir: () => void;
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
}): void {
  const { app, context, uploadsDir, ensureUploadsDir, requireAuth, requireAdmin } = params;

  const uploadQuotaMap = new Map<string, { countWindowStart: number; count: number; bytesWindowStart: number; bytes: number }>();
  if (context) {
    const quotaPruner = setInterval(() => {
      const now = Date.now();
      for (const [k, q] of uploadQuotaMap.entries()) {
        if (now - q.bytesWindowStart > 3600_000 && now - q.countWindowStart > 600_000) uploadQuotaMap.delete(k);
      }
    }, 10 * 60_000);
    quotaPruner.unref?.();
  }

  const persistVerifiedUpload = async (up: {
    name: string;
    mimeType: string;
    buffer: Buffer;
    username: string;
    role: string;
  }): Promise<
    | { ok: true; attachment: { id: string; name: string; size: number; type: string; url: string } }
    | { ok: false; status: number; error: string }
  > => {
    const cleanName = up.name.trim();
    const maxMb = context?.getMaxUploadSizeMb ? context.getMaxUploadSizeMb() : 5;
    const safety = validateAttachmentSafety({ name: cleanName, size: up.buffer.length, type: up.mimeType }, maxMb);
    if (!safety.ok) return { ok: false, status: 400, error: safety.error || 'Dosya güvenlik kontrolünden geçemedi.' };

    const now = Date.now();
    const uKey = up.username.toLowerCase();
    const q = uploadQuotaMap.get(uKey) || { countWindowStart: now, count: 0, bytesWindowStart: now, bytes: 0 };
    if (now - q.countWindowStart > 600_000) {
      q.countWindowStart = now;
      q.count = 0;
    }
    if (now - q.bytesWindowStart > 3600_000) {
      q.bytesWindowStart = now;
      q.bytes = 0;
    }
    const maxCount = up.role === 'admin' ? 100 : 20;
    const maxHourlyBytes = (up.role === 'admin' ? 500 : 100) * 1024 * 1024;
    if (q.count + 1 > maxCount) return { ok: false, status: 429, error: '10 dakikalık dosya yükleme limitine ulaştınız. Lütfen biraz bekleyin.' };
    if (q.bytes + up.buffer.length > maxHourlyBytes) return { ok: false, status: 429, error: 'Saatlik yükleme kotanız doldu. Lütfen daha sonra tekrar deneyin.' };

    const rawExt = path.extname(cleanName).toLowerCase().replace(/^\./, '');
    const ext = SAFE_UPLOAD_EXTS.has(rawExt) ? rawExt : 'bin';
    const isVideoUpload = up.mimeType.toLowerCase().startsWith('video/');
    const storedName = `${isVideoUpload ? 'upl-vid' : 'upl'}-${Date.now()}-${crypto.randomBytes(16).toString('hex')}.${ext}`;

    const sysCfg = context?.getSystemConfig?.();
    const s3Media = resolveEffectiveMediaS3Config(sysCfg);
    if (s3Media.enabled && up.buffer.length >= s3Media.minSizeBytes) {
      const objectKey = `${s3Media.prefix}${storedName}`;
      const s3Res = await uploadBufferToS3({
        endpoint: s3Media.endpoint,
        bucket: s3Media.bucket,
        region: s3Media.region,
        accessKeyId: s3Media.accessKeyId,
        secretAccessKey: s3Media.secretAccessKey,
        objectKey,
        body: up.buffer,
        contentType: up.mimeType,
      });
      if (s3Res.ok) {
        const s3Idx = context?.getS3UploadsIndex?.();
        if (s3Idx) {
          s3Idx[storedName] = {
            objectKey,
            mimeType: up.mimeType.slice(0, 120),
            size: up.buffer.length,
            createdAt: new Date().toISOString(),
          };
          context?.saveS3UploadsIndex?.();
        }
        q.count += 1;
        q.bytes += up.buffer.length;
        uploadQuotaMap.set(uKey, q);
        context?.addAuditLog?.(
          'BULUT_MEDYA_YUKLENDI',
          `${up.username} S3/R2 bulutuna dosya yükledi: ${cleanName} (${up.buffer.length} B -> ${objectKey})`,
          'info'
        );
        return {
          ok: true,
          attachment: {
            id: `att-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
            name: cleanName.slice(0, 140),
            size: up.buffer.length,
            type: up.mimeType.slice(0, 120),
            url: `/uploads/${storedName}`,
          },
        };
      }
      logger.warn('[S3 Medya] S3 yükleme başarısız, yerel diske düşülüyor', { error: s3Res.error });
    }

    const maxDiskMb = Math.max(0.01, context?.maxUploadsDiskMb ?? (Number(process.env.MAX_UPLOADS_DISK_MB) || 2048));
    const maxDiskBytes = Math.floor(maxDiskMb * 1024 * 1024);
    const diskStats = computeUploadsDirectoryStats(uploadsDir);
    if (diskStats.totalBytes + up.buffer.length > maxDiskBytes) {
      return { ok: false, status: 507, error: 'Sunucu dosya depolama kotası doldu.' };
    }

    try {
      ensureUploadsDir();
      await fs.promises.writeFile(path.join(uploadsDir, storedName), up.buffer);
    } catch (err) {
      logger.error('[Upload] Dosya yazılamadı', { err });
      return { ok: false, status: 500, error: 'Dosya sunucuya kaydedilemedi.' };
    }

    q.count += 1;
    q.bytes += up.buffer.length;
    uploadQuotaMap.set(uKey, q);
    context?.addAuditLog?.('DOSYA_YUKLENDI', `${up.username} diske dosya yükledi: ${cleanName} (${up.buffer.length} B)`, 'info');
    return {
      ok: true,
      attachment: {
        id: `att-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        name: cleanName.slice(0, 140),
        size: up.buffer.length,
        type: up.mimeType.slice(0, 120),
        url: `/uploads/${storedName}`,
      },
    };
  };

  app.post('/api/upload', requireAuth, express.json({ limit: '35mb' }), async (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const { name, type, dataUrl } = (req.body || {}) as { name?: unknown; type?: unknown; dataUrl?: unknown };
    if (typeof name !== 'string' || typeof dataUrl !== 'string' || !name.trim() || !dataUrl) {
      return res.status(400).json({ ok: false, error: 'Geçersiz dosya yükleme isteği.' });
    }
    const match = dataUrl.match(/^data:([^;,]+)(?:;[^,]+)*;base64,(.+)$/);
    if (!match) return res.status(400).json({ ok: false, error: 'Desteklenmeyen veri formatı (Base64 bekleniyor).' });
    const mimeType = typeof type === 'string' && type.trim() ? type.trim() : match[1];
    const result = await persistVerifiedUpload({
      name,
      mimeType,
      buffer: Buffer.from(match[2], 'base64'),
      username: authUser.username,
      role: authUser.role,
    });
    if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
    return res.json({ ok: true, attachment: result.attachment });
  });

  app.post('/api/upload/stream', requireAuth, express.raw({ type: 'application/octet-stream', limit: '35mb' }), async (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const rawNameHeader = String(req.headers['x-file-name'] || '').trim();
    let decodedName: string;
    try {
      decodedName = decodeURIComponent(rawNameHeader);
    } catch {
      decodedName = rawNameHeader;
    }
    if (!decodedName || !Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ ok: false, error: 'Geçersiz ikili dosya yükleme isteği.' });
    }
    const mimeType = String(req.headers['x-file-type'] || '').trim() || 'application/octet-stream';
    const result = await persistVerifiedUpload({
      name: decodedName,
      mimeType,
      buffer: req.body,
      username: authUser.username,
      role: authUser.role,
    });
    if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
    return res.json({ ok: true, attachment: result.attachment });
  });

  const chunkedSessions = new Map<string, ChunkedUploadSession>();
  const CHUNK_PART_BYTES = 1024 * 1024;
  if (context) {
    const chunkPruner = setInterval(() => {
      const cutoff = Date.now() - 60 * 60_000;
      for (const [id, sess] of chunkedSessions.entries()) {
        if (sess.createdAt < cutoff) {
          chunkedSessions.delete(id);
          fs.promises.rm(sess.chunkDir, { recursive: true, force: true }).catch(() => {});
        }
      }
    }, 10 * 60_000);
    chunkPruner.unref?.();
  }

  app.post('/api/upload/chunked/init', requireAuth, express.json({ limit: '64kb' }), async (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const { fileName, mimeType, totalSize, totalChunks, sha256 } = (req.body || {}) as Record<string, unknown>;
    const cleanName = typeof fileName === 'string' ? fileName.trim() : '';
    const sizeNum = Number(totalSize);
    const chunksNum = Number(totalChunks);
    const cleanMime = typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim() : 'application/octet-stream';
    if (!cleanName || !Number.isFinite(sizeNum) || sizeNum <= 0 || !Number.isInteger(chunksNum) || chunksNum < 1 || chunksNum > 512) {
      return res.status(400).json({ ok: false, error: 'Geçersiz parçalı yükleme başlangıcı.' });
    }
    const maxMb = context?.getMaxUploadSizeMb ? context.getMaxUploadSizeMb() : 5;
    const safety = validateAttachmentSafety({ name: cleanName, size: sizeNum, type: cleanMime }, maxMb);
    if (!safety.ok) return res.status(400).json({ ok: false, error: safety.error || 'Dosya güvenlik kontrolünden geçemedi.' });

    const uploadId = `chk-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const chunkDir = path.join(uploadsDir, '.chunks', uploadId);
    try {
      await fs.promises.mkdir(chunkDir, { recursive: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'Geçici parça klasörü oluşturulamadı.' });
    }

    chunkedSessions.set(uploadId, {
      uploadId,
      ownerLower: authUser.username.toLowerCase(),
      ownerUsername: authUser.username,
      ownerRole: authUser.role,
      fileName: cleanName,
      mimeType: cleanMime,
      totalSize: sizeNum,
      totalChunks: chunksNum,
      sha256: typeof sha256 === 'string' ? sha256.trim().toLowerCase() : undefined,
      chunkDir,
      received: new Set(),
      createdAt: Date.now(),
    });
    return res.json({ ok: true, uploadId, chunkSize: CHUNK_PART_BYTES, receivedChunks: [] });
  });

  app.put(
    '/api/upload/chunked/:uploadId/:chunkIndex',
    requireAuth,
    express.raw({ type: ['application/octet-stream', 'application/json'], limit: '4mb' }),
    async (req, res) => {
      const authUser = (req as AuthenticatedRequest).authUser!;
      const uploadId = String(req.params.uploadId || '').trim();
      const idx = Number(req.params.chunkIndex);
      const sess = chunkedSessions.get(uploadId);
      if (!sess || sess.ownerLower !== authUser.username.toLowerCase()) {
        return res.status(404).json({ ok: false, error: 'Parçalı yükleme oturumu bulunamadı.' });
      }
      if (!Number.isInteger(idx) || idx < 0 || idx >= sess.totalChunks) {
        return res.status(400).json({ ok: false, error: 'Geçersiz parça indeksi.' });
      }

      let partBuf: Buffer;
      if (Buffer.isBuffer(req.body)) {
        const ct = String(req.headers['content-type'] || '').toLowerCase();
        if (ct.includes('application/json')) {
          try {
            const parsed = JSON.parse(req.body.toString('utf8')) as { data?: string };
            partBuf = Buffer.from(String(parsed?.data || ''), 'base64');
          } catch {
            partBuf = Buffer.alloc(0);
          }
        } else {
          partBuf = req.body;
        }
      } else {
        partBuf = Buffer.alloc(0);
      }

      if (partBuf.length === 0) return res.status(400).json({ ok: false, error: 'Boş yükleme parçası.' });
      await fs.promises.writeFile(path.join(sess.chunkDir, `part-${idx}`), partBuf);
      sess.received.add(idx);
      return res.json({ ok: true, chunkIndex: idx, receivedChunks: Array.from(sess.received).sort((a, b) => a - b) });
    }
  );

  app.post('/api/upload/chunked/:uploadId/complete', requireAuth, async (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const uploadId = String(req.params.uploadId || '').trim();
    const sess = chunkedSessions.get(uploadId);
    if (!sess || sess.ownerLower !== authUser.username.toLowerCase()) {
      return res.status(404).json({ ok: false, error: 'Parçalı yükleme oturumu bulunamadı.' });
    }
    if (sess.received.size !== sess.totalChunks) {
      return res.status(400).json({
        ok: false,
        error: `Eksik parçalar var (${sess.received.size}/${sess.totalChunks}).`,
        receivedChunks: Array.from(sess.received).sort((a, b) => a - b),
      });
    }

    try {
      const parts: Buffer[] = [];
      for (let i = 0; i < sess.totalChunks; i++) parts.push(await fs.promises.readFile(path.join(sess.chunkDir, `part-${i}`)));
      const combined = Buffer.concat(parts);
      if (sess.sha256) {
        const digest = crypto.createHash('sha256').update(combined).digest('hex').toLowerCase();
        if (digest !== sess.sha256) return res.status(400).json({ ok: false, error: 'Dosya bütünlük (SHA-256) doğrulaması başarısız.' });
      }
      const result = await persistVerifiedUpload({
        name: sess.fileName,
        mimeType: sess.mimeType,
        buffer: combined,
        username: sess.ownerUsername,
        role: sess.ownerRole,
      });
      if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
      return res.json({ ok: true, attachment: result.attachment });
    } finally {
      chunkedSessions.delete(uploadId);
      fs.promises.rm(sess.chunkDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  app.get('/uploads/:filename', async (req, res) => {
    const sessionToken = extractSessionToken(req);
    const queryMt = typeof req.query?.mt === 'string' ? req.query.mt.trim() : '';
    const sessionUser =
      sessionToken && context?.verifySessionToken
        ? context.verifySessionToken(sessionToken)
        : sessionToken && context?.verifySessionTokenWithMeta
        ? (() => {
            const meta = context.verifySessionTokenWithMeta(sessionToken);
            if (!meta) return null;
            if (context.getAccount) {
              const acc = context.getAccount(meta.username.toLowerCase());
              if (!acc) return null;
              if (acc.isBanned && (!acc.bannedUntil || Date.now() < acc.bannedUntil)) return null;
              if (acc.minTokenIssuedAt && meta.iat < acc.minTokenIssuedAt) return null;
            }
            return meta.username;
          })()
        : null;
    const mediaUser = !sessionUser && queryMt && context?.verifyMediaToken ? context.verifyMediaToken(queryMt) : null;
    if (!sessionUser && !mediaUser) return res.status(401).json({ error: 'Bu dosyayı görüntülemek için oturum açmalısınız.' });

    const safeName = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) return res.status(400).json({ error: 'Geçersiz dosya adı' });
    const ext = path.extname(safeName).toLowerCase();
    const inlineMime = ext === '.webm' && safeName.startsWith('upl-vid-') ? 'video/webm' : INLINE_MEDIA_MIME[ext];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'private, max-age=3600');

    const filePath = path.join(uploadsDir, safeName);
    if (fs.existsSync(filePath)) {
      res.setHeader('Content-Type', inlineMime || 'application/octet-stream');
      res.setHeader('Content-Disposition', `${inlineMime ? 'inline' : 'attachment'}; filename="${safeName}"`);
      return res.sendFile(filePath);
    }

    const sysCfg = context?.getSystemConfig?.();
    const s3Media = resolveEffectiveMediaS3Config(sysCfg);
    const s3Record = context?.getS3UploadsIndex?.()?.[safeName];
    if (s3Media.endpoint && s3Media.bucket && s3Media.accessKeyId && s3Media.secretAccessKey && (s3Record || s3Media.enabled)) {
      const objectKey = s3Record?.objectKey || `${s3Media.prefix}${safeName}`;
      if (Boolean(req.headers.authorization) || req.query?.proxy === '1') {
        const fetched = await fetchBufferFromS3({
          endpoint: s3Media.endpoint,
          bucket: s3Media.bucket,
          region: s3Media.region,
          accessKeyId: s3Media.accessKeyId,
          secretAccessKey: s3Media.secretAccessKey,
          objectKey,
        });
        if (!fetched.ok || !fetched.buffer) return res.status(404).json({ error: 'Dosya S3/R2 bulutunda bulunamadı.' });
        res.setHeader('Content-Type', inlineMime || s3Record?.mimeType || fetched.contentType || 'application/octet-stream');
        res.setHeader('Content-Disposition', `${inlineMime ? 'inline' : 'attachment'}; filename="${safeName}"`);
        return res.send(fetched.buffer);
      }
      if (s3Media.publicBaseUrl) return res.redirect(302, `${s3Media.publicBaseUrl}/${objectKey.replace(/^\/+/, '')}`);
      const presigned = buildAwsSigV4PresignedGetUrl({
        endpoint: s3Media.endpoint,
        bucket: s3Media.bucket,
        region: s3Media.region,
        accessKeyId: s3Media.accessKeyId,
        secretAccessKey: s3Media.secretAccessKey,
        objectKey,
        expiresSeconds: 3600,
      });
      return res.redirect(302, presigned);
    }

    return res.status(404).json({ error: 'Dosya bulunamadı' });
  });

  app.post('/api/admin/test-media-s3', requireAdmin, async (_req, res) => {
    const sysCfg = context?.getSystemConfig?.();
    const s3Media = resolveEffectiveMediaS3Config({ ...(sysCfg || ({} as SystemConfig)), mediaS3Enabled: true });
    if (!s3Media.enabled) {
      return res.status(400).json({ ok: false, error: 'S3/R2 medya yapılandırması eksik (endpoint, bucket, access key ve secret key gerekli).' });
    }
    const probeKey = `${s3Media.prefix}_healthcheck_${Date.now()}.txt`;
    const upRes = await uploadBufferToS3({
      endpoint: s3Media.endpoint,
      bucket: s3Media.bucket,
      region: s3Media.region,
      accessKeyId: s3Media.accessKeyId,
      secretAccessKey: s3Media.secretAccessKey,
      objectKey: probeKey,
      body: Buffer.from(`cakma-media-s3-probe:${new Date().toISOString()}`, 'utf-8'),
      contentType: 'text/plain; charset=utf-8',
    });
    if (!upRes.ok) return res.status(400).json({ ok: false, error: upRes.error || 'S3/R2 test yüklemesi başarısız.' });
    const presignedUrl = buildAwsSigV4PresignedGetUrl({
      endpoint: s3Media.endpoint,
      bucket: s3Media.bucket,
      region: s3Media.region,
      accessKeyId: s3Media.accessKeyId,
      secretAccessKey: s3Media.secretAccessKey,
      objectKey: probeKey,
      expiresSeconds: 300,
    });
    return res.json({ ok: true, bucket: s3Media.bucket, key: probeKey, presignedSample: presignedUrl.slice(0, 90) + '...' });
  });

  app.get('/api/storage/usage', requireAuth, (_req, res) => {
    const stats = computeUploadsDirectoryStats(uploadsDir);
    const maxDiskMb = Math.max(0.01, context?.maxUploadsDiskMb ?? (Number(process.env.MAX_UPLOADS_DISK_MB) || 2048));
    const quotaBytes = Math.floor(maxDiskMb * 1024 * 1024);
    const usagePercent = Math.min(100, Math.round((stats.totalBytes / Math.max(1, quotaBytes)) * 1000) / 10);
    res.json({ ok: true, totalBytes: stats.totalBytes, fileCount: stats.fileCount, quotaBytes, usagePercent });
  });

  app.post('/api/storage/prune', requireAdmin, express.json({ limit: '64kb' }), (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawAgeDays = Number(body.maxAgeDays);
    const maxAgeDays = Number.isFinite(rawAgeDays) && rawAgeDays > 0 ? rawAgeDays : 30;
    const cutoffMs = Date.now() - maxAgeDays * 86_400_000;
    const targetFreeBytes = Math.max(0, Number(body.targetFreeBytes) || 0);
    const forceIncludeProtected = body.forceIncludeProtected === true;

    const protectedSet = forceIncludeProtected
      ? new Set<string>()
      : collectProtectedMediaUrls({
          accounts: context?.getAccounts?.(),
          servers: context?.getServers?.(),
          messagesMap: context?.getMessagesMap?.(),
          extraProtectedUrls: context?.getProtectedMediaUrls ? context.getProtectedMediaUrls() : sqliteStore.getPinnedAttachmentUrls(),
        });

    ensureUploadsDir();
    const fileItems: Array<{ fullPath: string; basename: string; size: number; mtimeMs: number }> = [];
    for (const name of fs.readdirSync(uploadsDir)) {
      const fullPath = path.join(uploadsDir, name);
      try {
        const st = fs.statSync(fullPath);
        if (st.isFile()) fileItems.push({ fullPath, basename: path.basename(fullPath), size: st.size, mtimeMs: st.mtimeMs });
      } catch {}
    }
    fileItems.sort((a, b) => a.mtimeMs - b.mtimeMs);

    let deletedCount = 0;
    let freedBytes = 0;
    for (const item of fileItems) {
      if (!forceIncludeProtected && protectedSet.has(item.basename)) continue;
      const shouldDeleteForAge = item.mtimeMs < cutoffMs;
      const shouldDeleteForSpace = targetFreeBytes > 0 && freedBytes < targetFreeBytes;
      if (!shouldDeleteForAge && !shouldDeleteForSpace) continue;
      try {
        fs.unlinkSync(item.fullPath);
        deletedCount += 1;
        freedBytes += item.size;
      } catch {}
    }

    const remaining = computeUploadsDirectoryStats(uploadsDir);
    if (deletedCount > 0) {
      context?.addAuditLog?.('DEPOLAMA_TEMIZLIGI', `${deletedCount} yükleme dosyası silindi (${freedBytes} B boşaltıldı).`, 'info');
    }
    res.json({ ok: true, deletedCount, freedBytes, remainingBytes: remaining.totalBytes });
  });
}
