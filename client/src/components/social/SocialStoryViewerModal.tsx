import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, ImagePlus, Send, Trash2, X } from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import type { SocialStoryAuthorGroup } from '../../types';
import { AvatarView } from '../AvatarView';
import { uploadBinaryWithProgress } from '../../utils/uploadAttachment';
import { createSocialStory, deleteSocialStory, markStoryViewed, replyToStory } from '../../utils/socialApi';
import { appToast } from '../../utils/appDialogs';

const STORY_GRADIENTS = [
  'from-indigo-600 via-purple-600 to-rose-500',
  'from-emerald-600 via-teal-600 to-cyan-600',
  'from-amber-500 via-orange-600 to-rose-600',
  'from-sky-600 via-blue-700 to-indigo-800',
  'from-fuchsia-600 via-pink-600 to-amber-500',
];

interface SocialStoryCreatorModalProps {
  host: string;
  language: AppLanguage;
  onClose: () => void;
  onCreated: () => void;
}

export const SocialStoryCreatorModal: React.FC<SocialStoryCreatorModalProps> = ({
  host,
  language,
  onClose,
  onCreated,
}) => {
  const [caption, setCaption] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [gradient, setGradient] = useState(STORY_GRADIENTS[0]);
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'friends'>('followers');
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const att = await uploadBinaryWithProgress(host, {
        name: file.name,
        type: file.type,
        blob: file,
      });
      setMediaUrl(att.url);
      setMediaType(file.type.startsWith('video/') ? 'video' : 'image');
    } catch (err) {
      appToast(err instanceof Error ? err.message : 'Medya yüklenemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim() && !mediaUrl) return;
    setBusy(true);
    try {
      const res = await createSocialStory(host, {
        mediaUrl: mediaUrl || undefined,
        mediaType: mediaUrl ? mediaType : undefined,
        caption: caption.trim() || undefined,
        bgGradient: gradient,
        visibility,
      });
      if (!res.ok) {
        appToast(res.error || 'Hikaye oluşturulamadı.', 'error');
        return;
      }
      onCreated();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="social-story-creator"
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#111524] border border-white/15 p-5 shadow-2xl space-y-4 text-white"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">{t(language, 'socialAddStory')}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/75 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`relative rounded-2xl overflow-hidden aspect-[9/12] max-h-64 w-full bg-gradient-to-br ${gradient} flex items-center justify-center p-5 border border-white/15`}
        >
          {mediaUrl ? (
            mediaType === 'video' ? (
              <video src={mediaUrl} controls className="max-h-full max-w-full rounded-xl" />
            ) : (
              <img src={mediaUrl} alt="Hikaye önizlemesi" className="max-h-full max-w-full object-contain rounded-xl" />
            )
          ) : (
            <p className="text-center text-base font-extrabold text-white drop-shadow">
              {caption.trim() || t(language, 'socialStoriesTitle')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {STORY_GRADIENTS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGradient(g)}
              aria-label="Hikaye arka plan rengi seç"
              className={`w-7 h-7 rounded-full bg-gradient-to-br ${g} border-2 transition ${
                gradient === g ? 'border-white scale-110' : 'border-white/20 opacity-75'
              }`}
            />
          ))}
          <label className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer transition">
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Medya Yükle</span>
            <input type="file" accept="image/*,video/*" onChange={handleFile} className="hidden" />
          </label>
        </div>

        <input
          type="text"
          data-testid="social-story-caption-input"
          value={caption}
          maxLength={240}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Hikaye yazısı veya açıklaması..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-white/40 outline-none focus:border-cyan-400"
        />

        <div className="flex items-center justify-between gap-2">
          <select
            aria-label="Hikaye görünürlüğü"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as 'public' | 'followers' | 'friends')}
            className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none"
          >
            <option value="public">{t(language, 'socialVisibilityPublic')}</option>
            <option value="followers">{t(language, 'socialVisibilityFollowers')}</option>
            <option value="friends">{t(language, 'socialVisibilityFriends')}</option>
          </select>

          <button
            type="submit"
            data-testid="social-story-submit-btn"
            disabled={busy || (!caption.trim() && !mediaUrl)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:brightness-110 disabled:opacity-40 text-xs font-bold text-white transition"
          >
            {busy ? '...' : t(language, 'socialPostSubmit')}
          </button>
        </div>
      </form>
    </div>
  );
};

interface SocialStoryViewerModalProps {
  host: string;
  language: AppLanguage;
  groups: SocialStoryAuthorGroup[];
  initialGroupIndex: number;
  currentUsername: string;
  onClose: () => void;
  onUpdated: () => void;
  onOpenProfile: (username: string) => void;
}

export const SocialStoryViewerModal: React.FC<SocialStoryViewerModalProps> = ({
  host,
  language,
  groups,
  initialGroupIndex,
  currentUsername,
  onClose,
  onUpdated,
  onOpenProfile,
}) => {
  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [showViewers, setShowViewers] = useState(false);

  const activeGroup = groups[groupIdx];
  const activeStory = activeGroup?.stories[storyIdx];

  useEffect(() => {
    if (!activeStory) return;
    void markStoryViewed(host, activeStory.id);
  }, [host, activeStory]);

  if (!activeGroup || !activeStory) return null;

  const isOwner = activeStory.authorUsername.toLowerCase() === currentUsername.toLowerCase();

  const goNext = () => {
    if (storyIdx + 1 < activeGroup.stories.length) {
      setStoryIdx(storyIdx + 1);
    } else if (groupIdx + 1 < groups.length) {
      setGroupIdx(groupIdx + 1);
      setStoryIdx(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx(storyIdx - 1);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx(groupIdx - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
    }
  };

  const handleDelete = async () => {
    const res = await deleteSocialStory(host, activeStory.id);
    if (res.ok) {
      onUpdated();
      onClose();
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = replyText.trim();
    if (!clean) return;
    const res = await replyToStory(host, activeStory.id, clean);
    if (res.ok) {
      setReplyText('');
      appToast('Hikaye yanıtı DM olarak iletildi.', 'success');
    } else {
      appToast(res.error || 'Yanıt gönderilemedi.', 'error');
    }
  };

  return (
    <div
      data-testid="social-story-viewer"
      className="fixed inset-0 z-[125] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md h-[82vh] max-h-[680px] rounded-3xl overflow-hidden border border-white/15 bg-slate-950 shadow-2xl flex flex-col"
      >
        <div className="absolute top-2.5 inset-x-3 z-20 flex gap-1">
          {activeGroup.stories.map((st, idx) => (
            <div key={st.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
              <div className={`h-full bg-white transition-all ${idx <= storyIdx ? 'w-full' : 'w-0'}`} />
            </div>
          ))}
        </div>

        <div className="absolute top-6 inset-x-3 z-20 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile(activeGroup.author.username);
            }}
            className="flex items-center gap-2 px-2 py-1 rounded-full bg-black/50 backdrop-blur-md text-white hover:bg-black/70 transition"
          >
            <div className="w-7 h-7 rounded-full overflow-hidden bg-white/10">
              <AvatarView avatar={activeGroup.author.avatar} alt={activeGroup.author.username} fallback="👤" />
            </div>
            <span className="text-xs font-bold">@{activeGroup.author.username}</span>
          </button>
          <div className="flex items-center gap-1.5">
            {activeStory.canDelete && (
              <button
                type="button"
                onClick={handleDelete}
                aria-label="Hikayeyi sil"
                className="p-2 rounded-full bg-black/55 hover:bg-rose-500/80 text-white transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Hikaye görüntüleyiciyi kapat"
              className="p-2 rounded-full bg-black/55 hover:bg-white/20 text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className={`relative flex-1 bg-gradient-to-br ${activeStory.bgGradient} flex items-center justify-center p-6`}>
          {activeStory.mediaUrl ? (
            activeStory.mediaType === 'video' ? (
              <video src={activeStory.mediaUrl} autoPlay controls className="max-h-full max-w-full rounded-2xl" />
            ) : (
              <img src={activeStory.mediaUrl} alt={activeStory.caption || 'Hikaye'} className="max-h-full max-w-full object-contain rounded-2xl" />
            )
          ) : null}
          {activeStory.caption && (
            <div className={`${activeStory.mediaUrl ? 'absolute bottom-16 inset-x-6 bg-black/60 px-4 py-2 rounded-2xl' : ''} text-center text-lg font-extrabold text-white drop-shadow-lg`}>
              {activeStory.caption}
            </div>
          )}

          <button
            type="button"
            onClick={goPrev}
            aria-label="Önceki hikaye"
            className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/45 hover:bg-black/75 text-white transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Sonraki hikaye"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/45 hover:bg-black/75 text-white transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-black/75 border-t border-white/10">
          {isOwner ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setShowViewers((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-semibold text-white/85 hover:text-white"
              >
                <Eye className="w-3.5 h-3.5 text-cyan-300" />
                <span>
                  {activeStory.viewersCount} {t(language, 'socialStoryViews')}
                </span>
              </button>
              {showViewers && activeStory.viewers && activeStory.viewers.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {activeStory.viewers.map((u) => (
                    <span key={u} className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-white/85">
                      @{u}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSendReply} className="flex items-center gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={t(language, 'socialStoryReplyPlaceholder')}
                className="flex-1 px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-white/45 outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                aria-label="Yanıt gönder"
                className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
