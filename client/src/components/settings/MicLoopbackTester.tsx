import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Square, Play, RotateCcw, Sparkles, Radio } from 'lucide-react';

interface MicLoopbackTesterProps {
  selectedInputDeviceId: string;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
}

const TEST_DURATION_SECONDS = 5;

function pickSupportedRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((type) => {
    try {
      return MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

function createProcessedFallbackStream(rawStream: MediaStream): {
  stream: MediaStream;
  close: () => void;
} {
  const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!;
  const ctx: AudioContext = new AudioCtx();
  const source = ctx.createMediaStreamSource(rawStream);
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 110;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.ratio.value = 4;
  const dest = ctx.createMediaStreamDestination();
  source.connect(highpass);
  highpass.connect(compressor);
  compressor.connect(dest);
  return {
    stream: dest.stream,
    close: () => {
      try {
        source.disconnect();
        ctx.close().catch(() => {});
      } catch {}
    },
  };
}

export const MicLoopbackTester: React.FC<MicLoopbackTesterProps> = ({
  selectedInputDeviceId,
  noiseSuppression,
  echoCancellation,
  autoGainControl,
}) => {
  const [status, setStatus] = useState<'idle' | 'recording' | 'ready'>('idle');
  const [secondsLeft, setSecondsLeft] = useState(TEST_DURATION_SECONDS);
  const [levelPct, setLevelPct] = useState(0);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const [rawUrl, setRawUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rawStreamRef = useRef<MediaStream | null>(null);
  const processedStreamRef = useRef<MediaStream | null>(null);
  const fallbackCloseRef = useRef<(() => void) | null>(null);
  const recordersRef = useRef<MediaRecorder[]>([]);
  const timerRef = useRef<number | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const processedAudioRef = useRef<HTMLAudioElement | null>(null);
  const rawAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopTracksAndContext = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (meterCtxRef.current) {
      meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    if (fallbackCloseRef.current) {
      fallbackCloseRef.current();
      fallbackCloseRef.current = null;
    }
    rawStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    processedStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    rawStreamRef.current = null;
    processedStreamRef.current = null;
    setLevelPct(0);
  }, []);

  const revokeUrls = useCallback((pUrl: string | null, rUrl: string | null) => {
    if (pUrl) URL.revokeObjectURL(pUrl);
    if (rUrl) URL.revokeObjectURL(rUrl);
  }, []);

  useEffect(() => {
    return () => {
      recordersRef.current.forEach((rec) => {
        if (rec.state !== 'inactive') {
          try {
            rec.stop();
          } catch {}
        }
      });
      stopTracksAndContext();
    };
  }, [stopTracksAndContext]);

  useEffect(() => {
    return () => {
      revokeUrls(processedUrl, rawUrl);
    };
  }, [processedUrl, rawUrl, revokeUrls]);

  const stopRecordingEarly = useCallback(() => {
    recordersRef.current.forEach((rec) => {
      if (rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {}
      }
    });
    stopTracksAndContext();
  }, [stopTracksAndContext]);

  const startTest = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Tarayıcınız veya cihazınız ses kaydı testini desteklemiyor.');
      return;
    }

    setErrorMsg(null);
    revokeUrls(processedUrl, rawUrl);
    setProcessedUrl(null);
    setRawUrl(null);
    setSecondsLeft(TEST_DURATION_SECONDS);

    try {
      const deviceConstraint = selectedInputDeviceId ? { deviceId: { exact: selectedInputDeviceId } } : {};
      const rawStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...deviceConstraint,
          noiseSuppression: false,
          echoCancellation: false,
          autoGainControl: false,
        },
      });
      rawStreamRef.current = rawStream;

      let procStream: MediaStream;
      try {
        procStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            ...deviceConstraint,
            noiseSuppression: noiseSuppression || true,
            echoCancellation: echoCancellation || true,
            autoGainControl: autoGainControl || true,
          },
        });
      } catch {
        const fb = createProcessedFallbackStream(rawStream);
        procStream = fb.stream;
        fallbackCloseRef.current = fb.close;
      }
      processedStreamRef.current = procStream;

      // Live level meter from raw mic stream
      try {
        const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!;
        const meterCtx = new AudioCtx();
        meterCtxRef.current = meterCtx;
        const src = meterCtx.createMediaStreamSource(rawStream);
        const analyser = meterCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          setLevelPct(Math.min(100, Math.round(rms * 320)));
          meterRafRef.current = requestAnimationFrame(tick);
        };
        meterRafRef.current = requestAnimationFrame(tick);
      } catch {}

      const mimeType = pickSupportedRecorderMimeType();
      const rawChunks: Blob[] = [];
      const procChunks: Blob[] = [];
      const rawRecorder = new MediaRecorder(rawStream, mimeType ? { mimeType } : undefined);
      const procRecorder = new MediaRecorder(procStream, mimeType ? { mimeType } : undefined);
      recordersRef.current = [rawRecorder, procRecorder];

      const rawDone = new Promise<string>((resolve) => {
        rawRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) rawChunks.push(e.data);
        };
        rawRecorder.onstop = () => {
          const blob = new Blob(rawChunks, { type: rawRecorder.mimeType || 'audio/webm' });
          resolve(URL.createObjectURL(blob));
        };
      });

      const procDone = new Promise<string>((resolve) => {
        procRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) procChunks.push(e.data);
        };
        procRecorder.onstop = () => {
          const blob = new Blob(procChunks, { type: procRecorder.mimeType || 'audio/webm' });
          resolve(URL.createObjectURL(blob));
        };
      });

      rawRecorder.start(200);
      procRecorder.start(200);
      setStatus('recording');

      let remaining = TEST_DURATION_SECONDS;
      timerRef.current = window.setInterval(() => {
        remaining -= 1;
        setSecondsLeft(Math.max(0, remaining));
        if (remaining <= 0) {
          stopRecordingEarly();
        }
      }, 1000);

      const [nextRawUrl, nextProcUrl] = await Promise.all([rawDone, procDone]);
      stopTracksAndContext();
      setRawUrl(nextRawUrl);
      setProcessedUrl(nextProcUrl);
      setStatus('ready');
    } catch (err: unknown) {
      stopTracksAndContext();
      setStatus('idle');
      setErrorMsg(err instanceof Error ? err.message : 'Mikrofon erişimi sağlanamadı.');
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-white flex items-center gap-2">
            <Mic className="w-4 h-4 text-emerald-400" />
            <span>5sn Mikrofon A/B Gürültü Testi</span>
          </div>
          <p className="text-xs text-white/55 mt-0.5">
            5 saniye konuşun; Gürültü Engelleme Açık ve Ham Mikrofon kayıtlarını yan yana dinleyin.
          </p>
        </div>

        {status === 'recording' ? (
          <button
            type="button"
            onClick={stopRecordingEarly}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold transition"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Durdur ({secondsLeft}s)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startTest()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition shadow-lg shadow-emerald-500/20"
          >
            {status === 'ready' ? <RotateCcw className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{status === 'ready' ? 'Yeniden Test Et' : '5sn Testi Başlat'}</span>
          </button>
        )}
      </div>

      {status === 'recording' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
            <span>Kaydediliyor... Kalan süre: {secondsLeft}s</span>
            <span className="font-mono">%{levelPct}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-black/50 overflow-hidden border border-white/10">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-75"
              style={{ width: `${Math.max(4, levelPct)}%` }}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {status === 'ready' && processedUrl && rawUrl && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-emerald-500/[0.08] border border-emerald-400/25 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Gürültü Engelleme Açık
              </span>
              <button
                type="button"
                onClick={() => {
                  rawAudioRef.current?.pause();
                  if (processedAudioRef.current) {
                    processedAudioRef.current.currentTime = 0;
                    void processedAudioRef.current.play().catch(() => {});
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-[11px] font-semibold text-emerald-200 transition"
              >
                <Play className="w-3 h-3" />
                Dinle
              </button>
            </div>
            <audio ref={processedAudioRef} src={processedUrl} controls className="w-full h-8" />
          </div>

          <div className="p-3 rounded-xl bg-white/[0.04] border border-white/15 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white/85 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-white/60" />
                Ham Mikrofon
              </span>
              <button
                type="button"
                onClick={() => {
                  processedAudioRef.current?.pause();
                  if (rawAudioRef.current) {
                    rawAudioRef.current.currentTime = 0;
                    void rawAudioRef.current.play().catch(() => {});
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition"
              >
                <Play className="w-3 h-3" />
                Dinle
              </button>
            </div>
            <audio ref={rawAudioRef} src={rawUrl} controls className="w-full h-8" />
          </div>
        </div>
      )}
    </div>
  );
};
