import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Lock, MessageCircle, ShieldCheck, UserPlus, X } from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import type { SocialPostView, SocialProfileView } from '../../types';
import {
  fetchSocialFollowRequests,
  fetchSocialProfile,
  followSocialUser,
  respondSocialFollowRequest,
  unfollowSocialUser,
  updateSocialPrivacy,
  type FollowRequestItem,
} from '../../utils/socialApi';
import { AvatarView } from '../AvatarView';
import { getNameGradientClass } from '../../utils/cosmeticsCatalog';
import { appToast } from '../../utils/appDialogs';
import { SocialPostCard, type SocialPostCardProps } from './SocialPostCard';

interface SocialProfileWallProps {
  host: string;
  language: AppLanguage;
  username: string;
  onBack: () => void;
  onMessageUser: (username: string) => void;
  cardCallbacks: Omit<SocialPostCardProps, 'post' | 'host' | 'language'>;
}

export const SocialProfileWall: React.FC<SocialProfileWallProps> = ({
  host,
  language,
  username,
  onBack,
  onMessageUser,
  cardCallbacks,
}) => {
  const [tab, setTab] = useState<'posts' | 'media' | 'likes' | 'bookmarks'>('posts');
  const [profile, setProfile] = useState<SocialProfileView | null>(null);
  const [posts, setPosts] = useState<SocialPostView[]>([]);
  const [requests, setRequests] = useState<FollowRequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSocialProfile(host, username, tab);
      if (res.ok && res.profile) {
        setProfile(res.profile);
        setPosts(res.posts || []);
        if (res.profile.isMe) {
          const reqRes = await fetchSocialFollowRequests(host);
          if (reqRes.ok) setRequests(reqRes.requests || []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [host, username, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleFollow = async () => {
    if (!profile) return;
    if (profile.isFollowing || profile.followStatus === 'pending') {
      const res = await unfollowSocialUser(host, profile.username);
      if (res.ok) void load();
    } else {
      const res = await followSocialUser(host, profile.username);
      if (res.ok) void load();
      else appToast(res.error || 'Takip işlemi başarısız.', 'error');
    }
  };

  const handleTogglePrivacy = async () => {
    if (!profile || !profile.isMe) return;
    const res = await updateSocialPrivacy(host, !profile.isPrivateSocial);
    if (res.ok) {
      setProfile((prev) => (prev ? { ...prev, isPrivateSocial: res.isPrivateSocial } : prev));
      appToast(
        res.isPrivateSocial ? 'Sosyal hesabınız gizli moda alındı.' : 'Sosyal hesabınız herkese açık.',
        'success'
      );
    }
  };

  const handleRespondReq = async (reqUser: string, action: 'accept' | 'decline') => {
    const res = await respondSocialFollowRequest(host, reqUser, action);
    if (res.ok) void load();
  };

  if (loading && !profile) {
    return (
      <div className="p-8 text-center text-xs text-white/50">Profil duvarı yükleniyor...</div>
    );
  }

  if (!profile) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="text-sm text-white/70">Profil bulunamadı.</div>
        <button type="button" onClick={onBack} className="px-4 py-1.5 rounded-xl bg-white/10 text-xs text-white">
          Geri Dön
        </button>
      </div>
    );
  }

  return (
    <div data-testid="social-profile-wall" className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Akışa geri dön"
          className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <div className="text-sm font-extrabold text-white">@{profile.username}</div>
          <div className="text-[11px] text-white/50">
            {profile.postsCount} {t(language, 'socialPostsLabel')}
          </div>
        </div>
      </div>

      <div className="rounded-3xl overflow-hidden border border-white/10 bg-white/[0.03] shadow-xl">
        <div className={`h-28 bg-gradient-to-r ${profile.bannerColor || 'from-indigo-600 via-purple-600 to-cyan-600'} relative`}>
          {profile.bannerImage && (
            <img src={profile.bannerImage} alt="Banner" className="w-full h-full object-cover" />
          )}
        </div>
        <div className="px-5 pb-5">
          <div className="flex flex-wrap items-end justify-between gap-3 -mt-9 mb-3 relative z-10">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#0e1220] border-4 border-[#0e1220] shadow-xl">
              <AvatarView avatar={profile.avatar} alt={profile.username} fallback="👤" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {profile.isMe ? (
                <button
                  type="button"
                  data-testid="social-privacy-toggle"
                  onClick={() => void handleTogglePrivacy()}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                    profile.isPrivateSocial
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                      : 'bg-white/10 border-white/15 text-white/85 hover:bg-white/15'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{profile.isPrivateSocial ? 'Gizli Hesap: Açık' : 'Gizli Hesap: Kapalı'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    data-testid="social-profile-follow-btn"
                    onClick={() => void handleToggleFollow()}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold transition ${
                      profile.isFollowing
                        ? 'bg-white/10 hover:bg-rose-500/25 text-white border border-white/15'
                        : profile.followStatus === 'pending'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                          : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>
                      {profile.isFollowing
                        ? t(language, 'socialFollowing')
                        : profile.followStatus === 'pending'
                          ? t(language, 'socialFollowRequested')
                          : t(language, 'socialFollow')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onMessageUser(profile.username)}
                    aria-label="Mesaj gönder"
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <h2 className={`text-lg font-extrabold ${getNameGradientClass(profile.nameGradient)}`}>
                @{profile.username}
              </h2>
              {profile.role === 'admin' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" /> Yönetici
                </span>
              )}
            </div>
            {profile.bio && <p className="text-xs text-white/80 leading-relaxed">{profile.bio}</p>}
            <div className="flex items-center gap-4 text-xs pt-1 text-white/65">
              <span><strong className="text-white">{profile.followingCount}</strong> {t(language, 'socialFollowingLabel')}</span>
              <span><strong className="text-white">{profile.followersCount}</strong> {t(language, 'socialFollowersLabel')}</span>
            </div>
          </div>
        </div>
      </div>

      {profile.isMe && requests.length > 0 && (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3 space-y-2">
          <div className="text-xs font-bold text-amber-200">Bekleyen Takip İstekleri ({requests.length})</div>
          {requests.map((r) => (
            <div key={r.username} className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">@{r.username}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleRespondReq(r.username, 'accept')}
                  aria-label="Takip isteğini onayla"
                  className="p-1.5 rounded-lg bg-emerald-500 text-slate-950"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleRespondReq(r.username, 'decline')}
                  aria-label="Takip isteğini reddet"
                  className="p-1.5 rounded-lg bg-rose-500/80 text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5 border-b border-white/10 pb-2">
        {(
          [
            { id: 'posts', label: t(language, 'socialPostsLabel') },
            { id: 'media', label: t(language, 'socialMediaLabel') },
            { id: 'likes', label: t(language, 'socialLikesLabel') },
            ...(profile.isMe ? [{ id: 'bookmarks' as const, label: t(language, 'socialTabBookmarks') }] : []),
          ] satisfies Array<{ id: 'posts' | 'media' | 'likes' | 'bookmarks'; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              tab === item.id ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white hover:bg-white/5'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {!profile.canViewPosts ? (
        <div className="rounded-3xl border border-white/10 bg-black/30 p-8 text-center space-y-2">
          <Lock className="w-7 h-7 text-amber-300 mx-auto" />
          <div className="text-sm font-bold text-white">Bu hesap gizlidir</div>
          <p className="text-xs text-white/60">Gönderilerini görmek için takip isteği gönderin.</p>
        </div>
      ) : posts.length === 0 ? (
        <div className="py-10 text-center text-xs text-white/45">{t(language, 'socialNoPosts')}</div>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => (
            <SocialPostCard key={p.id} post={p} host={host} language={language} {...cardCallbacks} />
          ))}
        </div>
      )}
    </div>
  );
};
