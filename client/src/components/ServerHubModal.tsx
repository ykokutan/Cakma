import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Compass, Globe, Plus, Sparkles, Ticket } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { DiscoverableServerSummary } from '../types';
import type { PublicDedicatedServer } from './hub/HubDedicatedTab';
import {
  WorkspaceNavGroup,
  WorkspaceShell,
  WorkspaceStatusBadge,
} from './ui/WorkspaceShell';

const HubDiscoverTab = lazy(() =>
  import('./hub/HubDiscoverTab').then((m) => ({ default: m.HubDiscoverTab }))
);
const HubCreateServerTab = lazy(() =>
  import('./hub/HubCreateServerTab').then((m) => ({ default: m.HubCreateServerTab }))
);
const HubInviteTab = lazy(() =>
  import('./hub/HubInviteTab').then((m) => ({ default: m.HubInviteTab }))
);
const HubDedicatedTab = lazy(() =>
  import('./hub/HubDedicatedTab').then((m) => ({ default: m.HubDedicatedTab }))
);
const HubGuideTab = lazy(() =>
  import('./hub/HubGuideTab').then((m) => ({ default: m.HubGuideTab }))
);

export type ServerHubTabId = 'discover' | 'create' | 'invite' | 'dedicated' | 'guide';

interface ServerHubModalProps {
  isOpen: boolean;
  initialTab?: ServerHubTabId;
  initialInviteCode?: string;
  onClose: () => void;
  onOpenSettings?: () => void;
}

const TAB_LABELS: Record<ServerHubTabId, string> = {
  discover: 'Toplulukları Keşfet',
  create: 'Sunucu Oluştur',
  invite: 'Davet Kodu ile Katıl',
  dedicated: 'Dedicated & Özel IP',
  guide: 'Platform Rehberi & Kısayollar',
};

export const ServerHubModal: React.FC<ServerHubModalProps> = ({
  isOpen,
  initialTab = 'discover',
  initialInviteCode,
  onClose,
  onOpenSettings,
}) => {
  const { language, connectToDedicatedServer, currentServerHost, isDedicatedServer, resetToMainServer } = useAuth();
  const { selectServer } = useChat();
  const { socket, createServer, fetchDiscoverableServers, joinPublicServer, previewServerInvite, joinServerByInvite } = useWorkspace();

  const [activeTab, setActiveTab] = useState<ServerHubTabId>(initialTab);
  const [publicServers, setPublicServers] = useState<DiscoverableServerSummary[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [dedicatedServers, setDedicatedServers] = useState<PublicDedicatedServer[]>([]);
  const [loadingDedicated, setLoadingDedicated] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const refreshCommunities = () => {
    setLoadingPublic(true);
    void fetchDiscoverableServers().then((list) => {
      setPublicServers(list);
      setLoadingPublic(false);
    });
  };

  const refreshDedicated = () => {
    if (!socket) return;
    setLoadingDedicated(true);
    socket.emit('get_public_dedicated_servers');
    window.setTimeout(() => setLoadingDedicated(false), 600);
  };

  useEffect(() => {
    if (!isOpen || !socket) return;

    const handleDedicatedList = (list: PublicDedicatedServer[]) => {
      setDedicatedServers(list || []);
      setLoadingDedicated(false);
    };

    const handleDiscoverableList = (list: DiscoverableServerSummary[]) => {
      if (Array.isArray(list)) {
        setPublicServers(list);
        setLoadingPublic(false);
      }
    };

    socket.on('public_dedicated_servers_list', handleDedicatedList);
    socket.on('discoverable_servers_list', handleDiscoverableList);

    refreshCommunities();
    refreshDedicated();

    return () => {
      socket.off('public_dedicated_servers_list', handleDedicatedList);
      socket.off('discoverable_servers_list', handleDiscoverableList);
    };
  }, [isOpen, socket]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalOnlineInPublic = publicServers.reduce((acc, s) => acc + (s.onlineCount || 0), 0);

  const navGroups: WorkspaceNavGroup[] = [
    {
      title: 'Keşfet & Topluluk',
      items: [
        {
          id: 'discover',
          label: 'Toplulukları Keşfet',
          icon: Compass,
          badge: { text: String(publicServers.length), tone: 'emerald' },
        },
        {
          id: 'create',
          label: 'Sunucu Oluştur',
          icon: Plus,
        },
      ],
    },
    {
      title: 'Bağlantı Merkezi',
      items: [
        {
          id: 'invite',
          label: 'Davet Kodu ile Katıl',
          icon: Ticket,
        },
        {
          id: 'dedicated',
          label: 'Dedicated & Özel IP',
          icon: Globe,
          badge: { text: String(dedicatedServers.length), tone: 'sky' },
        },
      ],
    },
    {
      title: 'Bilgi & Yardım',
      items: [
        {
          id: 'guide',
          label: 'Platform Rehberi & Kısayollar',
          icon: Sparkles,
        },
      ],
    },
  ];

  return (
    <WorkspaceShell
      modalRef={modalRef}
      ariaLabel="Keşfet & Sunucu Merkezi"
      accent="indigo"
      brandTitle="Keşfet & Sunucu Merkezi"
      brandSubtitle={`${publicServers.length} açık topluluk · ${totalOnlineInPublic} çevrimiçi`}
      brandIcon={
        <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-indigo-500 via-sky-500 to-emerald-400 flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0">
          <Compass className="w-4 h-4 text-white" />
        </div>
      }
      navGroups={navGroups}
      activeNavId={activeTab}
      onSelectNav={(id) => setActiveTab(id as ServerHubTabId)}
      breadcrumbs={['Keşfet & Sunucu Merkezi', TAB_LABELS[activeTab]]}
      headerActionsSlot={
        <div className="flex items-center gap-2">
          <WorkspaceStatusBadge
            tone={isDedicatedServer ? 'amber' : 'emerald'}
            text={isDedicatedServer ? 'Özel Sunucu' : 'Ana Sunucu'}
          />
        </div>
      }
      onClose={onClose}
    >
      <Suspense
        fallback={
          <div className="py-12 text-center text-xs text-white/55">
            Çalışma alanı modülü yükleniyor...
          </div>
        }
      >
        {activeTab === 'discover' && (
          <HubDiscoverTab
            servers={publicServers}
            loading={loadingPublic}
            onRefresh={refreshCommunities}
            onJoinPublicServer={joinPublicServer}
            onSelectServer={selectServer}
            onSwitchToCreate={() => setActiveTab('create')}
            onCloseHub={onClose}
            onServersMutated={setPublicServers}
          />
        )}

        {activeTab === 'create' && (
          <HubCreateServerTab
            currentServerHost={currentServerHost}
            language={language}
            onCreateServer={createServer}
            onCreatedClose={onClose}
          />
        )}

        {activeTab === 'invite' && (
          <HubInviteTab
            initialInviteCode={initialInviteCode}
            onPreviewInvite={previewServerInvite}
            onJoinByInvite={joinServerByInvite}
            onJoinedClose={onClose}
          />
        )}

        {activeTab === 'dedicated' && (
          <HubDedicatedTab
            dedicatedServers={dedicatedServers}
            loadingDedicated={loadingDedicated}
            isDedicatedServer={isDedicatedServer}
            currentServerHost={currentServerHost}
            onRefreshDedicated={refreshDedicated}
            onConnectToDedicated={connectToDedicatedServer}
            onResetToMain={resetToMainServer}
            onAfterConnectClose={onClose}
          />
        )}

        {activeTab === 'guide' && (
          <HubGuideTab
            onOpenSettings={onOpenSettings}
            onSwitchToCreate={() => setActiveTab('create')}
            onSwitchToDiscover={() => setActiveTab('discover')}
          />
        )}
      </Suspense>
    </WorkspaceShell>
  );
};
