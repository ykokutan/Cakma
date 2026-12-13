import React, { useCallback, useEffect, useState } from 'react';
import { CornerDownRight, Send, Trash2 } from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import type { SocialCommentView } from '../../types';
import { AvatarView } from '../AvatarView';
import { addSocialComment, deleteSocialComment, fetchSocialComments } from '../../utils/socialApi';
import { appToast } from '../../utils/appDialogs';

interface SocialCommentsDrawerProps {
  host: string;
  language: AppLanguage;
  postId: string;
  onCommentAdded: () => void;
  onOpenProfile: (username: string) => void;
}

export const SocialCommentsDrawer: React.FC<SocialCommentsDrawerProps> = ({
  host,
  language,
  postId,
  onCommentAdded,
  onOpenProfile,
}) => {
  const [comments, setComments] = useState<SocialCommentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [replyTo, setReplyTo] = useState<SocialCommentView | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSocialComments(host, postId);
      if (res.ok) setComments(res.comments || []);
    } finally {
      setLoading(false);
    }
  }, [host, postId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean) return;
    setBusy(true);
    try {
      const res = await addSocialComment(host, postId, clean, replyTo?.id);
      if (!res.ok || !res.comment) {
        appToast(res.error || 'Yorum eklenemedi.', 'error');
        return;
      }
      setComments((prev) => [...prev, res.comment!]);
      setInput('');
      setReplyTo(null);
      onCommentAdded();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    const res = await deleteSocialComment(host, postId, commentId);
    if (res.ok) {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    }
  };

  return (
    <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-2.5">
      {replyTo && (
        <div className="flex items-center justify-between text-[11px] text-cyan-300 bg-cyan-500/10 px-2.5 py-1 rounded-lg">
          <span>Yanıtlanıyor: @{replyTo.authorUsername}</span>
          <button type="button" onClick={() => setReplyTo(null)} className="underline">
            İptal
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          data-testid="social-comment-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t(language, 'socialCommentPlaceholder')}
          maxLength={1000}
          className="flex-1 px-3 py-1.5 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder-white/40 outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          data-testid="social-comment-submit-btn"
          disabled={busy || !input.trim()}
          aria-label="Yorumu gönder"
          className="p-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 transition"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>

      {loading ? (
        <div className="text-[11px] text-white/45 py-1">Yorumlar yükleniyor...</div>
      ) : comments.length === 0 ? (
        <div className="text-[11px] text-white/40 py-1">Henüz yorum yok.</div>
      ) : (
        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {comments.map((c) => (
            <div
              key={c.id}
              className={`rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2 text-xs ${
                c.parentCommentId ? 'ml-5 border-l-2 border-l-cyan-400/50' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenProfile(c.authorUsername)}
                  className="flex items-center gap-1.5 font-bold text-white hover:text-cyan-300 transition"
                >
                  <div className="w-5 h-5 rounded-full overflow-hidden bg-white/10 shrink-0">
                    <AvatarView avatar={c.author.avatar} alt={c.authorUsername} fallback="👤" />
                  </div>
                  <span>@{c.authorUsername}</span>
                </button>
                <div className="flex items-center gap-1.5 text-[10px] text-white/45">
                  <button
                    type="button"
                    onClick={() => setReplyTo(c)}
                    className="inline-flex items-center gap-0.5 hover:text-cyan-300 transition"
                  >
                    <CornerDownRight className="w-3 h-3" />
                    <span>Yanıtla</span>
                  </button>
                  {c.canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id)}
                      aria-label="Yorumu sil"
                      className="text-white/45 hover:text-rose-400 transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-white/85 mt-1 break-words">{c.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
