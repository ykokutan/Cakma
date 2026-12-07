import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Sparkles as OnboardingSparklesIcon,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { appConfirm, appPrompt } from '../../utils/appDialogs';
import { t, type AppLanguage } from '../../utils/i18n';
import type { Channel, ChannelCategory, Server } from '../../types';
import { EmptyState } from '../ui/EmptyState';

export interface ChannelSidebarCategoryTreeProps {
  language: AppLanguage;
  activeServer: Server;
  canManageChannels: boolean;
  channelScrollRef: React.RefObject<HTMLDivElement | null>;
  offscreenUnread: { topId: string | null; bottomId: string | null };
  scrollToUnreadChannel: (channelId: string | null) => void;
  recomputeOffscreenUnreads: () => void;
  channelFilter: string;
  setChannelFilter: (v: string) => void;
  normalizedFilter: string;
  visibleChannels: Channel[];
  favoriteChannels: Channel[];
  sortedCategories: ChannelCategory[];
  categoryIdSet: Set<string>;
  textChannels: Channel[];
  voiceChannels: Channel[];
  collapsedCategories: Record<string, boolean>;
  toggleCategoryCollapsed: (categoryId: string) => void;
  isTextCollapsed: boolean;
  setIsTextCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  isVoiceCollapsed: boolean;
  setIsVoiceCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  draggingChannelId: string | null;
  dragOverCategoryId: string | null | undefined;
  setDragOverCategoryId: (id: string | null | undefined) => void;
  handleChannelReorderDrop: (targetChannelId: string | null, targetCategoryId: string | null) => void;
  renderNonVoiceRow: (channel: Channel, siblings: Channel[], idx: number) => React.ReactNode;
  renderVoiceRow: (channel: Channel, siblings: Channel[], idx: number) => React.ReactNode;
  onOpenEvents: () => void;
  onOpenOnboarding: () => void;
  onOpenCreateChannel: (
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban',
    categoryId?: string | null
  ) => void;
  renameCategory: (serverId: string, categoryId: string, name: string) => void;
  deleteCategory: (serverId: string, categoryId: string) => void;
}

export const ChannelSidebarCategoryTree: React.FC<ChannelSidebarCategoryTreeProps> = ({
  language,
  activeServer,
  canManageChannels,
  channelScrollRef,
  offscreenUnread,
  scrollToUnreadChannel,
  recomputeOffscreenUnreads,
  channelFilter,
  setChannelFilter,
  normalizedFilter,
  visibleChannels,
  favoriteChannels,
  sortedCategories,
  categoryIdSet,
  textChannels,
  voiceChannels,
  collapsedCategories,
  toggleCategoryCollapsed,
  isTextCollapsed,
  setIsTextCollapsed,
  isVoiceCollapsed,
  setIsVoiceCollapsed,
  draggingChannelId,
  dragOverCategoryId,
  setDragOverCategoryId,
  handleChannelReorderDrop,
  renderNonVoiceRow,
  renderVoiceRow,
  onOpenEvents,
  onOpenOnboarding,
  onOpenCreateChannel,
  renameCategory,
  deleteCategory,
}) => {
  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      {offscreenUnread.topId && (
        <button
          type="button"
          onClick={() => scrollToUnreadChannel(offscreenUnread.topId)}
          className="absolute top-2 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1 rounded-full spatial-capsule border border-cyan-400/40 text-[10px] font-bold text-cyan-200 flex items-center gap-1 shadow-xl animate-capsule-pop"
        >
          <ArrowUp className="w-3 h-3" />
          <span>Okunmamış</span>
        </button>
      )}
      <div
        ref={channelScrollRef}
        onScroll={recomputeOffscreenUnreads}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
      >
        {/* Quick Channel Filter */}
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            placeholder="Kanal ara..."
            aria-label="Kanallarda filtrele"
            className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.06] focus:bg-white/[0.08] border border-white/[0.08] focus:border-white/20 text-xs text-white placeholder-white/40 outline-none transition"
          />
          {channelFilter && (
            <button
              type="button"
              onClick={() => setChannelFilter('')}
              aria-label="Kanal filtresini temizle"
              className="absolute right-2 p-0.5 rounded-md text-white/45 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Favorite Channels Section */}
        {favoriteChannels.length > 0 && (
          <div className="space-y-1">
            <div className="px-2 text-[11px] font-semibold text-amber-300/80 uppercase tracking-wider flex items-center gap-1.5">
              <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
              <span>Favori Kanallar</span>
            </div>
            <div className="space-y-0.5">
              {favoriteChannels.map((ch, idx) =>
                ch.type === 'voice' || ch.type === 'stage'
                  ? renderVoiceRow(ch, favoriteChannels, idx)
                  : renderNonVoiceRow(ch, favoriteChannels, idx)
              )}
            </div>
          </div>
        )}

        {normalizedFilter && visibleChannels.length === 0 && (
          <EmptyState
            compact
            icon={<Search className="w-4 h-4 text-white/60" />}
            title="Kanal bulunamadı"
            description={`"${channelFilter.trim()}" ile eşleşen kanal yok.`}
            actionLabel="Filtreyi Temizle"
            onAction={() => setChannelFilter('')}
          />
        )}

        {/* Server Events Button */}
        {activeServer && (
          <button
            type="button"
            onClick={onOpenEvents}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] text-xs font-semibold text-white/80 hover:text-white transition"
          >
            <span className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-indigo-400" />
              Etkinlikler
            </span>
            {(activeServer.events?.length || 0) > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-indigo-500/30 text-indigo-300 text-[10px] font-bold">
                {activeServer.events?.length}
              </span>
            )}
          </button>
        )}

        {/* Server Onboarding & Self-Roles Button */}
        {activeServer &&
          (activeServer.onboarding?.enabled ||
            (activeServer.onboarding?.selfAssignableRoleIds?.length || 0) > 0) && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-400/25 text-xs font-semibold text-indigo-200 hover:text-white transition"
            >
              <span className="flex items-center gap-2">
                <OnboardingSparklesIcon className="w-3.5 h-3.5 text-indigo-300" />
                <span>{t(language, 'serverOnboarding')} &amp; {t(language, 'selfRoles')}</span>
              </span>
            </button>
          )}

        {sortedCategories.length > 0 ? (
          <>
            {/* Uncategorized channels (always shown above categories if any exist) */}
            {(() => {
              const uncatText = textChannels.filter(
                (c) => !c.categoryId || !categoryIdSet.has(c.categoryId)
              );
              const uncatVoice = voiceChannels.filter(
                (c) => !c.categoryId || !categoryIdSet.has(c.categoryId)
              );
              if (uncatText.length === 0 && uncatVoice.length === 0) return null;
              return (
                <div
                  onDragOver={(e) => {
                    if (!draggingChannelId) return;
                    e.preventDefault();
                    setDragOverCategoryId(null);
                  }}
                  onDrop={(e) => {
                    if (!draggingChannelId) return;
                    e.preventDefault();
                    handleChannelReorderDrop(null, null);
                  }}
                  className={`space-y-1.5 rounded-xl transition ${
                    dragOverCategoryId === null ? 'ring-1 ring-indigo-400/50 bg-indigo-500/5 p-1' : ''
                  }`}
                >
                  <div className="flex items-center justify-between px-2 text-[11px] font-semibold text-white/40 uppercase tracking-wider">
                    <span>{t(language, 'uncategorized')}</span>
                    <button
                      type="button"
                      onClick={() => onOpenCreateChannel('text', null)}
                      className="w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
                      title="Kanal Ekle"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {uncatText.map((ch, idx) => renderNonVoiceRow(ch, uncatText, idx))}
                    {uncatVoice.map((ch, idx) => renderVoiceRow(ch, uncatVoice, idx))}
                  </div>
                </div>
              );
            })()}

            {/* Custom Channel Categories */}
            {sortedCategories.map((cat) => {
              const catChannels = visibleChannels.filter((c) => c.categoryId === cat.id);
              if (normalizedFilter && catChannels.length === 0) return null;
              const isCatCollapsed = Boolean(collapsedCategories[cat.id]);
              return (
                <div key={cat.id} className="space-y-1">
                  <div
                    onDragOver={(e) => {
                      if (!draggingChannelId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverCategoryId !== cat.id) setDragOverCategoryId(cat.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverCategoryId === cat.id) setDragOverCategoryId(undefined);
                    }}
                    onDrop={(e) => {
                      if (!draggingChannelId) return;
                      e.preventDefault();
                      handleChannelReorderDrop(null, cat.id);
                    }}
                    className={`group flex items-center justify-between px-2 py-0.5 rounded-lg text-[11px] font-semibold text-white/45 uppercase tracking-wider transition ${
                      dragOverCategoryId === cat.id ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/50' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleCategoryCollapsed(cat.id)}
                      className="flex items-center gap-1 hover:text-white/85 transition min-w-0 flex-1 text-left"
                    >
                      {isCatCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{cat.name}</span>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {canManageChannels && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const nextName = await appPrompt({
                                title: 'Kategoriyi Yeniden Adlandır',
                                message: 'Yeni kategori adını girin:',
                                defaultValue: cat.name,
                                confirmLabel: 'Kaydet',
                              });
                              if (nextName && nextName.trim() && nextName.trim() !== cat.name) {
                                renameCategory(activeServer.id, cat.id, nextName.trim());
                              }
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-white/10 text-white/50 hover:text-white transition"
                            title="Kategoriyi Yeniden Adlandır"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (
                                await appConfirm({
                                  title: 'Kategoriyi Sil',
                                  message: `"${cat.name}" kategorisini silmek istediğinize emin misiniz? Kanallar kategorisiz kalacaktır.`,
                                  danger: true,
                                  confirmLabel: 'Sil',
                                })
                              ) {
                                deleteCategory(activeServer.id, cat.id);
                              }
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-rose-500/20 text-white/50 hover:text-rose-300 transition"
                            title="Kategoriyi Sil"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenCreateChannel('text', cat.id)}
                        className="w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
                        title="Bu Kategoriye Kanal Ekle"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {!isCatCollapsed && (
                    <div className="space-y-0.5">
                      {catChannels.map((channel, idx) =>
                        channel.type === 'voice' || channel.type === 'stage'
                          ? renderVoiceRow(channel, catChannels, idx)
                          : renderNonVoiceRow(channel, catChannels, idx)
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        ) : (
          <>
            {/* Text / Announcement / Forum Channels */}
            <div>
              <div className="flex items-center justify-between px-2 mb-1.5 text-[11px] font-semibold text-white/40 uppercase tracking-wider">
                <button
                  type="button"
                  onClick={() => setIsTextCollapsed((p) => !p)}
                  className="flex items-center gap-1 hover:text-white/80 transition"
                >
                  {isTextCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>{t(language, 'textChannels')}</span>
                </button>
                <button
                  onClick={() => onOpenCreateChannel('text')}
                  className="w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
                  title="Kanal Ekle"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {!isTextCollapsed && (
                <div className="space-y-0.5">
                  {textChannels.map((channel, idx) => renderNonVoiceRow(channel, textChannels, idx))}
                </div>
              )}
            </div>

            {/* Voice Channels */}
            <div>
              <div className="flex items-center justify-between px-2 mb-1.5 text-[11px] font-semibold text-white/40 uppercase tracking-wider">
                <button
                  type="button"
                  onClick={() => setIsVoiceCollapsed((p) => !p)}
                  className="flex items-center gap-1 hover:text-white/80 transition"
                >
                  {isVoiceCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>{t(language, 'voiceChannels')}</span>
                </button>
                <button
                  onClick={() => onOpenCreateChannel('voice')}
                  className="w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
                  title="Ses Odası Ekle"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {!isVoiceCollapsed && (
                <div className="space-y-1">
                  {voiceChannels.map((channel, idx) => renderVoiceRow(channel, voiceChannels, idx))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {offscreenUnread.bottomId && (
        <button
          type="button"
          onClick={() => scrollToUnreadChannel(offscreenUnread.bottomId)}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1 rounded-full spatial-capsule border border-cyan-400/40 text-[10px] font-bold text-cyan-200 flex items-center gap-1 shadow-xl animate-capsule-pop"
        >
          <ArrowDown className="w-3 h-3" />
          <span>Okunmamış</span>
        </button>
      )}
    </div>
  );
};
