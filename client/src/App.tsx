import React, { Suspense, lazy, useEffect, useState, useRef } from 'react';
import { SocketProvider } from './context/SocketContext';
import { useAuth } from './context/AuthContext';
import { useChat } from './context/ChatContext';
import { useVoice } from './context/VoiceContext';
import { useWorkspace } from './context/WorkspaceContext';
import { WindowTitleBar } from './components/WindowTitleBar';
import { AppDialogHost } from './components/AppDialogHost';
import { DesktopSourcePickerHost } from './components/DesktopSourcePickerModal';
import { AppBannerStack } from './components/AppBannerStack';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AppModalsHost } from './components/AppModalsHost';
import { useMainLayoutShortcutsAndNav } from './hooks/useMainLayoutShortcutsAndNav';
import { LEGAL_DOCUMENTS_VERSION, resolveLegalDocFromLocation, type LegalDocumentId } from './data/legalDocuments';
import { evaluateHorizontalSwipe, shouldOpenDrawerFromEdge, shouldCloseDrawerSwipe } from './utils/touchGestures';
import type { SocialChatShare, User } from './types';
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
  saveMemberListWidth,
  saveSidebarWidth,
} from './utils/uiLayoutPrefs';
import { X, Volume2, Check, ShieldAlert, Minimize2 } from 'lucide-react';

const ServerSidebar = lazy(() => import('./components/ServerSidebar').then((m) => ({ default: m.ServerSidebar })));
const ChannelSidebar = lazy(() => import('./components/ChannelSidebar').then((m) => ({ default: m.ChannelSidebar })));
const ChatArea = lazy(() => import('./components/ChatArea').then((m) => ({ default: m.ChatArea })));
const MemberList = lazy(() => import('./components/MemberList').then((m) => ({ default: m.MemberList })));
const AuthModal = lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
const AutoUpdater = lazy(() => import('./components/AutoUpdater').then((m) => ({ default: m.AutoUpdater })));
const FloatingUserPod = lazy(() => import('./components/FloatingUserPod').then((m) => ({ default: m.FloatingUserPod })));
const MobileBottomDock = lazy(() => import('./components/MobileBottomDock').then((m) => ({ default: m.MobileBottomDock })));
const SpeakersOverlay = lazy(() => import('./components/SpeakersOverlay').then((m) => ({ default: m.SpeakersOverlay })));
const LegalDocumentsModal = lazy(() => import('./components/LegalDocumentsModal').then((m) => ({ default: m.LegalDocumentsModal })));
const SocialFeedWorkspace = lazy(() => import('./components/social/SocialFeedWorkspace').then((m) => ({ default: m.SocialFeedWorkspace })));

const MainLayout: React.FC = () => {
  const {
    maintenanceStatus,
    currentUser,
    isAuthenticated,
    currentServerHost,
    isDedicatedServer,
    resetToMainServer,
    connectionState,
    acceptLatestTerms,
  } = useAuth();
  const { activeServer, activeChannel, selectServer, selectChannel, unreadCounts } = useChat();
  const { toggleMute, toggleDeafen } = useVoice();
  const {
    systemAnnouncement,
    pinnedBanner,
    storeSettings,
    dismissAnnouncement,
    voicePullInvite,
    voicePullNotice,
    respondVoicePullInvite,
    dismissVoicePullNotice,
    isDiagnosticsOpen,
    setIsDiagnosticsOpen,
    newIpAlert,
    dismissNewIpAlert,
    shouldAutoOpenExplore,
    consumeAutoOpenExplore,
    latestModerationNotice,
    dismissModerationNotice,
  } = useWorkspace();

  const {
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
    canNavBack,
    canNavForward,
    handleGoBack,
    handleGoForward,
  } = useMainLayoutShortcutsAndNav({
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
  });

  const [isReconsentOpen, setIsReconsentOpen] = useState(false);
  const [channelSidebarWidth, setChannelSidebarWidth] = useState<number>(() => loadSidebarWidth());
  const [memberListWidth, setMemberListWidth] = useState<number>(() => loadMemberListWidth());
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
  const [isServerSettingsOpen, setIsServerSettingsOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAdminDashboardOpen, setIsAdminDashboardOpen] = useState(false);
  const [isStoreOpen, setIsStoreOpen] = useState(false);
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [selectedProfileUser, setSelectedProfileUser] = useState<User | null>(null);
  const [isSocialFeedOpen, setIsSocialFeedOpen] = useState(false);
  const [socialProfileUsername, setSocialProfileUsername] = useState<string | null>(null);
  const [socialShareDraft, setSocialShareDraft] = useState<SocialChatShare | null>(null);
  const [socialUnreadCount, setSocialUnreadCount] = useState(0);

  useEffect(() => {
    const onOpenSocial = (e: Event) => {
      const detail = (e as CustomEvent<{ username?: string | null }>).detail;
      setSocialProfileUsername(detail?.username || null);
      setIsSocialFeedOpen(true);
      setSocialUnreadCount(0);
    };
    const onShareToSocial = (e: Event) => {
      const detail = (e as CustomEvent<SocialChatShare>).detail;
      if (detail?.excerpt) {
        setSocialShareDraft(detail);
        setSocialProfileUsername(null);
        setIsSocialFeedOpen(true);
        setSocialUnreadCount(0);
      }
    };
    const onSocialNotif = () => {
      setSocialUnreadCount((c) => (isSocialFeedOpen ? 0 : Math.min(99, c + 1)));
    };
    window.addEventListener('cakma-open-social-feed', onOpenSocial);
    window.addEventListener('cakma-share-to-social', onShareToSocial);
    window.addEventListener('cakma-social-notification', onSocialNotif);
    return () => {
      window.removeEventListener('cakma-open-social-feed', onOpenSocial);
      window.removeEventListener('cakma-share-to-social', onShareToSocial);
      window.removeEventListener('cakma-social-notification', onSocialNotif);
    };
  }, [isSocialFeedOpen]);
  const [createChannelModal, setCreateChannelModal] = useState<{
    isOpen: boolean;
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban';
    categoryId?: string | null;
  }>({ isOpen: false, type: 'text', categoryId: null });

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
        canGoBack={canNavBack}
        canGoForward={canNavForward}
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

        {isMobileNavOpen && !isZenMode && (
          <div
            onClick={() => setIsMobileNavOpen(false)}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm md:hidden animate-fade-in"
          />
        )}

        {!isZenMode && (
          <div
            className={`app-nav-shell ${
              isMobileNavOpen ? 'fixed inset-y-0 left-0 z-40 flex max-w-[92vw] animate-spring-in' : 'hidden'
            } md:relative md:flex md:gap-2.5 h-full shrink-0`}
          >
            <Suspense fallback={null}>
              <ServerSidebar
                onOpenCreateServer={() => { setServerHubTab('create'); setIsMobileNavOpen(false); }}
                onOpenExplore={() => { setServerHubTab('discover'); setIsMobileNavOpen(false); }}
                onOpenDownload={() => { setIsDownloadOpen(true); setIsMobileNavOpen(false); }}
                isSocialFeedOpen={isSocialFeedOpen}
                socialUnreadCount={socialUnreadCount}
                onOpenSocialFeed={() => {
                  setIsSocialFeedOpen(true);
                  setSocialProfileUsername(null);
                  setSocialUnreadCount(0);
                  setIsMobileNavOpen(false);
                }}
                onCloseSocialFeed={() => setIsSocialFeedOpen(false)}
              />

              {!isSocialFeedOpen && (!isChannelsCollapsed || isMobileNavOpen) && (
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
            </Suspense>

            <div
              className={`hidden md:block absolute bottom-2 z-30 ${
                isChannelsCollapsed ? 'left-1 right-1' : 'left-1.5 right-1.5'
              }`}
            >
              <Suspense fallback={null}>
                <FloatingUserPod
                  collapsed={isChannelsCollapsed}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                  onOpenAuth={() => setIsAuthOpen(true)}
                  onOpenProfile={(user) => setSelectedProfileUser(user)}
                />
              </Suspense>
            </div>
          </div>
        )}

        {!isSocialFeedOpen && !isZenMode && !isChannelsCollapsed && (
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

        <div className="flex-1 min-w-0 h-full flex overflow-hidden pb-[68px] md:pb-0 md:rounded-[26px] md:spatial-island">
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center bg-black/20 text-xs text-white/40">
                Yükleniyor...
              </div>
            }
          >
            {isSocialFeedOpen ? (
              <SocialFeedWorkspace
                profileUsername={socialProfileUsername}
                onChangeProfileUsername={setSocialProfileUsername}
                shareDraft={socialShareDraft}
                onClearShareDraft={() => setSocialShareDraft(null)}
                onCloseSocial={() => setIsSocialFeedOpen(false)}
              />
            ) : (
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
            )}
          </Suspense>
        </div>

        {!isSocialFeedOpen && !isZenMode && showMembers && (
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

        {!isSocialFeedOpen && !isZenMode && showMembers && (
          <>
            <div
              onClick={() => setShowMembers(false)}
              className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm xl:hidden animate-fade-in"
            />
            <div className="fixed inset-y-0 right-0 z-40 xl:relative xl:z-auto flex h-full shrink-0 animate-fade-in">
              <Suspense fallback={null}>
                <MemberList
                  widthPx={memberListWidth}
                  onOpenProfile={(user) => {
                    setSelectedProfileUser(user);
                    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                      setShowMembers(false);
                    }
                  }}
                />
              </Suspense>
            </div>
          </>
        )}

        <AppModalsHost
          currentUser={currentUser}
          activeServer={activeServer}
          storeSettings={storeSettings}
          selectedProfileUser={selectedProfileUser}
          setSelectedProfileUser={setSelectedProfileUser}
          isDiagnosticsOpen={isDiagnosticsOpen}
          setIsDiagnosticsOpen={setIsDiagnosticsOpen}
          isSettingsOpen={isSettingsOpen}
          setIsSettingsOpen={setIsSettingsOpen}
          isAuthOpen={isAuthOpen}
          setIsAuthOpen={setIsAuthOpen}
          isAdminDashboardOpen={isAdminDashboardOpen}
          setIsAdminDashboardOpen={setIsAdminDashboardOpen}
          isStoreOpen={isStoreOpen}
          setIsStoreOpen={setIsStoreOpen}
          serverHubTab={serverHubTab}
          setServerHubTab={setServerHubTab}
          pendingInviteCode={pendingInviteCode}
          setPendingInviteCode={setPendingInviteCode}
          isDownloadOpen={isDownloadOpen}
          setIsDownloadOpen={setIsDownloadOpen}
          sharedPayload={sharedPayload}
          setSharedPayload={setSharedPayload}
          isServerSettingsOpen={isServerSettingsOpen}
          setIsServerSettingsOpen={setIsServerSettingsOpen}
          createChannelModal={createChannelModal}
          setCreateChannelModal={setCreateChannelModal}
          isQuickSwitcherOpen={isQuickSwitcherOpen}
          setIsQuickSwitcherOpen={setIsQuickSwitcherOpen}
          isShortcutsOpen={isShortcutsOpen}
          setIsShortcutsOpen={setIsShortcutsOpen}
          isNotificationCenterOpen={isNotificationCenterOpen}
          setIsNotificationCenterOpen={setIsNotificationCenterOpen}
          needsLegalReconsent={needsLegalReconsent}
          isReconsentOpen={isReconsentOpen}
          setIsReconsentOpen={setIsReconsentOpen}
          acceptLatestTerms={acceptLatestTerms}
        />

        <Suspense fallback={null}>
          <MobileBottomDock
            isMobileNavOpen={isMobileNavOpen}
            onToggleMobileNav={() => {
              setIsSocialFeedOpen(false);
              setIsMobileNavOpen((prev) => !prev);
            }}
            isSocialFeedOpen={isSocialFeedOpen}
            socialUnreadCount={socialUnreadCount}
            onOpenSocialFeed={() => {
              setIsMobileNavOpen(false);
              setIsSocialFeedOpen(true);
              setSocialProfileUsername(null);
              setSocialUnreadCount(0);
            }}
            onCloseSocialFeed={() => setIsSocialFeedOpen(false)}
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
        </Suspense>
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
    ((window as { __CAKMA_OVERLAY__?: boolean }).__CAKMA_OVERLAY__ ||
      window.location.search.includes('overlay=1'))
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
