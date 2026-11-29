import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type RequestHandler } from 'express';
import { summarizeConversation, type SummaryEntryInput } from '../utils/smartSummarizer.js';
import type { S3UploadRecord, SystemConfig } from '../storage.js';
import { fetchBufferFromS3, resolveEffectiveMediaS3Config } from '../utils/s3BackupUploader.js';

interface SummaryRoutesDeps {
  requireAuth: RequestHandler;
  getSystemConfig: () => SystemConfig;
  uploadsDir?: string;
  getS3UploadsIndex?: () => Record<string, S3UploadRecord>;
}

const MAX_TRANSCRIPT_CACHE = 200;
const serverTranscriptCache = new Map<string, string>();

function setBoundedTranscriptCache(key: string, val: string): void {
  if (serverTranscriptCache.has(key)) serverTranscriptCache.delete(key);
  else if (serverTranscriptCache.size >= MAX_TRANSCRIPT_CACHE) {
    const oldest = serverTranscriptCache.keys().next().value;
    if (oldest) serverTranscriptCache.delete(oldest);
  }
  serverTranscriptCache.set(key, val);
}

export function registerSummaryRoutes(app: Express, deps: SummaryRoutesDeps): void {
  const rateLimits = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/chat/summarize', deps.requireAuth, async (req, res) => {
    const authReq = req as typeof req & { authUsername?: string };
    const actorKey = String(authReq.authUsername || req.ip || 'anon').toLowerCase();
    const now = Date.now();
    const rl = rateLimits.get(actorKey);
    if (!rl || now >= rl.resetAt) {
      rateLimits.set(actorKey, { count: 1, resetAt: now + 60_000 });
    } else if (rl.count >= 15) {
      return res.status(429).json({ ok: false, error: 'Özetleme istek sınırı aşıldı.' });
    } else {
      rl.count += 1;
    }

    const rawEntries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const channelName = typeof req.body?.channelName === 'string' ? req.body.channelName.slice(0, 64) : undefined;
    const entries: SummaryEntryInput[] = rawEntries
      .slice(-120)
      .filter((e: unknown): e is SummaryEntryInput => Boolean(e && typeof e === 'object'))
      .map((e: any) => ({
        author: String(e.author || 'Kullanıcı').slice(0, 48),
        content: String(e.content || '').slice(0, 600),
        timestamp: typeof e.timestamp === 'string' ? e.timestamp : undefined,
      }));

    const fallback = summarizeConversation(entries, { channelName });
    const cfg = deps.getSystemConfig();
    const provider = cfg.aiSummaryProvider || 'builtin';
    const apiKey = (cfg.aiSummaryApiKey || '').trim();

    if ((provider === 'gemini' || provider === 'openai') && apiKey && entries.length >= 3) {
      const transcript = entries.map((e) => `${e.author}: ${e.content}`).join('\n').slice(0, 8000);
      const prompt = `Aşağıdaki Türkçe/İngilizce sohbet akışını özetle. Sadece kısa bir "headline" (1 cümle) ve en fazla 4 maddelik Türkçe "highlights" (yazar adı + özet cümle) içeren JSON döndür: {"headline": "...", "highlights": [{"author": "...", "text": "..."}]}\n\nSohbet:\n${transcript}`;

      try {
        let aiText = '';
        if (provider === 'gemini') {
          const model = encodeURIComponent((cfg.aiSummaryModel || 'gemini-2.0-flash').trim());
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(6000),
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
              }),
            }
          );
          if (resp.ok) {
            const json: any = await resp.json();
            aiText = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '');
          }
        } else {
          const resp = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            signal: AbortSignal.timeout(6000),
            body: JSON.stringify({
              model: (cfg.aiSummaryModel || 'gpt-4o-mini').trim(),
              temperature: 0.2,
              messages: [{ role: 'user', content: prompt }],
            }),
          });
          if (resp.ok) {
            const json: any = await resp.json();
            aiText = String(json?.choices?.[0]?.message?.content || '');
          }
        }

        if (aiText) {
          const jsonMatch = aiText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const highlights = Array.isArray(parsed.highlights)
              ? parsed.highlights
                  .slice(0, 5)
                  .map((h: any) => ({
                    author: String(h?.author || 'AI').slice(0, 48),
                    text: String(h?.text || '').slice(0, 260),
                  }))
                  .filter((h: any) => Boolean(h.text))
              : fallback.highlights;
            return res.json({
              ok: true,
              digest: {
                ...fallback,
                mode: provider,
                headline: typeof parsed.headline === 'string' && parsed.headline.trim()
                  ? parsed.headline.trim().slice(0, 220)
                  : fallback.headline,
                highlights: highlights.length > 0 ? highlights : fallback.highlights,
              },
            });
          }
        }
      } catch {
        // Fallback seamlessly to built-in summarizer
      }
    }

    return res.json({ ok: true, digest: fallback });
  });

  app.post('/api/chat/transcribe-audio', express.json({ limit: '6mb' }), deps.requireAuth, async (req, res) => {
    const authReq = req as typeof req & { authUsername?: string };
    const actorKey = `stt:${String(authReq.authUsername || req.ip || 'anon').toLowerCase()}`;
    const now = Date.now();
    const rl = rateLimits.get(actorKey);
    if (!rl || now >= rl.resetAt) {
      rateLimits.set(actorKey, { count: 1, resetAt: now + 60_000 });
    } else if (rl.count >= 12) {
      return res.status(429).json({ ok: false, fallbackToLocal: true, error: 'Ses çözümleme sınırı aşıldı.' });
    } else {
      rl.count += 1;
    }

    const cfg = deps.getSystemConfig();
    const provider = cfg.aiSummaryProvider || 'builtin';
    const apiKey = (cfg.aiSummaryApiKey || '').trim();
    if (!apiKey || (provider !== 'gemini' && provider !== 'openai')) {
      return res.json({ ok: false, fallbackToLocal: true });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      uploadFilename?: unknown;
      audioBase64?: unknown;
      mimeType?: unknown;
    };

    let audioBuf: Buffer | null = null;
    let safeMime = typeof body.mimeType === 'string' && /^audio\/[a-z0-9.+-]+$/i.test(body.mimeType.trim())
      ? body.mimeType.trim().toLowerCase()
      : 'audio/webm';

    const rawUploadName = typeof body.uploadFilename === 'string' ? path.basename(body.uploadFilename.trim()) : '';
    if (rawUploadName && /^[a-zA-Z0-9._-]+$/.test(rawUploadName)) {
      const uploadsDir = deps.uploadsDir ? path.resolve(deps.uploadsDir) : null;
      if (uploadsDir) {
        const filePath = path.join(uploadsDir, rawUploadName);
        if (fs.existsSync(filePath)) {
          try {
            const st = fs.statSync(filePath);
            if (st.isFile() && st.size > 0 && st.size <= 5 * 1024 * 1024) {
              audioBuf = await fs.promises.readFile(filePath);
            }
          } catch {}
        }
      }
      if (!audioBuf) {
        const s3Media = resolveEffectiveMediaS3Config(cfg);
        const s3Record = deps.getS3UploadsIndex?.()?.[rawUploadName];
        if (s3Media.endpoint && s3Media.bucket && s3Media.accessKeyId && s3Media.secretAccessKey && (s3Record || s3Media.enabled)) {
          const objectKey = s3Record?.objectKey || `${s3Media.prefix}${rawUploadName}`;
          const fetched = await fetchBufferFromS3({
            endpoint: s3Media.endpoint,
            bucket: s3Media.bucket,
            region: s3Media.region,
            accessKeyId: s3Media.accessKeyId,
            secretAccessKey: s3Media.secretAccessKey,
            objectKey,
          });
          if (fetched.ok && fetched.buffer && fetched.buffer.length <= 5 * 1024 * 1024) {
            audioBuf = fetched.buffer;
            if (s3Record?.mimeType) safeMime = s3Record.mimeType;
          }
        }
      }
    } else if (typeof body.audioBase64 === 'string' && body.audioBase64.length > 0 && body.audioBase64.length <= 6_500_000) {
      try {
        const decoded = Buffer.from(body.audioBase64, 'base64');
        if (decoded.length > 0 && decoded.length <= 4.8 * 1024 * 1024) {
          audioBuf = decoded;
        }
      } catch {}
    }

    if (!audioBuf || audioBuf.length === 0) {
      return res.json({ ok: false, fallbackToLocal: true });
    }

    const cacheKey = crypto.createHash('sha256').update(audioBuf).digest('hex');
    const cached = serverTranscriptCache.get(cacheKey);
    if (cached) {
      return res.json({ ok: true, text: cached, provider: 'cache' });
    }

    try {
      let text = '';
      if (provider === 'gemini') {
        const model = encodeURIComponent((cfg.aiSummaryModel || 'gemini-2.0-flash').trim());
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(12_000),
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: 'Bu ses kaydındaki konuşmayı kendi dilinde, ek açıklama veya yorum eklemeden birebir yazıya dök. Konuşma yoksa boş yanıt ver.' },
                    { inlineData: { mimeType: safeMime, data: audioBuf.toString('base64') } },
                  ],
                },
              ],
              generationConfig: { temperature: 0.1 },
            }),
          }
        );
        if (resp.ok) {
          const json: any = await resp.json();
          text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
        }
      } else {
        const form = new FormData();
        form.append('file', new Blob([new Uint8Array(audioBuf)], { type: safeMime }), 'voice.webm');
        form.append('model', 'whisper-1');
        const resp = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(12_000),
          body: form,
        });
        if (resp.ok) {
          const json: any = await resp.json();
          text = String(json?.text || '').trim();
        }
      }

      if (text) {
        setBoundedTranscriptCache(cacheKey, text);
        return res.json({ ok: true, text, provider });
      }
    } catch {
      // Seamless fallback to browser WASM Whisper
    }

    return res.json({ ok: false, fallbackToLocal: true });
  });
}
