import React, { useEffect, Suspense, lazy } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useSocial } from '../context/SocialContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useDirectCallQuality } from '../context/PresenceStore';
import { isSameUser, isUserServerOwner } from '../utils/serverIdentity';
import { StickyDatePill } from './chat/StickyDatePill';
import {
  downloadTextFile,
  formatTranscriptJson,
  formatTranscriptMarkdown,
  matchesSmartSearch,
  parseSmartSearchQuery,
} from '../utils/chatExportAndFilters';
import { tryExecuteSlashCommand } from '../utils/chatSlashExecutor';
import { ChatChannelHeader } from './chat/ChatChannelHeader';
import { appToast } from '../utils/appDialogs';
import { clearDraft } from '../utils/channelDrafts';
import { computeVariableVirtualWindow } from '../utils/virtualWindow';
import { SmartSearchFilterBar } from './chat/SmartSearchFilterBar';
import { evaluatePeerKeyTrust } from '../utils/e2eeTofu';
import { requestAndroidPip } from '../utils/mobileVoiceBridge';
import { ChatTofuAndNoticeBanners, ChatWelcomeAndPagination } from './chat/ChatChannelSubBanners';
import { ChatMessageItem } from './chat/ChatMessageItem';
import { ChatComposerBar } from './chat/ChatComposerBar';
import { useChatAreaUiState } from '../hooks/useChatAreaUiState';
import { useChatAreaMediaAndTranslate } from '../hooks/useChatAreaMediaAndTranslate';
import { useChatAreaVirtualAndJump } from '../hooks/useChatAreaVirtualAndJump';
import type { User } from '../types';
import { Compass, Plus } from 'lucide-react';

const VoiceRoomArea = lazy(() => import('./VoiceRoomArea').then((m) => ({ default: m.VoiceRoomArea })));
const FriendsDashboard = lazy(() => import('./FriendsDashboard').then((m) => ({ default: m.FriendsDashboard })));
const ThreadPanel = lazy(() => import('./ThreadPanel').then((m) => ({ default: m.ThreadPanel })));
const ForumChannelView = lazy(() => import('./chat/ForumChannelView').then((m) => ({ default: m.ForumChannelView })));
const WikiChannelView = lazy(() => import('./chat/WikiChannelView').then((m) => ({ default: m.WikiChannelView })));
const KanbanChannelView = lazy(() => import('./chat/KanbanChannelView').then((m) => ({ default: m.KanbanChannelView })));
const ChatModalsHost = lazy(() => import('./chat/ChatModalsHost').then((m) => ({ default: m.ChatModalsHost })));
const DirectCallStageBanner = lazy(() => import('./chat/DirectCallStageBanner').then((m) => ({ default: m.DirectCallStageBanner })));

const EMOJI_GROUPS = [
  { label: 'Popüler', emojis: ['😊', '😂', '❤️', '🔥', '👍', '🎉', '🙌', '😎', '🤔', '👀', '💀', '💯'] },
  { label: 'İfadeler', emojis: ['😁', '😅', '🤣', '😍', '🥰', '🤩', '🥳', '😭', '😡', '🤯', '😴', '🙏'] },
  { label: 'Oyun & Teknoloji', emojis: ['🎮', '🎧', '🎤', '💻', '🚀', '⚡', '🏆', '🥇', '💎', '🛡️', '⚔️', '🎲'] },
];

interface ChatAreaProps {
  onToggleMembers: () => void;
  showMembers: boolean;
  isChannelsCollapsed?: boolean;
  onToggleChannelsCollapsed?: () => void;
  isZenMode?: boolean;
  onToggleZenMode?: () => void;
  onOpenProfile: (user: User) => void;
  onOpenMobileNav?: () => void;
  onOpenExplore?: () => void;
  onOpenCreateServer?: () => void;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  onToggleMembers,
  showMembers,
  isChannelsCollapsed = false,
  onToggleChannelsCollapsed,
  isZenMode = false,
  onToggleZenMode,
  onOpenProfile,
  onOpenMobileNav,
  onOpenExplore,
  onOpenCreateServer,
}) => {
  const { currentUser, currentServerHost, language } = useAuth();
  const { activeServer, activeChannel, messages, sendMessage, activeDMUser, activeGroupDm, addGroupDmMember, leaveGroupDm, onlineUsers, addReaction, togglePinMessage, deleteMessage, chatLayout, markDmRead, markChannelRead, unreadCounts, groupE2eeReadyEpochs, groupE2eeVersion, enableOrRotateGroupE2ee, requestGroupE2eeKeys, executeCustomCommand, pendingJumpTarget, clearPendingJumpTarget, jumpToMessage } = useChat();
  const { joinGroupDmVoice, connectedVoiceChannelId, leaveVoiceChannel, isMuted, isDeafened, isSpeaking, toggleMute, toggleDeafen, remoteScreenStreams, remoteCameraStreams } = useVoice();
  const { friends, startDirectCall, directCall, acceptDirectCall, declineDirectCall, endDirectCall, remoteAssist } = useSocial();
  const { socket, isDirectScreenSharing, partnerDirectScreenSharing, isDirectCameraOn, partnerDirectCameraOn, toggleDirectCamera, lastClipboardNotice, localDirectCameraStream, userVolumes, setUserVolume, startDirectScreenShare, stopDirectScreenShare, respondRemoteAssist, pauseRemoteAssist, updateRemoteAssistPermissions, stopRemoteAssist, createPoll, createLfgPost, createGiveaway, detectedGame, updateChannelNotice, messageDensity, notificationPrefs, setTargetNotificationPref, clearChannelMessages, createServerInvite, bookmarkedMessages, toggleBookmarkMessage, addReminder } = useWorkspace();
  const directCallQuality = useDirectCallQuality();

  const activeDraftKey =
    activeChannel?.id || (activeGroupDm ? activeGroupDm.id : activeDMUser ? `dm:${activeDMUser.username.toLowerCase()}` : null);

  const ui = useChatAreaUiState({
    activeDraftKey,
    activeChannelId: activeChannel?.id,
    unreadCounts,
    remoteAssistStatus: remoteAssist.status,
    remoteAssistRequestedPerms: remoteAssist.requestedPermissions,
    addReaction,
  });

  const currentChannelTtl = activeDraftKey ? ui.channelTtlMap[activeDraftKey] || 0 : 0;
  const activeThreadMessage = ui.activeThreadMsgId ? messages.find((m) => m.id === ui.activeThreadMsgId) || null : null;

  const isDirectSpace = activeServer?.id === 'direct-messages';
  const isGroupDM = Boolean(isDirectSpace && activeGroupDm);
  const isDM = isDirectSpace && !isGroupDM;
  const dmPartner = isDM ? activeDMUser || onlineUsers.find((u) => u.id !== currentUser?.id) : null;
  const dmPartnerLower = dmPartner?.username?.toLowerCase();
  const dmPeerPublicKey = isDM
    ? dmPartner?.e2eePublicKey ||
      onlineUsers.find((u) => u.id === dmPartner?.id || (dmPartnerLower && u.username.toLowerCase() === dmPartnerLower))?.e2eePublicKey ||
      friends.find((f) => dmPartnerLower && f.username.toLowerCase() === dmPartnerLower)?.e2eePublicKey
    : undefined;
  const dmPeerKeyTrust = (() => {
    void ui.tofuAckTick;
    return isDM && dmPartner?.username && dmPeerPublicKey
      ? evaluatePeerKeyTrust(dmPartner.username, dmPeerPublicKey)
      : { status: 'missing' as const };
  })();

  const dmCallPartnerStream = directCall?.partner?.id ? remoteScreenStreams.get(directCall.partner.id) : undefined;
  const dmPartnerCameraStream = directCall?.partner?.id ? remoteCameraStreams.get(directCall.partner.id) : undefined;

  const mediaState = useChatAreaMediaAndTranslate({
    activeServer,
    activeDMUser,
    activeGroupDm,
    dmPeerPublicKey,
    dmE2eeEnabled: ui.dmE2eeEnabled,
    isDM,
    onlineUsers,
    friends,
    currentUser,
    currentServerHost,
    messages,
    groupE2eeVersion,
    requestGroupE2eeKeys,
    dmCallPartnerStream,
    dmPartnerCameraStream,
    localDirectCameraStream,
    directCallStatus: directCall?.status,
    partnerDirectScreenSharing,
    partnerDirectCameraOn,
    isDirectCameraOn,
    isCallStageCollapsed: ui.isCallStageCollapsed,
    dmScreenVideoRef: ui.dmScreenVideoRef,
    localCamVideoRef: ui.localCamVideoRef,
    partnerCamVideoRef: ui.partnerCamVideoRef,
    sendMessage,
    setPendingAttachments: ui.setPendingAttachments,
    setPendingCropFile: ui.setPendingCropFile,
  });

  const vScroll = useChatAreaVirtualAndJump({
    activeChannelId: activeChannel?.id,
    activeDraftKey,
    currentUserId: currentUser?.id,
    messages,
    pendingJumpTarget,
    clearPendingJumpTarget,
    jumpToMessage,
    setInputText: ui.setInputText,
    setEditingMsgId: ui.setEditingMsgId,
    setIsAddGroupMemberOpen: ui.setIsAddGroupMemberOpen,
    setBulkSelectMode: ui.setBulkSelectMode,
    setSelectedBulkIds: ui.setSelectedBulkIds,
    setReplyingTo: ui.setReplyingTo,
    composerRef: ui.composerRef,
  });

  useEffect(() => {
    if (activeServer?.id === 'direct-messages' && activeDMUser?.username) markDmRead(activeDMUser.username);
  }, [activeServer?.id, activeDMUser?.username, messages.length, markDmRead]);

  useEffect(() => {
    if (activeChannel?.id && messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg?.id) markChannelRead(activeChannel.id, lastMsg.id);
    }
  }, [activeChannel?.id, messages, markChannelRead]);

  const lastMyMessageId = React.useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].author?.username === currentUser?.username) return messages[i].id;
    }
    return null;
  }, [messages, currentUser?.username]);

  if (activeServer?.id === 'direct-messages' && !activeDMUser && !activeGroupDm) {
    return (
      <Suspense fallback={<div className="flex-1 flex items-center justify-center text-white/40 text-xs">Yükleniyor...</div>}>
        <FriendsDashboard onOpenProfile={onOpenProfile} onOpenExplore={onOpenExplore} onOpenCreateServer={onOpenCreateServer} />
      </Suspense>
    );
  }

  if (!activeServer || !activeChannel) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
          <Compass className="w-6 h-6" />
        </div>
        <div className="text-sm font-bold text-white">Henüz bir kanal veya sunucu seçili değil</div>
        <p className="text-xs text-white/50 max-w-sm">Sunucuları Keşfet üzerinden topluluklara katılabilir veya kendi sunucunu oluşturabilirsin.</p>
        <div className="flex items-center gap-2">
          {onOpenExplore && (
            <button type="button" onClick={onOpenExplore} className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" /> Sunucuları Keşfet
            </button>
          )}
          {onOpenCreateServer && (
            <button type="button" onClick={onOpenCreateServer} className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Sunucu Oluştur
            </button>
          )}
        </div>
      </div>
    );
  }

  if (activeChannel.type === 'voice' || activeChannel.type === 'stage') {
    return (
      <Suspense fallback={<div className="flex-1 flex items-center justify-center text-white/40 text-xs">Oda yükleniyor...</div>}>
        <VoiceRoomArea onOpenMobileNav={onOpenMobileNav} />
      </Suspense>
    );
  }

  const handleCopyMessage = (msgId: string, content: string) => {
    if (!content) return;
    navigator.clipboard.writeText(content).then(() => { ui.setCopiedMsgId(msgId); setTimeout(() => ui.setCopiedMsgId(null), 1500); }).catch(() => {});
  };

  const handleSelectGif = (gifUrl: string, title: string) => {
    sendMessage('', [{ id: `att-gif-${Date.now()}`, name: `${title}.gif`, size: 0, type: 'image/gif', url: gifUrl }]);
    ui.setIsGifModalOpen(false);
  };

  const parsedSearchQuery = parseSmartSearchQuery(ui.searchQuery);
  const filteredMessages = messages.filter((m) => {
    if (currentUser?.blockedUsers?.includes(m.author.username)) return false;
    if (!ui.searchQuery.trim()) return true;
    return matchesSmartSearch(m, parsedSearchQuery, mediaState.decryptedDmMap[m.id]);
  });

  const mentionMatch = ui.inputText.match(/(?:^|\s)@([a-zA-Z0-9_ğüşıöçĞÜŞİÖÇ.-]*)$/);
  const mentionQuery = mentionMatch ? mentionMatch[1].toLowerCase() : null;
  const mentionCandidates = (() => {
    if (mentionQuery === null) return [];
    const seen = new Set<string>();
    const list: { id: string; username: string; avatar: string; status: string }[] = [];
    onlineUsers.forEach((u) => {
      const key = u.username.toLowerCase();
      if (seen.has(key) || u.id === currentUser?.id) return;
      if (!mentionQuery || key.includes(mentionQuery)) { seen.add(key); list.push({ id: u.id, username: u.username, avatar: u.avatar, status: u.status }); }
    });
    (activeServer?.members || []).forEach((m) => {
      const key = m.username.toLowerCase();
      if (seen.has(key) || isSameUser({ id: m.userId, username: m.username }, currentUser)) return;
      if (!mentionQuery || key.includes(mentionQuery)) { seen.add(key); list.push({ id: m.userId, username: m.username, avatar: m.avatar || '🎮', status: 'offline' }); }
    });
    return list.slice(0, 6);
  })();

  const applyMention = (username: string) => {
    if (!mentionMatch) return;
    ui.setInputText(`${ui.inputText.slice(0, ui.inputText.length - mentionMatch[1].length - 1)}@${username} `);
    ui.setMentionIndex(0);
  };

  const exportCurrentTranscript = (format: 'md' | 'json') => {
    const channelLabel = isGroupDM && activeGroupDm ? activeGroupDm.name : isDM && activeDMUser ? `DM-${activeDMUser.username}` : activeChannel.name;
    const serverLabel = isDirectSpace ? 'Direkt Mesajlar' : activeServer?.name;
    const text = format === 'md'
      ? formatTranscriptMarkdown({ channelName: channelLabel, serverName: serverLabel, messages, decryptedMap: mediaState.decryptedDmMap })
      : formatTranscriptJson({ channelName: channelLabel, serverName: serverLabel, messages, decryptedMap: mediaState.decryptedDmMap });
    const safeBase = channelLabel.replace(/[^a-zA-Z0-9_-]/g, '_') || 'sohbet';
    downloadTextFile(`${safeBase}-transcript.${format}`, text, format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8');
    appToast(`Sohbet geçmişi (.${format}) indirildi.`, 'success');
  };
  ui.exportMdRef.current = () => exportCurrentTranscript('md');

  const canManageChannels = Boolean(
    !isDirectSpace &&
    currentUser &&
    (isUserServerOwner(currentUser, activeServer) || currentUser.role === 'admin' || activeServer.members?.some((m) => {
      if (m.username.toLowerCase() !== currentUser.username.toLowerCase()) return false;
      return m.roleIds.some((rid) => {
        const role = activeServer.roles?.find((r) => r.id === rid);
        return role?.permissions.includes('manage_server') || role?.permissions.includes('manage_channels');
      });
    }))
  );
  const isAnnouncementReadOnly = !isDirectSpace && activeChannel.type === 'announcement' && !canManageChannels;
  const canBulkDelete = Boolean(!isDirectSpace && activeChannel && canManageChannels);

  const getAuthorRoleAndNick = (authorUsername: string): { color: string; icon?: string; nickname?: string } => {
    if (!activeServer) return { color: '#94a3b8' };
    const member = activeServer.members?.find((m) => m.username.toLowerCase() === authorUsername.toLowerCase());
    if (!member) return { color: '#94a3b8' };
    if (!activeServer.roles || !member.roleIds || member.roleIds.length === 0) return { color: '#94a3b8', nickname: member.nickname };
    const userRoles = activeServer.roles.filter((r) => member.roleIds.includes(r.id) && !r.isDefault).sort((a, b) => a.position - b.position);
    return { color: userRoles.length > 0 ? userRoles[0].color : '#94a3b8', icon: userRoles[0]?.icon, nickname: member.nickname };
  };

  const submitCurrentMessage = async () => {
    if (isAnnouncementReadOnly || ui.slowmodeRemaining > 0) return;
    if (!ui.inputText.trim() && ui.pendingAttachments.length === 0) return;
    const finalMessage = ui.inputText.trim();
    const handled = await tryExecuteSlashCommand({
      finalMessage,
      isDirectSpace,
      activeServer,
      activeChannel,
      currentUser,
      currentServerHost,
      onlineUsers,
      sendMessage,
      setInputText: ui.setInputText,
      setIsPollModalOpen: ui.setIsPollModalOpen,
      setIsLfgModalOpen: ui.setIsLfgModalOpen,
      clearChannelMessages,
      createServerInvite,
      addReminder,
      createGiveaway,
      executeCustomCommand,
    });
    if (handled) return;

    let outgoingText = finalMessage;
    if (isDM && ui.dmE2eeEnabled && outgoingText && currentUser?.username && dmPeerPublicKey) {
      const { encryptDmMessage } = await import('../utils/e2ee');
      const cipher = await encryptDmMessage(outgoingText, currentUser.username, dmPeerPublicKey);
      if (cipher) outgoingText = cipher;
    }

    sendMessage(outgoingText, ui.pendingAttachments, ui.replyingTo || undefined, currentChannelTtl > 0 ? { ttlSeconds: currentChannelTtl } : undefined);
    ui.setInputText('');
    clearDraft(activeDraftKey);
    ui.setPendingAttachments([]);
    ui.setReplyingTo(null);
    ui.setIsEmojiPickerOpen(false);
    if (activeChannel?.slowmodeSeconds && activeChannel.slowmodeSeconds > 0) ui.setSlowmodeRemaining(activeChannel.slowmodeSeconds);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) { mediaState.processFiles(e.target.files); e.target.value = ''; }
  };
  const removePendingAttachment = (id: string) => ui.setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  const formatFileSize = (bytes: number) =>
    bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const handleAuthorClick = (authorId: string, authorUsername: string, authorAvatar: string) => {
    const matched = onlineUsers.find((u) => u.id === authorId || u.username === authorUsername);
    onOpenProfile(matched || { id: authorId, username: authorUsername, avatar: authorAvatar, role: authorUsername === 'admin' ? 'admin' : 'user', status: 'online', isMuted: false, isDeafened: false, isSpeaking: false });
  };

  return (
    <main
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); ui.setIsDragging(true); }}
      onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); ui.setIsDragging(false); }}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); ui.setIsDragging(false); if (e.dataTransfer.files?.length) mediaState.processFiles(e.dataTransfer.files); }}
      className="relative flex-1 flex flex-col min-w-0 h-full overflow-hidden select-text bg-transparent"
    >
      {ui.isDragging && (
        <div className="absolute inset-0 z-40 bg-blue-600/30 backdrop-blur-md border-2 border-dashed border-blue-400 flex flex-col items-center justify-center gap-3 text-white pointer-events-none animate-fade-in">
          <div className="w-16 h-16 rounded-3xl bg-blue-500/40 flex items-center justify-center text-3xl shadow-xl">📂</div>
          <p className="text-lg font-bold">Dosyaları buraya bırakın</p>
          <p className="text-xs text-white/70">Resimler, ekran görüntüleri ve belgeler (Maks 5MB)</p>
        </div>
      )}

      <ChatChannelHeader
        language={language}
        activeServer={activeServer}
        activeChannel={activeChannel}
        currentUser={currentUser}
        currentServerHost={currentServerHost}
        isDM={isDM}
        isGroupDM={isGroupDM}
        isDirectSpace={isDirectSpace}
        dmPartner={dmPartner}
        activeGroupDm={activeGroupDm}
        connectedVoiceChannelId={connectedVoiceChannelId}
        friends={friends}
        onlineUsers={onlineUsers}
        directCall={directCall}
        notificationPrefs={notificationPrefs}
        messages={messages}
        decryptedDmMap={mediaState.decryptedDmMap}
        bookmarkedMessages={bookmarkedMessages}
        groupE2eeReadyEpochs={groupE2eeReadyEpochs}
        canBulkDelete={canBulkDelete}
        bulkSelectMode={ui.bulkSelectMode}
        showMembers={showMembers}
        isChannelsCollapsed={isChannelsCollapsed}
        isAddGroupMemberOpen={ui.isAddGroupMemberOpen}
        newGroupMemberName={ui.newGroupMemberName}
        isNotifMenuOpen={ui.isNotifMenuOpen}
        isToolsMenuOpen={ui.isToolsMenuOpen}
        isSummarizing={ui.isSummarizing}
        searchQuery={ui.searchQuery}
        showSmartFilters={ui.showSmartFilters}
        isZenMode={isZenMode}
        onToggleZenMode={onToggleZenMode}
        onOpenMobileNav={onOpenMobileNav}
        onToggleChannelsCollapsed={onToggleChannelsCollapsed}
        onOpenProfile={onOpenProfile}
        onToggleAddGroupMember={() => { ui.setIsAddGroupMemberOpen((v) => !v); ui.setIsNotifMenuOpen(false); ui.setIsToolsMenuOpen(false); ui.setOpenActionMsgId(null); }}
        onChangeNewGroupMemberName={ui.setNewGroupMemberName}
        onAddGroupDmMember={addGroupDmMember}
        onCloseAddGroupMember={() => ui.setIsAddGroupMemberOpen(false)}
        onEnableOrRotateGroupE2ee={enableOrRotateGroupE2ee}
        onRequestGroupE2eeKeys={requestGroupE2eeKeys}
        onLeaveVoiceChannel={leaveVoiceChannel}
        onJoinGroupDmVoice={joinGroupDmVoice}
        onLeaveGroupDm={leaveGroupDm}
        onStartDirectCall={startDirectCall}
        onEndDirectCall={endDirectCall}
        onToggleNotifMenu={() => { ui.setIsNotifMenuOpen((v) => !v); ui.setIsToolsMenuOpen(false); ui.setOpenActionMsgId(null); ui.setIsAddGroupMemberOpen(false); }}
        onCloseNotifMenu={() => ui.setIsNotifMenuOpen(false)}
        onSetTargetNotificationPref={setTargetNotificationPref}
        onSetIsSummarizing={ui.setIsSummarizing}
        onOpenSummaryModal={ui.setSummaryModal}
        onOpenPinModal={() => ui.setIsPinModalOpen(true)}
        onOpenGlobalInbox={() => ui.setIsGlobalInboxOpen(true)}
        onOpenSearchModal={() => ui.setIsSearchModalOpen(true)}
        onToggleBulkSelect={() => { ui.setBulkSelectMode((prev) => !prev); ui.setSelectedBulkIds(new Set()); }}
        onToggleMembers={onToggleMembers}
        onToggleToolsMenu={() => { ui.setIsToolsMenuOpen((v) => !v); ui.setIsNotifMenuOpen(false); ui.setOpenActionMsgId(null); ui.setIsAddGroupMemberOpen(false); }}
        onCloseToolsMenu={() => ui.setIsToolsMenuOpen(false)}
        onOpenMediaModal={() => ui.setIsMediaModalOpen(true)}
        onOpenBookmarksModal={() => ui.setIsBookmarksModalOpen(true)}
        onOpenCollabPad={() => ui.setIsCollabPadOpen(true)}
        onOpenChatMiniGames={() => ui.setIsChatMiniGamesOpen(true)}
        onOpenLeaderboard={() => ui.setIsLeaderboardOpen(true)}
        onOpenEventsModal={() => ui.setIsEventsModalOpen(true)}
        onExportTranscript={exportCurrentTranscript}
        onChangeSearchQuery={ui.setSearchQuery}
        onShowSmartFilters={() => ui.setShowSmartFilters(true)}
        onToggleSmartFilters={() => ui.setShowSmartFilters((v) => !v)}
      />

      {(ui.showSmartFilters || ui.searchQuery.trim().length > 0) && (
        <SmartSearchFilterBar searchQuery={ui.searchQuery} onChangeQuery={ui.setSearchQuery} matchCount={filteredMessages.length} onCloseFilters={() => ui.setShowSmartFilters(false)} />
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="relative flex-1 min-w-0 flex flex-col overflow-hidden">
          <Suspense fallback={null}>
            <DirectCallStageBanner
              isDM={isDM}
              dmPartner={dmPartner}
              directCall={directCall}
              currentUser={currentUser}
              userVolumes={userVolumes}
              directCallQuality={directCallQuality}
              isCallStageCollapsed={ui.isCallStageCollapsed}
              setIsCallStageCollapsed={ui.setIsCallStageCollapsed}
              isSpeaking={isSpeaking}
              isMuted={isMuted}
              isDeafened={isDeafened}
              isDirectCameraOn={isDirectCameraOn}
              localDirectCameraStream={localDirectCameraStream}
              partnerDirectCameraOn={partnerDirectCameraOn}
              dmPartnerCameraStream={dmPartnerCameraStream ?? null}
              partnerDirectScreenSharing={partnerDirectScreenSharing}
              dmCallPartnerStream={dmCallPartnerStream ?? null}
              isDirectScreenSharing={isDirectScreenSharing}
              remoteAssist={remoteAssist}
              lastClipboardNotice={lastClipboardNotice}
              dmConsentPerms={ui.dmConsentPerms}
              setDmConsentPerms={ui.setDmConsentPerms}
              showDmShareOptions={ui.showDmShareOptions}
              setShowDmShareOptions={ui.setShowDmShareOptions}
              dmShareOptions={ui.dmShareOptions}
              setDmShareOptions={ui.setDmShareOptions}
              isDMRemoteAssistOpen={ui.isDMRemoteAssistOpen}
              setIsDMRemoteAssistOpen={ui.setIsDMRemoteAssistOpen}
              localCamVideoRef={ui.localCamVideoRef}
              partnerCamVideoRef={ui.partnerCamVideoRef}
              dmScreenVideoRef={ui.dmScreenVideoRef}
              setUserVolume={setUserVolume}
              endDirectCall={endDirectCall}
              acceptDirectCall={acceptDirectCall}
              declineDirectCall={declineDirectCall}
              toggleMute={toggleMute}
              toggleDeafen={toggleDeafen}
              toggleDirectCamera={toggleDirectCamera}
              startDirectScreenShare={startDirectScreenShare}
              stopDirectScreenShare={stopDirectScreenShare}
              respondRemoteAssist={respondRemoteAssist}
              updateRemoteAssistPermissions={updateRemoteAssistPermissions}
              pauseRemoteAssist={pauseRemoteAssist}
              stopRemoteAssist={stopRemoteAssist}
              requestAndroidPip={requestAndroidPip}
            />
          </Suspense>

          <ChatTofuAndNoticeBanners
            isDM={isDM}
            dmPartner={dmPartner}
            dmPeerPublicKey={dmPeerPublicKey}
            dmKeyChanged={dmPeerKeyTrust.status === 'changed'}
            onOpenSafetyModal={() => ui.setIsSafetyModalOpen(true)}
            onBumpTofuAck={() => ui.setTofuAckTick((v) => v + 1)}
            onStartEditNotice={(noticeTxt, topicTxt) => { ui.setNoticeEditText(noticeTxt); ui.setTopicEditText(topicTxt); ui.setIsEditingNotice(true); }}
          />

          {!isDirectSpace && activeChannel.type === 'wiki' ? (
            <Suspense fallback={<div className="flex-1 flex items-center justify-center text-white/40 text-xs">Wiki yükleniyor...</div>}>
              <WikiChannelView server={activeServer} channel={activeChannel} />
            </Suspense>
          ) : !isDirectSpace && activeChannel.type === 'kanban' ? (
            <Suspense fallback={<div className="flex-1 flex items-center justify-center text-white/40 text-xs">Görev Panosu yükleniyor...</div>}>
              <KanbanChannelView server={activeServer} channel={activeChannel} />
            </Suspense>
          ) : !isDirectSpace && activeChannel.type === 'forum' ? (
            <Suspense fallback={<div className="flex-1 flex items-center justify-center text-white/40 text-xs">Forum yükleniyor...</div>}>
              <ForumChannelView channel={activeChannel} messages={filteredMessages} onOpenThread={(msgId) => ui.setActiveThreadMsgId(msgId)} onAuthorClick={handleAuthorClick} />
            </Suspense>
          ) : (
            <>
              <StickyDatePill scrollContainerRef={vScroll.scrollContainerRef} refreshKey={`${activeChannel?.id || ''}-${filteredMessages.length}`} />
              <div
                ref={vScroll.scrollContainerRef}
                onScroll={vScroll.handleMessagesScroll}
                className={`relative z-0 flex-1 overflow-y-auto px-4 sm:px-6 py-5 chat-msg-list ${messageDensity === 'compact' ? 'space-y-1.5' : 'space-y-3.5'}`}
              >
                <ChatWelcomeAndPagination
                  isDM={isDM}
                  isGroupDM={isGroupDM}
                  isDirectSpace={isDirectSpace}
                  dmPartner={dmPartner}
                  activeGroupDm={activeGroupDm}
                  isAnnouncementReadOnly={isAnnouncementReadOnly}
                  filteredCount={filteredMessages.length}
                  visibleMsgCount={vScroll.visibleMsgCount}
                  searchQuery={ui.searchQuery}
                  composerRef={ui.composerRef}
                  onOpenPollModal={() => ui.setIsPollModalOpen(true)}
                  onShowMoreLocal={() => vScroll.setVisibleMsgCount((prev) => prev + 50)}
                />

                {(() => {
                  const displayedMessages = filteredMessages.slice(-vScroll.visibleMsgCount);
                  const useClassicLayout = chatLayout === 'classic' || (chatLayout === 'auto' && !isDM);
                  const isCompact = messageDensity === 'compact';
                  const defaultRowHeight = useClassicLayout ? (isCompact ? 54 : 68) : isCompact ? 64 : 78;
                  const itemHeights = displayedMessages.map((m) => vScroll.measuredHeightsRef.current.get(m.id) ?? defaultRowHeight);
                  const vWin = computeVariableVirtualWindow({
                    itemHeights,
                    scrollTop: vScroll.scrollMetrics.top,
                    viewportHeight: vScroll.scrollMetrics.height,
                    overscan: 12,
                  });
                  const slicedMessages = vWin.virtualized ? displayedMessages.slice(vWin.startIndex, vWin.endIndex) : displayedMessages;
                  const nowMs = Date.now();
                  return (
                    <>
                      {vWin.paddingTop > 0 && <div style={{ height: vWin.paddingTop }} aria-hidden="true" />}
                      {slicedMessages.map((msg, sliceIdx) => {
                        const index = vWin.startIndex + sliceIdx;
                        return (
                          <ChatMessageItem
                            key={msg.id}
                            msg={msg}
                            prevMsg={displayedMessages[index - 1]}
                            index={index}
                            displayedCount={displayedMessages.length}
                            initialUnreadDividerCount={ui.initialUnreadDividerCount}
                            nowMs={nowMs}
                            isDM={isDM}
                            isGroupDM={isGroupDM}
                            isDirectSpace={isDirectSpace}
                            dmPartner={dmPartner}
                            activeGroupDm={activeGroupDm}
                            dmPeerPublicKey={dmPeerPublicKey}
                            lastMyMessageId={lastMyMessageId}
                            useClassicLayout={useClassicLayout}
                            isCompact={isCompact}
                            quickReactions={ui.quickReactions}
                            decryptedDmMap={mediaState.decryptedDmMap}
                            translationsByMsgId={mediaState.translationsByMsgId}
                            setTranslationsByMsgId={mediaState.setTranslationsByMsgId}
                            translateTargetLang={mediaState.translateTargetLang}
                            setTranslateTargetLang={mediaState.setTranslateTargetLang}
                            openActionMsgId={ui.openActionMsgId}
                            setOpenActionMsgId={ui.setOpenActionMsgId}
                            isMobileViewport={ui.isMobileViewport}
                            copiedMsgId={ui.copiedMsgId}
                            editingMsgId={ui.editingMsgId}
                            setEditingMsgId={ui.setEditingMsgId}
                            editingText={ui.editingText}
                            setEditingText={ui.setEditingText}
                            highlightedMessageId={vScroll.highlightedMessageId}
                            bulkSelectMode={ui.bulkSelectMode}
                            selectedBulkIds={ui.selectedBulkIds}
                            setSelectedBulkIds={ui.setSelectedBulkIds}
                            swipeDragState={vScroll.swipeDragState}
                            bindMeasuredRow={vScroll.bindMeasuredRow}
                            onMsgTouchStart={vScroll.handleMsgTouchStart}
                            onMsgTouchMove={vScroll.handleMsgTouchMove}
                            onMsgTouchEnd={vScroll.handleMsgTouchEnd}
                            onReactWithLru={ui.handleReactWithLru}
                            onSetReplyingTo={ui.setReplyingTo}
                            onSetActiveThreadMsgId={ui.setActiveThreadMsgId}
                            onSetForwardingMessage={ui.setForwardingMessage}
                            onCopyMessage={handleCopyMessage}
                            onTranslateMessage={mediaState.handleTranslateMessage}
                            onJumpToMessage={vScroll.handleJumpToMessage}
                            onSetLightboxImage={ui.setLightboxImage}
                            onSetReportTarget={ui.setReportTarget}
                            onAuthorClick={handleAuthorClick}
                            getAuthorRoleAndNick={getAuthorRoleAndNick}
                            formatFileSize={formatFileSize}
                          />
                        );
                      })}
                      {vWin.paddingBottom > 0 && <div style={{ height: vWin.paddingBottom }} aria-hidden="true" />}
                    </>
                  );
                })()}
                <div ref={vScroll.messagesEndRef} />
              </div>

              <ChatComposerBar
                activeGroupDm={activeGroupDm}
                dmPartner={dmPartner}
                dmPeerPublicKey={dmPeerPublicKey}
                isDM={isDM}
                isGroupDM={isGroupDM}
                isDirectSpace={isDirectSpace}
                canManageChannels={canManageChannels}
                isAnnouncementReadOnly={isAnnouncementReadOnly}
                isMobileViewport={ui.isMobileViewport}
                activeDraftKey={activeDraftKey}
                lastMyMessageId={lastMyMessageId}
                bulkSelectMode={ui.bulkSelectMode}
                setBulkSelectMode={ui.setBulkSelectMode}
                selectedBulkIds={ui.selectedBulkIds}
                setSelectedBulkIds={ui.setSelectedBulkIds}
                activeUploads={mediaState.activeUploads}
                pendingAttachments={ui.pendingAttachments}
                setPendingAttachments={ui.setPendingAttachments}
                draggingPendingIdx={ui.draggingPendingIdx}
                setDraggingPendingIdx={ui.setDraggingPendingIdx}
                removePendingAttachment={removePendingAttachment}
                formatFileSize={formatFileSize}
                fileInputRef={ui.fileInputRef}
                handleFileInputChange={handleFileInputChange}
                isVoiceRecording={mediaState.isVoiceRecording}
                voiceRecordSeconds={mediaState.voiceRecordSeconds}
                startVoiceRecording={mediaState.startVoiceRecording}
                cancelVoiceRecording={mediaState.cancelVoiceRecording}
                finishVoiceRecording={mediaState.finishVoiceRecording}
                showScrollBottom={vScroll.showScrollBottom}
                pendingNewBelow={vScroll.pendingNewBelow}
                setPendingNewBelow={vScroll.setPendingNewBelow}
                messagesEndRef={vScroll.messagesEndRef}
                replyingTo={ui.replyingTo}
                setReplyingTo={ui.setReplyingTo}
                isEmojiPickerOpen={ui.isEmojiPickerOpen}
                setIsEmojiPickerOpen={ui.setIsEmojiPickerOpen}
                emojiGroups={EMOJI_GROUPS}
                mentionCandidates={mentionCandidates}
                mentionIndex={ui.mentionIndex}
                setMentionIndex={ui.setMentionIndex}
                applyMention={applyMention}
                inputText={ui.inputText}
                setInputText={ui.setInputText}
                composerSelection={ui.composerSelection}
                setComposerSelection={ui.setComposerSelection}
                syncComposerSelection={ui.syncComposerSelection}
                handleApplyMarkdownFormat={ui.handleApplyMarkdownFormat}
                pastedCodeSuggestion={ui.pastedCodeSuggestion}
                setPastedCodeSuggestion={ui.setPastedCodeSuggestion}
                showMarkdownPreview={ui.showMarkdownPreview}
                setShowMarkdownPreview={ui.setShowMarkdownPreview}
                composerRef={ui.composerRef}
                composerPlusRef={ui.composerPlusRef}
                isComposerPlusOpen={ui.isComposerPlusOpen}
                setIsComposerPlusOpen={ui.setIsComposerPlusOpen}
                isCapturingScreenshot={mediaState.isCapturingScreenshot}
                handleQuickScreenshot={mediaState.handleQuickScreenshot}
                onOpenGifModal={() => ui.setIsGifModalOpen(true)}
                onOpenVideoNoteModal={() => ui.setIsVideoNoteModalOpen(true)}
                onOpenPollModal={() => ui.setIsPollModalOpen(true)}
                onOpenLfgModal={() => ui.setIsLfgModalOpen(true)}
                dmE2eeEnabled={ui.dmE2eeEnabled}
                setDmE2eeEnabled={ui.setDmE2eeEnabled}
                onOpenSafetyModal={() => ui.setIsSafetyModalOpen(true)}
                slowmodeRemaining={ui.slowmodeRemaining}
                submitCurrentMessage={submitCurrentMessage}
                setEditingMsgId={ui.setEditingMsgId}
                setEditingText={ui.setEditingText}
                isTypingRef={ui.isTypingRef}
                typingTimeoutRef={ui.typingTimeoutRef}
                currentChannelTtl={currentChannelTtl}
                setChannelTtlMap={ui.setChannelTtlMap}
              />
            </>
          )}
        </div>
        {activeThreadMessage && (
          <Suspense fallback={null}>
            <ThreadPanel message={activeThreadMessage} onClose={() => ui.setActiveThreadMsgId(null)} />
          </Suspense>
        )}
      </div>

      <Suspense fallback={null}>
        <ChatModalsHost
          language={language}
          socket={socket}
          currentUser={currentUser}
          currentServerHost={currentServerHost}
          activeServer={activeServer}
          activeChannel={activeChannel}
          messages={messages}
          filteredMessages={filteredMessages}
          bookmarkedMessages={bookmarkedMessages}
          isDM={isDM}
          isDirectSpace={isDirectSpace}
          dmPartner={dmPartner}
          dmPeerPublicKey={dmPeerPublicKey ?? null}
          detectedGame={detectedGame}
          isMobileViewport={ui.isMobileViewport}
          isGifModalOpen={ui.isGifModalOpen}
          setIsGifModalOpen={ui.setIsGifModalOpen}
          handleSelectGif={handleSelectGif}
          isPollModalOpen={ui.isPollModalOpen}
          setIsPollModalOpen={ui.setIsPollModalOpen}
          createPoll={createPoll}
          isLfgModalOpen={ui.isLfgModalOpen}
          setIsLfgModalOpen={ui.setIsLfgModalOpen}
          createLfgPost={createLfgPost}
          isPinModalOpen={ui.isPinModalOpen}
          setIsPinModalOpen={ui.setIsPinModalOpen}
          togglePinMessage={togglePinMessage}
          isCollabPadOpen={ui.isCollabPadOpen}
          setIsCollabPadOpen={ui.setIsCollabPadOpen}
          sendMessage={sendMessage}
          summaryModal={ui.summaryModal}
          setSummaryModal={ui.setSummaryModal}
          isBookmarksModalOpen={ui.isBookmarksModalOpen}
          setIsBookmarksModalOpen={ui.setIsBookmarksModalOpen}
          toggleBookmarkMessage={toggleBookmarkMessage}
          lightboxImage={ui.lightboxImage}
          setLightboxImage={ui.setLightboxImage}
          isMediaModalOpen={ui.isMediaModalOpen}
          setIsMediaModalOpen={ui.setIsMediaModalOpen}
          isLeaderboardOpen={ui.isLeaderboardOpen}
          setIsLeaderboardOpen={ui.setIsLeaderboardOpen}
          isChatMiniGamesOpen={ui.isChatMiniGamesOpen}
          setIsChatMiniGamesOpen={ui.setIsChatMiniGamesOpen}
          isSearchModalOpen={ui.isSearchModalOpen}
          setIsSearchModalOpen={ui.setIsSearchModalOpen}
          handleJumpToMessage={vScroll.handleJumpToMessage}
          isSafetyModalOpen={ui.isSafetyModalOpen}
          setIsSafetyModalOpen={ui.setIsSafetyModalOpen}
          isEditingNotice={ui.isEditingNotice}
          setIsEditingNotice={ui.setIsEditingNotice}
          topicEditText={ui.topicEditText}
          setTopicEditText={ui.setTopicEditText}
          noticeEditText={ui.noticeEditText}
          setNoticeEditText={ui.setNoticeEditText}
          updateChannelNotice={updateChannelNotice}
          isGlobalInboxOpen={ui.isGlobalInboxOpen}
          setIsGlobalInboxOpen={ui.setIsGlobalInboxOpen}
          isEventsModalOpen={ui.isEventsModalOpen}
          setIsEventsModalOpen={ui.setIsEventsModalOpen}
          forwardingMessage={ui.forwardingMessage}
          setForwardingMessage={ui.setForwardingMessage}
          isVideoNoteModalOpen={ui.isVideoNoteModalOpen}
          setIsVideoNoteModalOpen={ui.setIsVideoNoteModalOpen}
          pendingCropFile={ui.pendingCropFile}
          setPendingCropFile={ui.setPendingCropFile}
          inputText={ui.inputText}
          setInputText={ui.setInputText}
          uploadSingleFile={mediaState.uploadSingleFile}
          reportTarget={ui.reportTarget}
          setReportTarget={ui.setReportTarget}
          openActionMsgId={ui.openActionMsgId}
          setOpenActionMsgId={ui.setOpenActionMsgId}
          handleReactWithLru={ui.handleReactWithLru}
          setReplyingTo={ui.setReplyingTo}
          setActiveThreadMsgId={ui.setActiveThreadMsgId}
          handleCopyMessage={handleCopyMessage}
          setEditingMsgId={ui.setEditingMsgId}
          setEditingText={ui.setEditingText}
          deleteMessage={deleteMessage}
        />
      </Suspense>
    </main>
  );
};
