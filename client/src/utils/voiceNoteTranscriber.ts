import { authFetch } from './authFetch';
import { fetchAudioArrayBuffer } from './audioWaveform';
import { cleanWhisperTranscript, downsampleTo16kHz } from './liveCaptionHelpers';

type WorkerMsg =
  | { type: 'progress'; progress: number; status: string; file?: string }
  | { type: 'ready' }
  | { type: 'result'; id: string; text: string }
  | { type: 'error'; id?: string; message: string };

const transcriptCache = new Map<string, string>();
let sharedWorker: Worker | null = null;
let workerReadyPromise: Promise<void> | null = null;
const progressListeners = new Set<(pct: number) => void>();
const pendingJobs = new Map<
  string,
  { resolve: (text: string) => void; reject: (err: Error) => void }
>();

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

function ensureWorkerReady(onProgress?: (pct: number) => void): Promise<Worker> {
  if (onProgress) progressListeners.add(onProgress);

  if (!sharedWorker) {
    sharedWorker = new Worker(
      new URL('../workers/whisperCaptionWorker.ts', import.meta.url),
      { type: 'module' }
    );
  }

  const worker = sharedWorker;

  if (!workerReadyPromise) {
    workerReadyPromise = new Promise<void>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<WorkerMsg>) => {
        const msg = event.data;
        if (!msg) return;

        if (msg.type === 'progress') {
          const pct = Math.max(0, Math.min(100, msg.progress ?? 0));
          progressListeners.forEach((cb) => cb(pct));
          return;
        }

        if (msg.type === 'ready') {
          progressListeners.forEach((cb) => cb(100));
          resolve();
          return;
        }

        if (msg.type === 'error') {
          if (msg.id) {
            const job = pendingJobs.get(msg.id);
            if (job) {
              pendingJobs.delete(msg.id);
              job.reject(new Error(msg.message || 'Ses çözümleme hatası'));
            }
          } else {
            workerReadyPromise = null;
            reject(new Error(msg.message || 'Whisper modeli yüklenemedi'));
          }
          return;
        }

        if (msg.type === 'result') {
          const job = pendingJobs.get(msg.id);
          if (job) {
            pendingJobs.delete(msg.id);
            job.resolve(msg.text || '');
          }
        }
      };

      worker.postMessage({ type: 'init' });
    });
  }

  return workerReadyPromise.then(() => worker);
}

async function tryServerHybridTranscribe(url: string): Promise<string | null> {
  // Strictly keep decrypted E2EE / local blob: audio on-device!
  if (!url || url.startsWith('blob:')) return null;

  let host = '';
  try {
    host = localStorage.getItem('dc_server_host') || '';
  } catch {}

  let payload: Record<string, string> | null = null;
  const uploadMatch = url.match(/\/uploads\/([a-zA-Z0-9._-]+)/);
  if (uploadMatch?.[1]) {
    payload = { uploadFilename: uploadMatch[1] };
  } else if (url.startsWith('data:audio/') && url.length < 5_000_000) {
    const commaIdx = url.indexOf(',');
    if (commaIdx > 0 && url.slice(5, commaIdx).toLowerCase().includes(';base64')) {
      const mime = url.slice(5, commaIdx).split(';')[0] || 'audio/webm';
      payload = {
        audioBase64: url.slice(commaIdx + 1).replace(/\s+/g, ''),
        mimeType: mime,
      };
    }
  }
  if (!payload) return null;

  try {
    const res = await authFetch(host, '/api/chat/transcribe-audio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { ok?: boolean; text?: string } | null;
    if (data?.ok && typeof data.text === 'string' && data.text.trim()) {
      return cleanWhisperTranscript(data.text);
    }
  } catch {
    // Seamless fallback to local WASM Whisper
  }
  return null;
}

export async function transcribeVoiceNoteUrl(
  url: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const cached = transcriptCache.get(url);
  if (cached) return cached;

  const hybridText = await tryServerHybridTranscribe(url);
  if (hybridText) {
    transcriptCache.set(url, hybridText);
    return hybridText;
  }

  const AudioCtx = getAudioContextCtor();
  if (!AudioCtx) {
    throw new Error('Tarayıcı Web Audio çözümlemeyi desteklemiyor.');
  }

  const rawBuffer = await fetchAudioArrayBuffer(url);
  const audioCtx = new AudioCtx();
  let pcm16k: Float32Array;
  try {
    const audioBuffer = await audioCtx.decodeAudioData(rawBuffer);
    const channelData = audioBuffer.getChannelData(0);
    pcm16k = downsampleTo16kHz(new Float32Array(channelData), audioBuffer.sampleRate);
  } finally {
    await audioCtx.close().catch(() => {});
  }

  if (pcm16k.length === 0) {
    throw new Error('Ses kaydında çözümlenecek veri bulunamadı.');
  }

  try {
    const worker = await ensureWorkerReady(onProgress);
    const id = `vn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const rawText = await new Promise<string>((resolve, reject) => {
      pendingJobs.set(id, { resolve, reject });
      worker.postMessage({ type: 'transcribe', id, audio: pcm16k }, [pcm16k.buffer]);
    });
    const cleaned = cleanWhisperTranscript(rawText);
    if (cleaned) {
      transcriptCache.set(url, cleaned);
    }
    return cleaned;
  } finally {
    if (onProgress) progressListeners.delete(onProgress);
  }
}
