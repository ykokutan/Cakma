import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  Download,
  FileText,
  Gamepad2,
  Hash,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Maximize2,
  Megaphone,
  Menu,
  MessagesSquare,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  PhoneOff,
  Pin,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BottomSheet } from '../ui/BottomSheet';
import { AvatarView } from '../AvatarView';
import { t, type AppLanguage } from '../../utils/i18n';
import { appConfirm } from '../../utils/appDialogs';
import {
  summarizeConversationLocally,
  type ClientConversationDigest,
} from '../../utils/clientSummarizer';
import { authFetch } from '../../utils/authFetch';
import type {
  Channel,
  DirectCallState,
  FriendUser,
  GroupDmRoom,
  Message,
  Server,
  User,
} from '../../types';

export interface ChatChannelHeaderProps {
  language: AppLanguage;
  activeServer: Server;
  activeChannel: Channel;
  currentUser: User | null;
  currentServerHost: string;
  isDM: boolean;
  isGroupDM: boolean;
  isDirectSpace: boolean;
  dmPartner?: User | null;
  activeGroupDm: GroupDmRoom | null;
  connectedVoiceChannelId: string | null;
  friends: FriendUser[];
  onlineUsers: User[];
  directCall: DirectCallState | null;
  notificationPrefs: Record<string, 'all' | 'mentions' | 'muted'>;
  messages: Message[];
  decryptedDmMap: Record<string, string>;
  bookmarkedMessages: Message[];
  groupE2eeReadyEpochs: Record<string, number>;
  canBulkDelete: boolean;
  bulkSelectMode: boolean;
  showMembers: boolean;
  isChannelsCollapsed?: boolean;
  isAddGroupMemberOpen: boolean;
  newGroupMemberName: string;
  isNotifMenuOpen: boolean;
  isToolsMenuOpen: boolean;
  isSummarizing: boolean;
  searchQuery: string;
  showSmartFilters: boolean;
  isZenMode?: boolean;
  onToggleZenMode?: () => void;
  onOpenMobileNav?: () => void;
  onToggleChannelsCollapsed?: () => void;
  onOpenProfile: (user: User) => void;
  onToggleAddGroupMember: () => void;
  onChangeNewGroupMemberName: (value: string) => void;
  onAddGroupDmMember: (groupId: string, username: string) => void;
  onCloseAddGroupMember: () => void;
  onEnableOrRotateGroupE2ee: (groupId: string) => Promise<unknown> | void;
  onRequestGroupE2eeKeys: (groupId: string) => void;
  onLeaveVoiceChannel: () => void;
  onJoinGroupDmVoice: (group: GroupDmRoom) => void;
  onLeaveGroupDm: (groupId: string) => void;
  onStartDirectCall: (target: User) => void;
  onEndDirectCall: () => void;
  onToggleNotifMenu: () => void;
  onCloseNotifMenu: () => void;
  onSetTargetNotificationPref: (targetId: string, pref: 'all' | 'mentions' | 'muted') => void;
  onSetIsSummarizing: (value: boolean) => void;
  onOpenSummaryModal: (summary: { digest: ClientConversationDigest; isE2eeLocalOnly: boolean }) => void;
  onOpenPinModal: () => void;
  onOpenGlobalInbox: () => void;
  onOpenSearchModal: () => void;
  onToggleBulkSelect: () => void;
  onToggleMembers: () => void;
  onToggleToolsMenu: () => void;
  onCloseToolsMenu: () => void;
  onOpenMediaModal: () => void;
  onOpenBookmarksModal: () => void;
  onOpenCollabPad?: () => void;
  onOpenChatMiniGames: () => void;
  onOpenLeaderboard: () => void;
  onOpenEventsModal: () => void;
  onExportTranscript: (format: 'md' | 'json') => void;
  onChangeSearchQuery: (value: string) => void;
  onShowSmartFilters: () => void;
  onToggleSmartFilters: () => void;
}

export const ChatChannelHeader: React.FC<ChatChannelHeaderProps> = ({
  language,
  activeServer,
  activeChannel,
  currentUser,
  currentServerHost,
  isDM,
  isGroupDM,
  isDirectSpace,
  dmPartner,
  activeGroupDm,
  connectedVoiceChannelId,
  friends,
  onlineUsers,
  directCall,
  notificationPrefs,
  messages,
  decryptedDmMap,
  bookmarkedMessages,
  groupE2eeReadyEpochs,
  canBulkDelete,
  bulkSelectMode,
  showMembers,
  isChannelsCollapsed,
  isAddGroupMemberOpen,
  newGroupMemberName,
  isNotifMenuOpen,
  isToolsMenuOpen,
  isSummarizing,
  searchQuery,
  showSmartFilters,
  onOpenMobileNav,
  onToggleChannelsCollapsed,
  onOpenProfile,
  onToggleAddGroupMember,
  onChangeNewGroupMemberName,
  onAddGroupDmMember,
  onCloseAddGroupMember,
  onEnableOrRotateGroupE2ee,
  onRequestGroupE2eeKeys,
  onLeaveVoiceChannel,
  onJoinGroupDmVoice,
  onLeaveGroupDm,
  onStartDirectCall,
  onEndDirectCall,
  onToggleNotifMenu,
  onCloseNotifMenu,
  onSetTargetNotificationPref,
  onSetIsSummarizing,
  onOpenSummaryModal,
  onOpenPinModal,
  onOpenGlobalInbox,
  onOpenSearchModal,
  onToggleBulkSelect,
  onToggleMembers,
  onToggleToolsMenu,
  onCloseToolsMenu,
  onOpenMediaModal,
  onOpenBookmarksModal,
  onOpenCollabPad,
  onOpenChatMiniGames,
  onOpenLeaderboard,
  onOpenEventsModal,
  onExportTranscript,
  onChangeSearchQuery,
  onShowSmartFilters,
  onToggleSmartFilters,
  isZenMode = false,
  onToggleZenMode,
}) => {
  const [isTopicOpen, setIsTopicOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setIsTopicOpen(false);
  }, [activeChannel?.id]);

  const handleSummarizeClick = async () => {
    if (isSummarizing || messages.length === 0) return;
    onSetIsSummarizing(true);
    const e2eeLocalOnly = Boolean(isDM || activeGroupDm?.e2eeEnabled);
    const entries = messages.slice(-100).map((m) => ({
      author: m.author.username,
      content: decryptedDmMap[m.id] || m.content || '',
      timestamp: m.timestamp,
    }));
    try {
      if (e2eeLocalOnly) {
        const localDigest = summarizeConversationLocally(entries, { channelName: activeChannel.name });
        onOpenSummaryModal({ digest: localDigest, isE2eeLocalOnly: true });
      } else {
        const resp = await authFetch(currentServerHost, '/api/chat/summarize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channelName: activeChannel.name, entries }),
        });
        const data = await resp.json().catch(() => null);
        if (resp.ok && data?.ok && data.digest) {
          onOpenSummaryModal({ digest: data.digest, isE2eeLocalOnly: false });
        } else {
          const localDigest = summarizeConversationLocally(entries, { channelName: activeChannel.name });
          onOpenSummaryModal({ digest: localDigest, isE2eeLocalOnly: false });
        }
      }
    } catch {
      const localDigest = summarizeConversationLocally(entries, { channelName: activeChannel.name });
      onOpenSummaryModal({ digest: localDigest, isE2eeLocalOnly: e2eeLocalOnly });
    } finally {
      onSetIsSummarizing(false);
    }
  };

  const toolsMenuContent = (
    <div className="space-y-2.5 text-xs text-white">
      <div className="space-y-0.5">
        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
          Görünüm &amp; Akıllı Araçlar
        </div>
        {onToggleZenMode && (
          <button
            type="button"
            onClick={() => {
              onToggleZenMode();
              onCloseToolsMenu();
            }}
            className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
          >
            <span className="flex items-center gap-2.5">
              {isZenMode ? (
                <Minimize2 className="w-4 h-4 text-cyan-300 shrink-0" />
              ) : (
                <Maximize2 className="w-4 h-4 text-cyan-300 shrink-0" />
              )}
              <span>Zen / Odak Modu</span>
            </span>
            <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white/60 font-mono">Ctrl+\</kbd>
          </button>
        )}
        {activeChannel.type !== 'wiki' && activeChannel.type !== 'kanban' && (
          <button
            type="button"
            disabled={isSummarizing || messages.length === 0}
            onClick={() => {
              void handleSummarizeClick();
              onCloseToolsMenu();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left disabled:opacity-40"
          >
            <Sparkles className={`w-4 h-4 text-indigo-300 shrink-0 ${isSummarizing ? 'animate-spin' : ''}`} />
            <span>{isSummarizing ? 'Özetleniyor...' : 'Özetle (Ben yokken ne oldu?)'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onOpenGlobalInbox();
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <Inbox className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>Gelen Kutusu &amp; Global Arama</span>
        </button>
        {canBulkDelete && (
          <button
            type="button"
            onClick={() => {
              onToggleBulkSelect();
              onCloseToolsMenu();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition text-left ${
              bulkSelectMode ? 'bg-rose-500/20 text-rose-200' : 'hover:bg-white/10'
            }`}
          >
            <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{bulkSelectMode ? 'Toplu Silmeyi Kapat' : 'Mesajları Toplu Seç ve Sil'}</span>
          </button>
        )}
      </div>

      <div className="border-t border-white/10 pt-2 space-y-0.5">
        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
          Topluluk &amp; Medya
        </div>
        <button
          type="button"
          onClick={() => {
            onOpenMediaModal();
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <ImageIcon className="w-4 h-4 text-pink-400 shrink-0" />
          <span>Medya &amp; Dosya Galerisi</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenBookmarksModal();
            onCloseToolsMenu();
          }}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <span className="flex items-center gap-2.5">
            <Bookmark className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Kaydedilen Mesajlar</span>
          </span>
          {bookmarkedMessages.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
              {bookmarkedMessages.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenChatMiniGames();
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <Gamepad2 className="w-4 h-4 text-purple-400 shrink-0" />
          <span>Aktiviteler &amp; Mini Oyunlar</span>
        </button>
        {onOpenCollabPad && (
          <button
            type="button"
            onClick={() => {
              onOpenCollabPad();
              onCloseToolsMenu();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
          >
            <FileText className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Ortak Kod &amp; Not Defteri</span>
          </button>
        )}
        {activeServer && !isDirectSpace && (
          <>
            <button
              type="button"
              onClick={() => {
                onOpenLeaderboard();
                onCloseToolsMenu();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
            >
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Sunucu Liderlik Tablosu</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenEventsModal();
                onCloseToolsMenu();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
            >
              <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Sunucu Etkinlikleri</span>
            </button>
          </>
        )}
      </div>

      <div className="border-t border-white/10 pt-2 space-y-0.5">
        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
          Dışa Aktarım
        </div>
        <button
          type="button"
          onClick={() => {
            onExportTranscript('md');
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <Download className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>{t(language, 'exportTranscript')} (.md)</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onExportTranscript('json');
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
          <span>{t(language, 'exportTranscript')} (.json)</span>
        </button>
      </div>
    </div>
  );

  return (
    <header className="relative z-30 h-14 px-3 sm:px-5 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0 bg-white/[0.02] backdrop-blur-2xl select-none">
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-[110px] flex-1">
        {onOpenMobileNav && (
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="md:hidden w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition shrink-0"
            title="Menüyü Aç"
            aria-label="Menüyü Aç"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
        {onToggleChannelsCollapsed && (
          <button
            type="button"
            onClick={onToggleChannelsCollapsed}
            className="hidden md:flex w-8 h-8 rounded-full hover:bg-white/10 text-white/60 hover:text-white items-center justify-center transition shrink-0"
            title={isChannelsCollapsed ? t(language, 'showChannels') : t(language, 'hideChannels')}
            aria-label={isChannelsCollapsed ? t(language, 'showChannels') : t(language, 'hideChannels')}
          >
            {isChannelsCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
        {isDM ? (
          <button
            type="button"
            onClick={() => dmPartner && onOpenProfile(dmPartner)}
            className="flex items-center gap-2.5 cursor-pointer hover:opacity-90 transition text-left min-w-0"
            title="Kullanıcı Profilini Görüntüle"
            aria-label={`${dmPartner?.username || 'Kullanıcı'} profilini görüntüle`}
          >
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm overflow-hidden">
                <AvatarView avatar={dmPartner?.avatar} alt={dmPartner?.username} fallback="👤" className="w-full h-full object-cover" />
              </div>
              <div
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-black ${
                  dmPartner?.status === 'online' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-semibold text-white text-sm tracking-tight truncate">
                  {dmPartner?.username || activeChannel.name}
                </h3>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-mono shrink-0">
                  DM
                </span>
              </div>
              <span className="text-[11px] text-white/40 block truncate max-w-xs">
                {dmPartner?.statusMessage || 'Direkt Mesajlaşma'}
              </span>
            </div>
          </button>
        ) : isGroupDM && activeGroupDm ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-sm shrink-0">
              {activeGroupDm.icon || '👥'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-semibold text-white text-sm tracking-tight truncate">
                  {activeGroupDm.name}
                </h3>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-500/25 text-indigo-200 font-mono shrink-0">
                  GRUP
                </span>
              </div>
              <span className="text-[11px] text-white/45 block truncate max-w-xs">
                {activeGroupDm.members.length} {t(language, 'membersCount')}: {activeGroupDm.members.join(', ')}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-white/60 shrink-0">
              {activeChannel.type === 'announcement' ? (
                <Megaphone className="w-4 h-4 text-amber-400" />
              ) : activeChannel.type === 'forum' ? (
                <MessagesSquare className="w-4 h-4 text-cyan-400" />
              ) : activeChannel.type === 'wiki' ? (
                <BookOpen className="w-4 h-4 text-emerald-400" />
              ) : activeChannel.type === 'kanban' ? (
                <LayoutGrid className="w-4 h-4 text-indigo-400" />
              ) : (
                <Hash className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="font-semibold text-white text-sm tracking-tight truncate">{activeChannel.name}</h3>
                {activeChannel.type === 'announcement' && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 font-bold shrink-0">
                    Duyuru
                  </span>
                )}
                {activeChannel.type === 'forum' && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 font-bold shrink-0">
                    Forum
                  </span>
                )}
                {activeChannel.type === 'wiki' && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 font-bold shrink-0">
                    Wiki
                  </span>
                )}
                {activeChannel.type === 'kanban' && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 font-bold shrink-0">
                    Kanban
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] text-white/40 hidden sm:inline truncate shrink-0">
                  {activeServer.name}
                </span>
                {activeChannel.topic && (
                  <div className="relative hidden md:block min-w-0">
                    <button
                      type="button"
                      onClick={() => setIsTopicOpen((v) => !v)}
                      className="text-[11px] text-white/55 hover:text-white/90 truncate max-w-[200px] pl-2 border-l border-white/15 transition text-left"
                      title={activeChannel.topic}
                    >
                      {activeChannel.topic}
                    </button>
                    {isTopicOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-0 top-7 z-50 w-72 p-3 rounded-2xl spatial-popover shadow-2xl text-xs text-white/85 leading-relaxed animate-capsule-pop"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                            Kanal Konusu
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsTopicOpen(false)}
                            className="text-white/45 hover:text-white"
                            aria-label="Konuyu kapat"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="break-words">{activeChannel.topic}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Header Action Icons (Primary + Clean Tools Overflow) */}
      <div className="flex items-center gap-1 sm:gap-1.5 text-white/60 shrink-0">
        {isGroupDM && activeGroupDm && (() => {
          const gdmVoiceId = activeGroupDm.voiceChannelId || `voice-${activeGroupDm.id}`;
          const inThisGroupVoice = connectedVoiceChannelId === gdmVoiceId;
          const addCandidates = Array.from(
            new Set([
              ...friends.map((f) => f.username),
              ...onlineUsers.map((u) => u.username),
            ])
          ).filter(
            (uname) =>
              uname.toLowerCase() !== currentUser?.username?.toLowerCase() &&
              !activeGroupDm.members.some((m) => m.toLowerCase() === uname.toLowerCase())
          );
          return (
            <div className="flex items-center gap-1.5 mr-1">
              {activeGroupDm.e2eeEnabled ? (
                <>
                  <button
                    type="button"
                    onClick={() => void onEnableOrRotateGroupE2ee(activeGroupDm.id)}
                    className="px-2.5 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold flex items-center gap-1 transition"
                    title={`${t(language, 'groupE2eeTitle')} — ${t(language, 'groupE2eeRotate')}`}
                  >
                    <Lock className="w-3 h-3" />
                    <span className="hidden md:inline">E2EE · Ep.{activeGroupDm.e2eeEpoch || 1}</span>
                    <RefreshCw className="w-3 h-3 opacity-75" />
                  </button>
                  {!groupE2eeReadyEpochs[activeGroupDm.id] && (
                    <button
                      type="button"
                      onClick={() => onRequestGroupE2eeKeys(activeGroupDm.id)}
                      className="px-2 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-1 transition"
                      title="Grup E2EE Anahtarı İste"
                    >
                      <KeyRound className="w-3 h-3" />
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void onEnableOrRotateGroupE2ee(activeGroupDm.id)}
                  className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/40 text-white/70 hover:text-emerald-200 text-[11px] font-semibold flex items-center gap-1 transition"
                  title={t(language, 'groupE2eeTitle')}
                >
                  <Lock className="w-3 h-3" />
                  <span className="hidden lg:inline">E2EE Aç</span>
                </button>
              )}
              {inThisGroupVoice ? (
                <button
                  type="button"
                  onClick={onLeaveVoiceChannel}
                  className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-red-500/20 hover:bg-red-500 border border-red-400/40 text-red-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shadow"
                  title="Grup Sesli Aramadan Ayrıl"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Aramada</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onJoinGroupDmVoice(activeGroupDm)}
                  className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500 border border-emerald-400/30 text-emerald-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shadow"
                  title={t(language, 'groupVoiceCall')}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t(language, 'groupVoiceCall')}</span>
                </button>
              )}

              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={onToggleAddGroupMember}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
                    isAddGroupMemberOpen ? 'ui-accent-soft text-white' : 'hover:bg-white/10 text-indigo-300'
                  }`}
                  title={t(language, 'addMember')}
                  aria-label={t(language, 'addMember')}
                >
                  <UserPlus className="w-4 h-4" />
                </button>
                {isAddGroupMemberOpen && (
                  <div className="absolute right-0 top-11 z-50 w-64 rounded-2xl ios-glass border border-white/15 bg-[#12141e]/95 shadow-2xl p-2.5 text-xs text-white space-y-2 animate-fade-in">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-white/55 px-1">
                      {t(language, 'addMember')}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = newGroupMemberName.trim();
                        if (!trimmed) return;
                        onAddGroupDmMember(activeGroupDm.id, trimmed);
                        onChangeNewGroupMemberName('');
                        onCloseAddGroupMember();
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={newGroupMemberName}
                        onChange={(e) => onChangeNewGroupMemberName(e.target.value)}
                        placeholder="Kullanıcı adı..."
                        className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-400"
                      />
                      <button
                        type="submit"
                        disabled={!newGroupMemberName.trim()}
                        className="px-2.5 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold disabled:opacity-40"
                      >
                        Ekle
                      </button>
                    </form>
                    {addCandidates.length > 0 && (
                      <div className="max-h-36 overflow-y-auto space-y-1 pt-1 border-t border-white/10">
                        {addCandidates.slice(0, 8).map((uname) => (
                          <button
                            key={uname}
                            type="button"
                            onClick={() => {
                              onAddGroupDmMember(activeGroupDm.id, uname);
                              onCloseAddGroupMember();
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left transition"
                          >
                            <span className="truncate font-medium">@{uname}</span>
                            <Plus className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  if (
                    await appConfirm({
                      title: t(language, 'leaveGroup'),
                      message: `"${activeGroupDm.name}" grubundan ayrılmak istediğinize emin misiniz?`,
                      danger: true,
                      confirmLabel: t(language, 'leaveGroup'),
                    })
                  ) {
                    onLeaveGroupDm(activeGroupDm.id);
                  }
                }}
                className="w-8 h-8 rounded-full hover:bg-rose-500/20 text-rose-400 flex items-center justify-center transition"
                title={t(language, 'leaveGroup')}
                aria-label={t(language, 'leaveGroup')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          );
        })()}

        {isDM && dmPartner && (
          directCall &&
          (directCall.partner.id === dmPartner.id ||
            directCall.partner.username.toLowerCase() === dmPartner.username.toLowerCase()) ? (
            <button
              type="button"
              onClick={onEndDirectCall}
              className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-red-500/20 hover:bg-red-500 border border-red-400/40 text-red-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shadow"
              title="1-e-1 Görüşmeyi Sonlandır"
              aria-label="Görüşmeyi Sonlandır"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Görüşmede</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStartDirectCall(dmPartner)}
              className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500 border border-emerald-400/30 hover:border-emerald-400 text-emerald-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shadow"
              title="1-e-1 Sesli Arama Başlat"
              aria-label="Sesli Arama Başlat"
            >
              <Phone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sesli Ara</span>
            </button>
          )
        )}

        <button
          type="button"
          onClick={onOpenSearchModal}
          className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center transition text-blue-400"
          title="Gelişmiş Sohbet Araması & Işınlanma"
          aria-label="Gelişmiş Sohbet Araması"
        >
          <Search className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenPinModal}
          className="relative w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center transition"
          title="Sabitlenmiş Mesajlar"
          aria-label="Sabitlenmiş Mesajlar"
        >
          <Pin className={`w-4 h-4 ${messages.some((m) => m.isPinned) ? 'text-amber-400' : ''}`} />
          {messages.filter((m) => m.isPinned).length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-500 text-black text-[10px] font-bold flex items-center justify-center">
              {messages.filter((m) => m.isPinned).length}
            </span>
          )}
        </button>

        {/* Working Channel Notification Popover */}
        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onToggleNotifMenu}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
              isNotifMenuOpen
                ? 'ui-accent-soft text-white'
                : (notificationPrefs[activeChannel.id] || 'all') === 'muted'
                ? 'hover:bg-white/10 text-rose-400'
                : (notificationPrefs[activeChannel.id] || 'all') === 'mentions'
                ? 'hover:bg-white/10 text-amber-300'
                : 'hover:bg-white/10'
            }`}
            title="Kanal Bildirim Tercihi"
            aria-label="Kanal Bildirim Tercihi"
          >
            {(notificationPrefs[activeChannel.id] || 'all') === 'muted' ? (
              <BellOff className="w-4 h-4" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </button>
          {isNotifMenuOpen && (
            <div className="absolute right-0 top-11 z-50 w-52 rounded-2xl ios-glass border border-white/15 shadow-2xl p-1.5 text-xs text-white animate-fade-in">
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/55 border-b border-white/10 mb-1">
                Bildirim Tercihi
              </div>
              {(
                [
                  { id: 'all', label: t(language, 'notificationsAll') },
                  { id: 'mentions', label: t(language, 'notificationsMentions') },
                  { id: 'muted', label: t(language, 'notificationsMuted') },
                ] as const
              ).map((opt) => {
                const activePref = (notificationPrefs[activeChannel.id] || 'all') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onSetTargetNotificationPref(activeChannel.id, opt.id);
                      onCloseNotifMenu();
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-left transition ${
                      activePref ? 'ui-accent-soft font-semibold' : 'hover:bg-white/10 text-white/80'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {activePref && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMembers}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
            showMembers ? 'ui-accent-soft text-white border' : 'hover:bg-white/10'
          }`}
          title="Kişileri Göster/Gizle"
          aria-label="Kişi Listesini Göster veya Gizle"
        >
          <Users className="w-4 h-4" />
        </button>

        {/* Secondary Channel Tools Overflow Popover / Mobile Bottom Sheet */}
        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onToggleToolsMenu}
            className={`relative w-8 h-8 rounded-full flex items-center justify-center transition ${
              isToolsMenuOpen ? 'ui-accent-soft text-white border' : 'hover:bg-white/10'
            }`}
            title={t(language, 'channelTools')}
            aria-label={t(language, 'channelTools')}
          >
            <LayoutGrid className="w-4 h-4" />
            {(bookmarkedMessages.length > 0 || bulkSelectMode) && (
              <span className={`absolute top-1 right-1 w-2 h-2 rounded-full ${bulkSelectMode ? 'bg-rose-400' : 'bg-cyan-400'}`} />
            )}
          </button>
          {isToolsMenuOpen && !isMobileViewport && (
            <div className="absolute right-0 top-11 z-50 w-64 max-h-[75vh] overflow-y-auto rounded-2xl spatial-popover border border-white/15 shadow-2xl p-2 animate-capsule-pop">
              {toolsMenuContent}
            </div>
          )}
          <BottomSheet
            isOpen={isToolsMenuOpen && isMobileViewport}
            onClose={onCloseToolsMenu}
            title={t(language, 'channelTools')}
          >
            {toolsMenuContent}
          </BottomSheet>
        </div>

        <div className="relative hidden xl:flex items-center gap-1 ml-1">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onFocus={onShowSmartFilters}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder="Filtrele (has:image, is:pinned...)"
              aria-label="Kanal mesajlarında hızlı filtrele"
              className="bg-white/5 border border-white/10 text-xs text-white rounded-full px-3 py-1.5 pl-8 pr-7 w-32 2xl:w-44 focus:w-48 transition-all duration-200 outline-none placeholder:text-white/30"
            />
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-2" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearchQuery('')}
                className="absolute right-2.5 top-2 text-white/40 hover:text-white"
                aria-label="Aramayı temizle"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleSmartFilters}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
              showSmartFilters || searchQuery.trim()
                ? 'bg-blue-500/20 text-blue-300'
                : 'hover:bg-white/10 text-white/50 hover:text-white'
            }`}
            title="Akıllı Arama Filtreleri"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
