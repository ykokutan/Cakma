import React, { useState } from 'react';
import { BarChart2, Globe, ImagePlus, Radio, Send, Sparkles, X } from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import type {
  Server,
  SocialChatShare,
  SocialPostAttachment,
  SocialPostView,
  SocialPostVisibility,
  SocialVoiceInvite,
  User,
} from '../../types';
import { AvatarView } from '../AvatarView';
import { GifPickerModal } from '../GifPickerModal';
import { uploadBinaryWithProgress } from '../../utils/uploadAttachment';
import { createSocialPost } from '../../utils/socialApi';
import { appToast } from '../../utils/appDialogs';

interface SocialPostComposerProps {
  host: string;
  language: AppLanguage;
  currentUser: User | null;
  servers: Server[];
  activeVoiceChannelId: string | null;
  quotedPost: SocialPostView | null;
  onClearQuotedPost: () => void;
  chatShareDraft: SocialChatShare | null;
  onClearChatShareDraft: () => void;
  onCreated: (post: SocialPostView) => void;
}

export const SocialPostComposer: React.FC<SocialPostComposerProps> = ({
  host,
  language,
  currentUser,
  servers,
  activeVoiceChannelId,
  quotedPost,
  onClearQuotedPost,
  chatShareDraft,
  onClearChatShareDraft,
  onCreated,
}) => {
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<SocialPostVisibility>('public');
  const [selectedServerId, setSelectedServerId] = useState<string>(() => {
    const first = servers.find((s) => s.id !== 'direct-messages');
    return first?.id || '';
  });
  const [attachments, setAttachments] = useState<SocialPostAttachment[]>([]);
  const [isGifOpen, setIsGifOpen] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [attachVoice, setAttachVoice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const realServers = servers.filter((s) => s.id !== 'direct-messages');
  const activeVoiceInfo: SocialVoiceInvite | null = (() => {
    if (!activeVoiceChannelId) return null;
    for (const s of realServers) {
      const ch = s.channels.find((c) => c.id === activeVoiceChannelId);
      if (ch) return { serverId: s.id, serverName: s.name, channelId: ch.id, channelName: ch.name };
    }
    return null;
  })();

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4 - attachments.length);
    if (files.length === 0) return;
    setUploading(true);
    try {
      for (const file of files) {
        const att = await uploadBinaryWithProgress(host, {
          name: file.name,
          type: file.type,
          blob: file,
        });
        const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
        const kind: SocialPostAttachment['type'] = file.type.startsWith('video/')
          ? 'video'
          : isGif
            ? 'gif'
            : 'image';
        setAttachments((prev) =>
          prev.length >= 4 ? prev : [...prev, { id: att.id, url: att.url, name: att.name, type: kind }]
        );
      }
    } catch (err) {
      appToast(err instanceof Error ? err.message : 'Dosya yüklenemedi.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPollOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    const hasPoll = showPoll && pollQuestion.trim().length >= 2 && cleanPollOpts.length >= 2;
    if (!content.trim() && attachments.length === 0 && !hasPoll && !(attachVoice && activeVoiceInfo) && !quotedPost && !chatShareDraft) {
      return;
    }
    setSubmitting(true);
    try {
      const res = await createSocialPost(host, {
        content: content.trim(),
        visibility,
        serverId: visibility === 'server' ? selectedServerId : undefined,
        attachments,
        ...(hasPoll ? { poll: { question: pollQuestion.trim(), options: cleanPollOpts, expiresHours: 24 } } : {}),
        ...(attachVoice && activeVoiceInfo ? { voiceInvite: activeVoiceInfo } : {}),
        ...(chatShareDraft ? { chatShare: chatShareDraft } : {}),
        ...(quotedPost ? { quotePostId: quotedPost.id } : {}),
      });
      if (!res.ok || !res.post) {
        appToast(res.error || 'Gönderi paylaşılamadı.', 'error');
        return;
      }
      setContent('');
      setAttachments([]);
      setShowPoll(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setAttachVoice(false);
      onClearQuotedPost();
      onClearChatShareDraft();
      onCreated(res.post);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-4 space-y-3 shadow-xl"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full overflow-hidden bg-white/10 shrink-0 ring-1 ring-white/15">
          <AvatarView avatar={currentUser?.avatar} alt={currentUser?.username || 'Ben'} fallback="👤" />
        </div>
        <div className="flex-1 min-w-0 space-y-2.5">
          <textarea
            data-testid="social-post-input"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            maxLength={2200}
            placeholder={t(language, 'socialPostPlaceholder')}
            className="w-full resize-none bg-transparent text-sm text-white placeholder-white/40 outline-none leading-relaxed"
          />

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="relative rounded-xl overflow-hidden border border-white/15 bg-black/40 w-24 h-20 flex items-center justify-center"
                >
                  {att.type === 'video' ? (
                    <video src={att.url} className="w-full h-full object-cover" />
                  ) : (
                    <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
                  )}
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                    aria-label="Medyayı kaldır"
                    className="absolute top-1 right-1 p-1 rounded-full bg-black/75 text-white hover:bg-rose-500 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {showPoll && (
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-cyan-300">{t(language, 'socialAddPoll')}</span>
                <button
                  type="button"
                  onClick={() => setShowPoll(false)}
                  aria-label="Anketi kaldır"
                  className="text-white/50 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                data-testid="social-poll-question-input"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Anket sorusu..."
                className="w-full px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
              />
              {pollOptions.map((opt, idx) => (
                <input
                  key={idx}
                  type="text"
                  data-testid={`social-poll-option-${idx}`}
                  value={opt}
                  onChange={(e) => {
                    const next = [...pollOptions];
                    next[idx] = e.target.value;
                    setPollOptions(next);
                  }}
                  placeholder={`Seçenek ${idx + 1}`}
                  className="w-full px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
                />
              ))}
              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((p) => [...p, ''])}
                  className="text-[11px] text-cyan-300 hover:text-cyan-200 font-semibold"
                >
                  + Seçenek ekle
                </button>
              )}
            </div>
          )}

          {quotedPost && (
            <div className="rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-3 py-2 flex items-start justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-indigo-200">Alıntılanan: @{quotedPost.authorUsername}</div>
                <div className="text-white/75 truncate">{quotedPost.content}</div>
              </div>
              <button type="button" onClick={onClearQuotedPost} aria-label="Alıntıyı iptal et" className="text-white/60 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {chatShareDraft && (
            <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 flex items-start justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-cyan-200">
                  Sohbetten Alıntı · @{chatShareDraft.originalAuthor}
                  {chatShareDraft.channelName ? ` (#${chatShareDraft.channelName})` : ''}
                </div>
                <div className="text-white/75 truncate">{chatShareDraft.excerpt}</div>
              </div>
              <button type="button" onClick={onClearChatShareDraft} aria-label="Sohbet paylaşımını iptal et" className="text-white/60 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-1.5">
          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white/80 cursor-pointer transition"
            title="Görsel / Video Ekle"
          >
            <ImagePlus className="w-3.5 h-3.5 text-emerald-300" />
            <span>{uploading ? '...' : 'Medya'}</span>
            <input type="file" multiple accept="image/*,video/*" onChange={handleUploadFiles} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => setIsGifOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white/80 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-pink-300" />
            <span>GIF</span>
          </button>
          <button
            type="button"
            data-testid="social-toggle-poll-btn"
            onClick={() => setShowPoll((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition ${
              showPoll ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40' : 'bg-white/[0.06] hover:bg-white/[0.12] text-white/80'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>{t(language, 'socialAddPoll')}</span>
          </button>
          {activeVoiceInfo && (
            <button
              type="button"
              onClick={() => setAttachVoice((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition ${
                attachVoice ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40' : 'bg-white/[0.06] hover:bg-white/[0.12] text-white/80'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>#{activeVoiceInfo.channelName}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-black/35 border border-white/10 text-xs">
            <Globe className="w-3.5 h-3.5 text-white/55" />
            <select
              aria-label="Görünürlük"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as SocialPostVisibility)}
              className="bg-transparent text-white/90 outline-none cursor-pointer"
            >
              <option value="public" className="bg-slate-900">{t(language, 'socialVisibilityPublic')}</option>
              <option value="followers" className="bg-slate-900">{t(language, 'socialVisibilityFollowers')}</option>
              <option value="friends" className="bg-slate-900">{t(language, 'socialVisibilityFriends')}</option>
              {realServers.length > 0 && (
                <option value="server" className="bg-slate-900">{t(language, 'socialVisibilityServer')}</option>
              )}
            </select>
          </div>
          {visibility === 'server' && realServers.length > 0 && (
            <select
              aria-label="Sunucu seç"
              value={selectedServerId}
              onChange={(e) => setSelectedServerId(e.target.value)}
              className="px-2 py-1.5 rounded-xl bg-black/35 border border-white/10 text-xs text-white outline-none max-w-[130px]"
            >
              {realServers.map((s) => (
                <option key={s.id} value={s.id} className="bg-slate-900">{s.name}</option>
              ))}
            </select>
          )}
          <button
            type="submit"
            data-testid="social-post-submit-btn"
            disabled={submitting || uploading}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:brightness-110 disabled:opacity-45 text-xs font-bold text-white shadow-lg shadow-indigo-500/20 transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? '...' : t(language, 'socialPostSubmit')}</span>
          </button>
        </div>
      </div>

      <GifPickerModal
        isOpen={isGifOpen}
        onClose={() => setIsGifOpen(false)}
        onSelectGif={(gifUrl, title) => {
          setAttachments((prev) =>
            prev.length >= 4
              ? prev
              : [...prev, { id: `sgif-${Date.now()}`, url: gifUrl, name: title || 'GIF', type: 'gif' }]
          );
        }}
      />
    </form>
  );
};
