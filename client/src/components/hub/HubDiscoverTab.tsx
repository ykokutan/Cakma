import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Compass,
  Eye,
  Flame,
  Hash,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { DiscoverableServerSummary, ServerCategory } from '../../types';
import { isImageAvatar } from '../AvatarView';
import {
  ExploreSortMode,
  SERVER_CATEGORY_LABELS,
  collectPopularTags,
  filterAndSortDiscoverableServers,
  pickSpotlightServer,
} from '../../utils/exploreHelpers';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';
import { HubServerPreviewDrawer } from './HubServerPreviewDrawer';
import { AdSlot } from '../ads/AdSlot';

const CATEGORY_GRADIENTS: Record<ServerCategory, string> = {
  gaming: 'from-violet-600/80 via-fuchsia-600/60 to-rose-600/70',
  community: 'from-emerald-600/80 via-teal-600/60 to-cyan-600/70',
  tech: 'from-blue-600/80 via-indigo-600/60 to-cyan-600/70',
  music: 'from-pink-600/80 via-rose-500/60 to-amber-500/70',
  education: 'from-amber-500/80 via-orange-600/60 to-yellow-600/70',
  other: 'from-slate-600/80 via-zinc-700/60 to-slate-800/80',
};

interface HubDiscoverTabProps {
  servers: DiscoverableServerSummary[];
  loading: boolean;
  onRefresh: () => void;
  onJoinPublicServer: (serverId: string) => Promise<{ success: boolean; error?: string }>;
  onSelectServer: (serverId: string) => void;
  onSwitchToCreate: () => void;
  onCloseHub: () => void;
  onServersMutated: React.Dispatch<React.SetStateAction<DiscoverableServerSummary[]>>;
}

export const HubDiscoverTab: React.FC<HubDiscoverTabProps> = ({
  servers,
  loading,
  onRefresh,
  onJoinPublicServer,
  onSelectServer,
  onSwitchToCreate,
  onCloseHub,
  onServersMutated,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ServerCategory>('all');
  const [selectedTag, setSelectedTag] = useState('');
  const [sortMode, setSortMode] = useState<ExploreSortMode>('popular');
  const [onlyUnjoined, setOnlyUnjoined] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [previewServerId, setPreviewServerId] = useState<string | null>(null);

  const popularTags = useMemo(() => collectPopularTags(servers, 10), [servers]);
  const spotlightServer = useMemo(() => pickSpotlightServer(servers), [servers]);
  const filteredServers = useMemo(
    () =>
      filterAndSortDiscoverableServers(servers, {
        query: search,
        category: selectedCategory,
        tag: selectedTag,
        onlyUnjoined,
        sort: sortMode,
      }),
    [servers, search, selectedCategory, selectedTag, onlyUnjoined, sortMode]
  );

  const previewServer = useMemo(
    () => servers.find((s) => s.id === previewServerId) || null,
    [servers, previewServerId]
  );

  const handleJoin = async (srv: DiscoverableServerSummary) => {
    setJoiningId(srv.id);
    setFeedback(null);
    const res = await onJoinPublicServer(srv.id);
    setJoiningId(null);
    if (res.success) {
      onServersMutated((prev) =>
        prev.map((item) =>
          item.id === srv.id
            ? {
                ...item,
                isJoined: true,
                memberCount: item.isJoined ? item.memberCount : item.memberCount + 1,
                onlineCount: item.isJoined ? item.onlineCount : item.onlineCount + 1,
              }
            : item
        )
      );
      setFeedback({
        type: 'success',
        message: `"${srv.name}" topluluğuna katıldın! Dilersen hemen geçebilirsin.`,
      });
    } else {
      setFeedback({
        type: 'error',
        message: res.error || 'Sunucuya katılınamadı.',
      });
    }
  };

  const handleOpenJoined = (serverId: string) => {
    onSelectServer(serverId);
    onCloseHub();
  };

  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="Toplulukları Keşfet"
        description="Herkese açık sunucuları incele, katılmadan önce kanal ağacını ve kurallarını gör, tek tıkla katıl."
        rightSlot={
          <button
            type="button"
            onClick={onSwitchToCreate}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-indigo-500/20 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Kendi Sunucunu Aç</span>
          </button>
        }
      />

      {feedback && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-white/10 text-white/65 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Spotlight Hero Card */}
      {spotlightServer && !search.trim() && !selectedTag && selectedCategory === 'all' && (
        <div className="relative rounded-[24px] overflow-hidden border border-indigo-400/25 bg-black/40 shadow-2xl">
          <div className="absolute inset-0">
            {spotlightServer.bannerImage ? (
              <img
                src={spotlightServer.bannerImage}
                alt={spotlightServer.name}
                className="w-full h-full object-cover opacity-35"
              />
            ) : (
              <div
                className={`w-full h-full bg-gradient-to-r ${
                  spotlightServer.bannerGradient ||
                  CATEGORY_GRADIENTS[spotlightServer.category || 'community']
                } opacity-35`}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#070b14]/95 via-[#070b14]/80 to-[#070b14]/55" />
          </div>

          <div className="relative p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-16 h-16 rounded-2xl bg-[#111624] border border-white/20 overflow-hidden flex items-center justify-center shadow-xl shrink-0">
                {isImageAvatar(spotlightServer.icon) ? (
                  <img
                    src={spotlightServer.icon}
                    alt={spotlightServer.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-3xl">{spotlightServer.icon || '🌟'}</span>
                )}
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[10px] font-bold flex items-center gap-1">
                    <Flame className="w-3 h-3" />
                    Öne Çıkan Topluluk
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/80 text-[10px] font-semibold">
                    {SERVER_CATEGORY_LABELS[spotlightServer.category || 'community']}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-white truncate">{spotlightServer.name}</h3>
                <p className="text-xs text-white/70 line-clamp-2 max-w-2xl">
                  {spotlightServer.description?.trim() ||
                    'Şu anda aktif sohbet ve ses odalarıyla topluluk seni bekliyor.'}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/65 pt-0.5">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {spotlightServer.onlineCount} çevrimiçi
                  </span>
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-white/45" />
                    {spotlightServer.memberCount} üye
                  </span>
                  {spotlightServer.voiceActiveCount > 0 && (
                    <span className="text-cyan-300 font-semibold">
                      🎙️ {spotlightServer.voiceActiveCount} seste aktif
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
              <button
                type="button"
                onClick={() => setPreviewServerId(spotlightServer.id)}
                className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 transition"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Detayları İncele</span>
              </button>
              {spotlightServer.isJoined ? (
                <button
                  type="button"
                  onClick={() => handleOpenJoined(spotlightServer.id)}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-indigo-500/25 transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Sunucuyu Aç</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={joiningId === spotlightServer.id}
                  onClick={() => handleJoin(spotlightServer)}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-45 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-emerald-500/25 transition"
                >
                  <span>{joiningId === spotlightServer.id ? 'Katılıyor...' : 'Hemen Katıl'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sponsored Placement (v3.1.0) */}
      <AdSlot slot="discover_spotlight" variant="spotlight" />

      {/* Search, Filters & Tag Chips */}
      <WorkspaceCard>
        <div className="space-y-3">
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Topluluk adı, açıklama, etiket veya kanal ara..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-indigo-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as ExploreSortMode)}
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs text-white outline-none focus:border-indigo-400"
                title="Sıralama"
              >
                <option value="popular">Popüler (Üye)</option>
                <option value="online">En Aktif (Çevrimiçi)</option>
                <option value="voice">Seste Aktiflik</option>
                <option value="name">Alfabetik (A-Z)</option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyUnjoined((v) => !v)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                  onlyUnjoined
                    ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                    : 'bg-white/[0.04] border-white/10 text-white/65 hover:text-white'
                }`}
              >
                Sadece Katılmadıklarım
              </button>

              <button
                type="button"
                onClick={onRefresh}
                className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/15 border border-white/10 text-white/75 hover:text-white transition"
                title="Listeyi Yenile"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
                selectedCategory === 'all'
                  ? 'bg-white text-slate-950 border-white'
                  : 'bg-white/[0.04] border-white/10 text-white/65 hover:text-white'
              }`}
            >
              Tümü ({servers.length})
            </button>
            {(Object.keys(SERVER_CATEGORY_LABELS) as ServerCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
                  selectedCategory === cat
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-white/[0.04] border-white/10 text-white/65 hover:text-white'
                }`}
              >
                {SERVER_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {popularTags.length > 0 && (
            <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/40 flex items-center gap-1 mr-1">
                <Tag className="w-3 h-3" />
                Popüler Etiketler:
              </span>
              {selectedTag && (
                <button
                  type="button"
                  onClick={() => setSelectedTag('')}
                  className="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/35 text-[10px] font-semibold text-rose-200 flex items-center gap-1"
                >
                  <X className="w-3 h-3" />
                  #{selectedTag}
                </button>
              )}
              {popularTags.map(({ tag, count }) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag((prev) => (prev === tag ? '' : tag))}
                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition ${
                    selectedTag === tag
                      ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                      : 'bg-white/[0.04] border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  #{tag} ({count})
                </button>
              ))}
            </div>
          )}
        </div>
      </WorkspaceCard>

      {/* Server Cards Grid */}
      {loading && servers.length === 0 ? (
        <div className="py-12 text-center text-xs text-white/50">Topluluklar yükleniyor...</div>
      ) : filteredServers.length === 0 ? (
        <WorkspaceCard className="text-center py-10">
          <div className="space-y-3">
            <Compass className="w-10 h-10 text-white/25 mx-auto" />
            <div className="text-sm font-semibold text-white/75">
              Aramana veya seçili filtrelere uygun topluluk bulunamadı.
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {(search || selectedCategory !== 'all' || selectedTag || onlyUnjoined) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedCategory('all');
                    setSelectedTag('');
                    setOnlyUnjoined(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition"
                >
                  Filtreleri Temizle
                </button>
              )}
              <button
                type="button"
                onClick={onSwitchToCreate}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                İlk Topluluğu Sen Aç
              </button>
            </div>
          </div>
        </WorkspaceCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredServers.map((srv) => {
            const category = srv.category || 'community';
            const isJoining = joiningId === srv.id;
            return (
              <div
                key={srv.id}
                className="group rounded-[22px] bg-[#0c111e]/75 hover:bg-[#101728]/90 border border-white/10 hover:border-indigo-400/40 overflow-hidden flex flex-col justify-between transition-all duration-200 shadow-lg hover:shadow-indigo-500/10"
              >
                <div>
                  <div className="relative h-24 w-full overflow-hidden">
                    {srv.bannerImage ? (
                      <img
                        src={srv.bannerImage}
                        alt={srv.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                      />
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-br ${
                          srv.bannerGradient || CATEGORY_GRADIENTS[category]
                        }`}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0c111e] via-[#0c111e]/30 to-transparent" />
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-white/90">
                      {SERVER_CATEGORY_LABELS[category]}
                    </span>
                    {srv.voiceActiveCount > 0 && (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-emerald-500/85 text-slate-950 text-[10px] font-extrabold">
                        🎙️ {srv.voiceActiveCount} seste
                      </span>
                    )}
                  </div>

                  <div className="px-4 pb-3 -mt-6 relative">
                    <div className="flex items-end gap-3 mb-2">
                      <div className="w-12 h-12 rounded-2xl bg-[#151a2b] border-2 border-white/15 overflow-hidden flex items-center justify-center shrink-0 shadow-lg">
                        {isImageAvatar(srv.icon) ? (
                          <img src={srv.icon} alt={srv.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-2xl">{srv.icon || '💬'}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-white truncate">{srv.name}</h4>
                        <div className="flex items-center gap-2.5 text-[11px] text-white/55">
                          <span className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            {srv.onlineCount} çevrimiçi
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {srv.memberCount} üye
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-white/65 line-clamp-2 min-h-[2rem]">
                      {srv.description?.trim() || 'Herkese açık kanalları ve ses odalarıyla sohbete hazır.'}
                    </p>

                    {srv.tags && srv.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {srv.tags.slice(0, 3).map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setSelectedTag(tag)}
                            className="px-1.5 py-0.5 rounded-md bg-white/[0.06] hover:bg-indigo-500/25 text-[10px] text-white/70 hover:text-indigo-200 transition"
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}

                    {srv.channelPreview && srv.channelPreview.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex flex-wrap gap-1.5">
                        {srv.channelPreview.map((ch) => (
                          <span
                            key={ch.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-[10px] text-white/70"
                          >
                            {ch.type === 'voice' || ch.type === 'stage' ? (
                              <Volume2 className="w-2.5 h-2.5 text-emerald-400" />
                            ) : (
                              <Hash className="w-2.5 h-2.5 text-white/45" />
                            )}
                            <span className="truncate max-w-[92px]">{ch.name}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 bg-black/30 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewServerId(srv.id)}
                    className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-white/85 flex items-center gap-1 transition"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Detay</span>
                  </button>

                  {srv.isJoined ? (
                    <button
                      type="button"
                      onClick={() => handleOpenJoined(srv.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 transition shadow-md shadow-indigo-500/20"
                    >
                      <Check className="w-3 h-3" />
                      <span>Aç</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isJoining}
                      onClick={() => handleJoin(srv)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 transition shadow-md shadow-emerald-500/20"
                    >
                      <span>{isJoining ? 'Katılıyor...' : 'Katıl'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <HubServerPreviewDrawer
        server={previewServer}
        joining={Boolean(previewServer && joiningId === previewServer.id)}
        onClose={() => setPreviewServerId(null)}
        onJoin={handleJoin}
        onOpenServer={handleOpenJoined}
        onSelectTag={(tag) => setSelectedTag(tag)}
      />
    </div>
  );
};
