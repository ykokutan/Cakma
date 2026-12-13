import React, { useState } from 'react';
import {
  Bookmark,
  Coins,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Quote,
  Radio,
  Repeat2,
  Share2,
  Trash2,
} from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import type { SocialPostView } from '../../types';
import { parseSocialContentTokens } from '../../utils/socialApi';
import { parseMediaEmbedFromText } from '../../utils/mediaEmbedParser';
import { getNameGradientClass } from '../../utils/cosmeticsCatalog';
import { AvatarView } from '../AvatarView';
import { BentoMediaGrid } from '../chat/BentoMediaGrid';
import { EnhancedVideoPlayer } from '../chat/EnhancedVideoPlayer';
import { MediaEmbedCard } from '../chat/MediaEmbedCard';
import { SocialCommentsDrawer } from './SocialCommentsDrawer';

export interface SocialPostCardProps {
  post: SocialPostView;
  host: string;
  language: AppLanguage;
  onLike: (postId: string) => void;
  onRepost: (postId: string) => void;
  onQuote: (post: SocialPostView) => void;
  onBookmark: (postId: string) => void;
  onDelete: (postId: string) => void;
  onPin: (postId: string) => void;
  onVotePoll: (postId: string, optionId: string) => void;
  onTip: (post: SocialPostView, amountTry: number, message?: string) => Promise<boolean>;
  onShareToChat: (post: SocialPostView) => void;
  onReport: (post: SocialPostView) => void;
  onOpenProfile: (username: string) => void;
  onFilterHashtag: (tag: string) => void;
  onOpenLightbox: (url: string) => void;
  onJoinVoice: (channelId: string) => void;
  onCommentCountIncrement: (postId: string) => void;
}

export const SocialPostCard: React.FC<SocialPostCardProps> = ({
  post,
  host,
  language,
  onLike,
  onRepost,
  onQuote,
  onBookmark,
  onDelete,
  onPin,
  onVotePoll,
  onTip,
  onShareToChat,
  onReport,
  onOpenProfile,
  onFilterHashtag,
  onOpenLightbox,
  onJoinVoice,
  onCommentCountIncrement,
}) => {
  const [showComments, setShowComments] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showTipBox, setShowTipBox] = useState(false);
  const [tipAmount, setTipAmount] = useState('25');
  const [tipMessage, setTipMessage] = useState('');
  const [tipBusy, setTipBusy] = useState(false);

  const imageOrGifAttachments = post.attachments.filter((a) => a.type === 'image' || a.type === 'gif');
  const videoAttachments = post.attachments.filter((a) => a.type === 'video');
  const hasEmbed = Boolean(parseMediaEmbedFromText(post.content));
  const tokens = parseSocialContentTokens(post.content);

  const visibilityLabel =
    post.visibility === 'server' && post.serverName
      ? `# ${post.serverName}`
      : post.visibility === 'followers'
        ? t(language, 'socialVisibilityFollowers')
        : post.visibility === 'friends'
          ? t(language, 'socialVisibilityFriends')
          : t(language, 'socialVisibilityPublic');

  const handleTipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(tipAmount);
    if (!Number.isFinite(num) || num < 1) return;
    setTipBusy(true);
    try {
      const ok = await onTip(post, num, tipMessage.trim() || undefined);
      if (ok) {
        setShowTipBox(false);
        setTipMessage('');
      }
    } finally {
      setTipBusy(false);
    }
  };

  return (
    <article
      data-testid="social-post-card"
      data-post-id={post.id}
      className="rounded-3xl border border-white/10 bg-white/[0.035] hover:bg-white/[0.045] backdrop-blur-xl p-4 space-y-3 shadow-lg transition"
    >
      {post.isPinnedOnProfile && (
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
          <Pin className="w-3 h-3" />
          <span>Profile Sabitlendi</span>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile(post.authorUsername)}
            aria-label={`@${post.authorUsername} profilini aç`}
            className="w-10 h-10 rounded-full overflow-hidden bg-white/10 shrink-0 ring-1 ring-white/15 hover:ring-cyan-400 transition"
          >
            <AvatarView avatar={post.author.avatar} alt={post.authorUsername} fallback="👤" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenProfile(post.authorUsername)}
                className={`text-sm font-extrabold hover:underline truncate ${getNameGradientClass(post.author.nameGradient)}`}
              >
                @{post.authorUsername}
              </button>
              <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] text-white/60">
                {visibilityLabel}
              </span>
            </div>
            <div className="text-[11px] text-white/40">
              {new Date(post.createdAt).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowMenu((v) => !v)}
            aria-label="Gönderi seçenekleri"
            className="p-1.5 rounded-xl hover:bg-white/10 text-white/55 hover:text-white transition"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-8 z-30 w-44 rounded-2xl bg-[#121625]/95 border border-white/15 p-1.5 shadow-2xl backdrop-blur-xl space-y-0.5 text-xs">
              {post.canPin && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onPin(post.id);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-white/85 text-left"
                >
                  <Pin className="w-3.5 h-3.5 text-amber-300" />
                  <span>{post.isPinnedOnProfile ? t(language, 'socialUnpinPost') : t(language, 'socialPinPost')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onReport(post);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-amber-200 text-left"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{t(language, 'socialReportPost')}</span>
              </button>
              {post.canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onDelete(post.id);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-rose-500/20 text-rose-300 text-left"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t(language, 'socialDeletePost')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {post.content && (
        <p className="text-sm text-white/90 whitespace-pre-wrap break-words leading-relaxed">
          {tokens.map((tok, idx) =>
            tok.type === 'hashtag' ? (
              <button
                key={idx}
                type="button"
                onClick={() => onFilterHashtag(tok.tag)}
                className="text-cyan-300 hover:text-cyan-200 font-semibold hover:underline"
              >
                {tok.raw}
              </button>
            ) : tok.type === 'mention' ? (
              <button
                key={idx}
                type="button"
                onClick={() => onOpenProfile(tok.username)}
                className="text-indigo-300 hover:text-indigo-200 font-semibold hover:underline"
              >
                {tok.raw}
              </button>
            ) : (
              <React.Fragment key={idx}>{tok.value}</React.Fragment>
            )
          )}
        </p>
      )}

      {hasEmbed && <MediaEmbedCard text={post.content} language={language} />}

      {imageOrGifAttachments.length > 0 && (
        <BentoMediaGrid
          items={imageOrGifAttachments.map((a) => ({ id: a.id, url: a.url, name: a.name }))}
          onOpenLightbox={onOpenLightbox}
          language={language}
        />
      )}

      {videoAttachments.length > 0 && (
        <div className="space-y-2">
          {videoAttachments.map((vid) => (
            <EnhancedVideoPlayer key={vid.id} url={vid.url} name={vid.name} />
          ))}
        </div>
      )}

      {post.poll && (
        <div
          data-testid="social-poll-card"
          className="rounded-2xl border border-white/10 bg-black/30 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
            <span>{post.poll.question}</span>
            <span className="text-[11px] text-white/50">{post.poll.totalVotes} oy</span>
          </div>
          <div className="space-y-1.5">
            {post.poll.options.map((opt) => {
              const pct = post.poll && post.poll.totalVotes > 0
                ? Math.round((opt.votesCount / post.poll.totalVotes) * 100)
                : 0;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`social-poll-vote-${opt.id}`}
                  onClick={() => onVotePoll(post.id, opt.id)}
                  className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition flex items-center justify-between ${
                    opt.votedByMe
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-white font-bold'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-white/85'
                  }`}
                >
                  <span
                    className="absolute inset-y-0 left-0 bg-cyan-500/20 pointer-events-none transition-all"
                    style={{ width: `${pct}%` }}
                  />
                  <span className="relative z-10">{opt.text}</span>
                  <span className="relative z-10 font-mono text-[11px] text-white/75">{pct}%</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {post.voiceInvite && (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">#{post.voiceInvite.channelName}</div>
              <div className="text-[11px] text-emerald-200/75 truncate">{post.voiceInvite.serverName}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onJoinVoice(post.voiceInvite!.channelId)}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition shrink-0"
          >
            Odaya Katıl
          </button>
        </div>
      )}

      {post.chatShare && (
        <div className="rounded-2xl border border-indigo-400/25 bg-indigo-500/10 p-3 text-xs space-y-1">
          <div className="text-[11px] font-bold text-indigo-200">
            Sohbetten · @{post.chatShare.originalAuthor}
            {post.chatShare.channelName ? ` (#${post.chatShare.channelName})` : ''}
          </div>
          <p className="text-white/80 italic">&ldquo;{post.chatShare.excerpt}&rdquo;</p>
        </div>
      )}

      {post.quotedPost && (
        <div className="rounded-2xl border border-white/15 bg-black/30 p-3 text-xs space-y-1">
          <button
            type="button"
            onClick={() => onOpenProfile(post.quotedPost!.authorUsername)}
            className="font-bold text-white hover:text-cyan-300"
          >
            @{post.quotedPost.authorUsername}
          </button>
          <p className="text-white/75 line-clamp-3">{post.quotedPost.content}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.07] text-xs">
        <div className="flex items-center gap-1.5 sm:gap-3">
          <button
            type="button"
            data-testid="social-like-btn"
            onClick={() => onLike(post.id)}
            aria-label="Beğen"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl transition ${
              post.likedByMe ? 'bg-rose-500/20 text-rose-300 font-bold' : 'text-white/60 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-current' : ''}`} />
            <span>{post.likesCount}</span>
          </button>

          <button
            type="button"
            data-testid="social-comment-btn"
            onClick={() => setShowComments((v) => !v)}
            aria-label="Yorumlar"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-white/60 hover:bg-white/10 hover:text-white transition"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{post.commentsCount}</span>
          </button>

          <button
            type="button"
            data-testid="social-repost-btn"
            onClick={() => onRepost(post.id)}
            aria-label={t(language, 'socialRepost')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl transition ${
              post.repostedByMe ? 'bg-emerald-500/20 text-emerald-300 font-bold' : 'text-white/60 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Repeat2 className="w-3.5 h-3.5" />
            <span>{post.repostsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onQuote(post)}
            aria-label={t(language, 'socialQuote')}
            title={t(language, 'socialQuote')}
            className="p-1.5 rounded-xl text-white/60 hover:bg-white/10 hover:text-white transition"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="social-tip-btn"
            onClick={() => setShowTipBox((v) => !v)}
            title={t(language, 'socialTipTitle')}
            aria-label={t(language, 'socialTipBtn')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl transition ${
              post.tipsTotalTry > 0 ? 'bg-amber-500/20 text-amber-300 font-bold' : 'text-white/60 hover:bg-white/10 hover:text-amber-300'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>{post.tipsTotalTry > 0 ? `₺${post.tipsTotalTry}` : '₺'}</span>
          </button>

          <button
            type="button"
            onClick={() => onShareToChat(post)}
            aria-label={t(language, 'socialShareToChat')}
            title={t(language, 'socialShareToChat')}
            className="p-1.5 rounded-xl text-white/60 hover:bg-white/10 hover:text-white transition"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="social-bookmark-btn"
            onClick={() => onBookmark(post.id)}
            aria-label={t(language, 'socialBookmark')}
            title={t(language, 'socialBookmark')}
            className={`p-1.5 rounded-xl transition ${
              post.bookmarkedByMe ? 'bg-cyan-500/20 text-cyan-300' : 'text-white/60 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${post.bookmarkedByMe ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {showTipBox && (
        <form
          onSubmit={handleTipSubmit}
          className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 space-y-2 text-xs"
        >
          <div className="font-bold text-amber-200">{t(language, 'socialTipTitle')}</div>
          <div className="flex flex-wrap gap-1.5">
            {['10', '25', '50', '100'].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setTipAmount(amt)}
                className={`px-2.5 py-1 rounded-lg border font-bold ${
                  tipAmount === amt ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-black/30 text-white/80 border-white/15'
                }`}
              >
                ₺{amt}
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={5000}
              value={tipAmount}
              onChange={(e) => setTipAmount(e.target.value)}
              aria-label="Bahşiş tutarı"
              className="w-20 px-2 py-1 rounded-lg bg-black/40 border border-white/15 text-white outline-none"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={tipMessage}
              onChange={(e) => setTipMessage(e.target.value)}
              placeholder="İsteğe bağlı destek mesajı..."
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-white outline-none"
            />
            <button
              type="submit"
              disabled={tipBusy}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold transition"
            >
              {tipBusy ? '...' : 'Gönder'}
            </button>
          </div>
        </form>
      )}

      {showComments && (
        <SocialCommentsDrawer
          host={host}
          language={language}
          postId={post.id}
          onCommentAdded={() => onCommentCountIncrement(post.id)}
          onOpenProfile={onOpenProfile}
        />
      )}
    </article>
  );
};
