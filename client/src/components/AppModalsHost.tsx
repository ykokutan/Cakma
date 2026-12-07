import React, { Suspense, lazy } from 'react';
import type { Server, StoreSettings, User } from '../types';
import type { ServerHubTabId } from './ServerHubModal';
import type { AndroidSharedPayload } from '../utils/mobileVoiceBridge';
import { LEGAL_DOCUMENTS_VERSION } from '../data/legalDocuments';

const DirectCallModal = lazy(() => import('./DirectCallModal').then((m) => ({ default: m.DirectCallModal })));
const UserProfileModal = lazy(() => import('./UserProfileModal').then((m) => ({ default: m.UserProfileModal })));
const DownloadAppModal = lazy(() => import('./DownloadAppModal').then((m) => ({ default: m.DownloadAppModal })));
const QuickSwitcherModal = lazy(() => import('./QuickSwitcherModal').then((m) => ({ default: m.QuickSwitcherModal })));
const NotificationCenterDrawer = lazy(() =>
  import('./NotificationCenterDrawer').then((m) => ({ default: m.NotificationCenterDrawer }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./KeyboardShortcutsModal').then((m) => ({ default: m.KeyboardShortcutsModal }))
);
const ServerHubModal = lazy(() => import('./ServerHubModal').then((m) => ({ default: m.ServerHubModal })));
const SettingsModal = lazy(() => import('./SettingsModal').then((m) => ({ default: m.SettingsModal })));
const AdminDashboardModal = lazy(() =>
  import('./AdminDashboardModal').then((m) => ({ default: m.AdminDashboardModal }))
);
const LicenseStoreModal = lazy(() => import('./LicenseStoreModal').then((m) => ({ default: m.LicenseStoreModal })));
const ServerSettingsModal = lazy(() =>
  import('./ServerSettingsModal').then((m) => ({ default: m.ServerSettingsModal }))
);
const ConnectionDiagnosticsModal = lazy(() =>
  import('./ConnectionDiagnosticsModal').then((m) => ({ default: m.ConnectionDiagnosticsModal }))
);
const LegalDocumentsModal = lazy(() =>
  import('./LegalDocumentsModal').then((m) => ({ default: m.LegalDocumentsModal }))
);
const CreateChannelModal = lazy(() =>
  import('./CreateChannelModal').then((m) => ({ default: m.CreateChannelModal }))
);
const AuthModal = lazy(() => import('./AuthModal').then((m) => ({ default: m.AuthModal })));
const ShareTargetPickerModal = lazy(() =>
  import('./modals/ShareTargetPickerModal').then((m) => ({ default: m.ShareTargetPickerModal }))
);
const MiniScreenSharePiP = lazy(() =>
  import('./MiniScreenSharePiP').then((m) => ({ default: m.MiniScreenSharePiP }))
);
const DockableMiniVoicePill = lazy(() =>
  import('./voice/DockableMiniVoicePill').then((m) => ({ default: m.DockableMiniVoicePill }))
);

interface AppModalsHostProps {
  currentUser: User | null;
  activeServer: Server | null;
  storeSettings: StoreSettings | null;
  selectedProfileUser: User | null;
  setSelectedProfileUser: (u: User | null) => void;
  isDiagnosticsOpen: boolean;
  setIsDiagnosticsOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  isAuthOpen: boolean;
  setIsAuthOpen: (open: boolean) => void;
  isAdminDashboardOpen: boolean;
  setIsAdminDashboardOpen: (open: boolean) => void;
  isStoreOpen: boolean;
  setIsStoreOpen: (open: boolean) => void;
  serverHubTab: ServerHubTabId | null;
  setServerHubTab: (tab: ServerHubTabId | null) => void;
  pendingInviteCode: string | null;
  setPendingInviteCode: (code: string | null) => void;
  isDownloadOpen: boolean;
  setIsDownloadOpen: (open: boolean) => void;
  sharedPayload: AndroidSharedPayload | null;
  setSharedPayload: (p: AndroidSharedPayload | null) => void;
  isServerSettingsOpen: boolean;
  setIsServerSettingsOpen: (open: boolean) => void;
  createChannelModal: {
    isOpen: boolean;
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban';
    categoryId?: string | null;
  };
  setCreateChannelModal: (state: {
    isOpen: boolean;
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban';
    categoryId?: string | null;
  }) => void;
  isQuickSwitcherOpen: boolean;
  setIsQuickSwitcherOpen: (open: boolean) => void;
  isShortcutsOpen: boolean;
  setIsShortcutsOpen: (open: boolean) => void;
  isNotificationCenterOpen: boolean;
  setIsNotificationCenterOpen: (open: boolean) => void;
  needsLegalReconsent: boolean;
  isReconsentOpen: boolean;
  setIsReconsentOpen: (open: boolean) => void;
  acceptLatestTerms: (version?: string) => Promise<{ success: boolean; error?: string }>;
}

export const AppModalsHost: React.FC<AppModalsHostProps> = ({
  currentUser,
  activeServer,
  storeSettings,
  selectedProfileUser,
  setSelectedProfileUser,
  isDiagnosticsOpen,
  setIsDiagnosticsOpen,
  isSettingsOpen,
  setIsSettingsOpen,
  isAuthOpen,
  setIsAuthOpen,
  isAdminDashboardOpen,
  setIsAdminDashboardOpen,
  isStoreOpen,
  setIsStoreOpen,
  serverHubTab,
  setServerHubTab,
  pendingInviteCode,
  setPendingInviteCode,
  isDownloadOpen,
  setIsDownloadOpen,
  sharedPayload,
  setSharedPayload,
  isServerSettingsOpen,
  setIsServerSettingsOpen,
  createChannelModal,
  setCreateChannelModal,
  isQuickSwitcherOpen,
  setIsQuickSwitcherOpen,
  isShortcutsOpen,
  setIsShortcutsOpen,
  isNotificationCenterOpen,
  setIsNotificationCenterOpen,
  needsLegalReconsent,
  isReconsentOpen,
  setIsReconsentOpen,
  acceptLatestTerms,
}) => {
  return (
    <>
      <Suspense fallback={null}>
        <DirectCallModal />

        {selectedProfileUser && (
          <UserProfileModal
            user={selectedProfileUser}
            onClose={() => setSelectedProfileUser(null)}
          />
        )}

        {isDiagnosticsOpen && (
          <ConnectionDiagnosticsModal
            isOpen={isDiagnosticsOpen}
            onClose={() => setIsDiagnosticsOpen(false)}
          />
        )}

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

        {isDownloadOpen && (
          <DownloadAppModal
            isOpen={isDownloadOpen}
            onClose={() => setIsDownloadOpen(false)}
          />
        )}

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

        {isQuickSwitcherOpen && (
          <QuickSwitcherModal
            isOpen={isQuickSwitcherOpen}
            onClose={() => setIsQuickSwitcherOpen(false)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenShortcuts={() => setIsShortcutsOpen(true)}
          />
        )}

        {isShortcutsOpen && (
          <KeyboardShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={() => setIsShortcutsOpen(false)}
          />
        )}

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
    </>
  );
};
