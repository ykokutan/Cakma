import React from 'react';
import { Eye, EyeOff, FileText, Lock, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { appConfirm } from '../../utils/appDialogs';
import { resolveMediaUrl } from '../../utils/authFetch';
import { reorderArray } from '../../utils/chatUiHelpers';
import type { MessageAttachment } from '../../types';
import type { ActiveUploadItem } from '../../hooks/useChatAreaMediaAndTranslate';

export interface ChatComposerStatusBarsProps {
  bulkSelectMode: boolean;
  setBulkSelectMode: (v: boolean) => void;
  selectedBulkIds: Set<string>;
  setSelectedBulkIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  activeUploads: ActiveUploadItem[];
  pendingAttachments: MessageAttachment[];
  setPendingAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
  draggingPendingIdx: number | null;
  setDraggingPendingIdx: React.Dispatch<React.SetStateAction<number | null>>;
  removePendingAttachment: (id: string) => void;
  formatFileSize: (bytes: number) => string;
}

export const ChatComposerStatusBars: React.FC<ChatComposerStatusBarsProps> = ({
  bulkSelectMode,
  setBulkSelectMode,
  selectedBulkIds,
  setSelectedBulkIds,
  activeUploads,
  pendingAttachments,
  setPendingAttachments,
  draggingPendingIdx,
  setDraggingPendingIdx,
  removePendingAttachment,
  formatFileSize,
}) => {
  const { currentServerHost } = useAuth();
  const { activeChannel, bulkDeleteMessages } = useChat();

  return (
    <>
      {bulkSelectMode && activeChannel && (
        <div className="px-6 py-2 bg-rose-950/70 border-t border-rose-500/30 flex items-center justify-between gap-3 text-xs text-white select-none">
          <span className="font-semibold text-rose-200">{selectedBulkIds.size} mesaj seçildi</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedBulkIds.size === 0}
              onClick={async () => {
                if (selectedBulkIds.size === 0) return;
                if (
                  await appConfirm({
                    title: 'Seçilen Mesajları Sil',
                    message: `${selectedBulkIds.size} adet mesaj kalıcı olarak silinsin mi?`,
                    danger: true,
                    confirmLabel: 'Toplu Sil',
                  })
                ) {
                  bulkDeleteMessages(activeChannel.id, Array.from(selectedBulkIds));
                  setSelectedBulkIds(new Set());
                  setBulkSelectMode(false);
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-bold transition flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Seçilenleri Sil</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedBulkIds(new Set());
                setBulkSelectMode(false);
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 font-semibold transition"
            >
              İptal
            </button>
          </div>
        </div>
      )}

      {activeUploads.length > 0 && (
        <div className="px-6 py-2 bg-slate-900/80 border-t border-cyan-500/25 space-y-1.5 select-none">
          {activeUploads.map((up) => (
            <div key={up.id} className="flex items-center gap-3 text-xs text-white">
              <span className="truncate max-w-[200px] font-medium text-cyan-200">{up.name}</span>
              <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-150"
                  style={{ width: `${up.progress}%` }}
                />
              </div>
              {up.speedText && (
                <span className="font-mono text-[10px] text-emerald-300 shrink-0">{up.speedText}</span>
              )}
              <span className="font-mono text-[11px] text-cyan-300 w-9 text-right">%{up.progress}</span>
              <button
                type="button"
                onClick={() => up.controller.abort()}
                className="px-2 py-0.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-[10px] font-semibold transition"
              >
                İptal
              </button>
            </div>
          ))}
        </div>
      )}

      {pendingAttachments.length > 0 && (
        <div className="px-6 py-2 bg-neutral-900/80 border-t border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar select-none animate-fade-in">
          <div className="shrink-0 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-[11px] font-semibold text-emerald-200">
            {pendingAttachments.length} ek •{' '}
            {formatFileSize(pendingAttachments.reduce((acc, a) => acc + (a.size || 0), 0))}
          </div>
          {pendingAttachments.map((att, idx) => (
            <div
              key={att.id}
              draggable={pendingAttachments.length > 1}
              onDragStart={() => setDraggingPendingIdx(idx)}
              onDragOver={(e) => {
                if (draggingPendingIdx === null || draggingPendingIdx === idx) return;
                e.preventDefault();
              }}
              onDrop={() => {
                if (draggingPendingIdx === null || draggingPendingIdx === idx) return;
                setPendingAttachments((prev) => reorderArray(prev, draggingPendingIdx, idx));
                setDraggingPendingIdx(null);
              }}
              onDragEnd={() => setDraggingPendingIdx(null)}
              className={`relative group shrink-0 flex items-center gap-1.5 p-1.5 pl-2 rounded-xl bg-white/10 border text-xs text-white max-w-[230px] ${
                draggingPendingIdx === idx ? 'border-cyan-400 opacity-60' : 'border-white/15'
              } ${pendingAttachments.length > 1 ? 'cursor-grab' : ''}`}
            >
              {att.e2ee || att.groupE2ee ? (
                <Lock className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : att.type.startsWith('image/') ? (
                <img
                  src={resolveMediaUrl(att.url, currentServerHost)}
                  alt={att.name}
                  className={`w-6 h-6 rounded object-cover shrink-0 ${att.spoiler ? 'blur-sm' : ''}`}
                />
              ) : (
                <FileText className="w-4 h-4 shrink-0 text-blue-400" />
              )}
              <span className="truncate text-[11px]">{att.name}</span>
              <button
                type="button"
                onClick={() =>
                  setPendingAttachments((prev) =>
                    prev.map((item) =>
                      item.id === att.id
                        ? {
                            ...item,
                            spoiler: !item.spoiler,
                            name: !item.spoiler
                              ? /^SPOILER_/i.test(item.name)
                                ? item.name
                                : `SPOILER_${item.name}`
                              : item.name.replace(/^SPOILER_/i, ''),
                          }
                        : item
                    )
                  )
                }
                className={`w-5 h-5 rounded-md flex items-center justify-center transition shrink-0 ${
                  att.spoiler ? 'bg-amber-500/25 text-amber-300' : 'hover:bg-white/15 text-white/55 hover:text-white'
                }`}
                title={att.spoiler ? 'Spoiler İşaretini Kaldır' : 'Spoiler Olarak İşaretle'}
                aria-label={att.spoiler ? 'Spoiler işaretini kaldır' : 'Spoiler olarak işaretle'}
              >
                {att.spoiler ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => removePendingAttachment(att.id)}
                className="w-5 h-5 rounded-full hover:bg-white/20 text-white/60 hover:text-white flex items-center justify-center transition"
                title="Kaldır"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
