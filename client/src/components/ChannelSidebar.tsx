import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { isUserServerOwner } from '../utils/serverIdentity';
import { User, Channel } from '../types';
import { loadFavoriteChannels, toggleFavoriteChannel } from '../utils/uiLayoutPrefs';
import { useChannelDrafts } from '../utils/channelDrafts';
import { ChannelSidebarDirectList } from './sidebar/ChannelSidebarDirectList';
import { ChannelSidebarMobileProfileBar } from './sidebar/ChannelSidebarMobileProfileBar';
import { ChannelSidebarModalsAndMenus } from './sidebar/ChannelSidebarModalsAndMenus';
import { ChannelSidebarServerHeader } from './sidebar/ChannelSidebarServerHeader';
import { ChannelSidebarCategoryTree } from './sidebar/ChannelSidebarCategoryTree';
import {
  NonVoiceChannelRow,
  VoiceChannelRow,
  renderChannelTypeIcon,
} from './sidebar/ChannelSidebarRows';

interface ChannelSidebarProps {
  onOpenCreateChannel: (type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban', categoryId?: string | null) => void;
  onOpenSettings: () => void;
  onOpenServerSettings: () => void;
  onOpenAuth: () => void;
  onOpenAdminDashboard: () => void;
  onOpenStore: () => void;
  onOpenProfile: (user: User) => void;
  widthPx?: number;
}

export const ChannelSidebar: React.FC<ChannelSidebarProps> = ({
  onOpenCreateChannel,
  onOpenSettings,
  onOpenServerSettings,
  onOpenAuth,
  onOpenAdminDashboard,
  onOpenStore,
  onOpenProfile,
  widthPx,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [confirmLeaveServer, setConfirmLeaveServer] = useState(false);
  const [voiceUserMenu, setVoiceUserMenu] = useState<{ user: User; x: number; y: number } | null>(null);
  const [draggingUserId, setDraggingUserId] = useState<string | null>(null);
  const [dragOverChannelId, setDragOverChannelId] = useState<string | null>(null);
  const [channelMenu, setChannelMenu] = useState<{ channel: Channel; x: number; y: number } | null>(null);
  const [editingChannel, setEditingChannel] = useState<{ channel: Channel; bitrateKbps: number; userLimit: number } | null>(null);
  const [hoveredStreamPreview, setHoveredStreamPreview] = useState<{
    channelId: string;
    channelName: string;
    top: number;
    left: number;
    items: Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }>;
    loading: boolean;
  } | null>(null);
  const [isCreateGroupDmOpen, setIsCreateGroupDmOpen] = useState(false);
  const [draggingChannelId, setDraggingChannelId] = useState<string | null>(null);
  const [dragOverChannelTargetId, setDragOverChannelTargetId] = useState<string | null>(null);
  const [dragOverCategoryId, setDragOverCategoryId] = useState<string | null | undefined>(undefined);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('dc_collapsed_categories');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (!channelMenu) return;
    const handleClose = () => setChannelMenu(null);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChannelMenu(null);
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [channelMenu]);
  const { currentUser, language, currentServerHost } = useAuth();
  const { activeServer, activeChannel, selectChannel, onlineUsers, unreadCounts, mentionCounts, messagesMap, jumpToMessage } = useChat();
  const { connectedVoiceChannelId, joinVoiceChannel, leaveVoiceChannel, isSpeaking, isScreenSharing } = useVoice();
  const { moveVoiceUser, updateUserActivity, fetchChannelStreamThumbnails, unlockedChannelIds, unlockChannel, voicePasswordError, clearVoicePasswordError, createServerInvite, reorderChannel, reorderChannelsBatch, createCategory, renameCategory, deleteCategory, adminDeleteChannel, updateChannelSettings, notificationPrefs, setTargetNotificationPref, leaveServer, updateServerNickname } = useWorkspace();
  const drafts = useChannelDrafts();
  const [channelFilter, setChannelFilter] = useState('');
  const [favoriteChannelIds, setFavoriteChannelIds] = useState<string[]>(() =>
    loadFavoriteChannels(activeServer?.id || '')
  );
  const channelScrollRef = useRef<HTMLDivElement | null>(null);
  const [offscreenUnread, setOffscreenUnread] = useState<{ topId: string | null; bottomId: string | null }>({
    topId: null,
    bottomId: null,
  });

  useEffect(() => {
    setChannelFilter('');
    setFavoriteChannelIds(loadFavoriteChannels(activeServer?.id || ''));
  }, [activeServer?.id]);

  const recomputeOffscreenUnreads = useCallback(() => {
    const container = channelScrollRef.current;
    if (!container) {
      setOffscreenUnread({ topId: null, bottomId: null });
      return;
    }
    const scrollTop = container.scrollTop;
    const viewBottom = scrollTop + container.clientHeight;
    let topId: string | null = null;
    let bottomId: string | null = null;
    const els = container.querySelectorAll<HTMLElement>('[data-unread-channel]');
    els.forEach((el) => {
      const chId = el.getAttribute('data-unread-channel');
      if (!chId) return;
      const top = el.offsetTop;
      const bottom = top + el.offsetHeight;
      if (bottom < scrollTop + 6 && !topId) {
        topId = chId;
      } else if (top > viewBottom - 6 && !bottomId) {
        bottomId = chId;
      }
    });
    setOffscreenUnread((prev) =>
      prev.topId === topId && prev.bottomId === bottomId ? prev : { topId, bottomId }
    );
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(recomputeOffscreenUnreads, 60);
    return () => window.clearTimeout(timer);
  }, [recomputeOffscreenUnreads, activeServer?.id, unreadCounts, channelFilter, favoriteChannelIds]);

  useEffect(() => {
    const chId = hoveredStreamPreview?.channelId;
    if (!chId) return;
    let cancelled = false;
    const refresh = () => {
      void fetchChannelStreamThumbnails(chId).then((items) => {
        if (cancelled) return;
        setHoveredStreamPreview((prev) =>
          prev && prev.channelId === chId ? { ...prev, items, loading: false } : prev
        );
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hoveredStreamPreview?.channelId, fetchChannelStreamThumbnails]);

  const canManageChannels = Boolean(
    activeServer &&
    currentUser &&
    (
      isUserServerOwner(currentUser, activeServer) ||
      currentUser.role === 'admin' ||
      activeServer.members?.some((m) => {
        if (m.username.toLowerCase() !== currentUser.username.toLowerCase()) return false;
        return m.roleIds.some((rid) => {
          const role = activeServer.roles?.find((r) => r.id === rid);
          return role?.permissions.includes('manage_server') || role?.permissions.includes('manage_channels');
        });
      })
    )
  );

  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [isEventsOpen, setIsEventsOpen] = useState(false);
  const [isTicketsOpen, setIsTicketsOpen] = useState(false);
  const [permChannel, setPermChannel] = useState<Channel | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);

  useEffect(() => {
    const handler = () => setIsOnboardingOpen(true);
    window.addEventListener('cakma-open-onboarding', handler);
    return () => window.removeEventListener('cakma-open-onboarding', handler);
  }, []);

  const [isTextCollapsed, setIsTextCollapsed] = useState(false);
  const [isVoiceCollapsed, setIsVoiceCollapsed] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [generatedInviteCode, setGeneratedInviteCode] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [isCreatingInvite, setIsCreatingInvite] = useState(false);
  const [passwordModalChannel, setPasswordModalChannel] = useState<{ id: string; name: string } | null>(null);
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);

  const handleVoiceChannelClick = (channel: Channel) => {
    selectChannel(channel.id);
    const requiresPassword = Boolean(channel.password || channel.isLocked);
    const isOwner = isUserServerOwner(currentUser, activeServer);
    const isAdmin = currentUser?.role === 'admin';
    const isAlreadyUnlocked = unlockedChannelIds.includes(channel.id);

    if (requiresPassword && !isAdmin && !isOwner && !isAlreadyUnlocked) {
      setPasswordModalChannel({ id: channel.id, name: channel.name });
    } else {
      joinVoiceChannel(channel.id);
    }
  };

  const handlePasswordSubmit = (password: string) => {
    if (!passwordModalChannel) return;
    joinVoiceChannel(passwordModalChannel.id, password);
    unlockChannel(passwordModalChannel.id);
    setPasswordModalChannel(null);
  };

  const toggleCategoryCollapsed = (categoryId: string) => {
    setCollapsedCategories((prev) => {
      const next = { ...prev, [categoryId]: !prev[categoryId] };
      try {
        localStorage.setItem('dc_collapsed_categories', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleChannelReorderDrop = (
    targetChannelId: string | null,
    targetCategoryId: string | null
  ) => {
    const draggedId = draggingChannelId;
    setDraggingChannelId(null);
    setDragOverChannelTargetId(null);
    setDragOverCategoryId(undefined);
    if (!draggedId || !activeServer || draggedId === targetChannelId) return;

    const sorted = [...activeServer.channels].sort(
      (a, b) => (a.position ?? 0) - (b.position ?? 0)
    );
    const dragged = sorted.find((c) => c.id === draggedId);
    if (!dragged) return;

    const remaining = sorted.filter((c) => c.id !== draggedId);
    const updatedDragged: Channel = { ...dragged, categoryId: targetCategoryId };

    let insertAt = remaining.length;
    if (targetChannelId) {
      const targetIdx = remaining.findIndex((c) => c.id === targetChannelId);
      if (targetIdx !== -1) {
        insertAt = targetIdx;
        updatedDragged.categoryId = remaining[targetIdx].categoryId ?? null;
      }
    } else if (targetCategoryId) {
      let lastInCat = -1;
      remaining.forEach((c, idx) => {
        if ((c.categoryId ?? null) === targetCategoryId) lastInCat = idx;
      });
      if (lastInCat !== -1) {
        insertAt = lastInCat + 1;
      }
    }

    const reordered = [
      ...remaining.slice(0, insertAt),
      updatedDragged,
      ...remaining.slice(insertAt),
    ];

    const updates = reordered.map((ch, idx) => ({
      channelId: ch.id,
      categoryId: ch.categoryId ?? null,
      position: idx,
    }));
    reorderChannelsBatch(activeServer.id, updates);
  };

  if (!activeServer) {
    return (
      <div className="w-72 ios-glass-sidebar flex flex-col items-center justify-center p-4 text-white/40 text-xs">
        Bir sunucu seçin
      </div>
    );
  }

  const normalizedFilter = channelFilter.trim().toLowerCase();
  const filterChannelMatch = (ch: Channel) =>
    !normalizedFilter || ch.name.toLowerCase().includes(normalizedFilter);

  const sortedCategories = [...(activeServer.categories || [])].sort(
    (a, b) => a.position - b.position
  );
  const categoryIdSet = new Set(sortedCategories.map((c) => c.id));
  const sortedChannels = [...activeServer.channels].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0)
  );
  const visibleChannels = sortedChannels.filter(filterChannelMatch);
  const textChannels = visibleChannels.filter((c) => c.type !== 'voice' && c.type !== 'stage');
  const voiceChannels = visibleChannels.filter((c) => c.type === 'voice' || c.type === 'stage');
  const favoriteChannels = visibleChannels.filter((c) => favoriteChannelIds.includes(c.id));

  const handleToggleFavorite = (chId: string) => {
    if (!activeServer) return;
    setFavoriteChannelIds(toggleFavoriteChannel(activeServer.id, chId));
  };

  const scrollToUnreadChannel = (channelId: string | null) => {
    if (!channelId || !channelScrollRef.current) return;
    const el = channelScrollRef.current.querySelector<HTMLElement>(`[data-unread-channel="${channelId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const renderNonVoiceRow = (channel: Channel, siblings: Channel[], idx: number) => (
    <NonVoiceChannelRow
      key={channel.id}
      channel={channel}
      siblings={siblings}
      idx={idx}
      activeServer={activeServer}
      activeChannel={activeChannel}
      language={language}
      canManageChannels={canManageChannels}
      unreadCounts={unreadCounts}
      mentionCounts={mentionCounts}
      notificationPrefs={notificationPrefs}
      drafts={drafts}
      messagesMap={messagesMap}
      draggingChannelId={draggingChannelId}
      dragOverChannelTargetId={dragOverChannelTargetId}
      favoriteChannelIds={favoriteChannelIds}
      setDraggingChannelId={setDraggingChannelId}
      setDragOverChannelTargetId={setDragOverChannelTargetId}
      setDragOverCategoryId={setDragOverCategoryId}
      setChannelMenu={setChannelMenu}
      setPermChannel={setPermChannel}
      handleChannelReorderDrop={handleChannelReorderDrop}
      handleToggleFavorite={handleToggleFavorite}
      selectChannel={selectChannel}
      reorderChannel={reorderChannel}
      jumpToMessage={jumpToMessage}
    />
  );

  const renderVoiceRow = (channel: Channel, siblings: Channel[], idx: number) => (
    <VoiceChannelRow
      key={channel.id}
      channel={channel}
      siblings={siblings}
      idx={idx}
      activeServer={activeServer}
      activeChannel={activeChannel}
      currentUser={currentUser}
      onlineUsers={onlineUsers}
      connectedVoiceChannelId={connectedVoiceChannelId}
      isSpeaking={isSpeaking}
      isScreenSharing={isScreenSharing}
      language={language}
      canManageChannels={canManageChannels}
      draggingUserId={draggingUserId}
      dragOverChannelId={dragOverChannelId}
      draggingChannelId={draggingChannelId}
      dragOverChannelTargetId={dragOverChannelTargetId}
      favoriteChannelIds={favoriteChannelIds}
      setDraggingUserId={setDraggingUserId}
      setDragOverChannelId={setDragOverChannelId}
      setDraggingChannelId={setDraggingChannelId}
      setDragOverChannelTargetId={setDragOverChannelTargetId}
      setDragOverCategoryId={setDragOverCategoryId}
      setChannelMenu={setChannelMenu}
      setPermChannel={setPermChannel}
      setVoiceUserMenu={setVoiceUserMenu}
      setHoveredStreamPreview={setHoveredStreamPreview}
      handleChannelReorderDrop={handleChannelReorderDrop}
      handleVoiceChannelClick={handleVoiceChannelClick}
      handleToggleFavorite={handleToggleFavorite}
      moveVoiceUser={moveVoiceUser}
      reorderChannel={reorderChannel}
    />
  );

  return (
    <aside
      style={widthPx ? ({ '--channel-sidebar-w': `${widthPx}px` } as React.CSSProperties) : undefined}
      className={`w-72 md-resizable-channel-col ios-glass-sidebar md:spatial-island md:rounded-[26px] ${
        connectedVoiceChannelId ? 'md:pb-[124px]' : 'md:pb-[84px]'
      } flex flex-col shrink-0 select-none overflow-hidden`}
    >
      {/* iOS Server Header Card + Dropdown */}
      <ChannelSidebarServerHeader
        language={language}
        activeServer={activeServer}
        currentUser={currentUser}
        canManageChannels={canManageChannels}
        isDropdownOpen={isDropdownOpen}
        setIsDropdownOpen={setIsDropdownOpen}
        confirmLeaveServer={confirmLeaveServer}
        setConfirmLeaveServer={setConfirmLeaveServer}
        onOpenServerSettings={onOpenServerSettings}
        onOpenAnalytics={() => setIsAnalyticsOpen(true)}
        onOpenTickets={() => setIsTicketsOpen(true)}
        onOpenCreateChannel={(type, categoryId) => onOpenCreateChannel(type, categoryId)}
        createCategory={createCategory}
        onStartInviteModal={async () => {
          setIsInviteModalOpen(true);
          setGeneratedInviteCode(null);
          setInviteCopied(false);
          setIsCreatingInvite(true);
          const inv = await createServerInvite(activeServer.id);
          setIsCreatingInvite(false);
          if (inv) setGeneratedInviteCode(inv.code);
        }}
        updateServerNickname={updateServerNickname}
        leaveServer={leaveServer}
      />

      {/* Channels List or DMs List */}
      {activeServer.id === 'direct-messages' ? (
        <ChannelSidebarDirectList onOpenCreateGroupDm={() => setIsCreateGroupDmOpen(true)} />
      ) : (
        <ChannelSidebarCategoryTree
          language={language}
          activeServer={activeServer}
          canManageChannels={canManageChannels}
          channelScrollRef={channelScrollRef}
          offscreenUnread={offscreenUnread}
          scrollToUnreadChannel={scrollToUnreadChannel}
          recomputeOffscreenUnreads={recomputeOffscreenUnreads}
          channelFilter={channelFilter}
          setChannelFilter={setChannelFilter}
          normalizedFilter={normalizedFilter}
          visibleChannels={visibleChannels}
          favoriteChannels={favoriteChannels}
          sortedCategories={sortedCategories}
          categoryIdSet={categoryIdSet}
          textChannels={textChannels}
          voiceChannels={voiceChannels}
          collapsedCategories={collapsedCategories}
          toggleCategoryCollapsed={toggleCategoryCollapsed}
          isTextCollapsed={isTextCollapsed}
          setIsTextCollapsed={setIsTextCollapsed}
          isVoiceCollapsed={isVoiceCollapsed}
          setIsVoiceCollapsed={setIsVoiceCollapsed}
          draggingChannelId={draggingChannelId}
          dragOverCategoryId={dragOverCategoryId}
          setDragOverCategoryId={setDragOverCategoryId}
          handleChannelReorderDrop={handleChannelReorderDrop}
          renderNonVoiceRow={renderNonVoiceRow}
          renderVoiceRow={renderVoiceRow}
          onOpenEvents={() => setIsEventsOpen(true)}
          onOpenOnboarding={() => setIsOnboardingOpen(true)}
          onOpenCreateChannel={(type, categoryId) => onOpenCreateChannel(type, categoryId)}
          renameCategory={renameCategory}
          deleteCategory={deleteCategory}
        />
      )}

      <ChannelSidebarMobileProfileBar
        onOpenStore={onOpenStore}
        onOpenAdminDashboard={onOpenAdminDashboard}
        onOpenProfile={onOpenProfile}
        onOpenAuth={onOpenAuth}
        onOpenSettings={onOpenSettings}
        onOpenActivityModal={() => setIsActivityModalOpen(true)}
      />

      <ChannelSidebarModalsAndMenus
        language={language}
        currentUser={currentUser}
        currentServerHost={currentServerHost}
        activeServer={activeServer}
        connectedVoiceChannelId={connectedVoiceChannelId}
        canManageChannels={canManageChannels}
        notificationPrefs={notificationPrefs}
        voicePasswordError={voicePasswordError}
        isActivityModalOpen={isActivityModalOpen}
        setIsActivityModalOpen={setIsActivityModalOpen}
        passwordModalChannel={passwordModalChannel}
        setPasswordModalChannel={setPasswordModalChannel}
        clearVoicePasswordError={clearVoicePasswordError}
        handlePasswordSubmit={handlePasswordSubmit}
        isAnalyticsOpen={isAnalyticsOpen}
        setIsAnalyticsOpen={setIsAnalyticsOpen}
        isInviteModalOpen={isInviteModalOpen}
        setIsInviteModalOpen={setIsInviteModalOpen}
        isCreatingInvite={isCreatingInvite}
        generatedInviteCode={generatedInviteCode}
        inviteCopied={inviteCopied}
        setInviteCopied={setInviteCopied}
        isEventsOpen={isEventsOpen}
        setIsEventsOpen={setIsEventsOpen}
        isTicketsOpen={isTicketsOpen}
        setIsTicketsOpen={setIsTicketsOpen}
        isCreateGroupDmOpen={isCreateGroupDmOpen}
        setIsCreateGroupDmOpen={setIsCreateGroupDmOpen}
        permChannel={permChannel}
        setPermChannel={setPermChannel}
        isOnboardingOpen={isOnboardingOpen}
        setIsOnboardingOpen={setIsOnboardingOpen}
        voiceUserMenu={voiceUserMenu}
        setVoiceUserMenu={setVoiceUserMenu}
        channelMenu={channelMenu}
        setChannelMenu={setChannelMenu}
        editingChannel={editingChannel}
        setEditingChannel={setEditingChannel}
        hoveredStreamPreview={hoveredStreamPreview}
        renderChannelTypeIcon={renderChannelTypeIcon}
        handleVoiceChannelClick={handleVoiceChannelClick}
        leaveVoiceChannel={leaveVoiceChannel}
        selectChannel={selectChannel}
        setTargetNotificationPref={setTargetNotificationPref}
        reorderChannel={reorderChannel}
        adminDeleteChannel={adminDeleteChannel}
        updateChannelSettings={updateChannelSettings}
        updateUserActivity={updateUserActivity}
      />
    </aside>
  );
};
