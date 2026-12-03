interface ProgressInfoLike {
  status?: string;
  progress?: number;
  file?: string;
}

type WorkerRequest =
  | { type: 'init' }
  | { type: 'transcribe'; id: string; audio: Float32Array; language?: string };

interface AsrChunkOutput {
  text?: string;
}

type AsrTranscriber = (
  audio: Float32Array,
  options?: {
    task?: 'transcribe' | 'translate';
    language?: string;
    chunk_length_s?: number;
    stride_length_s?: number;
    return_timestamps?: boolean;
  }
) => Promise<AsrChunkOutput | AsrChunkOutput[]>;

const WHISPER_LANGUAGE_MAP: Record<string, string> = {
  tr: 'turkish',
  en: 'english',
  de: 'german',
  ru: 'russian',
  fr: 'french',
};

function resolveWorkerLanguage(lang?: string): string | undefined {
  const code = String(lang || '').trim().toLowerCase();
  if (!code || code === 'auto') return undefined;
  return WHISPER_LANGUAGE_MAP[code];
}

interface TransformersModuleLike {
  env: {
    allowLocalModels: boolean;
    useBrowserCache: boolean;
  };
  pipeline: (
    task: 'automatic-speech-recognition',
    model: string,
    options: {
      dtype: string;
      device: string;
      progress_callback: (info: ProgressInfoLike) => void;
    }
  ) => Promise<AsrTranscriber>;
}

const TRANSFORMERS_CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0',
  'https://unpkg.com/@huggingface/transformers@3.4.0/dist/transformers.min.js',
];

let pipelinePromise: Promise<AsrTranscriber> | null = null;

function formatWorkerError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Whisper dil modeli indirilemedi (CDN / huggingface.co erişimi engellenmiş veya internet bağlantısı yok).';
  }
  return msg || fallback;
}

async function importTransformersModule(): Promise<TransformersModuleLike> {
  let lastErr: unknown = null;
  for (const url of TRANSFORMERS_CDN_URLS) {
    try {
      return (await import(/* @vite-ignore */ url)) as TransformersModuleLike;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('Transformers modülü yüklenemedi');
}

async function getTranscriber(): Promise<AsrTranscriber> {
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      const mod = await importTransformersModule();
      mod.env.allowLocalModels = false;
      mod.env.useBrowserCache = true;

      const progressCallback = (info: ProgressInfoLike) => {
        const progress = typeof info.progress === 'number' ? Math.round(info.progress) : 0;
        const file = typeof info.file === 'string' ? info.file : undefined;
        self.postMessage({
          type: 'progress',
          progress,
          status: info.status || 'progress',
          file,
        });
      };

      try {
        return await mod.pipeline('automatic-speech-recognition', 'Xenova/whisper-base', {
          dtype: 'q8',
          device: 'wasm',
          progress_callback: progressCallback,
        });
      } catch {
        return mod.pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
          dtype: 'q8',
          device: 'wasm',
          progress_callback: progressCallback,
        });
      }
    })();
  }

  return pipelinePromise;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'init') {
    try {
      await getTranscriber();
      self.postMessage({ type: 'ready' });
    } catch (err) {
      pipelinePromise = null;
      const message = formatWorkerError(err, 'Whisper modeli yüklenemedi');
      self.postMessage({ type: 'error', message });
    }
    return;
  }

  if (data.type === 'transcribe') {
    try {
      const transcriber = await getTranscriber();
      const whisperLang = resolveWorkerLanguage(data.language);
      const out = await transcriber(data.audio, {
        task: 'transcribe',
        ...(whisperLang ? { language: whisperLang } : {}),
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: false,
      });
      const text = Array.isArray(out)
        ? out
            .map((chunk) => chunk?.text || '')
            .join(' ')
            .trim()
        : String(out?.text || '').trim();
      self.postMessage({ type: 'result', id: data.id, text });
    } catch (err) {
      const message = formatWorkerError(err, 'Ses çözümleme hatası');
      self.postMessage({ type: 'error', id: data.id, message });
    }
  }
};
