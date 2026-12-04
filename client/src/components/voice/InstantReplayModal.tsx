import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, RotateCcw, Scissors, Repeat, Play, Pause } from 'lucide-react';

interface InstantReplayModalProps {
  blob: Blob;
  windowSeconds: 15 | 30;
  onChangeWindow: (seconds: 15 | 30) => void;
  onOpenTrim: (blob: Blob) => void;
  onClose: () => void;
}

export const InstantReplayModal: React.FC<InstantReplayModalProps> = ({
  blob,
  windowSeconds,
  onChangeWindow,
  onOpenTrim,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [loop, setLoop] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);

  const objectUrl = useMemo(() => URL.createObjectURL(blob), [blob]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, objectUrl]);

  const seekBy = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    const duration = Number.isFinite(v.duration) ? v.duration : windowSeconds;
    v.currentTime = Math.max(0, Math.min(duration, v.currentTime + delta));
  };

  const togglePlayPause = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => {});
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Anlık Yayın Tekrarı"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl bg-[#10131c]/95 border border-white/15 shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-bold text-white">Anlık Yayın Tekrarı</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-200 border border-cyan-400/30">
              Son {windowSeconds} sn
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-black/40 rounded-lg p-0.5 border border-white/10 text-[11px]">
              {([15, 30] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChangeWindow(sec)}
                  className={`px-2 py-0.5 rounded-md font-semibold transition ${
                    windowSeconds === sec
                      ? 'bg-cyan-500/30 text-cyan-100'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              title="Kapat"
              className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="bg-black flex items-center justify-center max-h-[60vh]">
          <video
            ref={videoRef}
            src={objectUrl}
            controls
            autoPlay
            loop={loop}
            playsInline
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            className="w-full max-h-[58vh] object-contain"
          />
        </div>

        <div className="px-4 py-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white/[0.02] text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlayPause}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold flex items-center gap-1"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Duraklat' : 'Oynat'}</span>
            </button>
            <button
              type="button"
              onClick={() => seekBy(-5)}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white/85 font-mono"
            >
              -5s
            </button>
            <button
              type="button"
              onClick={() => seekBy(5)}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white/85 font-mono"
            >
              +5s
            </button>
            <button
              type="button"
              onClick={() => setLoop((p) => !p)}
              className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1 font-semibold transition ${
                loop
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-white/60'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Döngü</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-black/40 rounded-lg p-0.5 border border-white/10 text-[11px]">
              {([0.5, 1, 1.5] as const).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setSpeed(rate)}
                  className={`px-2 py-0.5 rounded-md font-mono font-semibold transition ${
                    speed === rate
                      ? 'bg-indigo-500/35 text-indigo-100'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onOpenTrim(blob)}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-semibold flex items-center gap-1.5"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Klip Olarak Kırp</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
