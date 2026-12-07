import React, { useEffect, useState } from 'react';

interface AudioSpectrumBarProps {
  isSpeaking?: boolean;
  isMuted?: boolean;
  mediaStream?: MediaStream | null;
  className?: string;
}

const DEFAULT_WEIGHTS = [0.45, 0.85, 1, 0.72, 0.52];

export const AudioSpectrumBar: React.FC<AudioSpectrumBarProps> = ({
  isSpeaking = false,
  isMuted = false,
  mediaStream = null,
  className = '',
}) => {
  const [levels, setLevels] = useState<number[]>([0.2, 0.2, 0.2, 0.2, 0.2]);

  useEffect(() => {
    const lowPower =
      typeof document !== 'undefined' &&
      (document.documentElement.dataset.gpuSaver === 'true' ||
        document.documentElement.getAttribute('data-reduce-motion') === 'true');

    if (isMuted || (!isSpeaking && !mediaStream)) {
      setLevels([0.18, 0.18, 0.18, 0.18, 0.18]);
      return;
    }

    if (lowPower) {
      setLevels(isSpeaking ? [0.45, 0.75, 0.9, 0.7, 0.45] : [0.2, 0.2, 0.2, 0.2, 0.2]);
      return;
    }

    // Real Web Audio AnalyserNode path when a live MediaStream with audio tracks exists
    if (mediaStream && mediaStream.getAudioTracks().length > 0 && typeof AudioContext !== 'undefined') {
      let ctx: AudioContext | null = null;
      let rafId = 0;
      let cancelled = false;
      try {
        ctx = new AudioContext();
        const source = ctx.createMediaStreamSource(mediaStream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.7;
        source.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(bins);
          const next = [0, 1, 2, 3, 4].map((i) => {
            const val = bins[i + 1] ?? 0;
            return Math.max(0.18, Math.min(1, val / 180));
          });
          setLevels(next);
          rafId = window.requestAnimationFrame(tick);
        };
        rafId = window.requestAnimationFrame(tick);
      } catch {
        ctx = null;
      }
      return () => {
        cancelled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        void ctx?.close().catch(() => {});
      };
    }

    // Lightweight speaking envelope pulse when only boolean speaking state is known
    let phase = 0;
    const id = window.setInterval(() => {
      phase += 0.9;
      setLevels(
        DEFAULT_WEIGHTS.map((w, idx) => {
          const osc = 0.55 + 0.45 * Math.abs(Math.sin(phase + idx * 0.85));
          return Math.max(0.22, Math.min(1, w * osc));
        })
      );
    }, 110);

    return () => window.clearInterval(id);
  }, [isSpeaking, isMuted, mediaStream]);

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-end gap-[2px] h-3.5 px-1 select-none ${className}`}
    >
      {levels.map((lvl, idx) => (
        <span
          key={idx}
          style={{ height: `${Math.round(lvl * 100)}%` }}
          className={`w-[2.5px] rounded-full transition-[height] duration-100 ${
            isMuted
              ? 'bg-rose-400/45'
              : isSpeaking
              ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]'
              : 'bg-white/30'
          }`}
        />
      ))}
    </span>
  );
};
