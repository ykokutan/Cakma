import React, { Suspense, lazy, useState, useEffect, useRef } from 'react';
import { SocketProvider } from './context/SocketContext';
import { useAuth } from './context/AuthContext';
import { useChat } from './context/ChatContext';
import { useVoice } from './context/VoiceContext';
import { useWorkspace } from './context/WorkspaceContext';
import { ServerSidebar } from './components/ServerSidebar';
import { ChannelSidebar } from './components/ChannelSidebar';
const ChatArea = lazy(() => import('./components/ChatArea').then((m) => ({ default: m.ChatArea })));
import { MemberList } from './components/MemberList';
const CreateChannelModal = lazy(() => import('./components/CreateChannelModal').then((m) => ({ default: m.CreateChannelModal })));
const AuthModal = lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
const AutoUpdater = lazy(() => import('./components/AutoUpdater').then((m) => ({ default: m.AutoUpdater })));
const SpeakersOverlay = lazy(() => import('./components/SpeakersOverlay').then((m) => ({ default: m.SpeakersOverlay })));
const MiniScreenSharePiP = lazy(() => import('./components/MiniScreenSharePiP').then((m) => ({ default: m.MiniScreenSharePiP })));
const DockableMiniVoicePill = lazy(() =>
  import('./components/voice/DockableMiniVoicePill').then((m) => ({ default: m.DockableMiniVoicePill }))
);
import { WindowTitleBar } from './components/WindowTitleBar';
import { FloatingUserPod } from './components/FloatingUserPod';
import { MobileBottomDock } from './components/MobileBottomDock';
import { AppDialogHost } from './components/AppDialogHost';
import { DesktopSourcePickerHost } from './components/DesktopSourcePickerModal';
import { AppBannerStack } from './components/AppBannerStack';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { deriveServerAmbientRgb, shouldEnableSmartGpuSaver } from './utils/spatialGlass';

const DirectCallModal = lazy(() => import('./components/DirectCallModal').then((m) => ({ default: m.DirectCallModal })));
const UserProfileModal = lazy(() => import('./components/UserProfileModal').then((m) => ({ default: m.UserProfileModal })));
const DownloadAppModal = lazy(() => import('./components/DownloadAppModal').then((m) => ({ default: m.DownloadAppModal })));
const QuickSwitcherModal = lazy(() => import('./components/QuickSwitcherModal').then((m) => ({ default: m.QuickSwitcherModal })));
const NotificationCenterDrawer = lazy(() =>
  import('./components/NotificationCenterDrawer').then((m) => ({ default: m.NotificationCenterDrawer }))
);
const KeyboardShortcutsModal = lazy(() => import('./components/KeyboardShortcutsModal').then((m) => ({ default: m.KeyboardShortcutsModal })));
const ServerHubModal = lazy(() => import('./components/ServerHubModal').then((m) => ({ default: m.ServerHubModal })));
import type { ServerHubTabId } from './components/ServerHubModal';
const SettingsModal = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const AdminDashboardModal = lazy(() => import('./components/AdminDashboardModal').then((m) => ({ default: m.AdminDashboardModal })));
const LicenseStoreModal = lazy(() => import('./components/LicenseStoreModal').then((m) => ({ default: m.LicenseStoreModal })));
const ServerSettingsModal = lazy(() => import('./components/ServerSettingsModal').then((m) => ({ default: m.ServerSettingsModal })));
const ConnectionDiagnosticsModal = lazy(() => import('./components/ConnectionDiagnosticsModal').then((m) => ({ default: m.ConnectionDiagnosticsModal })));
const LegalDocumentsModal = lazy(() => import('./components/LegalDocumentsModal').then((m) => ({ default: m.LegalDocumentsModal })));
const ShareTargetPickerModal = lazy(() =>
  import('./components/modals/ShareTargetPickerModal').then((m) => ({ default: m.ShareTargetPickerModal }))
);
import { subscribeAndroidShareTarget, type AndroidSharedPayload } from './utils/mobileVoiceBridge';
import { parseDeepLinkIntent, registerConditionalAndroidFcmToken } from './utils/androidDeepLinks';
import { LEGAL_DOCUMENTS_VERSION, resolveLegalDocFromLocation, type LegalDocumentId } from './data/legalDocuments';
import { evaluateHorizontalSwipe, shouldOpenDrawerFromEdge, shouldCloseDrawerSwipe } from './utils/touchGestures';
import { loadAccessibilityPrefs, applyAccessibilityPrefs } from './utils/accessibilityPrefs';
import { User } from './types';
import { ResizeHandle } from './components/ui/ResizeHandle';
import {
  DEFAULT_CHANNEL_SIDEBAR_WIDTH,
  DEFAULT_MEMBER_LIST_WIDTH,
  MAX_CHANNEL_SIDEBAR_WIDTH,
  MAX_MEMBER_LIST_WIDTH,
  MIN_CHANNEL_SIDEBAR_WIDTH,
  MIN_MEMBER_LIST_WIDTH,
  loadMemberListWidth,
  loadSidebarWidth,
  loadZenMode,
  saveMemberListWidth,
  saveSidebarWidth,
  saveZenMode,
} from './utils/uiLayoutPrefs';
import {
  canGoBack,
  canGoForward,
  pushNavHistory,
  recordRecentChannel,
  type NavHistoryEntry,
  type NavHistoryState,
} from './utils/proUxHelpers';
import { X, Volume2, Check, ShieldAlert, Minimize2 } from 'lucide-react';

const MainLayout: React.FC = () => {
  const { maintenanceStatus, currentUser, isAuthenticated, currentServerHost, isDedicatedServer, resetToMainServer, connectionState, acceptLatestTerms } = useAuth();
  const { activeServer, activeChannel, selectServer, selectChannel, unreadCounts } = useChat();
  const { toggleMute, toggleDeafen } = useVoice();
  const { systemAnnouncement, pinnedBanner, storeSettings, dismissAnnouncement, voicePullInvite, voicePullNotice, respondVoicePullInvite, dismissVoicePullNotice, isDiagnosticsOpen, setIsDiagnosticsOpen, newIpAlert, dismissNewIpAlert, shouldAutoOpenExplore, consumeAutoOpenExplore, latestModerationNotice, dismissModerationNotice } = useWorkspace();
  const [isQuickSwitcherOpen, setIsQuickSwitcherOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [isReconsentOpen, setIsReconsentOpen] = useState(false);
  const [channelSidebarWidth, setChannelSidebarWidth] = useState<number>(() => loadSidebarWidth());
  const [memberListWidth, setMemberListWidth] = useState<number>(() => loadMemberListWidth());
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
    window.addEventListener('cakma-toggle-zen-mode', onToggleZen);
    window.addEventListener('cakma-open-notifications', onOpenNotifications);
    return () => {
      window.removeEventListener('cakma-toggle-zen-mode', onToggleZen);
      window.removeEventListener('cakma-open-notifications', onOpenNotifications);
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
      // Alt + ArrowLeft / ArrowRight channel history navigation (when not typing)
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

      // Alt + ArrowUp / ArrowDown (and Alt + Shift for unread-only channels)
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
  const [showMembers, setShowMembers] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [isChannelsCollapsed, setIsChannelsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('dc_channels_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const toggleChannelsCollapsed = () => {
    setIsChannelsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dc_channels_collapsed', String(next));
      } catch {}
      return next;
    });
  };
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const mobileSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isServerSettingsOpen, setIsServerSettingsOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAdminDashboardOpen, setIsAdminDashboardOpen] = useState(false);
  const [isStoreOpen, setIsStoreOpen] = useState(false);
  const [serverHubTab, setServerHubTab] = useState<ServerHubTabId | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(null);
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [selectedProfileUser, setSelectedProfileUser] = useState<User | null>(null);
  const [sharedPayload, setSharedPayload] = useState<AndroidSharedPayload | null>(null);

  useEffect(() => {
    const onOpenSettings = () => setIsSettingsOpen(true);
    window.addEventListener('cakma:open-settings', onOpenSettings);
    return () => window.removeEventListener('cakma:open-settings', onOpenSettings);
  }, []);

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
  const [createChannelModal, setCreateChannelModal] = useState<{
    isOpen: boolean;
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban';
    categoryId?: string | null;
  }>({ isOpen: false, type: 'text', categoryId: null });

  // Mandatory Authentication Wall: Kayıt / Giriş yapılmadan platform açılamaz
  if (!isAuthenticated) {
    return (
      <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-transparent">
        <WindowTitleBar />
        <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
          <Suspense
            fallback={
              <div className="flex items-center gap-2.5 text-xs text-white/60 px-4 py-2.5 rounded-2xl ios-glass border border-white/10">
                <span className="w-4 h-4 rounded-full border-2 border-rose-400 border-t-transparent animate-spin" />
                <span>Giriş ekranı yükleniyor...</span>
              </div>
            }
          >
            <AuthModal forced={true} onClose={() => {}} />
          </Suspense>
        </div>
      </div>
    );
  }

  const needsLegalReconsent = Boolean(
    currentUser?.acceptedTermsVersion && currentUser.acceptedTermsVersion !== LEGAL_DOCUMENTS_VERSION
  );

  return (
    <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-transparent text-[#f5f5f7] antialiased selection:bg-blue-500 selection:text-white">
      <WindowTitleBar
        onOpenQuickSwitcher={() => setIsQuickSwitcherOpen(true)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        canGoBack={canGoBack(navHistory)}
        canGoForward={canGoForward(navHistory)}
        onGoBack={handleGoBack}
        onGoForward={handleGoForward}
        onOpenNotifications={() => setIsNotificationCenterOpen(true)}
      />
      {needsLegalReconsent && (
        <div className="px-4 py-1.5 bg-rose-500/15 border-b border-rose-400/35 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-100 shrink-0">
          <span>
            Kullanıcı Sözleşmesi ve KVKK metinleri <strong>v{LEGAL_DOCUMENTS_VERSION}</strong> sürümüne güncellendi.
          </span>
          <button
            type="button"
            onClick={() => setIsReconsentOpen(true)}
            className="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-bold transition"
          >
            İncele &amp; Onayla
          </button>
        </div>
      )}
      <div
        className="relative flex flex-1 min-h-0 w-full overflow-hidden md:px-3 md:pb-3 md:pt-1 md:gap-2.5"
        onTouchStart={(e) => {
          if (typeof window !== 'undefined' && window.innerWidth >= 768) return;
          const touch = e.touches[0];
          if (!touch) return;
          mobileSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
        }}
        onTouchEnd={(e) => {
          const start = mobileSwipeStartRef.current;
          mobileSwipeStartRef.current = null;
          if (!start || (typeof window !== 'undefined' && window.innerWidth >= 768)) return;
          const touch = e.changedTouches[0];
          if (!touch) return;
          const swipe = evaluateHorizontalSwipe(start.x, start.y, touch.clientX, touch.clientY, 56, 0.65);
          if (!isMobileNavOpen && shouldOpenDrawerFromEdge(start.x, swipe, 40)) {
            setIsMobileNavOpen(true);
          } else if (isMobileNavOpen && shouldCloseDrawerSwipe(swipe)) {
            setIsMobileNavOpen(false);
          }
        }}
      >
      <AppBannerStack
        isDedicatedServer={isDedicatedServer}
        currentServerHost={currentServerHost}
        onResetToMainServer={resetToMainServer}
        connectionState={connectionState}
        maintenanceStatus={maintenanceStatus}
        pinnedBanner={pinnedBanner}
        systemAnnouncement={systemAnnouncement}
        onDismissAnnouncement={dismissAnnouncement}
        newIpAlert={newIpAlert}
        onDismissNewIpAlert={dismissNewIpAlert}
      />

      {/* Voice Pull Permission Invite Notification (for users not currently in voice) */}
      {voicePullInvite && (
        <div className="fixed top-5 right-5 z-[110] max-w-sm w-full animate-fade-in">
          <div className="ios-glass p-4 rounded-2xl border border-indigo-400/40 bg-slate-900/90 text-white shadow-2xl backdrop-blur-xl space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shrink-0">
                <Volume2 className="w-5 h-5 animate-pulse" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider">
                  Ses Odasına Çekilme İsteği
                </div>
                <div className="text-xs text-white/90 mt-0.5 leading-relaxed">
                  <strong className="text-white">{voicePullInvite.fromUsername}</strong> sizi{' '}
                  <strong className="text-indigo-300">#{voicePullInvite.channelName}</strong> ses odasına çekmek istiyor.
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => respondVoicePullInvite(voicePullInvite.requestId, false)}
                className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold transition flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Reddet
              </button>
              <button
                type="button"
                onClick={() => respondVoicePullInvite(voicePullInvite.requestId, true)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-lg shadow-emerald-500/25 transition flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Katıl
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voice Pull Status Notification (for requester: sent / accepted / rejected) */}
      {voicePullNotice && (
        <div className="fixed bottom-5 right-5 z-[110] max-w-sm w-full animate-fade-in">
          <div
            className={`ios-glass px-4 py-3 rounded-2xl border shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3 text-xs font-medium ${
              voicePullNotice.status === 'rejected'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                : voicePullNotice.status === 'accepted'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                : 'bg-slate-900/90 border-indigo-400/40 text-indigo-100'
            }`}
          >
            <span>{voicePullNotice.message}</span>
            <button
              type="button"
              onClick={dismissVoicePullNotice}
              className="p-1 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition shrink-0"
              title="Kapat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {latestModerationNotice && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[81] max-w-md w-[92vw] px-4 animate-fade-in">
          <div className="px-3.5 py-2.5 rounded-2xl border shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3 text-xs font-medium bg-amber-950/90 border-amber-500/40 text-amber-100">
            <div className="flex items-start gap-2 min-w-0">
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-bold text-amber-200 truncate">
                  {latestModerationNotice.serverName} · {latestModerationNotice.caseItem.action.toUpperCase()}
                </div>
                <div className="text-[11px] text-amber-100/85 break-words">
                  {latestModerationNotice.caseItem.reason}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissModerationNotice}
              className="p-1 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition shrink-0"
              title="Kapat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Zen Mode Floating Exit Pill */}
      {isZenMode && (
        <button
          type="button"
          onClick={toggleZenMode}
          aria-label="Zen Modundan Çık"
          title="Zen Modundan Çık (Ctrl+\)"
          className="fixed top-12 right-4 z-[90] px-3 py-1.5 rounded-full spatial-capsule border border-white/20 text-xs font-semibold text-white/90 hover:text-white flex items-center gap-1.5 shadow-2xl transition animate-capsule-pop"
        >
          <Minimize2 className="w-3.5 h-3.5 text-cyan-300" />
          <span>Zen Modundan Çık</span>
        </button>
      )}

      {/* Mobile Navigation Backdrop */}
      {isMobileNavOpen && !isZenMode && (
        <div
          onClick={() => setIsMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm md:hidden animate-fade-in"
        />
      )}

      {/* 1 & 2. Sol Sunucular & Kanallar Sütunu (Floating Spatial Islands + FloatingUserPod) */}
      {!isZenMode && (
      <div
        className={`app-nav-shell ${
          isMobileNavOpen ? 'fixed inset-y-0 left-0 z-40 flex max-w-[92vw] animate-spring-in' : 'hidden'
        } md:relative md:flex md:gap-2.5 h-full shrink-0`}
      >
        <ServerSidebar
          onOpenCreateServer={() => { setServerHubTab('create'); setIsMobileNavOpen(false); }}
          onOpenExplore={() => { setServerHubTab('discover'); setIsMobileNavOpen(false); }}
          onOpenDownload={() => { setIsDownloadOpen(true); setIsMobileNavOpen(false); }}
        />

        {(!isChannelsCollapsed || isMobileNavOpen) && (
          <ChannelSidebar
            widthPx={channelSidebarWidth}
            onOpenCreateChannel={(type, categoryId) => {
              setCreateChannelModal({ isOpen: true, type, categoryId: categoryId ?? null });
              setIsMobileNavOpen(false);
            }}
            onOpenSettings={() => { setIsSettingsOpen(true); setIsMobileNavOpen(false); }}
            onOpenServerSettings={() => { setIsServerSettingsOpen(true); setIsMobileNavOpen(false); }}
            onOpenAuth={() => { setIsAuthOpen(true); setIsMobileNavOpen(false); }}
            onOpenAdminDashboard={() => { setIsAdminDashboardOpen(true); setIsMobileNavOpen(false); }}
            onOpenStore={() => { setIsStoreOpen(true); setIsMobileNavOpen(false); }}
            onOpenProfile={(user) => { setSelectedProfileUser(user); setIsMobileNavOpen(false); }}
          />
        )}

        {/* Unified Floating User Pod (Desktop: suspended across left nav columns) */}
        <div
          className={`hidden md:block absolute bottom-2 z-30 ${
            isChannelsCollapsed ? 'left-1 right-1' : 'left-1.5 right-1.5'
          }`}
        >
          <FloatingUserPod
            collapsed={isChannelsCollapsed}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenAuth={() => setIsAuthOpen(true)}
            onOpenProfile={(user) => setSelectedProfileUser(user)}
          />
        </div>
      </div>
      )}

      {!isZenMode && !isChannelsCollapsed && (
        <ResizeHandle
          ariaLabel="Kanal paneli genişliğini ayarla"
          direction="left-to-right"
          currentWidth={channelSidebarWidth}
          defaultWidth={DEFAULT_CHANNEL_SIDEBAR_WIDTH}
          minWidth={MIN_CHANNEL_SIDEBAR_WIDTH}
          maxWidth={MAX_CHANNEL_SIDEBAR_WIDTH}
          onResize={(next) => setChannelSidebarWidth(saveSidebarWidth(next))}
          onReset={() => setChannelSidebarWidth(saveSidebarWidth(DEFAULT_CHANNEL_SIDEBAR_WIDTH))}
          className="hidden md:flex"
        />
      )}

      {/* 3. Ana Mesajlaşma / Ses Odası Alanı */}
      <div className="flex-1 min-w-0 h-full flex overflow-hidden pb-[68px] md:pb-0 md:rounded-[26px] md:spatial-island">
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center bg-black/20 text-xs text-white/40">
              Sohbet yükleniyor...
            </div>
          }
        >
          <ChatArea
            showMembers={showMembers}
            onToggleMembers={() => setShowMembers((prev) => !prev)}
            isChannelsCollapsed={isChannelsCollapsed}
            onToggleChannelsCollapsed={toggleChannelsCollapsed}
            isZenMode={isZenMode}
            onToggleZenMode={toggleZenMode}
            onOpenProfile={(user) => setSelectedProfileUser(user)}
            onOpenMobileNav={() => setIsMobileNavOpen(true)}
            onOpenExplore={() => setServerHubTab('discover')}
            onOpenCreateServer={() => setServerHubTab('create')}
          />
        </Suspense>
      </div>

      {!isZenMode && showMembers && (
        <ResizeHandle
          ariaLabel="Üye listesi genişliğini ayarla"
          direction="right-to-left"
          currentWidth={memberListWidth}
          defaultWidth={DEFAULT_MEMBER_LIST_WIDTH}
          minWidth={MIN_MEMBER_LIST_WIDTH}
          maxWidth={MAX_MEMBER_LIST_WIDTH}
          onResize={(next) => setMemberListWidth(saveMemberListWidth(next))}
          onReset={() => setMemberListWidth(saveMemberListWidth(DEFAULT_MEMBER_LIST_WIDTH))}
          className="hidden xl:flex"
        />
      )}

      {/* 4. Sağ Üye Listesi Sütunu (Dar pencerede çekmece, geniş ekranda sabit) */}
      {!isZenMode && showMembers && (
        <>
          <div
            onClick={() => setShowMembers(false)}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm xl:hidden animate-fade-in"
          />
          <div className="fixed inset-y-0 right-0 z-40 xl:relative xl:z-auto flex h-full shrink-0 animate-fade-in">
            <MemberList
              widthPx={memberListWidth}
              onOpenProfile={(user) => {
                setSelectedProfileUser(user);
                if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                  setShowMembers(false);
                }
              }}
            />
          </div>
        </>
      )}

      {/* 1-on-1 Direct Voice Calling & All Lazy Modals */}
      <Suspense fallback={null}>
        <DirectCallModal />

        {selectedProfileUser && (
          <UserProfileModal
            user={selectedProfileUser}
            onClose={() => setSelectedProfileUser(null)}
          />
        )}

        <ConnectionDiagnosticsModal
          isOpen={isDiagnosticsOpen}
          onClose={() => setIsDiagnosticsOpen(false)}
        />

        {isSettingsOpen && (
          <SettingsModal onClose={() => setIsSettingsOpen(false)} />
        )}

        {isAuthOpen && (
          <AuthModal onClose={() => setIsAuthOpen(false)} />
        )}

        {isAdminDashboardOpen && currentUser?.role === 'admin' && (
          <AdminDashboardModal onClose={() => setIsAdminDashboardOpen(false)} />
        )}

        {isStoreOpen && (storeSettings?.isOpen ?? true) && (
          <LicenseStoreModal onClose={() => setIsStoreOpen(false)} />
        )}

        {serverHubTab && (
          <ServerHubModal
            isOpen={true}
            initialTab={serverHubTab}
            initialInviteCode={pendingInviteCode || undefined}
            onClose={() => {
              setServerHubTab(null);
              setPendingInviteCode(null);
            }}
            onOpenSettings={() => {
              setServerHubTab(null);
              setPendingInviteCode(null);
              setIsSettingsOpen(true);
            }}
          />
        )}

        <DownloadAppModal
          isOpen={isDownloadOpen}
          onClose={() => setIsDownloadOpen(false)}
        />

        {sharedPayload && (
          <ShareTargetPickerModal
            payload={sharedPayload}
            onClose={() => setSharedPayload(null)}
          />
        )}

        {isServerSettingsOpen && activeServer && (
          <ServerSettingsModal
            server={activeServer}
            onClose={() => setIsServerSettingsOpen(false)}
          />
        )}

        {createChannelModal.isOpen && (
          <CreateChannelModal
            initialType={createChannelModal.type}
            initialCategoryId={createChannelModal.categoryId}
            onClose={() =>
              setCreateChannelModal({ isOpen: false, type: 'text', categoryId: null })
            }
          />
        )}

        <QuickSwitcherModal
          isOpen={isQuickSwitcherOpen}
          onClose={() => setIsQuickSwitcherOpen(false)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
        />

        <KeyboardShortcutsModal
          isOpen={isShortcutsOpen}
          onClose={() => setIsShortcutsOpen(false)}
        />

        {isNotificationCenterOpen && (
          <NotificationCenterDrawer
            isOpen={isNotificationCenterOpen}
            onClose={() => setIsNotificationCenterOpen(false)}
          />
        )}

        {needsLegalReconsent && isReconsentOpen && (
          <LegalDocumentsModal
            isOpen={isReconsentOpen}
            initialDocId="terms"
            onClose={() => setIsReconsentOpen(false)}
            requireReconsent={true}
            onAcceptReconsent={async () => {
              const res = await acceptLatestTerms(LEGAL_DOCUMENTS_VERSION);
              if (res.success) {
                setIsReconsentOpen(false);
              }
            }}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        <MiniScreenSharePiP />
        <DockableMiniVoicePill />
      </Suspense>
      <MobileBottomDock
        isMobileNavOpen={isMobileNavOpen}
        onToggleMobileNav={() => setIsMobileNavOpen((prev) => !prev)}
        onOpenExplore={() => {
          setIsMobileNavOpen(false);
          setServerHubTab('discover');
        }}
        onOpenSettings={() => {
          setIsMobileNavOpen(false);
          setIsSettingsOpen(true);
        }}
        onOpenProfile={(user) => {
          setIsMobileNavOpen(false);
          setSelectedProfileUser(user);
        }}
      />
      </div>
    </div>
  );
};

export function App() {
  const [urlLegalDoc, setUrlLegalDoc] = useState<LegalDocumentId | null>(() =>
    typeof window !== 'undefined'
      ? resolveLegalDocFromLocation(window.location.pathname, window.location.search)
      : null
  );

  if (
    typeof window !== 'undefined' &&
    ((window as any).__CAKMA_OVERLAY__ || window.location.search.includes('overlay=1'))
  ) {
    return (
      <Suspense fallback={null}>
        <SpeakersOverlay />
      </Suspense>
    );
  }

  return (
    <SocketProvider>
      <AppErrorBoundary>
        <MainLayout />
      </AppErrorBoundary>
      <Suspense fallback={null}>
        <AutoUpdater />
      </Suspense>
      <AppDialogHost />
      <DesktopSourcePickerHost />
      {urlLegalDoc && (
        <Suspense fallback={null}>
          <LegalDocumentsModal
            isOpen={Boolean(urlLegalDoc)}
            initialDocId={urlLegalDoc}
            onClose={() => setUrlLegalDoc(null)}
          />
        </Suspense>
      )}
    </SocketProvider>
  );
}

export default App;
