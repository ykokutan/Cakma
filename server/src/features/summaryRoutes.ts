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

    const rawEntries: unknown[] = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const channelName = typeof req.body?.channelName === 'string' ? req.body.channelName.slice(0, 64) : undefined;
    const entries: SummaryEntryInput[] = rawEntries
      .slice(-120)
      .filter((e: unknown): e is Partial<SummaryEntryInput> => Boolean(e && typeof e === 'object'))
      .map((e: Partial<SummaryEntryInput>) => ({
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
            const json = (await resp.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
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
            const json = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
            aiText = String(json?.choices?.[0]?.message?.content || '');
          }
        }

        if (aiText) {
          const jsonMatch = aiText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]) as {
              headline?: unknown;
              highlights?: Array<{ author?: unknown; text?: unknown }>;
            };
            const highlights = Array.isArray(parsed.highlights)
              ? parsed.highlights
                  .slice(0, 5)
                  .map((h) => ({
                    author: String(h?.author || 'AI').slice(0, 48),
                    text: String(h?.text || '').slice(0, 260),
                  }))
                  .filter((h) => Boolean(h.text))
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
      language?: unknown;
    };

    const rawLang = typeof body.language === 'string' ? body.language.trim().toLowerCase() : 'tr';
    const safeLang = (['tr', 'en', 'de', 'ru', 'fr', 'auto'].includes(rawLang) ? rawLang : 'tr');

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

    const audioHash = crypto.createHash('sha256').update(audioBuf).digest('hex');
    const cacheKey = `${audioHash}:${safeLang}`;
    const cached = serverTranscriptCache.get(cacheKey);
    if (cached) {
      return res.json({ ok: true, text: cached, provider: 'cache' });
    }

    const langHintPromptMap: Record<string, string> = {
      tr: 'Türkçe konuşmayı birebir Türkçe yazıya dök; İngilizceye çevirme veya ek yorum yazma. Konuşma yoksa boş yanıt ver.',
      en: 'Transcribe the English speech verbatim without translation or extra commentary. Reply empty if there is no speech.',
      de: 'Transkribiere die deutsche Sprache wortwörtlich ohne Übersetzung oder Zusatzkommentar. Bei Stille leer antworten.',
      ru: 'Расшифруй русскую речь дословно без перевода и комментариев. Если речи нет, верни пустой ответ.',
      fr: 'Transcris la parole française mot pour mot sans traduction ni commentaire. Réponds vide s’il n’y a pas de parole.',
    };

    try {
      let text = '';
      if (provider === 'gemini') {
        const model = encodeURIComponent((cfg.aiSummaryModel || 'gemini-2.0-flash').trim());
        const promptText =
          langHintPromptMap[safeLang] ||
          'Bu ses kaydındaki konuşmayı kendi dilinde, ek açıklama veya yorum eklemeden birebir yazıya dök. Konuşma yoksa boş yanıt ver.';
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
                    { text: promptText },
                    { inlineData: { mimeType: safeMime, data: audioBuf.toString('base64') } },
                  ],
                },
              ],
              generationConfig: { temperature: 0.1 },
            }),
          }
        );
        if (resp.ok) {
          const json = (await resp.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
          text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
        }
      } else {
        const form = new FormData();
        form.append('file', new Blob([new Uint8Array(audioBuf)], { type: safeMime }), 'voice.webm');
        form.append('model', 'whisper-1');
        if (safeLang !== 'auto') {
          form.append('language', safeLang);
        }
        const resp = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(12_000),
          body: form,
        });
        if (resp.ok) {
          const json = (await resp.json()) as { text?: string };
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

  app.post('/api/chat/meeting-notes', express.json({ limit: '512kb' }), deps.requireAuth, async (req, res) => {
    const authReq = req as typeof req & { authUsername?: string };
    const actorKey = `mnotes:${String(authReq.authUsername || req.ip || 'anon').toLowerCase()}`;
    const now = Date.now();
    const rl = rateLimits.get(actorKey);
    if (!rl || now >= rl.resetAt) {
      rateLimits.set(actorKey, { count: 1, resetAt: now + 60_000 });
    } else if (rl.count >= 10) {
      return res.status(429).json({ ok: false, error: 'Toplantı notu istek sınırı aşıldı.' });
    } else {
      rl.count += 1;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      transcript?: unknown;
      channelName?: unknown;
      participants?: unknown;
    };
    const transcript = typeof body.transcript === 'string' ? body.transcript.trim().slice(0, 12_000) : '';
    if (!transcript) {
      return res.status(400).json({ ok: false, error: 'Döküm metni boş olamaz.' });
    }
    const channelName =
      typeof body.channelName === 'string' && body.channelName.trim()
        ? body.channelName.trim().slice(0, 64)
        : 'Ses Odası';
    const participants = Array.isArray(body.participants)
      ? body.participants
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .map((p) => p.trim().slice(0, 48))
          .slice(0, 32)
      : [];

    const cfg = deps.getSystemConfig();
    const provider = cfg.aiSummaryProvider || 'builtin';
    const apiKey = (cfg.aiSummaryApiKey || '').trim();

    if (apiKey && (provider === 'gemini' || provider === 'openai')) {
      const prompt = [
        `Aşağıdaki sesli toplantı / sohbet dökümünü (${channelName}) Türkçe olarak yapılandırılmış toplantı notuna dönüştür.`,
        participants.length > 0 ? `Katılımcılar: ${participants.join(', ')}` : '',
        'Şu Markdown başlıklarını kullan: ### 📋 Toplantı Özeti, ### 📌 Önemli Noktalar, ### ✅ Aksiyon Maddeleri',
        `Döküm:\n${transcript}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      try {
        let markdown = '';
        if (provider === 'gemini') {
          const model = encodeURIComponent((cfg.aiSummaryModel || 'gemini-2.0-flash').trim());
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(10_000),
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.25 },
              }),
            }
          );
          if (resp.ok) {
            const json = (await resp.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
            markdown = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
          }
        } else {
          const resp = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({
              model: (cfg.aiSummaryModel || 'gpt-4o-mini').trim(),
              temperature: 0.25,
              messages: [{ role: 'user', content: prompt }],
            }),
          });
          if (resp.ok) {
            const json = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
            markdown = String(json?.choices?.[0]?.message?.content || '').trim();
          }
        }
        if (markdown) {
          return res.json({ ok: true, markdown: markdown.slice(0, 3800), usedAi: true });
        }
      } catch {
        // Fallback smoothly to deterministic formatter
      }
    }

    const fallbackMd = buildDeterministicMeetingNotes(transcript, channelName, participants);
    return res.json({ ok: true, markdown: fallbackMd, usedAi: false });
  });
}

export function buildDeterministicMeetingNotes(
  transcript: string,
  channelName = 'Ses Odası',
  participants: string[] = []
): string {
  const sentences = transcript
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  const actionRe = /\b(yap[ıi]lacak|yapal[ıi]m|edelim|haz[ıi]rla|g[öo]nder|kontrol et|karar|laz[ıi]m|gerekiyor|plan|todo|action|next)\b/i;
  const actions: string[] = [];
  const highlights: string[] = [];

  for (const s of sentences) {
    if (actionRe.test(s) && actions.length < 6) {
      actions.push(`- [ ] ${s.slice(0, 220)}`);
    } else if (highlights.length < 6) {
      highlights.push(`- ${s.slice(0, 220)}`);
    }
  }

  if (highlights.length === 0 && sentences.length > 0) {
    highlights.push(...sentences.slice(0, 4).map((s) => `- ${s.slice(0, 220)}`));
  }

  const lines: string[] = [
    `### 📋 ${channelName} — Toplantı Notları`,
    participants.length > 0 ? `**Katılımcılar:** ${participants.join(', ')}` : '',
    '',
    '### 📌 Önemli Noktalar',
    ...(highlights.length > 0 ? highlights : [`- ${transcript.slice(0, 240)}`]),
    '',
    '### ✅ Aksiyon Maddeleri',
    ...(actions.length > 0 ? actions : ['- Belirgin bir görev ifadesi tespit edilmedi; gerekirse elle ekleyin.']),
  ].filter((l) => l !== undefined);

  return lines.join('\n').slice(0, 3800);
}
