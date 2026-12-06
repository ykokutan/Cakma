import React from 'react';
import { Check, Copy, Upload } from 'lucide-react';
import type { User } from '../../types';
import { t, type AppLanguage } from '../../utils/i18n';
import { AvatarView, processUploadedImage } from '../AvatarView';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';

const AVATAR_OPTIONS = ['🎮', '🚀', '🔥', '🎧', '⚡', '💻', '🐱', '🐺', '🦊', '👾', '🕹️', '🛡️'];

export interface SettingsProfileTabProps {
  language: AppLanguage;
  currentUser: User | null;
  username: string;
  setUsername: (v: string) => void;
  avatar: string;
  setAvatar: (v: string) => void;
  avatarUrlInput: string;
  setAvatarUrlInput: (v: string) => void;
  profileStatus: 'online' | 'idle' | 'dnd' | 'offline';
  setProfileStatus: (v: 'online' | 'idle' | 'dnd' | 'offline') => void;
  profileStatusMessage: string;
  setProfileStatusMessage: (v: string) => void;
  profileBio: string;
  setProfileBio: (v: string) => void;
  profileBannerColor: string;
  setProfileBannerColor: (v: string) => void;
  profileBannerImage: string;
  setProfileBannerImage: (v: string) => void;
  bannerUrlInput: string;
  setBannerUrlInput: (v: string) => void;
  profileUploadErr: string | null;
  setProfileUploadErr: (v: string | null) => void;
  idCopied: boolean;
  setIdCopied: (v: boolean) => void;
  savedSuccess: boolean;
  onSaveProfile: (e?: React.FormEvent) => void;
  highlightCardId?: string | null;
}

export const SettingsProfileTab: React.FC<SettingsProfileTabProps> = ({
  language,
  currentUser,
  username,
  setUsername,
  avatar,
  setAvatar,
  avatarUrlInput,
  setAvatarUrlInput,
  profileStatus,
  setProfileStatus,
  profileStatusMessage,
  setProfileStatusMessage,
  profileBio,
  setProfileBio,
  profileBannerColor,
  setProfileBannerColor,
  profileBannerImage,
  setProfileBannerImage,
  bannerUrlInput,
  setBannerUrlInput,
  profileUploadErr,
  setProfileUploadErr,
  idCopied,
  setIdCopied,
  savedSuccess,
  onSaveProfile,
  highlightCardId,
}) => {
  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title={t(language, 'profileTitle')}
        description={t(language, 'profileDesc')}
      />

      {/* Live Profile Banner & Card Preview */}
      <WorkspaceCard cardId="profile-preview" highlighted={highlightCardId === 'profile-preview'} className="p-0 overflow-hidden">
        <div className="-m-4 sm:-m-5">
          <div className={`h-28 bg-gradient-to-r ${profileBannerColor} relative overflow-hidden`}>
            {(bannerUrlInput.trim().startsWith('http://') ||
              bannerUrlInput.trim().startsWith('https://') ||
              profileBannerImage) && (
              <img
                src={
                  bannerUrlInput.trim().startsWith('http://') ||
                  bannerUrlInput.trim().startsWith('https://')
                    ? bannerUrlInput.trim()
                    : profileBannerImage
                }
                alt="Profil Banner"
                className="absolute inset-0 w-full h-full object-cover"
                draggable={false}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 pointer-events-none" />
            {currentUser?.role && (
              <span className="relative z-10 float-right m-3 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-[10px] font-bold text-amber-300 border border-white/15 uppercase">
                {currentUser.role}
                {currentUser.role === 'admin' && currentUser.adminTier ? ` · ${currentUser.adminTier}` : ''}
              </span>
            )}
          </div>
          <div className="relative z-10 px-5 pb-4 -mt-9 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-end gap-3.5">
              <div className="relative w-18 h-18 w-[72px] h-[72px] rounded-2xl bg-[#101420] ring-4 ring-[#101420] flex items-center justify-center text-3xl shadow-2xl overflow-hidden shrink-0">
                <AvatarView avatar={avatar} alt={username} fallback="🎮" className="w-full h-full object-cover" />
                <span
                  className={`absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full ring-2 ring-[#101420] ${
                    profileStatus === 'online'
                      ? 'bg-emerald-400'
                      : profileStatus === 'idle'
                      ? 'bg-amber-400'
                      : profileStatus === 'dnd'
                      ? 'bg-red-500'
                      : 'bg-slate-500'
                  }`}
                />
              </div>
              <div className="pb-0.5">
                <div className="text-lg font-bold text-white">{username || 'Kullanıcı'}</div>
                <div className="text-xs text-white/60 truncate max-w-[260px]">
                  {profileStatusMessage || 'Çevrimiçi'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  if (currentUser?.id) {
                    navigator.clipboard?.writeText(currentUser.id).catch(() => {});
                    setIdCopied(true);
                    setTimeout(() => setIdCopied(false), 1800);
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 flex items-center gap-1.5 transition"
                title="Kullanıcı ID Kopyala"
              >
                <Copy className="w-3 h-3" />
                <span className="font-mono">{idCopied ? 'Kopyalandı' : `ID: ${currentUser?.id?.slice(0, 8)}`}</span>
              </button>
              {typeof currentUser?.walletBalance === 'number' && (
                <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold tabular-nums">
                  {currentUser.walletBalance.toLocaleString('tr-TR')} ₺
                </div>
              )}
            </div>
          </div>
          {profileBio && (
            <div className="px-5 pb-4 text-xs text-white/75 border-t border-white/[0.06] pt-3">
              {profileBio}
            </div>
          )}
        </div>
      </WorkspaceCard>

      {/* Avatar Picker */}
      <WorkspaceCard
        cardId="profile-avatar"
        highlighted={highlightCardId === 'profile-avatar'}
        title="Avatar Seç veya Görsel Yükle"
        subtitle="Emoji seçebilir, resim/GIF yükleyebilir veya harici görsel URL'si girebilirsiniz."
        headerRight={
          <label className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition">
            <Upload className="w-3.5 h-3.5" />
            <span>Resim / GIF Yükle</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setProfileUploadErr(null);
                try {
                  const res = await processUploadedImage(file, {
                    maxWidth: 256,
                    maxHeight: 256,
                    maxGifBytes: 1_500_000,
                  });
                  if (!res.ok) {
                    setProfileUploadErr(res.error);
                  } else {
                    setAvatar(res.dataUrl);
                    setAvatarUrlInput('');
                  }
                } catch (err: unknown) {
                  setProfileUploadErr(err instanceof Error && err.message ? err.message : 'Görsel işlenemedi.');
                }
                e.target.value = '';
              }}
            />
          </label>
        }
      >
        <div className="space-y-3">
          {profileUploadErr && <div className="text-xs text-rose-400">{profileUploadErr}</div>}
          <div className="flex flex-wrap gap-2">
            {AVATAR_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setAvatar(opt);
                  setAvatarUrlInput('');
                }}
                className={`w-10 h-10 rounded-2xl bg-white/5 hover:scale-105 transition flex items-center justify-center text-xl border ${
                  avatar === opt ? 'border-indigo-400 bg-indigo-500/20' : 'border-white/5'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          <input
            type="url"
            value={avatarUrlInput}
            onChange={(e) => setAvatarUrlInput(e.target.value)}
            placeholder="Veya doğrudan Avatar URL yapıştırın (https://...)"
            className="w-full bg-black/35 border border-white/10 text-white text-xs rounded-xl px-3.5 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </WorkspaceCard>

      {/* Profile Identity Form */}
      <WorkspaceCard
        cardId="profile-identity"
        highlighted={highlightCardId === 'profile-identity'}
        title="Kimlik, Durum & Afiş"
      >
        <form onSubmit={onSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-white/45 uppercase mb-1">
                Kullanıcı Adı
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-black/30 border border-white/10 text-white text-sm rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/45 uppercase mb-1">
                Özel Durum Mesajı
              </label>
              <input
                type="text"
                maxLength={60}
                value={profileStatusMessage}
                onChange={(e) => setProfileStatusMessage(e.target.value)}
                placeholder="Örn: CS2 oynuyor..."
                className="w-full bg-black/30 border border-white/10 text-white text-sm rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-white/45 uppercase mb-1.5">
              Çevrimiçi Durum
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'online', label: 'Çevrimiçi', dot: 'bg-emerald-400' },
                  { id: 'idle', label: 'Boşta', dot: 'bg-amber-400' },
                  { id: 'dnd', label: 'Rahatsız Etmeyin', dot: 'bg-red-500' },
                  { id: 'offline', label: 'Görünmez', dot: 'bg-slate-500' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setProfileStatus(st.id)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition ${
                    profileStatus === st.id
                      ? 'bg-indigo-500/20 border-indigo-400 text-white'
                      : 'bg-black/25 border-white/10 text-white/65 hover:text-white'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${st.dot}`} />
                  <span>{st.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-white/45 uppercase mb-1">
              Hakkımda (Bio)
            </label>
            <textarea
              rows={3}
              maxLength={220}
              value={profileBio}
              onChange={(e) => setProfileBio(e.target.value)}
              placeholder="Kendinizden kısaca bahsedin..."
              className="w-full bg-black/30 border border-white/10 text-white text-xs rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[11px] font-semibold text-white/45 uppercase">
                Profil Afiş Rengi &amp; Görseli
              </label>
              <div className="flex items-center gap-2">
                {profileBannerImage && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileBannerImage('');
                      setBannerUrlInput('');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] font-medium transition"
                  >
                    Görseli Kaldır
                  </button>
                )}
                <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 text-[11px] font-medium transition">
                  Afiş / GIF Yükle
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setProfileUploadErr(null);
                      const res = await processUploadedImage(file, {
                        maxWidth: 960,
                        maxHeight: 380,
                        maxGifBytes: 2 * 1024 * 1024,
                      });
                      if (res.ok) {
                        setProfileBannerImage(res.dataUrl);
                        setBannerUrlInput('');
                      } else {
                        setProfileUploadErr(res.error);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                'from-indigo-600 via-purple-600 to-pink-600',
                'from-emerald-600 via-teal-600 to-cyan-600',
                'from-amber-500 via-orange-600 to-red-600',
                'from-blue-600 via-cyan-500 to-teal-400',
                'from-fuchsia-600 via-purple-600 to-pink-500',
                'from-yellow-500 via-amber-600 to-yellow-700',
                'from-neutral-800 via-neutral-900 to-black',
              ].map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setProfileBannerColor(cls)}
                  className={`w-12 h-7 rounded-lg bg-gradient-to-r ${cls} border-2 transition ${
                    profileBannerColor === cls
                      ? 'border-white scale-105 shadow-lg'
                      : 'border-white/15 opacity-75 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
            <input
              type="url"
              value={bannerUrlInput}
              onChange={(e) => setBannerUrlInput(e.target.value)}
              placeholder="Veya doğrudan Afiş (Banner) URL yapıştırın (https://...)"
              className="w-full bg-black/30 border border-white/10 text-white text-xs rounded-xl px-3.5 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-between">
            <div className="text-[11px] text-white/45">
              {currentUser?.email ? `E-posta: ${currentUser.email}` : 'Yerel / Hızlı Hesap'}
            </div>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-500 hover:bg-indigo-400 text-white font-semibold rounded-xl text-xs transition shadow-md shadow-indigo-500/25 flex items-center gap-1.5"
            >
              {savedSuccess ? <Check className="w-4 h-4" /> : null}
              {savedSuccess ? t(language, 'saved') : t(language, 'save')}
            </button>
          </div>
        </form>
      </WorkspaceCard>
    </div>
  );
};
