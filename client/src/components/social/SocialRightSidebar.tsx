import React from 'react';
import { Hash, Radio, Search, UserPlus, Users } from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import type {
  SocialLiveVoiceSnapshot,
  SocialSuggestedUser,
  SocialTrendingHashtag,
} from '../../types';
import { AvatarView } from '../AvatarView';
import { AdSlot } from '../ads/AdSlot';

interface SocialRightSidebarProps {
  language: AppLanguage;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  trendingHashtags: SocialTrendingHashtag[];
  suggestedUsers: SocialSuggestedUser[];
  liveVoiceRooms: SocialLiveVoiceSnapshot[];
  onSelectHashtag: (tag: string) => void;
  onFollowUser: (username: string) => void;
  onOpenProfile: (username: string) => void;
  onJoinVoice: (channelId: string) => void;
}

export const SocialRightSidebar: React.FC<SocialRightSidebarProps> = ({
  language,
  searchQuery,
  onChangeSearch,
  trendingHashtags,
  suggestedUsers,
  liveVoiceRooms,
  onSelectHashtag,
  onFollowUser,
  onOpenProfile,
  onJoinVoice,
}) => (
  <aside className="hidden lg:flex w-80 shrink-0 flex-col gap-4 overflow-y-auto no-scrollbar pb-4">
    <div className="relative">
      <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => onChangeSearch(e.target.value)}
        placeholder="Gönderi, #etiket veya @kişi ara..."
        className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-white/[0.05] border border-white/10 text-xs text-white placeholder-white/40 outline-none focus:border-cyan-400"
      />
    </div>

    <div
      data-testid="social-trending-tags"
      className="rounded-3xl border border-white/10 bg-white/[0.035] p-4 space-y-2.5"
    >
      <div className="flex items-center gap-2 text-xs font-extrabold text-white">
        <Hash className="w-4 h-4 text-cyan-300" />
        <span>{t(language, 'socialTrendingTitle')}</span>
      </div>
      {trendingHashtags.length === 0 ? (
        <div className="text-[11px] text-white/45">Henüz trend etiket yok.</div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {trendingHashtags.map((item) => (
            <button
              key={item.tag}
              type="button"
              onClick={() => onSelectHashtag(item.tag)}
              className="px-2.5 py-1 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/25 text-xs font-semibold text-cyan-200 transition"
            >
              #{item.tag} <span className="text-white/50 text-[10px]">({item.count})</span>
            </button>
          ))}
        </div>
      )}
    </div>

    {suggestedUsers.length > 0 && (
      <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Users className="w-4 h-4 text-indigo-300" />
          <span>{t(language, 'socialSuggestedTitle')}</span>
        </div>
        <div className="space-y-2.5">
          {suggestedUsers.map((u) => (
            <div key={u.username} className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onOpenProfile(u.username)}
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-90"
              >
                <div className="w-8 h-8 rounded-full overflow-hidden bg-white/10 shrink-0">
                  <AvatarView avatar={u.avatar} alt={u.username} fallback="👤" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">@{u.username}</div>
                  <div className="text-[10px] text-white/45 truncate">
                    {u.followersCount} {t(language, 'socialFollowersLabel')}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onFollowUser(u.username)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10 hover:bg-cyan-500 hover:text-slate-950 text-[11px] font-bold text-white transition shrink-0"
              >
                <UserPlus className="w-3 h-3" />
                <span>{u.followStatus === 'pending' ? '...' : t(language, 'socialFollow')}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    )}

    {liveVoiceRooms.length > 0 && (
      <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Radio className="w-4 h-4 text-emerald-300" />
          <span>{t(language, 'socialLiveVoiceTitle')}</span>
        </div>
        <div className="space-y-2">
          {liveVoiceRooms.map((room) => (
            <button
              key={room.channelId}
              type="button"
              onClick={() => onJoinVoice(room.channelId)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/25 text-left transition"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">#{room.channelName}</div>
                <div className="text-[10px] text-emerald-200/75 truncate">{room.serverName}</div>
              </div>
              <span className="text-[10px] font-bold text-emerald-300 shrink-0">
                {room.participantsCount} kişi
              </span>
            </button>
          ))}
        </div>
      </div>
    )}

    <AdSlot slot="social_feed" variant="sidebar" />
  </aside>
);
