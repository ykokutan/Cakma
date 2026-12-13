import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, Compass, Flame, Layers, RefreshCw, Server as ServerIcon, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { t } from '../../utils/i18n';
import type {
  SocialChatShare,
  SocialFeedTab,
  SocialLiveVoiceSnapshot,
  SocialPostView,
  SocialStoryAuthorGroup,
  SocialSuggestedUser,
  SocialTrendingHashtag,
} from '../../types';
import {
  deleteSocialPost,
  fetchSocialFeed,
  fetchSocialStories,
  followSocialUser,
  reportSocialContent,
  tipSocialPost,
  toggleBookmarkSocialPost,
  toggleLikeSocialPost,
  togglePinSocialPost,
  toggleRepostSocialPost,
  voteSocialPostPoll,
} from '../../utils/socialApi';
import { appPrompt, appToast } from '../../utils/appDialogs';
import { AdSlot } from '../ads/AdSlot';
import { ChatLightbox } from '../ChatLightbox';
import { SocialPostCard } from './SocialPostCard';
import { SocialPostComposer } from './SocialPostComposer';
import { SocialProfileWall } from './SocialProfileWall';
import { SocialRightSidebar } from './SocialRightSidebar';
import { SocialStoriesBar } from './SocialStoriesBar';
import { SocialStoryCreatorModal, SocialStoryViewerModal } from './SocialStoryViewerModal';

interface SocialFeedWorkspaceProps {
  profileUsername: string | null;
  onChangeProfileUsername: (username: string | null) => void;
  shareDraft: SocialChatShare | null;
  onClearShareDraft: () => void;
  onCloseSocial?: () => void;
}

export const SocialFeedWorkspace: React.FC<SocialFeedWorkspaceProps> = ({
  profileUsername,
  onChangeProfileUsername,
  shareDraft,
  onClearShareDraft,
  onCloseSocial,
}) => {
  const { currentUser, currentServerHost, isDedicatedServer, resetToMainServer, language } = useAuth();
  const { servers, activeChannel, onlineUsers, sendMessage, openDirectMessage, selectServer, selectChannel } = useChat();
  const { connectedVoiceChannelId, joinVoiceChannel } = useVoice();

  const [tab, setTab] = useState<SocialFeedTab>('discover');
  const [hashtagFilter, setHashtagFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [posts, setPosts] = useState<SocialPostView[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [trendingHashtags, setTrendingHashtags] = useState<SocialTrendingHashtag[]>([]);
  const [suggestedUsers, setSuggestedUsers] = useState<SocialSuggestedUser[]>([]);
  const [liveVoiceRooms, setLiveVoiceRooms] = useState<SocialLiveVoiceSnapshot[]>([]);
  const [storyGroups, setStoryGroups] = useState<SocialStoryAuthorGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [quotedPost, setQuotedPost] = useState<SocialPostView | null>(null);
  const [isStoryCreatorOpen, setIsStoryCreatorOpen] = useState(false);
  const [viewingStoryGroupIdx, setViewingStoryGroupIdx] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const loadFeedAndStories = useCallback(async () => {
    if (isDedicatedServer) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [feedRes, storiesRes] = await Promise.all([
        fetchSocialFeed(currentServerHost, { tab, hashtag: hashtagFilter, q: searchQuery, limit: 20 }),
        fetchSocialStories(currentServerHost),
      ]);
      if (feedRes.ok) {
        setPosts(feedRes.posts || []);
        setNextCursor(feedRes.nextCursor || null);
        setTrendingHashtags(feedRes.trendingHashtags || []);
        setSuggestedUsers(feedRes.suggestedUsers || []);
        setLiveVoiceRooms(feedRes.liveVoiceRooms || []);
      }
      if (storiesRes.ok) {
        setStoryGroups(storiesRes.groups || []);
      }
    } finally {
      setLoading(false);
    }
  }, [currentServerHost, isDedicatedServer, tab, hashtagFilter, searchQuery]);

  useEffect(() => {
    void loadFeedAndStories();
  }, [loadFeedAndStories]);

  if (isDedicatedServer) {
    return (
      <div data-testid="social-feed-workspace" className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md rounded-3xl border border-white/15 bg-black/45 p-7 text-center space-y-4 shadow-2xl">
          <ServerIcon className="w-10 h-10 text-cyan-300 mx-auto" />
          <h2 className="text-base font-extrabold text-white">{t(language, 'socialFeedTitle')}</h2>
          <p className="text-xs text-white/70 leading-relaxed">{t(language, 'socialDedicatedNotice')}</p>
          <button
            type="button"
            onClick={resetToMainServer}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-xs font-bold text-white shadow-lg"
          >
            {t(language, 'socialBackToMainFeed')}
          </button>
        </div>
      </div>
    );
  }

  const handleLoadMore = async () => {
    if (!nextCursor) return;
    const res = await fetchSocialFeed(currentServerHost, {
      tab,
      hashtag: hashtagFilter,
      q: searchQuery,
      cursor: nextCursor,
      limit: 20,
    });
    if (res.ok) {
      setPosts((prev) => [...prev, ...(res.posts || [])]);
      setNextCursor(res.nextCursor || null);
    }
  };

  const handleLike = async (postId: string) => {
    const res = await toggleLikeSocialPost(currentServerHost, postId);
    if (res.ok) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, likedByMe: Boolean(res.liked), likesCount: res.likesCount ?? p.likesCount }
            : p
        )
      );
    }
  };

  const handleRepost = async (postId: string) => {
    const res = await toggleRepostSocialPost(currentServerHost, postId);
    if (res.ok) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, repostedByMe: Boolean(res.reposted), repostsCount: res.repostsCount ?? p.repostsCount }
            : p
        )
      );
    }
  };

  const handleBookmark = async (postId: string) => {
    const res = await toggleBookmarkSocialPost(currentServerHost, postId);
    if (res.ok) {
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, bookmarkedByMe: Boolean(res.bookmarked) } : p))
      );
    }
  };

  const handleDelete = async (postId: string) => {
    const res = await deleteSocialPost(currentServerHost, postId);
    if (res.ok) setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const handlePin = async (postId: string) => {
    const res = await togglePinSocialPost(currentServerHost, postId);
    if (res.ok) {
      setPosts((prev) => prev.map((p) => ({ ...p, isPinnedOnProfile: p.id === postId ? Boolean(res.pinned) : false })));
      appToast(res.pinned ? 'Gönderi profilinize sabitlendi.' : 'Sabitleme kaldırıldı.', 'success');
    }
  };

  const handleVotePoll = async (postId: string, optionId: string) => {
    const res = await voteSocialPostPoll(currentServerHost, postId, optionId);
    if (res.ok && res.post) {
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post! : p)));
    } else if (res.error) {
      appToast(res.error, 'error');
    }
  };

  const handleTip = async (post: SocialPostView, amountTry: number, message?: string) => {
    const res = await tipSocialPost(currentServerHost, post.id, amountTry, message);
    if (res.ok) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                tipsTotalTry: res.tipsTotalTry ?? p.tipsTotalTry,
                tipsCount: res.tipsCount ?? p.tipsCount,
              }
            : p
        )
      );
      appToast(`@${post.authorUsername} kullanıcısına ₺${amountTry} bahşiş gönderildi.`, 'success');
      return true;
    }
    appToast(res.error || 'Bahşiş gönderilemedi.', 'error');
    return false;
  };

  const handleShareToChat = async (post: SocialPostView) => {
    const shareText = `📣 **@${post.authorUsername}** (Sosyal Akış): ${post.content.slice(0, 260)}`;
    if (activeChannel && activeChannel.type === 'text') {
      sendMessage(shareText, []);
      appToast(`#${activeChannel.name} kanalına iletildi.`, 'success');
      return;
    }
    const firstSrv = servers.find((s) => s.id !== 'direct-messages');
    const firstCh = firstSrv?.channels.find((c) => c.type === 'text');
    if (firstSrv && firstCh) {
      selectServer(firstSrv.id);
      selectChannel(firstCh.id);
      setTimeout(() => sendMessage(shareText, []), 60);
      appToast(`#${firstCh.name} kanalına iletildi.`, 'success');
    } else {
      appToast('Paylaşılabilecek metin kanalı bulunamadı.', 'warning');
    }
  };

  const handleReport = async (post: SocialPostView) => {
    const reason = await appPrompt({
      title: 'İçeriği Şikayet Et',
      message: '5651 Şikayet Nedeni (en az 3 karakter):',
      placeholder: 'Şikayet gerekçenizi yazın...',
    });
    if (!reason || reason.trim().length < 3) return;
    const res = await reportSocialContent(currentServerHost, {
      targetType: 'post',
      targetId: post.id,
      category: 'harassment',
      reason: reason.trim(),
    });
    if (res.ok) appToast('Şikayetiniz moderatörlere iletildi.', 'success');
  };

  const handleFollowFromSidebar = async (uname: string) => {
    const res = await followSocialUser(currentServerHost, uname);
    if (res.ok) void loadFeedAndStories();
  };

  const cardCallbacks = {
    onLike: (id: string) => void handleLike(id),
    onRepost: (id: string) => void handleRepost(id),
    onQuote: (p: SocialPostView) => setQuotedPost(p),
    onBookmark: (id: string) => void handleBookmark(id),
    onDelete: (id: string) => void handleDelete(id),
    onPin: (id: string) => void handlePin(id),
    onVotePoll: (pid: string, oid: string) => void handleVotePoll(pid, oid),
    onTip: handleTip,
    onShareToChat: (p: SocialPostView) => void handleShareToChat(p),
    onReport: (p: SocialPostView) => void handleReport(p),
    onOpenProfile: (uname: string) => onChangeProfileUsername(uname),
    onFilterHashtag: (tag: string) => {
      onChangeProfileUsername(null);
      setHashtagFilter(tag);
    },
    onOpenLightbox: (url: string) => setLightboxUrl(url),
    onJoinVoice: (channelId: string) => joinVoiceChannel(channelId),
    onCommentCountIncrement: (postId: string) =>
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p))),
  };

  return (
    <div
      data-testid="social-feed-workspace"
      className="flex-1 min-w-0 h-full overflow-hidden flex flex-col bg-gradient-to-b from-[#0b101d]/65 via-[#0b0e18]/75 to-[#080a12]/85 backdrop-blur-2xl"
    >
      <header className="h-14 px-4 sm:px-6 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500/25 to-amber-500/25 border border-rose-400/35 flex items-center justify-center text-rose-300">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-white tracking-tight">{t(language, 'socialFeedTitle')}</h1>
            <p className="text-[11px] text-white/45 hidden sm:block">24s Hikayeler · Gönderiler · Etiketler</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadFeedAndStories()}
          aria-label="Akışı yenile"
          className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/15 border border-white/10 text-white/75 hover:text-white transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-cyan-300' : ''}`} />
        </button>
      </header>

      <div className="flex-1 overflow-hidden flex justify-center gap-6 px-3 sm:px-6 py-4">
        <div className="flex-1 max-w-2xl overflow-y-auto no-scrollbar space-y-4 pb-8">
          {profileUsername ? (
            <SocialProfileWall
              host={currentServerHost}
              language={language}
              username={profileUsername}
              onBack={() => onChangeProfileUsername(null)}
              onMessageUser={(uname) => {
                const found = onlineUsers.find((u) => u.username.toLowerCase() === uname.toLowerCase());
                openDirectMessage(
                  found || {
                    id: uname,
                    username: uname,
                    avatar: '👤',
                    status: 'offline',
                    isMuted: false,
                    isDeafened: false,
                    isSpeaking: false,
                    role: 'user',
                  }
                );
                onCloseSocial?.();
              }}
              cardCallbacks={cardCallbacks}
            />
          ) : (
            <>
              <SocialStoriesBar
                language={language}
                groups={storyGroups}
                onAddStory={() => setIsStoryCreatorOpen(true)}
                onOpenGroup={(idx) => setViewingStoryGroupIdx(idx)}
              />

              <SocialPostComposer
                host={currentServerHost}
                language={language}
                currentUser={currentUser}
                servers={servers}
                activeVoiceChannelId={connectedVoiceChannelId}
                quotedPost={quotedPost}
                onClearQuotedPost={() => setQuotedPost(null)}
                chatShareDraft={shareDraft}
                onClearChatShareDraft={onClearShareDraft}
                onCreated={(newPost) => {
                  setPosts((prev) => [newPost, ...prev]);
                  void loadFeedAndStories();
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'discover', label: t(language, 'socialTabDiscover'), icon: Compass },
                      { id: 'following', label: t(language, 'socialTabFollowing'), icon: Users },
                      { id: 'servers', label: t(language, 'socialTabServers'), icon: Layers },
                      { id: 'bookmarks', label: t(language, 'socialTabBookmarks'), icon: Bookmark },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`social-tab-${id}`}
                      onClick={() => setTab(id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-bold transition shrink-0 ${
                        tab === id
                          ? 'bg-gradient-to-r from-indigo-500/80 to-cyan-500/80 text-white shadow-md'
                          : 'bg-white/[0.05] text-white/65 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {hashtagFilter && (
                  <button
                    type="button"
                    onClick={() => setHashtagFilter('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/35 text-xs font-bold text-cyan-200"
                  >
                    <span>#{hashtagFilter}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {loading && posts.length === 0 ? (
                <div className="py-12 text-center text-xs text-white/45">Akış yükleniyor...</div>
              ) : posts.length === 0 ? (
                <div className="rounded-3xl border border-white/10 bg-white/[0.02] p-10 text-center text-xs text-white/50">
                  {t(language, 'socialNoPosts')}
                </div>
              ) : (
                <div className="space-y-3">
                  {posts.map((post, idx) => (
                    <React.Fragment key={post.id}>
                      <SocialPostCard post={post} host={currentServerHost} language={language} {...cardCallbacks} />
                      {idx > 0 && idx % 5 === 0 && <AdSlot slot="social_feed" variant="compact" />}
                    </React.Fragment>
                  ))}
                  {nextCursor && (
                    <button
                      type="button"
                      onClick={() => void handleLoadMore()}
                      className="w-full py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-white/80 transition"
                    >
                      Daha Fazla Göster
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <SocialRightSidebar
          language={language}
          searchQuery={searchQuery}
          onChangeSearch={setSearchQuery}
          trendingHashtags={trendingHashtags}
          suggestedUsers={suggestedUsers}
          liveVoiceRooms={liveVoiceRooms}
          onSelectHashtag={(tag) => {
            onChangeProfileUsername(null);
            setHashtagFilter(tag);
          }}
          onFollowUser={(u) => void handleFollowFromSidebar(u)}
          onOpenProfile={(u) => onChangeProfileUsername(u)}
          onJoinVoice={(chId) => joinVoiceChannel(chId)}
        />
      </div>

      {isStoryCreatorOpen && (
        <SocialStoryCreatorModal
          host={currentServerHost}
          language={language}
          onClose={() => setIsStoryCreatorOpen(false)}
          onCreated={() => void loadFeedAndStories()}
        />
      )}

      {viewingStoryGroupIdx !== null && (
        <SocialStoryViewerModal
          host={currentServerHost}
          language={language}
          groups={storyGroups}
          initialGroupIndex={viewingStoryGroupIdx}
          currentUsername={currentUser?.username || ''}
          onClose={() => setViewingStoryGroupIdx(null)}
          onUpdated={() => void loadFeedAndStories()}
          onOpenProfile={(u) => onChangeProfileUsername(u)}
        />
      )}

      {lightboxUrl && (
        <ChatLightbox
          images={[{ url: lightboxUrl, name: 'Medya' }]}
          currentIndex={0}
          onChangeIndex={() => {}}
          onClose={() => setLightboxUrl(null)}
          language={language}
        />
      )}
    </div>
  );
};
