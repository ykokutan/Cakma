import React from 'react';
import { Plus, SkipForward, ThumbsUp, Trash2 } from 'lucide-react';
import { DjQueueState, RADIO_STATIONS, YOUTUBE_PRESETS } from './VoiceRadioConstants';

export interface VoiceRadioDjQueueTabProps {
  channelId?: string;
  socket?: { emit: (event: string, payload?: unknown) => void } | null;
  djQueueState: DjQueueState;
  currentUsername: string;
  roomMemberCount: number;
  isAdminOrOwner: boolean;
  djInput: string;
  setDjInput: (v: string) => void;
  djTitleInput: string;
  setDjTitleInput: (v: string) => void;
  onEnqueueDjYouTube: (e: React.FormEvent) => void;
  onEnqueueDjPreset: (mode: 'youtube' | 'radio', targetId: string, title: string) => void;
}

export const VoiceRadioDjQueueTab: React.FC<VoiceRadioDjQueueTabProps> = ({
  channelId,
  socket,
  djQueueState,
  currentUsername,
  roomMemberCount,
  isAdminOrOwner,
  djInput,
  setDjInput,
  djTitleInput,
  setDjTitleInput,
  onEnqueueDjYouTube,
  onEnqueueDjPreset,
}) => {
  return (
    <div className="space-y-3">
      {djQueueState.current ? (
        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-300">
              Şimdi Kuyrukta Çalıyor · {djQueueState.current.addedBy}
            </div>
            <div className="text-xs font-semibold text-white truncate">{djQueueState.current.title}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => socket && channelId && socket.emit('dj_queue_vote_skip', { channelId })}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition flex items-center gap-1 ${
                djQueueState.skipVotes.includes(currentUsername)
                  ? 'bg-amber-500/25 border-amber-400/50 text-amber-200'
                  : 'bg-white/10 border-white/15 text-white/85 hover:bg-white/20'
              }`}
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>
                Vote-Skip ({djQueueState.skipVotes.length}/{Math.max(1, Math.ceil(Math.max(1, roomMemberCount) / 2))})
              </span>
            </button>
            {(isAdminOrOwner || djQueueState.current.addedBy === currentUsername) && (
              <button
                type="button"
                onClick={() => socket && channelId && socket.emit('dj_queue_vote_skip', { channelId, force: true })}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200"
                title="Parçayı hemen atla"
              >
                Atla
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-[11px] text-white/60">
          Ortak DJ kuyruğu boş. Aşağıdan YouTube linki veya hazır istasyon ekleyin.
        </div>
      )}

      <form onSubmit={onEnqueueDjYouTube} className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-2">
        <input
          type="text"
          value={djInput}
          onChange={(e) => setDjInput(e.target.value)}
          placeholder="YouTube linki veya 11 haneli video ID..."
          className="bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-white/40 outline-none focus:border-emerald-400/50"
        />
        <input
          type="text"
          value={djTitleInput}
          onChange={(e) => setDjTitleInput(e.target.value)}
          placeholder="Parça başlığı (opsiyonel)"
          className="bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-white/40 outline-none focus:border-emerald-400/50"
        />
        <button
          type="submit"
          disabled={!djInput.trim()}
          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Kuyruğa Ekle</span>
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {YOUTUBE_PRESETS.slice(0, 3).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onEnqueueDjPreset('youtube', p.id, p.name)}
            className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-white/80 flex items-center gap-1"
          >
            <span>{p.icon}</span>
            <span className="truncate max-w-[140px]">{p.name}</span>
          </button>
        ))}
        {RADIO_STATIONS.slice(0, 2).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onEnqueueDjPreset('radio', s.id, s.name)}
            className="px-2 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/25 text-[11px] text-indigo-200 flex items-center gap-1"
          >
            <span>{s.icon}</span>
            <span>{s.name}</span>
          </button>
        ))}
      </div>

      {djQueueState.queue.length > 0 && (
        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {djQueueState.queue.map((item, idx) => {
            const upvoted = item.upvotes.includes(currentUsername);
            const canDelete = isAdminOrOwner || item.addedBy === currentUsername;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs"
              >
                <div className="min-w-0 flex-1 flex items-center gap-2">
                  <span className="text-[10px] font-mono text-white/40 w-4">#{idx + 1}</span>
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{item.title}</div>
                    <div className="text-[10px] text-white/45">Ekleyen: {item.addedBy}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => socket && channelId && socket.emit('dj_queue_upvote', { channelId, itemId: item.id })}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition ${
                      upvoted
                        ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                        : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    <span>{item.upvotes.length}</span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => socket && channelId && socket.emit('dj_queue_remove', { channelId, itemId: item.id })}
                      className="p-1.5 rounded-lg text-white/45 hover:text-rose-300 hover:bg-rose-500/15 transition"
                      title="Kuyruktan çıkar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
