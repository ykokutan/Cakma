import React, { useEffect, useState } from 'react';
import { Gift, Users, RefreshCw, Clock, Trophy } from 'lucide-react';
import type { GiveawayData } from '../../types';

interface GiveawayMessageCardProps {
  giveaway: GiveawayData;
  currentUsername?: string;
  isAdmin?: boolean;
  onToggleEntry: (giveawayId: string) => void;
  onReroll: (giveawayId: string) => void;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return 'Süre doldu';
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}s ${mins % 60}dk`;
  }
  return `${mins}dk ${String(secs).padStart(2, '0')}sn`;
}

export const GiveawayMessageCard: React.FC<GiveawayMessageCardProps> = ({
  giveaway,
  currentUsername = '',
  isAdmin = false,
  onToggleEntry,
  onReroll,
}) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (giveaway.ended) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [giveaway.ended]);

  const remainingMs = Math.max(0, giveaway.endsAt - now);
  const isJoined = Boolean(currentUsername && giveaway.entries.includes(currentUsername));
  const canReroll =
    giveaway.ended &&
    (isAdmin || (currentUsername && giveaway.hostUsername.toLowerCase() === currentUsername.toLowerCase()));

  return (
    <div className="mt-2 rounded-2xl border border-fuchsia-400/30 bg-gradient-to-br from-fuchsia-500/10 via-indigo-500/10 to-slate-900/80 p-3.5 max-w-md shadow-xl">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/40 flex items-center justify-center text-fuchsia-300 shrink-0">
            <Gift className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{giveaway.prize}</div>
            <div className="text-[10px] text-white/55">
              Düzenleyen: @{giveaway.hostUsername} · {giveaway.winnerCount} kazanan
            </div>
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 flex items-center gap-1 border ${
            giveaway.ended
              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
              : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
          }`}
        >
          <Clock className="w-3 h-3" />
          <span>{giveaway.ended ? 'Tamamlandı' : formatRemaining(remainingMs)}</span>
        </span>
      </div>

      {giveaway.ended && (
        <div className="mt-2.5 p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-100 flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="min-w-0">
            <span className="font-bold">Kazanan: </span>
            {giveaway.winners.length > 0 ? (
              <span className="font-semibold text-amber-200">
                {giveaway.winners.map((w) => `@${w}`).join(', ')}
              </span>
            ) : (
              <span className="text-white/60">Katılımcı yok</span>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[11px] text-white/70 flex items-center gap-1.5 font-medium">
          <Users className="w-3.5 h-3.5 text-fuchsia-300" />
          <span>{giveaway.entries.length} katılımcı</span>
        </span>

        <div className="flex items-center gap-1.5">
          {!giveaway.ended && (
            <button
              type="button"
              onClick={() => onToggleEntry(giveaway.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                isJoined
                  ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/40 text-rose-200'
                  : 'bg-fuchsia-600 hover:bg-fuchsia-500 border-fuchsia-400/50 text-white shadow'
              }`}
            >
              {isJoined ? 'Çekilişten Ayrıl' : '🎉 Katıl'}
            </button>
          )}
          {canReroll && giveaway.entries.length > 0 && (
            <button
              type="button"
              onClick={() => onReroll(giveaway.id)}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Yeniden Çek</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
