import React, { useState } from 'react';
import { useChat } from '../context/ChatContext';
import { useSocial } from '../context/SocialContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { AvatarView } from './AvatarView';
import { appConfirm } from '../utils/appDialogs';
import { FriendUser, User } from '../types';
import { AdSlot } from './ads/AdSlot';
import {
  Users,
  UserPlus,
  MessageCircle,
  Phone,
  UserMinus,
  Check,
  X,
  Search,
  Clock,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Compass,
  Plus,
  Gamepad2,
  Volume2,
} from 'lucide-react';

interface FriendsDashboardProps {
  onOpenProfile: (user: User) => void;
  onOpenExplore?: () => void;
  onOpenCreateServer?: () => void;
}

type TabType = 'online' | 'all' | 'pending' | 'add';

export const FriendsDashboard: React.FC<FriendsDashboardProps> = ({
  onOpenProfile,
  onOpenExplore,
  onOpenCreateServer,
}) => {
  const { servers, openDirectMessage, onlineUsers } = useChat();
  const { friends, incomingFriendRequests, outgoingFriendRequests, sendFriendRequest, acceptFriendRequest, declineFriendRequest, cancelFriendRequest, removeFriend, startDirectCall } = useSocial();
  const { missedCalls, unreadMissedCallCount, ackMissedCalls } = useWorkspace();

  const [activeTab, setActiveTab] = useState<TabType>('online');
  const [searchQuery, setSearchQuery] = useState('');
  const [addUsernameInput, setAddUsernameInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync friends with real-time online status
  const friendsWithStatus = friends.map((f) => {
    const liveUser = onlineUsers.find(
      (u) => u.username.toLowerCase() === f.username.toLowerCase()
    );
    return {
      ...f,
      status: liveUser ? liveUser.status : 'offline',
      id: liveUser ? liveUser.id : f.id,
      isSpeaking: liveUser?.isSpeaking || false,
      statusMessage: liveUser?.statusMessage || f.statusMessage,
      avatar: liveUser?.avatar || f.avatar,
    };
  });

  const onlineFriends = friendsWithStatus.filter((f) => f.status !== 'offline');
  const activeNowUsers = onlineUsers.filter(
    (u) => u.status !== 'offline' && Boolean(u.currentVoiceChannelId || u.activity)
  );
  const pendingCount = incomingFriendRequests.length + outgoingFriendRequests.length;

  const filteredFriends = (activeTab === 'online' ? onlineFriends : friendsWithStatus).filter(
    (f) => f.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = addUsernameInput.trim();
    if (!target) return;

    setIsSubmitting(true);
    setFeedback(null);
    try {
      const res = await sendFriendRequest(target);
      if (res.success) {
        setFeedback({ type: 'success', message: res.message || 'İstek başarıyla gönderildi!' });
        setAddUsernameInput('');
      } else {
        setFeedback({ type: 'error', message: res.error || 'İstek gönderilemedi.' });
      }
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Bir hata oluştu.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenDM = (friend: FriendUser) => {
    const liveUser = onlineUsers.find((u) => u.username.toLowerCase() === friend.username.toLowerCase());
    openDirectMessage({
      id: liveUser ? liveUser.id : friend.id,
      username: friend.username,
      avatar: friend.avatar,
      role: friend.role,
      status: friend.status,
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
    });
  };

  const handleStartCall = (friend: FriendUser) => {
    const liveUser = onlineUsers.find((u) => u.username.toLowerCase() === friend.username.toLowerCase());
    startDirectCall({
      id: liveUser ? liveUser.id : friend.id,
      username: friend.username,
      avatar: friend.avatar,
      role: friend.role,
      status: friend.status,
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
    });
  };

  const handleFriendClick = (friend: FriendUser) => {
    const liveUser = onlineUsers.find((u) => u.username.toLowerCase() === friend.username.toLowerCase());
    onOpenProfile({
      id: liveUser ? liveUser.id : friend.id,
      username: friend.username,
      avatar: friend.avatar,
      role: friend.role,
      status: friend.status,
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
      statusMessage: friend.statusMessage,
    });
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent select-none">
      {/* Top Navbar — Spatial Glass 2.0 */}
      <header className="min-h-14 py-2 px-4 sm:px-6 border-b border-white/[0.07] flex items-center justify-between gap-3 shrink-0 bg-gradient-to-r from-white/[0.03] via-indigo-500/[0.03] to-white/[0.02] backdrop-blur-2xl shadow-sm overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5 pr-3 sm:pr-4 border-r border-white/10 font-bold text-sm text-white shrink-0">
            <div className="w-7 h-7 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Users className="w-4 h-4" />
            </div>
            <span>Arkadaşlar</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-[10px] font-bold text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {onlineFriends.length}
            </span>
          </div>

          {/* Segmented Spatial Capsule Tabs */}
          <div className="spatial-capsule p-1 rounded-full flex items-center gap-0.5 text-xs font-semibold shrink-0 border border-white/10 bg-white/[0.03]">
            <button
              onClick={() => setActiveTab('online')}
              className={`px-3 py-1.5 rounded-full transition ${
                activeTab === 'online'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              Çevrimiçi ({onlineFriends.length})
            </button>

            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-full transition ${
                activeTab === 'all'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              Tümü ({friends.length})
            </button>

            <button
              onClick={() => setActiveTab('pending')}
              className={`relative px-3 py-1.5 rounded-full transition ${
                activeTab === 'pending'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <span>Bekleyen</span>
              {pendingCount > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('add')}
              className={`px-3 py-1.5 rounded-full font-bold transition flex items-center gap-1.5 ${
                activeTab === 'add'
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 shadow-sm'
                  : 'text-emerald-400 hover:bg-emerald-500/15'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Arkadaş Ekle</span>
            </button>
          </div>
        </div>

        {(onOpenExplore || onOpenCreateServer) && (
          <div className="hidden md:flex items-center gap-2 shrink-0">
            {onOpenCreateServer && (
              <button
                type="button"
                onClick={onOpenCreateServer}
                className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-white/85 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Sunucu Oluştur</span>
              </button>
            )}
            {onOpenExplore && (
              <button
                type="button"
                onClick={onOpenExplore}
                className="px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Keşfet</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main 2-Column Spatial Body */}
      <div className="flex-1 min-h-0 flex flex-col xl:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 space-y-4">
        {servers.length === 0 && (onOpenExplore || onOpenCreateServer) && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-cyan-500/10 to-indigo-500/10 border border-emerald-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">Henüz bir sunucuya katılmadın</div>
                <p className="text-xs text-white/65 mt-0.5 leading-relaxed">
                  Sunucuları Keşfet ekranından ilgini çeken topluluklara katılabilir veya kendi ses sunucunu kurabilirsin.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenCreateServer && (
                <button
                  type="button"
                  onClick={onOpenCreateServer}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Sunucu Oluştur
                </button>
              )}
              {onOpenExplore && (
                <button
                  type="button"
                  onClick={onOpenExplore}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-500/25 transition"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Sunucuları Keşfet
                </button>
              )}
            </div>
          </div>
        )}
        {/* ADD FRIEND TAB */}
        {activeTab === 'add' ? (
          <div className="max-w-2xl space-y-5 animate-fade-in">
            <div className="p-6 rounded-3xl bg-gradient-to-br from-emerald-500/10 via-white/[0.03] to-cyan-500/10 border border-emerald-400/20 shadow-xl space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  <UserPlus className="w-3 h-3" />
                  Sosyal Ağ
                </div>
                <h2 className="text-lg font-extrabold text-white tracking-tight">
                  Arkadaş Ekle
                </h2>
                <p className="text-xs text-white/60 leading-relaxed">
                  Kullanıcı adını girerek Çakma ağındaki arkadaşlarına anında istek gönderebilirsin.
                </p>
              </div>

              <form
                onSubmit={handleSendRequest}
                className="relative flex flex-col sm:flex-row sm:items-center gap-2 p-2 rounded-2xl bg-black/45 border border-white/15 focus-within:border-emerald-400/70 shadow-xl transition"
              >
                <input
                  type="text"
                  value={addUsernameInput}
                  onChange={(e) => setAddUsernameInput(e.target.value)}
                  placeholder="Arkadaş olarak eklemek istediğiniz kullanıcı adı..."
                  className="flex-1 bg-transparent px-3 py-1.5 text-sm text-white placeholder-white/35 outline-none"
                />
                <button
                  type="submit"
                  disabled={!addUsernameInput.trim() || isSubmitting}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 text-black text-xs font-extrabold transition shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Gönderiliyor...' : 'İstek Gönder'}</span>
                </button>
              </form>

              {feedback && (
                <div
                  className={`p-3 rounded-2xl border text-xs flex items-center gap-2.5 animate-fade-in ${
                    feedback.type === 'success'
                      ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-200'
                      : 'bg-rose-500/12 border-rose-500/30 text-rose-200'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div className="pt-3 border-t border-white/10 flex items-center gap-3 text-white/50 text-xs">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  İpucu: Arkadaşın çevrimdışı olsa bile kullanıcı adını yazarak istek gönderebilirsin.
                </span>
              </div>
            </div>
          </div>
        ) : activeTab === 'pending' ? (
          /* PENDING REQUESTS TAB */
          <div className="space-y-6 max-w-2xl animate-fade-in">
            {/* Incoming Requests */}
            <div className="space-y-3">
              <div className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                Gelen İstekler — {incomingFriendRequests.length}
              </div>

              {incomingFriendRequests.length === 0 ? (
                <div className="text-xs text-white/30 py-4 text-center bg-white/[0.02] rounded-2xl border border-white/5">
                  Bekleyen gelen arkadaşlık isteği yok.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {incomingFriendRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 hover:bg-white/[0.07] transition"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-lg">
                          {req.fromAvatar || '👤'}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white">{req.fromUsername}</div>
                          <div className="text-[10px] text-white/40 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Gelen Arkadaşlık İsteği · {req.createdAt}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => acceptFriendRequest(req.id)}
                          className="w-9 h-9 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 border border-emerald-400/30 text-emerald-300 hover:text-white flex items-center justify-center transition shadow"
                          title="Kabul Et"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => declineFriendRequest(req.id)}
                          className="w-9 h-9 rounded-xl bg-red-500/20 hover:bg-red-500 border border-red-400/30 text-red-300 hover:text-white flex items-center justify-center transition shadow"
                          title="Reddet"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Outgoing Requests */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <div className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                Giden İstekler — {outgoingFriendRequests.length}
              </div>

              {outgoingFriendRequests.length === 0 ? (
                <div className="text-xs text-white/30 py-4 text-center bg-white/[0.02] rounded-2xl border border-white/5">
                  Bekleyen giden arkadaşlık isteği yok.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {outgoingFriendRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 hover:bg-white/[0.07] transition"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-lg">
                          👤
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white">{req.toUsername}</div>
                          <div className="text-[10px] text-white/40 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Giden Arkadaşlık İsteği · {req.createdAt}
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => cancelFriendRequest(req.id)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-red-500/20 text-white/70 hover:text-red-300 border border-white/10 text-xs font-semibold transition"
                      >
                        İptal Et
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ONLINE & ALL FRIENDS TABS */
          <div className="space-y-4 max-w-3xl animate-fade-in">
            {/* Search Filter */}
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Arkadaşlarda ara..."
                className="w-full bg-black/40 border border-white/10 text-xs text-white rounded-xl px-3 py-2 pl-9 outline-none focus:border-blue-500 transition placeholder:text-white/30"
              />
              <Search className="w-4 h-4 text-white/40 absolute left-3 top-2.5" />
            </div>

            <div className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">
              {activeTab === 'online' ? 'Çevrimiçi Arkadaşlar' : 'Tüm Arkadaşlar'} — {filteredFriends.length}
            </div>

            {filteredFriends.length === 0 ? (
              <div className="text-center py-12 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center text-2xl mx-auto">
                  👥
                </div>
                <div className="text-sm text-white/60 font-medium">
                  {activeTab === 'online'
                    ? 'Şu anda çevrimiçi arkadaş bulunmuyor.'
                    : 'Henüz arkadaş listenizde kimse yok.'}
                </div>
                <button
                  onClick={() => setActiveTab('add')}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition shadow-lg shadow-emerald-500/30"
                >
                  Arkadaş Ekle
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredFriends.map((friend) => (
                  <div
                    key={friend.username}
                    onClick={() => handleFriendClick(friend)}
                    className="group flex items-center justify-between p-3 px-3.5 rounded-2xl bg-white/[0.035] border border-white/[0.08] hover:bg-white/[0.08] hover:border-white/15 cursor-pointer transition shadow-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <div
                          className={`w-10 h-10 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center text-lg overflow-hidden ${
                            (friend as FriendUser & { isSpeaking?: boolean }).isSpeaking ? 'ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.45)]' : ''
                          }`}
                        >
                          <AvatarView avatar={friend.avatar} alt={friend.username} fallback="👤" className="w-full h-full object-cover" />
                        </div>
                        <div
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-black ${
                            friend.status === 'online'
                              ? 'bg-emerald-400'
                              : friend.status === 'idle'
                              ? 'bg-amber-400'
                              : friend.status === 'dnd'
                              ? 'bg-red-400'
                              : 'bg-white/30'
                          }`}
                        />
                      </div>

                      <div className="truncate">
                        <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                          <span>{friend.username}</span>
                          {friend.role === 'admin' && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-bold">
                              Admin
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-white/50 truncate">
                          {friend.statusMessage || (friend.status === 'offline' ? 'Çevrimdışı' : 'Çevrimiçi')}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div
                      className="flex items-center gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => handleOpenDM(friend)}
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition shadow"
                        title="Özel Mesaj Gönder"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleStartCall(friend)}
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-emerald-500/20 text-white/70 hover:text-emerald-400 flex items-center justify-center transition shadow"
                        title="Sesli Ara"
                      >
                        <Phone className="w-4 h-4" />
                      </button>

                      <button
                        onClick={async () => {
                          if (await appConfirm({ title: 'Arkadaşlıktan Çıkar', message: `${friend.username} adlı kullanıcıyı arkadaş listenizden çıkarmak istediğinize emin misiniz?`, danger: true, confirmLabel: 'Çıkar' })) {
                            removeFriend(friend.username);
                          }
                        }}
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-red-500/20 text-white/40 hover:text-red-400 flex items-center justify-center transition opacity-0 group-hover:opacity-100"
                        title="Arkadaşlıktan Çıkar"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        </div>

        {/* Şu An Aktif — Sağ Spatial Panel */}
        <aside className="hidden xl:flex xl:w-80 shrink-0 border-l border-white/[0.07] bg-white/[0.02] backdrop-blur-xl flex-col p-5 overflow-y-auto gap-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white/75 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Şu An Aktif
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.1] text-[10px] font-bold text-white/70">
              {activeNowUsers.length}
            </span>
          </div>

          {activeNowUsers.length === 0 ? (
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] text-center space-y-1.5">
              <div className="text-xs font-semibold text-white/75">Şimdilik sessiz...</div>
              <p className="text-[11px] text-white/45 leading-relaxed">
                Bir arkadaşın ses odasına girdiğinde veya bir oyun başlattığında canlı kartı burada görünür.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeNowUsers.map((u) => (
                <div
                  key={u.id}
                  onClick={() => onOpenProfile(u)}
                  className="p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] hover:border-white/15 transition cursor-pointer space-y-2 shadow-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                      <AvatarView avatar={u.avatar} alt={u.username} fallback="👤" className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">{u.username}</div>
                      <div className="text-[11px] text-white/55 truncate">
                        {u.activity?.name
                          ? `${u.activity.name}`
                          : u.currentVoiceChannelId
                          ? 'Ses kanalında aktif'
                          : 'Çevrimiçi'}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    {u.currentVoiceChannelId && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 font-semibold">
                        <Volume2 className="w-3 h-3" />
                        Seste
                      </span>
                    )}
                    {u.activity?.name && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full ui-accent-soft font-semibold truncate max-w-full">
                        <Gamepad2 className="w-3 h-3 shrink-0" />
                        <span className="truncate">{u.activity.name}</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {missedCalls.length > 0 && (
            <div className="mb-4 p-3 rounded-2xl bg-rose-500/[0.08] border border-rose-400/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Clock className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span className="text-xs font-bold text-white truncate">Cevapsız Aramalar</span>
                  {unreadMissedCallCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/35 text-[10px] font-bold text-rose-200">
                      {unreadMissedCallCount}
                    </span>
                  )}
                </div>
                {unreadMissedCallCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void ackMissedCalls()}
                    className="text-[10px] font-semibold text-rose-200/80 hover:text-white px-2 py-0.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] transition shrink-0"
                  >
                    Okundu
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {missedCalls.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 p-2 rounded-xl border ${
                      item.acked
                        ? 'bg-white/[0.02] border-white/[0.06]'
                        : 'bg-rose-500/10 border-rose-400/25'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {item.callerUsername}
                      </div>
                      <div className="text-[10px] text-white/50 truncate">
                        {item.reason === 'timeout' ? 'Yanıtsız arama' : 'Kaçırılan arama'} •{' '}
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void ackMissedCalls([item.id]);
                        startDirectCall({
                          id: '',
                          username: item.callerUsername,
                          avatar:
                            item.callerAvatar || item.callerUsername[0]?.toUpperCase() || 'U',
                          role: 'user',
                          status: 'online',
                          isMuted: false,
                          isDeafened: false,
                          isSpeaking: false,
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-[11px] font-semibold text-emerald-200 transition shrink-0"
                    >
                      <Phone className="w-3 h-3" />
                      Geri Ara
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <AdSlot slot="friends_sidebar" variant="sidebar" />

          {(onOpenExplore || onOpenCreateServer) && (
            <div className="mt-auto pt-4 border-t border-white/[0.07] space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                Hızlı Sunucu İşlemleri
              </div>
              <div className="grid grid-cols-1 gap-2">
                {onOpenExplore && (
                  <button
                    type="button"
                    onClick={onOpenExplore}
                    className="w-full p-2.5 rounded-2xl bg-indigo-500/12 hover:bg-indigo-500/20 border border-indigo-400/25 text-left transition flex items-center gap-2.5"
                  >
                    <Compass className="w-4 h-4 text-indigo-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Sunucuları Keşfet</div>
                      <div className="text-[10px] text-white/50 truncate">Topluluklar & davet bağlantıları</div>
                    </div>
                  </button>
                )}
                {onOpenCreateServer && (
                  <button
                    type="button"
                    onClick={onOpenCreateServer}
                    className="w-full p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left transition flex items-center gap-2.5"
                  >
                    <Plus className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Yeni Sunucu Kur</div>
                      <div className="text-[10px] text-white/50 truncate">Sesli & E2EE oda stüdyosu</div>
                    </div>
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};