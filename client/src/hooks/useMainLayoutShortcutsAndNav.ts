import { useEffect, useRef, useState } from 'react';
import type { Channel, Server, User } from '../types';
import type { ServerHubTabId } from '../components/ServerHubModal';
import { subscribeAndroidShareTarget, type AndroidSharedPayload } from '../utils/mobileVoiceBridge';
import { parseDeepLinkIntent, registerConditionalAndroidFcmToken } from '../utils/androidDeepLinks';
import { deriveServerAmbientRgb, shouldEnableSmartGpuSaver } from '../utils/spatialGlass';
import { loadAccessibilityPrefs, applyAccessibilityPrefs } from '../utils/accessibilityPrefs';
import { loadZenMode, saveZenMode } from '../utils/uiLayoutPrefs';
import {
  canGoBack,
  canGoForward,
  pushNavHistory,
  recordRecentChannel,
  type NavHistoryEntry,
  type NavHistoryState,
} from '../utils/proUxHelpers';

interface UseMainLayoutShortcutsParams {
  isAuthenticated: boolean;
  currentUser: User | null;
  activeServer: Server | null;
  activeChannel: Channel | null;
  selectServer: (serverId: string) => void;
  selectChannel: (channelId: string) => void;
  unreadCounts: Record<string, number>;
  toggleMute: () => void;
  toggleDeafen: () => void;
  shouldAutoOpenExplore: boolean;
  consumeAutoOpenExplore: () => void;
}

export function useMainLayoutShortcutsAndNav({
  isAuthenticated,
  currentUser,
  activeServer,
  activeChannel,
  selectServer,
  selectChannel,
  unreadCounts,
  toggleMute,
  toggleDeafen,
  shouldAutoOpenExplore,
  consumeAutoOpenExplore,
}: UseMainLayoutShortcutsParams) {
  const [isQuickSwitcherOpen, setIsQuickSwitcherOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [serverHubTab, setServerHubTab] = useState<ServerHubTabId | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(null);
  const [sharedPayload, setSharedPayload] = useState<AndroidSharedPayload | null>(null);
  const [isZenMode, setIsZenMode] = useState<boolean>(() => loadZenMode());
  const [navHistory, setNavHistory] = useState<NavHistoryState>({ entries: [], index: -1 });
  const pendingNavReplayRef = useRef<NavHistoryEntry | null>(null);

  const toggleZenMode = () => {
    setIsZenMode((prev) => {
      const next = !prev;
      saveZenMode(next);
      return next;
    });
  };

  useEffect(() => {
    const onToggleZen = () => toggleZenMode();
    const onOpenNotifications = () => setIsNotificationCenterOpen(true);
    const onOpenSettings = () => setIsSettingsOpen(true);
    window.addEventListener('cakma-toggle-zen-mode', onToggleZen);
    window.addEventListener('cakma-open-notifications', onOpenNotifications);
    window.addEventListener('cakma:open-settings', onOpenSettings);
    return () => {
      window.removeEventListener('cakma-toggle-zen-mode', onToggleZen);
      window.removeEventListener('cakma-open-notifications', onOpenNotifications);
      window.removeEventListener('cakma:open-settings', onOpenSettings);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !activeServer?.id || !activeChannel?.id) return;
    if (
      pendingNavReplayRef.current &&
      pendingNavReplayRef.current.serverId === activeServer.id &&
      pendingNavReplayRef.current.channelId === activeChannel.id
    ) {
      pendingNavReplayRef.current = null;
      return;
    }
    const entry: NavHistoryEntry = {
      serverId: activeServer.id,
      channelId: activeChannel.id,
      label: `#${activeChannel.name}`,
    };
    setNavHistory((prev) => pushNavHistory(prev, entry));
    recordRecentChannel(entry);
  }, [isAuthenticated, activeServer?.id, activeChannel?.id, activeChannel?.name]);

  const handleGoBack = () => {
    if (!canGoBack(navHistory)) return;
    const nextIdx = navHistory.index - 1;
    const target = navHistory.entries[nextIdx];
    if (!target) return;
    pendingNavReplayRef.current = target;
    setNavHistory((prev) => ({ ...prev, index: nextIdx }));
    if (activeServer?.id !== target.serverId) selectServer(target.serverId);
    selectChannel(target.channelId);
  };

  const handleGoForward = () => {
    if (!canGoForward(navHistory)) return;
    const nextIdx = navHistory.index + 1;
    const target = navHistory.entries[nextIdx];
    if (!target) return;
    pendingNavReplayRef.current = target;
    setNavHistory((prev) => ({ ...prev, index: nextIdx }));
    if (activeServer?.id !== target.serverId) selectServer(target.serverId);
    selectChannel(target.channelId);
  };

  useEffect(() => {
    applyAccessibilityPrefs(loadAccessibilityPrefs());
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const palette = deriveServerAmbientRgb(activeServer);
    if (palette) {
      root.style.setProperty('--spatial-ambient-1', palette.primaryRgb);
      root.style.setProperty('--spatial-ambient-2', palette.secondaryRgb);
    } else {
      root.style.removeProperty('--spatial-ambient-1');
      root.style.removeProperty('--spatial-ambient-2');
    }
  }, [activeServer?.id, activeServer?.name, activeServer?.bannerGradient]);

  useEffect(() => {
    const syncGpuSaver = () => {
      const hidden = typeof document !== 'undefined' ? document.hidden : false;
      const reduceMotion = document.documentElement.getAttribute('data-reduce-motion') === 'true';
      const active = shouldEnableSmartGpuSaver({
        documentHidden: hidden,
        hasActiveGame: Boolean(currentUser?.activity),
        reduceMotion,
      });
      document.documentElement.dataset.gpuSaver = active ? 'true' : 'false';
    };
    syncGpuSaver();
    document.addEventListener('visibilitychange', syncGpuSaver);
    return () => document.removeEventListener('visibilitychange', syncGpuSaver);
  }, [currentUser?.activity]);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const target = e.target as HTMLElement | null;
        const isTyping =
          target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
        if (!isTyping) {
          if (e.key === 'ArrowLeft' && canGoBack(navHistory)) {
            e.preventDefault();
            handleGoBack();
            return;
          }
          if (e.key === 'ArrowRight' && canGoForward(navHistory)) {
            e.preventDefault();
            handleGoForward();
            return;
          }
        }
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const textChs = (activeServer?.channels || []).filter((c) => c.type !== 'voice' && c.type !== 'stage');
        if (textChs.length > 0) {
          const candidates = e.shiftKey
            ? textChs.filter((c) => c.id === activeChannel?.id || (unreadCounts[c.id] || 0) > 0)
            : textChs;
          if (candidates.length > 0) {
            e.preventDefault();
            const curIdx = candidates.findIndex((c) => c.id === activeChannel?.id);
            const delta = e.key === 'ArrowDown' ? 1 : -1;
            const nextIdx =
              curIdx === -1
                ? 0
                : (curIdx + delta + candidates.length) % candidates.length;
            selectChannel(candidates[nextIdx].id);
            return;
          }
        }
      }

      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();

      if (e.key === '\\' || e.code === 'Backslash') {
        e.preventDefault();
        toggleZenMode();
        return;
      }

      if (key === 'k') {
        e.preventDefault();
        setIsQuickSwitcherOpen((prev) => !prev);
        return;
      }

      if (key === '/' || key === '?') {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isTyping) return;

      if (key === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (key === 'd') {
        e.preventDefault();
        toggleDeafen();
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [toggleMute, toggleDeafen, activeServer, activeChannel, selectServer, selectChannel, unreadCounts, navHistory]);

  useEffect(() => {
    if (!isAuthenticated) return;
    return subscribeAndroidShareTarget((payload) => {
      setSharedPayload(payload);
    });
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && shouldAutoOpenExplore) {
      setServerHubTab('discover');
      consumeAutoOpenExplore();
    }
  }, [isAuthenticated, shouldAutoOpenExplore, consumeAutoOpenExplore]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const handleDeepLinkUrl = (rawUrl: string) => {
      const parsed = parseDeepLinkIntent(rawUrl);
      if (parsed.kind === 'invite' && parsed.code) {
        setPendingInviteCode(parsed.code);
        setServerHubTab('invite');
      }
    };

    handleDeepLinkUrl(window.location.href);
    if (window.location.search.includes('invite=')) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('invite');
      window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
    }

    const bridge = (window as unknown as {
      CakmaAndroidBridge?: { consumePendingDeepLink?: () => string | null };
    }).CakmaAndroidBridge;
    const androidPending = bridge?.consumePendingDeepLink?.();
    if (androidPending) {
      handleDeepLinkUrl(androidPending);
    }

    const onCustomDeepLink = (ev: Event) => {
      const url = (ev as CustomEvent<{ url?: string }>).detail?.url;
      if (url) handleDeepLinkUrl(url);
    };
    window.addEventListener('cakma-deep-link', onCustomDeepLink);
    void registerConditionalAndroidFcmToken();

    return () => {
      window.removeEventListener('cakma-deep-link', onCustomDeepLink);
    };
  }, [isAuthenticated]);

  return {
    isQuickSwitcherOpen,
    setIsQuickSwitcherOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    isNotificationCenterOpen,
    setIsNotificationCenterOpen,
    isSettingsOpen,
    setIsSettingsOpen,
    serverHubTab,
    setServerHubTab,
    pendingInviteCode,
    setPendingInviteCode,
    sharedPayload,
    setSharedPayload,
    isZenMode,
    toggleZenMode,
    navHistory,
    canNavBack: canGoBack(navHistory),
    canNavForward: canGoForward(navHistory),
    handleGoBack,
    handleGoForward,
  };
}
