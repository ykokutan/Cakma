import React, { useEffect, useRef, useState } from 'react';
import { X, FileCode2, Copy, Send, Trash2, Eye, Edit3 } from 'lucide-react';
import { InlineMarkdown } from './MessageTextRenderer';
import { appToast } from '../../utils/appDialogs';

type CollabPadLanguage = 'markdown' | 'typescript' | 'javascript' | 'python' | 'json' | 'sql';

interface CollabPadState {
  channelId: string;
  content: string;
  language: CollabPadLanguage;
  revision: number;
  updatedBy: string;
  updatedAt: string;
}

interface CollaborativePadModalProps {
  channelId: string;
  channelName: string;
  socket: {
    emit: (event: string, payload?: unknown) => void;
    on: (event: string, cb: (st: CollabPadState) => void) => void;
    off: (event: string, cb: (st: CollabPadState) => void) => void;
  } | null;
  onShareToChat: (text: string) => void;
  onClose: () => void;
}

const LANGUAGES: Array<{ id: CollabPadLanguage; label: string }> = [
  { id: 'markdown', label: 'Markdown' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'python', label: 'Python' },
  { id: 'json', label: 'JSON' },
  { id: 'sql', label: 'SQL' },
];

export const CollaborativePadModal: React.FC<CollaborativePadModalProps> = ({
  channelId,
  channelName,
  socket,
  onShareToChat,
  onClose,
}) => {
  const [content, setContent] = useState('');
  const [language, setLanguage] = useState<CollabPadLanguage>('markdown');
  const [revision, setRevision] = useState(0);
  const [updatedBy, setUpdatedBy] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const emitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!socket || !channelId) return;
    const onState = (st: CollabPadState) => {
      if (!st || st.channelId !== channelId) return;
      setContent(st.content || '');
      setLanguage(st.language || 'markdown');
      setRevision(st.revision || 0);
      setUpdatedBy(st.updatedBy || '');
    };
    socket.on('collab_pad_state', onState);
    socket.emit('collab_pad_get', { channelId });
    return () => {
      socket.off('collab_pad_state', onState);
      if (emitTimerRef.current !== null) {
        window.clearTimeout(emitTimerRef.current);
      }
    };
  }, [socket, channelId]);

  const scheduleEmit = (nextContent: string, nextLang: CollabPadLanguage) => {
    if (!socket || !channelId) return;
    if (emitTimerRef.current !== null) {
      window.clearTimeout(emitTimerRef.current);
    }
    emitTimerRef.current = window.setTimeout(() => {
      socket.emit('collab_pad_update', {
        channelId,
        content: nextContent,
        language: nextLang,
      });
    }, 180);
  };

  const handleShare = () => {
    const trimmed = content.trim();
    if (!trimmed) {
      appToast('Paylaşılacak içerik boş.', 'warning');
      return;
    }
    const formatted =
      language === 'markdown' ? trimmed : `\`\`\`${language}\n${trimmed}\n\`\`\``;
    onShareToChat(formatted);
    appToast('Ortak defter içeriği kanala gönderildi.', 'success');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Canlı Ortak Kod & Markdown Defteri"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl h-[80vh] rounded-2xl bg-[#111520]/95 border border-white/15 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileCode2 className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-sm font-bold text-white truncate">
              Ortak Defter · #{channelName}
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white/70">
              v{revision}
            </span>
            {updatedBy && (
              <span className="hidden sm:inline text-[11px] text-emerald-300/90">
                Son düzenleyen: @{updatedBy}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={language}
              onChange={(e) => {
                const nextLang = e.target.value as CollabPadLanguage;
                setLanguage(nextLang);
                scheduleEmit(content, nextLang);
              }}
              aria-label="Defter dili"
              className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/15 text-xs text-white outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id} className="bg-slate-900">
                  {l.label}
                </option>
              ))}
            </select>
            {language === 'markdown' && (
              <button
                type="button"
                onClick={() => setPreviewMode((p) => !p)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1 transition ${
                  previewMode
                    ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                    : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                }`}
              >
                {previewMode ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{previewMode ? 'Düzenle' : 'Önizle'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Kapat"
              className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 p-4 flex flex-col">
          {previewMode && language === 'markdown' ? (
            <div className="flex-1 overflow-y-auto rounded-xl bg-black/30 border border-white/10 p-4 text-xs text-white/85 whitespace-pre-wrap leading-relaxed">
              {content.trim() ? (
                <InlineMarkdown text={content} />
              ) : (
                <span className="text-white/40 italic">Önizlenecek içerik yok.</span>
              )}
            </div>
          ) : (
            <textarea
              value={content}
              onChange={(e) => {
                const next = e.target.value;
                setContent(next);
                scheduleEmit(next, language);
              }}
              placeholder="Odadaki herkesle eşzamanlı kod parçacığı veya Markdown notu düzenleyin..."
              className="flex-1 w-full rounded-xl bg-black/40 border border-white/10 p-3.5 text-xs font-mono text-white placeholder-white/35 outline-none focus:border-sky-400/50 resize-none leading-relaxed"
            />
          )}
        </div>

        <div className="px-4 py-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white/[0.02] text-xs">
          <button
            type="button"
            onClick={() => {
              setContent('');
              socket?.emit('collab_pad_clear', { channelId });
            }}
            className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 font-semibold flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Temizle</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(content).catch(() => {});
                appToast('Defter içeriği kopyalandı.', 'success');
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Kopyala</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Sohbete Paylaş</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
