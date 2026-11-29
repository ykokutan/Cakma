import React, { useState, useRef, useEffect } from 'react';
import { Timer } from 'lucide-react';

export const DISAPPEARING_TTL_OPTIONS: Array<{ seconds: number; label: string; shortLabel: string }> = [
  { seconds: 0, label: 'Kapalı (Kalıcı)', shortLabel: '' },
  { seconds: 30, label: '30 saniye', shortLabel: '30sn' },
  { seconds: 300, label: '5 dakika', shortLabel: '5dk' },
  { seconds: 3600, label: '1 saat', shortLabel: '1sa' },
  { seconds: 86400, label: '24 saat', shortLabel: '24sa' },
  { seconds: 604800, label: '7 gün', shortLabel: '7g' },
];

interface DisappearingTimerMenuProps {
  ttlSeconds: number;
  onChangeTtl: (seconds: number) => void;
}

export const DisappearingTimerMenu: React.FC<DisappearingTimerMenuProps> = ({
  ttlSeconds,
  onChangeTtl,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const activeOpt =
    DISAPPEARING_TTL_OPTIONS.find((opt) => opt.seconds === ttlSeconds) ||
    DISAPPEARING_TTL_OPTIONS[0];

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`h-8 px-2 rounded-full border flex items-center gap-1 text-[10px] font-bold transition ${
          ttlSeconds > 0
            ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
            : 'bg-white/10 hover:bg-white/20 border-white/10 text-white/70 hover:text-white'
        }`}
        title={
          ttlSeconds > 0
            ? `Süreli Mesaj Aktif (${activeOpt.label})`
            : 'Süreli / Kendiliğinden Silinen Mesaj Zamanlayıcısı'
        }
        aria-label="Süreli Mesaj Zamanlayıcısı"
      >
        <Timer className="w-3.5 h-3.5" />
        {activeOpt.shortLabel && <span>{activeOpt.shortLabel}</span>}
      </button>

      {open && (
        <div className="absolute bottom-10 right-0 z-50 w-48 rounded-2xl border border-white/15 bg-[#121622]/98 backdrop-blur-2xl p-1.5 shadow-2xl space-y-0.5">
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
            Süreli Mesaj (Oto-Silme)
          </div>
          {DISAPPEARING_TTL_OPTIONS.map((opt) => {
            const active = opt.seconds === ttlSeconds;
            return (
              <button
                key={opt.seconds}
                type="button"
                onClick={() => {
                  onChangeTtl(opt.seconds);
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition flex items-center justify-between ${
                  active
                    ? 'bg-amber-500/20 text-amber-200 font-bold'
                    : 'text-white/80 hover:bg-white/10'
                }`}
              >
                <span>{opt.label}</span>
                {active && <span className="text-[10px] text-amber-300">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
