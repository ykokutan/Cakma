import React, { useMemo, useState } from 'react';
import { X, Shuffle, Send, Copy, Users } from 'lucide-react';
import { splitIntoBalancedTeams, formatTeamSplitMarkdown } from '../../utils/teamSplitter';
import { appToast } from '../../utils/appDialogs';

interface TeamSplitterModalProps {
  participantNames: string[];
  onSendToChat: (markdownText: string) => void;
  onClose: () => void;
}

export const TeamSplitterModal: React.FC<TeamSplitterModalProps> = ({
  participantNames,
  onSendToChat,
  onClose,
}) => {
  const [teamCount, setTeamCount] = useState<2 | 3 | 4>(2);
  const [shuffleSeed, setShuffleSeed] = useState(0);

  const teams = useMemo(() => {
    void shuffleSeed;
    return splitIntoBalancedTeams(participantNames, teamCount);
  }, [participantNames, teamCount, shuffleSeed]);

  const markdown = useMemo(() => formatTeamSplitMarkdown(teams), [teams]);

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Ses Odası Takım Bölücü"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-[#111520]/95 border border-white/15 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Ses Odası Takım Bölücü</h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white/75">
              {participantNames.length} kişi
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
            title="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
            {([2, 3, 4] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setTeamCount(cnt)}
                className={`px-3 py-1 rounded-lg font-semibold transition ${
                  teamCount === cnt
                    ? 'bg-emerald-600 text-white'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                {cnt} Takım
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShuffleSeed((s) => s + 1)}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Yeniden Karıştır</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
          {teams.map((team) => (
            <div key={team.id} className={`rounded-xl border p-3 space-y-1.5 ${team.colorClass}`}>
              <div className="text-xs font-bold flex items-center justify-between">
                <span>{team.teamName}</span>
                <span className="text-[10px] font-mono opacity-80">{team.members.length}</span>
              </div>
              {team.members.length === 0 ? (
                <div className="text-[11px] opacity-60 italic">Üye yok</div>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {team.members.map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded-lg bg-black/30 border border-white/10 text-[11px] font-medium text-white"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(markdown).catch(() => {});
              appToast('Takım listesi panoya kopyalandı!', 'success');
            }}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Kopyala</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSendToChat(markdown);
              onClose();
            }}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Oda Sohbetine Gönder</span>
          </button>
        </div>
      </div>
    </div>
  );
};
