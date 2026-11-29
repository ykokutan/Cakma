import React from 'react';
import { BarChart2 } from 'lucide-react';
import type { PollData } from '../../types';

interface PollMessageCardProps {
  messageId: string;
  poll: PollData;
  currentUsername?: string;
  onVote: (messageId: string, optionId: string) => void;
}

export const PollMessageCard: React.FC<PollMessageCardProps> = React.memo(
  ({ messageId, poll, currentUsername, onVote }) => {
    const closesAtMs = poll.closesAt ? Date.parse(poll.closesAt) : NaN;
    const isExpired = Number.isFinite(closesAtMs) && closesAtMs <= Date.now();
    const isPollClosed = Boolean(poll.closed || isExpired);
    const closesLabel = Number.isFinite(closesAtMs)
      ? new Date(closesAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null;

    return (
      <div className="mt-2 p-3 rounded-xl bg-slate-950/60 border border-white/15 space-y-2 min-w-[240px] max-w-md">
        <div className="flex items-start justify-between gap-2 text-xs font-bold text-white mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <BarChart2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="break-words">{poll.question}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1 shrink-0">
            {poll.allowMultiple && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-[9px] font-semibold text-emerald-300">
                Çoklu
              </span>
            )}
            {poll.isAnonymous && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-[9px] font-semibold text-amber-300">
                Anonim
              </span>
            )}
            {isPollClosed && (
              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/30 text-[9px] font-semibold text-rose-300">
                Kapalı
              </span>
            )}
          </div>
        </div>
        <div className="space-y-1.5">
          {poll.options.map((opt) => {
            const isVoted = currentUsername ? opt.votes.includes(currentUsername) : false;
            const total = poll.totalVotes || 1;
            const pct = total > 0 ? Math.round((opt.votes.length / total) * 100) : 0;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isPollClosed}
                onClick={() => onVote(messageId, opt.id)}
                title={!poll.isAnonymous && opt.votes.length > 0 ? opt.votes.join(', ') : undefined}
                className={`w-full relative overflow-hidden flex items-center justify-between p-2 rounded-lg border text-left text-xs transition-all disabled:opacity-70 disabled:cursor-not-allowed ${
                  isVoted
                    ? 'border-emerald-500 bg-emerald-500/20 text-white font-semibold'
                    : 'border-white/5 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <div
                  className="absolute left-0 top-0 bottom-0 bg-emerald-500/25 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
                <span className="relative z-10 truncate">{opt.text}</span>
                <span className="relative z-10 text-[10px] text-slate-400 font-mono ml-2">
                  %{pct} ({opt.votes.length})
                </span>
              </button>
            );
          })}
        </div>
        <div className="text-[10px] text-slate-400 pt-1 border-t border-white/10 flex items-center justify-between gap-2 select-none">
          <span>Toplam {poll.totalVotes || 0} oy</span>
          <span className={isPollClosed ? 'text-rose-400' : 'text-emerald-400'}>
            {isPollClosed
              ? 'Oylama kapandı'
              : closesLabel
                ? `Kapanış: ${closesLabel}`
                : poll.allowMultiple
                  ? 'Birden çok seçim yapılabilir'
                  : 'Oylamak için dokunun'}
          </span>
        </div>
      </div>
    );
  }
);
