import { authFetch } from './authFetch';

export function isVoiceNoteFilename(name: string, messageContent?: string): boolean {
  const raw = String(name || '');
  const lowerTr = raw.toLocaleLowerCase('tr-TR');
  const lower = raw.toLowerCase();
  const matchesName =
    lowerTr.includes('sesli mesaj') ||
    lowerTr.includes('sesli-mesaj') ||
    lowerTr.includes('ses notu') ||
    lowerTr.includes('ses-notu') ||
    lower.includes('sesli mesaj') ||
    lower.includes('sesli-mesaj') ||
    lower.includes('ses notu') ||
    lower.includes('ses-notu') ||
    lower.includes('voice-note') ||
    lower.includes('voice message') ||
    lower.includes('voice-message');

  if (matchesName) return true;
  return typeof messageContent === 'string' && messageContent.includes('🎙️ Sesli Mesaj');
}

export function parseDurationHintSeconds(name: string): number {
  const match = String(name || '').match(/\((\d+(?:\.\d+)?)s\)/i);
  if (!match) return 0;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function extractWaveformPeaksFromSamples(
  samples: Float32Array,
  barCount = 24
): number[] {
  const safeBars = Math.max(4, Math.min(64, Math.floor(barCount)));
  if (!samples || samples.length === 0) {
    return Array.from({ length: safeBars }, () => 25);
  }
  const blockSize = Math.max(1, Math.floor(samples.length / safeBars));
  const rawPeaks: number[] = [];
  let maxPeak = 0;

  for (let b = 0; b < safeBars; b++) {
    const start = b * blockSize;
    const end = b === safeBars - 1 ? samples.length : Math.min(samples.length, start + blockSize);
    let peak = 0;
    for (let i = start; i < end; i++) {
      const abs = Math.abs(samples[i]);
      if (abs > peak) peak = abs;
    }
    rawPeaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  if (maxPeak <= 0.0001) {
    return Array.from({ length: safeBars }, () => 18);
  }

  return rawPeaks.map((p) => {
    const normalized = Math.round((p / maxPeak) * 100);
    return Math.max(14, Math.min(100, normalized));
  });
}

export function decodeDataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) {
    throw new Error('Geçersiz data URI ses verisi.');
  }
  const meta = dataUrl.slice(5, commaIdx).toLowerCase();
  const payload = dataUrl.slice(commaIdx + 1);
  if (meta.includes(';base64')) {
    const cleaned = payload.replace(/\s+/g, '');
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  }
  const decoded = decodeURIComponent(payload);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) {
    bytes[i] = decoded.charCodeAt(i) & 0xff;
  }
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

export function appendUploadProxyParam(rawUrl: string): string {
  const url = String(rawUrl || '').trim();
  if (!url || !/\/uploads\//.test(url) || /[?&]proxy=1(?:&|#|$)/.test(url)) {
    return url;
  }
  const hashIdx = url.indexOf('#');
  const base = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}proxy=1${hash}`;
}

export async function fetchAudioArrayBuffer(url: string): Promise<ArrayBuffer> {
  if (!url) {
    throw new Error('Ses adresi geçersiz.');
  }
  if (url.startsWith('data:')) {
    return decodeDataUrlToArrayBuffer(url);
  }
  if (url.startsWith('blob:')) {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Yerel ses verisi okunamadı (HTTP ${res.status}).`);
    }
    return res.arrayBuffer();
  }

  const targetUrl = appendUploadProxyParam(url);
  let res: Response;
  try {
    res = await authFetch(targetUrl);
  } catch {
    if (/^https?:\/\//i.test(url)) {
      try {
        res = await fetch(url, { mode: 'cors', credentials: 'omit' });
      } catch {
        throw new Error('Ses dosyası sunucudan alınamadı (ağ veya CORS engeli).');
      }
    } else {
      throw new Error('Ses dosyası sunucudan alınamadı (ağ veya CORS engeli).');
    }
  }

  if (!res.ok) {
    throw new Error(`Ses dosyası indirilemedi (HTTP ${res.status}).`);
  }
  return res.arrayBuffer();
}

export async function decodeAudioWaveformData(
  url: string,
  barCount = 24
): Promise<{ peaks: number[]; duration: number } | null> {
  if (typeof window === 'undefined' || !url) return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  try {
    const buf = await fetchAudioArrayBuffer(url);
    if (!buf || buf.byteLength === 0) return null;
    ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(buf);
    const channelData = audioBuffer.getChannelData(0);
    const duration =
      Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0
        ? audioBuffer.duration
        : 0;
    return {
      peaks: extractWaveformPeaksFromSamples(channelData, barCount),
      duration,
    };
  } catch {
    return null;
  } finally {
    if (ctx) {
      ctx.close().catch(() => {});
    }
  }
}

export async function decodeAudioWaveformPeaks(
  url: string,
  barCount = 24
): Promise<number[] | null> {
  const decoded = await decodeAudioWaveformData(url, barCount);
  return decoded ? decoded.peaks : null;
}
