import React, { useEffect, useRef, useState } from 'react';
import { Award, Clock, Copy, Gamepad2, Headphones, Layers, Radio, Shield, Sparkles, Star, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useSocial } from '../context/SocialContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { t } from '../utils/i18n';
import { isTauriRuntime } from '../utils/authFetch';
import { isUserServerOwner } from '../utils/serverIdentity';
import { STATUS_EXPIRY_KEY, StatusExpiryPreset, computeStatusExpiryTimestamp } from '../utils/statusExpiry';
import type { User } from '../types';
import { fetchOAuthProviders, type OAuthProvidersAvailability } from '../utils/oauthClient';
import { processUploadedImage } from './AvatarView';
import { AVATAR_FRAME_CATALOG, getNameGradientClass } from '../utils/cosmeticsCatalog';
import { computeUserAchievements } from '../utils/achievementsCatalog';
import { ActivitySelectorModal } from './ActivitySelectorModal';
import { ReportContentModal } from './ReportContentModal';
import { BANNER_PRESETS, UserProfileAvatarActionBar, UserProfileBannerBar } from './profile/UserProfileHeaderAndBanner';
import { UserProfileCustomizersPanel, UserProfileStatusAndBioEditor } from './profile/UserProfileEditorSection';
import { UserProfileSocialAndWalletFooter, UserProfileTabsView } from './profile/UserProfileTabsAndFooter';

interface UserProfileModalProps {
  user: User;
  onClose: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ user: propUser, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, true, onClose);
  const { currentUser, logout, currentServerHost, language } = useAuth();
  const { onlineUsers, openDirectMessage, activeServer, servers } = useChat();
  const { startDirectCall, friends, incomingFriendRequests, outgoingFriendRequests, sendFriendRequest, acceptFriendRequest, removeFriend, blockUser, unblockUser } = useSocial();
  const { socket, updateProfileDetails, timeoutMember, userNotes, setUserNote: setGlobalUserNote, showcaseBadges, setShowcaseBadges, updateUserActivity, transferWalletBalance } = useWorkspace();
  const [oauthAvail, setOauthAvail] = useState<OAuthProvidersAvailability | null>(null);
  const [connBusy, setConnBusy] = useState<string | null>(null);

  useEffect(() => {
    void fetchOAuthProviders(currentServerHost).then(setOauthAvail);
  }, [currentServerHost]);

  const isMe = currentUser?.id === propUser.id || currentUser?.username.toLowerCase() === propUser.username.toLowerCase();
  const user = isMe && currentUser
    ? currentUser
    : (onlineUsers.find((u) => u.id === propUser.id || u.username.toLowerCase() === propUser.username.toLowerCase()) || propUser);
  const isBlocked = Boolean(currentUser?.blockedUsers?.includes(user.username));
  const canTimeout = Boolean(!isMe && activeServer && activeServer.id !== 'direct-messages' && (isUserServerOwner(currentUser, activeServer) || currentUser?.role === 'admin'));
  const isFriend = friends.some((f) => f.username.toLowerCase() === user.username.toLowerCase());
  const incomingReq = incomingFriendRequests.find((r) => r.fromUsername.toLowerCase() === user.username.toLowerCase());
  const hasOutgoingRequest = outgoingFriendRequests.some((r) => r.toUsername.toLowerCase() === user.username.toLowerCase());

  const [isEditing, setIsEditing] = useState(false);
  const [editStatusMessage, setEditStatusMessage] = useState(user.statusMessage || 'Çevrimiçi');
  const [editBio, setEditBio] = useState(user.bio || 'Merhaba! Discord & TeamSpeak ses platformunu kullanıyorum.');
  const [editBannerColor, setEditBannerColor] = useState(user.bannerColor || BANNER_PRESETS[0].class);
  const [editBannerImage, setEditBannerImage] = useState(user.bannerImage || '');
  const [editBannerPosition, setEditBannerPosition] = useState<'top' | 'center' | 'bottom'>(user.bannerPosition || 'center');
  const [editAvatar, setEditAvatar] = useState(user.avatar || '🎮');
  const [editAvatarFrame, setEditAvatarFrame] = useState<NonNullable<User['avatarFrame']>>(user.avatarFrame || 'none');
  const [editNameGradient, setEditNameGradient] = useState<NonNullable<User['nameGradient']>>(user.nameGradient || 'none');
  const [editPinnedBadgeId, setEditPinnedBadgeId] = useState(user.pinnedBadgeId || '');
  const [editSocialLinks, setEditSocialLinks] = useState<{ steam?: string; github?: string; website?: string }>(user.socialLinks || {});
  const [editStatus, setEditStatus] = useState<'online' | 'idle' | 'dnd' | 'offline'>(
    user.status === 'idle' || user.status === 'dnd' || user.status === 'offline' ? user.status : 'online'
  );
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [bannerUrlInput, setBannerUrlInput] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [profileSavedFeedback, setProfileSavedFeedback] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<'about' | 'servers' | 'friends'>('about');
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);
  const [statusExpiryPreset, setStatusExpiryPreset] = useState<StatusExpiryPreset>('never');
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferAmount, setTransferAmount] = useState('50');
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferFeedback, setTransferFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [userNote, setUserNote] = useState('');
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);

  const avatarFileRef = useRef<HTMLInputElement>(null);
  const bannerFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditStatusMessage(user.statusMessage || 'Çevrimiçi');
    setEditBio(user.bio || 'Merhaba! Discord & TeamSpeak ses platformunu kullanıyorum.');
    setEditBannerColor(user.bannerColor || BANNER_PRESETS[0].class);
    setEditBannerImage(user.bannerImage || '');
    setEditBannerPosition(user.bannerPosition || 'center');
    setEditAvatar(user.avatar || '🎮');
    setEditAvatarFrame(user.avatarFrame || 'none');
    setEditNameGradient(user.nameGradient || 'none');
    setEditPinnedBadgeId(user.pinnedBadgeId || '');
    setEditSocialLinks(user.socialLinks || {});
    if (user.status === 'online' || user.status === 'idle' || user.status === 'dnd' || user.status === 'offline') setEditStatus(user.status);
  }, [user]);

  useEffect(() => {
    if (!isMe && user.id) {
      const globalNote = userNotes?.[user.username.toLowerCase()];
      setUserNote(globalNote !== undefined ? globalNote : (localStorage.getItem(`dc_user_note_${user.id}`) || ''));
    }
  }, [user.id, user.username, userNotes, isMe]);

  const handleSaveNote = () => {
    if (!isMe && user.id) {
      localStorage.setItem(`dc_user_note_${user.id}`, userNote);
      setGlobalUserNote(user.username, userNote);
      setNoteSavedFeedback(true);
      setTimeout(() => setNoteSavedFeedback(false), 2000);
    }
  };

  const handleSaveProfile = () => {
    setUploadError(null);
    const finalAvatar = avatarUrlInput.trim().startsWith('http://') || avatarUrlInput.trim().startsWith('https://') ? avatarUrlInput.trim() : editAvatar;
    const finalBannerImage = bannerUrlInput.trim().startsWith('http://') || bannerUrlInput.trim().startsWith('https://') ? bannerUrlInput.trim() : editBannerImage;
    updateProfileDetails({
      statusMessage: editStatusMessage, bio: editBio, bannerColor: editBannerColor, bannerImage: finalBannerImage,
      bannerPosition: editBannerPosition, avatarFrame: editAvatarFrame, nameGradient: editNameGradient,
      pinnedBadgeId: editPinnedBadgeId, socialLinks: editSocialLinks, avatar: finalAvatar, status: editStatus,
    });
    try {
      const expiresAt = computeStatusExpiryTimestamp(statusExpiryPreset);
      if (expiresAt) localStorage.setItem(STATUS_EXPIRY_KEY, String(expiresAt));
      else localStorage.removeItem(STATUS_EXPIRY_KEY);
    } catch { /* ignore */ }
    setAvatarUrlInput('');
    setBannerUrlInput('');
    setIsEditing(false);
    setProfileSavedFeedback(true);
    setTimeout(() => setProfileSavedFeedback(false), 2500);
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    const result = await processUploadedImage(file, { maxWidth: 256, maxHeight: 256, maxGifBytes: 1.5 * 1024 * 1024 });
    if (result.ok) setEditAvatar(result.dataUrl);
    else setUploadError(result.error);
  };

  const handleBannerFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    const result = await processUploadedImage(file, { maxWidth: 960, maxHeight: 380, maxGifBytes: 2 * 1024 * 1024 });
    if (result.ok) setEditBannerImage(result.dataUrl);
    else setUploadError(result.error);
  };

  const activeBanner = isEditing ? editBannerColor : (user.bannerColor || BANNER_PRESETS[0].class);
  const activeBannerImage = isEditing ? editBannerImage : (user.bannerImage || '');
  const activeBannerPosition = isEditing ? editBannerPosition : (user.bannerPosition || 'center');
  const activeAvatar = isEditing ? editAvatar : (user.avatar || '🎮');
  const activeAvatarFrame = isEditing ? editAvatarFrame : (user.avatarFrame || 'none');
  const activeFrameObj = AVATAR_FRAME_CATALOG.find((f) => f.id === activeAvatarFrame) || AVATAR_FRAME_CATALOG[0];
  const activeStatus = isEditing ? editStatus : user.status;
  const bannerPosClass = activeBannerPosition === 'top' ? 'object-top' : activeBannerPosition === 'bottom' ? 'object-bottom' : 'object-center';
  const mutualServers = servers.filter((s) => s.id !== 'direct-messages');
  const mutualFriends = isMe ? friends : friends.filter((f) => (user.friends || []).some((uf) => uf.toLowerCase() === f.username.toLowerCase()));
  const allAchievements = computeUserAchievements({
    level: user.level || 1,
    ownedServerCount: isMe ? servers.filter((s) => isUserServerOwner(user, s)).length : 0,
    hasE2eeKey: Boolean(user.e2eePublicKey),
    existingBadges: user.badges || [],
  });

  return (
    <div className={`fixed inset-x-0 bottom-0 ${isTauriRuntime() ? 'top-9' : 'top-0'} z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xl animate-fade-in`} onClick={onClose}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${user.username} Profili`}
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto no-scrollbar rounded-[30px] border border-white/15 bg-[#090d16]/94 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl text-white animate-spring-in"
        onClick={(e) => e.stopPropagation()}
      >
        <input ref={avatarFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleAvatarFileChange} className="hidden" />
        <input ref={bannerFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleBannerFileChange} className="hidden" />

        <UserProfileBannerBar
          isMe={isMe}
          isEditing={isEditing}
          language={language}
          activeBanner={activeBanner}
          activeBannerImage={activeBannerImage}
          bannerPosClass={bannerPosClass}
          editBannerImage={editBannerImage}
          profileSavedFeedback={profileSavedFeedback}
          bannerFileRef={bannerFileRef}
          onClose={onClose}
          onStartEdit={() => { setUploadError(null); setIsEditing(true); }}
          onCancelEdit={() => { setIsEditing(false); setUploadError(null); setEditAvatar(user.avatar || '🎮'); setEditBannerColor(user.bannerColor || BANNER_PRESETS[0].class); setEditBannerImage(user.bannerImage || ''); }}
          onSaveProfile={handleSaveProfile}
          onRemoveBannerImage={() => setEditBannerImage('')}
        />

        <div className="relative px-6 pb-6 pt-0 bg-gradient-to-b from-[#0b101b]/90 via-[#090d16]/95 to-[#070a12]">
          <UserProfileAvatarActionBar
            user={user}
            isMe={isMe}
            isEditing={isEditing}
            activeAvatar={activeAvatar}
            activeFrameRingClass={activeFrameObj.ringClass}
            activeStatus={activeStatus}
            showStatusMenu={showStatusMenu}
            setShowStatusMenu={setShowStatusMenu}
            avatarFileRef={avatarFileRef}
            isFriend={isFriend}
            hasIncomingReq={Boolean(incomingReq)}
            hasOutgoingRequest={hasOutgoingRequest}
            onQuickStatusChange={(nextSt) => { setEditStatus(nextSt); updateProfileDetails({ status: nextSt }); setShowStatusMenu(false); }}
            onLogout={() => { logout(); onClose(); }}
            onRemoveFriend={() => removeFriend(user.username)}
            onAcceptFriend={() => incomingReq && acceptFriendRequest(incomingReq.id)}
            onSendFriendRequest={() => sendFriendRequest(user.username)}
            onOpenDM={() => { openDirectMessage(user); onClose(); }}
            onStartCall={() => { startDirectCall(user); onClose(); }}
          />

          <div className="space-y-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className={`text-xl font-bold tracking-tight select-text ${user.nameGradient && user.nameGradient !== 'none' ? getNameGradientClass(user.nameGradient) : 'text-white'}`}>
                  {user.username}
                </h3>
                {user.role === 'admin' ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                    <Shield className="w-3 h-3" />
                    Admin
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-500/30 text-blue-300 text-[10px] font-bold uppercase tracking-wider">Üye</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => { void navigator.clipboard?.writeText(user.id)?.catch(() => {}); setCopiedId(true); setTimeout(() => setCopiedId(false), 2000); }}
                className="text-xs text-white/45 font-mono hover:text-white/80 cursor-pointer inline-flex items-center gap-1.5 transition mt-0.5"
                title="Kullanıcı ID'sini Kopyala"
              >
                <span>#{user.id.slice(0, 8)}</span>
                <Copy className="w-3 h-3 opacity-70" />
                {copiedId && <span className="text-[10px] text-emerald-400 font-sans font-semibold">Kopyalandı ✓</span>}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="px-3 py-2 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between">
                <span className="text-[10px] text-white/55 flex items-center gap-1"><Layers className="w-3 h-3 text-indigo-400" /> Sunucu</span>
                <span className="text-xs font-extrabold text-white/95">{mutualServers.length}</span>
              </div>
              <div className="px-3 py-2 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between">
                <span className="text-[10px] text-white/55 flex items-center gap-1"><Users className="w-3 h-3 text-emerald-400" /> Arkadaş</span>
                <span className="text-xs font-extrabold text-white/95">{isMe ? friends.length : (user.friends?.length ?? mutualFriends.length)}</span>
              </div>
              <div className="px-3 py-2 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between">
                <span className="text-[10px] text-white/55 flex items-center gap-1"><Sparkles className="w-3 h-3 text-amber-400" /> Rozet</span>
                <span className="text-xs font-extrabold text-white/95">{user.badges?.length || 0}</span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 border border-amber-500/20 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-amber-300"><Sparkles className="w-3.5 h-3.5 text-amber-400" />Seviye {user.level || 1}</span>
                <span className="text-[11px] font-mono text-white/60">{user.xp || 0} XP</span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden border border-white/10">
                <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 rounded-full transition-all duration-500" style={{ width: `${Math.min(100, Math.max(5, ((user.xp || 0) % 100)))}%` }} />
              </div>
              <div className="flex justify-between text-[10px] text-white/40 font-mono">
                <span>İlerleme: %{((user.xp || 0) % 100)}</span>
                <span>Sonraki seviyeye: {100 - ((user.xp || 0) % 100)} XP</span>
              </div>
            </div>

            {user.activity && (() => {
              const act = user.activity;
              const styleMap = {
                playing: { card: 'from-purple-900/40 via-indigo-900/30 to-slate-900/40 border-purple-500/30', icon: 'bg-purple-500/20 border-purple-500/40 text-purple-300', label: 'text-purple-400', sub: 'text-purple-200/70', title: 'Oyun Oynuyor' },
                listening: { card: 'from-emerald-900/40 via-teal-900/30 to-slate-900/40 border-emerald-500/30', icon: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300', label: 'text-emerald-400', sub: 'text-emerald-200/70', title: 'Müzik Dinliyor' },
                streaming: { card: 'from-rose-900/40 via-red-900/30 to-slate-900/40 border-rose-500/30', icon: 'bg-rose-500/20 border-rose-500/40 text-rose-300', label: 'text-rose-400', sub: 'text-rose-200/70', title: 'Canlı Yayında' },
                custom: { card: 'from-sky-900/40 via-blue-900/30 to-slate-900/40 border-sky-500/30', icon: 'bg-sky-500/20 border-sky-500/40 text-sky-300', label: 'text-sky-400', sub: 'text-sky-200/70', title: 'Özel Durum' },
              }[act.type];
              const elapsedMins = act.startedAt ? Math.max(1, Math.floor((Date.now() - act.startedAt) / 60000)) : null;
              return (
                <div className={`p-3 rounded-2xl bg-gradient-to-r ${styleMap.card} border flex items-center gap-3 shadow-lg`}>
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center text-xl shrink-0 ${styleMap.icon}`}>
                    {act.emoji ? <span>{act.emoji}</span> : act.type === 'listening' ? <Headphones className="w-5 h-5" /> : act.type === 'streaming' ? <Radio className="w-5 h-5" /> : act.type === 'custom' ? <Sparkles className="w-5 h-5" /> : <Gamepad2 className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`text-[10px] font-bold uppercase tracking-wider ${styleMap.label}`}>{styleMap.title}</div>
                      {elapsedMins !== null && (
                        <div className="text-[10px] text-white/50 flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3" /> {elapsedMins >= 60 ? `${Math.floor(elapsedMins / 60)} sa ${elapsedMins % 60} dk` : `${elapsedMins} dk`}
                        </div>
                      )}
                    </div>
                    <div className="text-sm font-bold text-white truncate">{act.name}</div>
                    {act.details && <div className={`text-xs truncate ${styleMap.sub}`}>{act.details}</div>}
                  </div>
                </div>
              );
            })()}

            {!isEditing ? (
              <div className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm shrink-0">💬</span>
                  <span className="text-xs text-white/80 font-medium truncate select-text">{user.statusMessage || 'Çevrimiçi'}</span>
                </div>
                {isMe && (
                  <button type="button" onClick={() => setIsActivityModalOpen(true)} className="shrink-0 px-2 py-0.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-[10px] font-semibold text-purple-300 transition flex items-center gap-1" title="Özel Durum / Aktivite Ayarla">
                    <Sparkles className="w-3 h-3" />
                    <span>{user.activity ? 'Aktivite' : '+ Aktivite'}</span>
                  </button>
                )}
              </div>
            ) : (
              <UserProfileStatusAndBioEditor
                language={language}
                editStatusMessage={editStatusMessage}
                setEditStatusMessage={setEditStatusMessage}
                statusExpiryPreset={statusExpiryPreset}
                setStatusExpiryPreset={setStatusExpiryPreset}
                editBio={editBio}
                setEditBio={setEditBio}
              />
            )}

            {user.badges && user.badges.length > 0 && (() => {
              const pinnedId = isEditing ? editPinnedBadgeId : (user.pinnedBadgeId || '');
              const sortedBadges = [...user.badges].sort((a, b) => (a.id === pinnedId ? -1 : b.id === pinnedId ? 1 : 0));
              const selectedBadge = sortedBadges.find((b) => b.id === selectedBadgeId);
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] font-semibold text-white/40 uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-400" />
                      Kazanılan Rozetler ({user.badges.length})
                    </div>
                    <span className="text-[10px] text-white/40">{isEditing ? 'Öne çıkarmak için tıkla' : t(language, 'clickForDetails')}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sortedBadges.map((b) => {
                      const isPinned = b.id === pinnedId;
                      const isSelected = b.id === selectedBadgeId;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => { if (isEditing) setEditPinnedBadgeId(isPinned ? '' : b.id); setSelectedBadgeId((prev) => (prev === b.id ? null : b.id)); }}
                          className={`px-2.5 py-1 rounded-xl bg-gradient-to-r ${b.color} text-white text-xs font-bold flex items-center gap-1.5 shadow-md border transition cursor-pointer hover:scale-105 ${
                            isPinned ? 'border-amber-300 ring-1 ring-amber-300/60' : isSelected ? 'border-white/70 ring-1 ring-white/50' : 'border-white/10'
                          }`}
                        >
                          <span>{b.icon}</span>
                          <span>{b.name}</span>
                          {isPinned && <Star className="w-3 h-3 text-amber-200 fill-amber-200" />}
                        </button>
                      );
                    })}
                  </div>
                  {selectedBadge && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/10 text-[11px] text-white/80 flex items-center justify-between gap-2 animate-fade-in">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="shrink-0">{selectedBadge.icon}</span>
                        <span className="font-semibold text-white shrink-0">{selectedBadge.name}:</span>
                        <span className="text-white/65">{selectedBadge.description || 'Özel başarı rozeti.'}</span>
                      </div>
                      <button type="button" onClick={() => setSelectedBadgeId(null)} className="text-white/40 hover:text-white text-xs px-1 shrink-0" title="Kapat">✕</button>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="space-y-2 p-3 rounded-2xl bg-white/[0.025] border border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-white/70 uppercase tracking-wider flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-amber-400" />
                  <span>Başarımlar &amp; Rozet Vitrini ({allAchievements.filter((a) => a.unlocked).length}/{allAchievements.length})</span>
                </div>
                {isMe && <span className="text-[10px] text-white/45">Vitrine en fazla 3 açık rozet sabitle ({showcaseBadges.length}/3)</span>}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {allAchievements.map((ach) => {
                  const inShowcase = showcaseBadges.includes(ach.id);
                  const canToggle = Boolean(isMe && ach.unlocked);
                  return (
                    <button
                      key={ach.id}
                      type="button"
                      disabled={!canToggle}
                      onClick={() => {
                        if (!canToggle) return;
                        setShowcaseBadges(inShowcase ? showcaseBadges.filter((id) => id !== ach.id) : [...showcaseBadges.slice(-2), ach.id]);
                      }}
                      title={`${ach.name} — ${ach.description} (${ach.requirementText})`}
                      className={`p-2 rounded-xl border text-left transition flex flex-col gap-0.5 ${
                        ach.unlocked
                          ? inShowcase && isMe ? 'bg-amber-500/20 border-amber-400/60 text-white' : 'bg-white/[0.06] border-white/15 text-white/90 hover:bg-white/10'
                          : 'bg-black/30 border-white/5 text-white/35 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span>{ach.icon}</span>
                        {inShowcase && isMe && <Star className="w-2.5 h-2.5 text-amber-300 fill-amber-300" />}
                      </div>
                      <span className="text-[10px] font-bold truncate">{ach.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {!isEditing ? (
              <UserProfileTabsView user={user} isMe={isMe} profileTab={profileTab} setProfileTab={setProfileTab} mutualServers={mutualServers} mutualFriends={mutualFriends} />
            ) : (
              <UserProfileCustomizersPanel
                user={user}
                socket={socket}
                currentServerHost={currentServerHost}
                oauthAvail={oauthAvail}
                connBusy={connBusy}
                setConnBusy={setConnBusy}
                uploadError={uploadError}
                setUploadError={setUploadError}
                editStatus={editStatus}
                setEditStatus={setEditStatus}
                editAvatar={editAvatar}
                setEditAvatar={setEditAvatar}
                avatarUrlInput={avatarUrlInput}
                setAvatarUrlInput={setAvatarUrlInput}
                avatarFileRef={avatarFileRef}
                editBannerColor={editBannerColor}
                setEditBannerColor={setEditBannerColor}
                editBannerImage={editBannerImage}
                setEditBannerImage={setEditBannerImage}
                editBannerPosition={editBannerPosition}
                setEditBannerPosition={setEditBannerPosition}
                bannerUrlInput={bannerUrlInput}
                setBannerUrlInput={setBannerUrlInput}
                bannerFileRef={bannerFileRef}
                editAvatarFrame={editAvatarFrame}
                setEditAvatarFrame={setEditAvatarFrame}
                editNameGradient={editNameGradient}
                setEditNameGradient={setEditNameGradient}
                editSocialLinks={editSocialLinks}
                setEditSocialLinks={setEditSocialLinks}
              />
            )}

            <button
              type="button"
              data-testid="user-profile-open-wall-btn"
              onClick={() => {
                onClose();
                window.dispatchEvent(
                  new CustomEvent('cakma-open-social-feed', { detail: { username: user.username } })
                );
              }}
              className="w-full py-2 rounded-2xl bg-gradient-to-r from-rose-500/20 via-indigo-500/20 to-cyan-500/20 hover:brightness-125 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-2 transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              <span>{t(language, 'socialOpenProfileWall')} (@{user.username})</span>
            </button>

            <UserProfileSocialAndWalletFooter
              user={user}
              currentUserWallet={currentUser?.walletBalance}
              isMe={isMe}
              language={language}
              userNote={userNote}
              setUserNote={setUserNote}
              noteSavedFeedback={noteSavedFeedback}
              onSaveNote={handleSaveNote}
              isBlocked={isBlocked}
              onToggleBlock={() => (isBlocked ? unblockUser(user.username) : blockUser(user.username))}
              canTimeout={canTimeout}
              activeServer={activeServer}
              onTimeout={(mins) => activeServer && timeoutMember(activeServer.id, user.username, mins)}
              transferOpen={transferOpen}
              onToggleTransfer={() => { setTransferOpen((v) => !v); setTransferFeedback(null); }}
              transferAmount={transferAmount}
              setTransferAmount={setTransferAmount}
              transferBusy={transferBusy}
              transferFeedback={transferFeedback}
              onSubmitTransfer={async () => {
                const amt = Math.floor(Number(transferAmount));
                if (!amt || amt < 1) { setTransferFeedback({ ok: false, text: 'Geçerli bir tutar girin.' }); return; }
                setTransferBusy(true);
                const res = await transferWalletBalance(user.username, amt);
                setTransferBusy(false);
                setTransferFeedback({ ok: res.success, text: res.message || res.error || (res.success ? 'Gönderildi!' : 'Hata oluştu.') });
              }}
              onOpenReport={() => setIsReportOpen(true)}
            />
          </div>
        </div>
      </div>

      {isMe && <ActivitySelectorModal isOpen={isActivityModalOpen} onClose={() => setIsActivityModalOpen(false)} currentActivity={user.activity} onSaveActivity={(act) => updateUserActivity(act)} />}
      {!isMe && <ReportContentModal isOpen={isReportOpen} onClose={() => setIsReportOpen(false)} targetUsername={user.username} serverId={activeServer?.id} />}
    </div>
  );
};
