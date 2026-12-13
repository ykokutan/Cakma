import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useSocial } from '../context/SocialContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { t } from '../utils/i18n';
import { Plus, Compass, MessageCircle, Download, Bell, BellOff, FolderOpen, FolderPlus, FolderMinus, Trash2, Flame } from 'lucide-react';
import { isImageAvatar } from './AvatarView';
import type { Server } from '../types';
import type { NotificationLevel } from '../utils/notificationPrefs';
import { appPrompt } from '../utils/appDialogs';
import {
  type ServerFolder,
  DEFAULT_FOLDER_COLORS,
  loadServerFolders,
  saveServerFolders,
  createServerFolder,
  toggleServerInFolder,
  toggleFolderCollapsed,
  removeServerFolder,
  renameOrRecolorFolder,
  moveServerToFolder,
  mergeServersIntoNewFolder,
} from '../utils/serverFolders';

interface ServerSidebarProps {
  onOpenCreateServer: () => void;
  onOpenExplore: () => void;
  onOpenDownload: () => void;
  isSocialFeedOpen?: boolean;
  socialUnreadCount?: number;
  onOpenSocialFeed?: () => void;
  onCloseSocialFeed?: () => void;
}

interface TooltipState {
  label: string;
  sublabel?: string;
  x: number;
  y: number;
}

export const ServerSidebar: React.FC<ServerSidebarProps> = ({
  onOpenCreateServer,
  onOpenExplore,
  onOpenDownload,
  isSocialFeedOpen = false,
  socialUnreadCount = 0,
  onOpenSocialFeed,
  onCloseSocialFeed,
}) => {
  const { language } = useAuth();
  const { servers, activeServer, selectServer, unreadCounts, mentionCounts } = useChat();
  const { connectedVoiceChannelId } = useVoice();
  const { unreadDMByUser } = useSocial();
  const { socket, notificationPrefs, setTargetNotificationPref } = useWorkspace();
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [serverMenu, setServerMenu] = useState<{ server: Server; x: number; y: number } | null>(null);
  const [folderMenu, setFolderMenu] = useState<{ folder: ServerFolder; x: number; y: number } | null>(null);
  const [draggingServerId, setDraggingServerId] = useState<string | null>(null);
  const [folders, setFolders] = useState<ServerFolder[]>(() => loadServerFolders());

  const updateFolders = (updater: (prev: ServerFolder[]) => ServerFolder[]) => {
    setFolders((prev) => {
      const next = updater(prev);
      saveServerFolders(next);
      socket?.emit('user_sync_server_folders', { folders: next });
      return next;
    });
  };

  useEffect(() => {
    const onSynced = (e: Event) => {
      const custom = e as CustomEvent<ServerFolder[]>;
      if (Array.isArray(custom.detail)) {
        setFolders(custom.detail);
      }
    };
    window.addEventListener('cakma-server-folders-synced', onSynced);
    return () => window.removeEventListener('cakma-server-folders-synced', onSynced);
  }, []);

  useEffect(() => {
    if (!serverMenu && !folderMenu) return;
    const handleClose = () => {
      setServerMenu(null);
      setFolderMenu(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setServerMenu(null);
        setFolderMenu(null);
      }
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [serverMenu, folderMenu]);

  const isDMActive = !isSocialFeedOpen && activeServer?.id === 'direct-messages';
  const totalDmUnreads = Object.values(unreadDMByUser || {}).reduce(
    (sum, count) => sum + (Number(count) || 0),
    0
  );
  const isInstalledApp =
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window ||
      window.location.hostname === 'tauri.localhost' ||
      window.location.protocol === 'tauri:' ||
      window.matchMedia?.('(display-mode: standalone)').matches);

  const showTooltip = (e: React.MouseEvent<HTMLElement>, label: string, sublabel?: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      label,
      sublabel,
      x: rect.right + 12,
      y: rect.top + rect.height / 2,
    });
  };

  const hideTooltip = () => setTooltip(null);

  const groupedServerIds = new Set(folders.flatMap((f) => f.serverIds));
  const ungroupedServers = servers.filter((s) => !groupedServerIds.has(s.id));

  const renderServerItem = (server: Server) => {
    const isActive = activeServer?.id === server.id;
    const serverMentions = server.channels.reduce((sum, ch) => sum + (mentionCounts[ch.id] || 0), 0);
    const serverUnreads = server.channels.reduce((sum, ch) => sum + (unreadCounts[ch.id] || 0), 0);

    return (
      <div
        key={server.id}
        className="relative group flex items-center justify-center w-full shrink-0"
      >
        <div
          className={`absolute left-0 w-[3.5px] rounded-r-full transition-all duration-200 ${
            isActive
              ? 'h-7 ui-accent-bar opacity-100'
              : serverUnreads > 0
              ? 'h-2 bg-white/85 group-hover:h-4 opacity-100'
              : 'h-0 bg-white/75 group-hover:h-4 opacity-0 group-hover:opacity-100'
          }`}
        />

        <button
          type="button"
          draggable
          onDragStart={(e) => {
            setDraggingServerId(server.id);
            e.dataTransfer.setData('text/plain', server.id);
          }}
          onDragEnd={() => setDraggingServerId(null)}
          onDragOver={(e) => {
            if (draggingServerId && draggingServerId !== server.id) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            const srcId = draggingServerId || e.dataTransfer.getData('text/plain');
            setDraggingServerId(null);
            if (srcId && srcId !== server.id) {
              updateFolders((prev) => mergeServersIntoNewFolder(prev, srcId, server.id, 'Klasör'));
            }
          }}
          onClick={() => {
            onCloseSocialFeed?.();
            selectServer(server.id);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setFolderMenu(null);
            setServerMenu({
              server,
              x: Math.max(8, Math.min(e.clientX, window.innerWidth - 230)),
              y: Math.max(8, Math.min(e.clientY, window.innerHeight - 280)),
            });
          }}
          onMouseEnter={(e) =>
            showTooltip(
              e,
              server.name,
              notificationPrefs[server.id] === 'muted'
                ? 'Bildirimler sessize alındı'
                : serverMentions > 0
                ? `${serverMentions} yeni bahsetme`
                : serverUnreads > 0
                ? `${serverUnreads} okunmamış mesaj`
                : undefined
            )
          }
          onMouseLeave={hideTooltip}
          className={`w-11 h-11 transition-all duration-200 flex items-center justify-center font-bold text-sm overflow-hidden border shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ${
            isActive
              ? 'rounded-[15px] ui-accent-bg'
              : 'rounded-[22px] hover:rounded-[15px] bg-white/[0.06] hover:bg-white/[0.13] text-white/90 border-white/[0.08] hover:border-white/20'
          }`}
          aria-label={server.name}
        >
          {isImageAvatar(server.icon) ? (
            <img
              src={server.icon}
              alt={server.name}
              className="w-full h-full object-cover"
              draggable={false}
            />
          ) : server.icon ? (
            <span className="text-lg leading-none">{server.icon}</span>
          ) : (
            <span className="tracking-tight">{server.name.substring(0, 2).toUpperCase()}</span>
          )}
        </button>

        {notificationPrefs[server.id] === 'muted' && (
          <span
            title="Sunucu bildirimleri sessize alındı"
            className="pointer-events-none absolute -top-0.5 right-2.5 w-4 h-4 rounded-full bg-slate-800/95 text-white/65 border border-white/15 flex items-center justify-center shadow"
          >
            <BellOff className="w-2.5 h-2.5" />
          </span>
        )}

        {serverMentions > 0 && (
          <span
            className="pointer-events-none absolute -bottom-0.5 right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#0b0d14] shadow-lg"
          >
            {serverMentions > 99 ? '99+' : serverMentions}
          </span>
        )}
      </div>
    );
  };

  return (
    <nav
      className={`w-[74px] ios-glass-sidebar md:spatial-island md:rounded-[26px] pt-3.5 pb-3.5 ${
        connectedVoiceChannelId ? 'md:pb-[140px]' : 'md:pb-[84px]'
      } flex flex-col items-center shrink-0 select-none z-20`}
    >
      {/* Direct Messages / Home */}
      <div className="relative group flex items-center justify-center w-full mb-2">
        <div
          className={`absolute left-0 w-[3.5px] rounded-r-full transition-all duration-200 ${
            isDMActive
              ? 'h-7 ui-accent-bar opacity-100'
              : totalDmUnreads > 0
              ? 'h-2 bg-white/85 group-hover:h-4 opacity-100'
              : 'h-0 ui-accent-bar group-hover:h-4 opacity-0 group-hover:opacity-100'
          }`}
        />
        <button
          type="button"
          onClick={() => {
            onCloseSocialFeed?.();
            selectServer('direct-messages');
          }}
          onMouseEnter={(e) =>
            showTooltip(
              e,
              'Direkt Mesajlar',
              totalDmUnreads > 0 ? `${totalDmUnreads} okunmamış özel mesaj` : 'Özel sohbetler ve aramalar'
            )
          }
          onMouseLeave={hideTooltip}
          className={`w-11 h-11 transition-all duration-200 flex items-center justify-center border shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ${
            isDMActive
              ? 'rounded-[15px] ui-accent-bg'
              : 'rounded-[22px] hover:rounded-[15px] bg-white/[0.06] hover:bg-white/[0.14] text-white/75 hover:text-white border-white/[0.08] hover:border-white/20'
          }`}
          aria-label="Direkt Mesajlar"
        >
          <MessageCircle className="w-5 h-5" />
        </button>
        {totalDmUnreads > 0 && (
          <span
            className="pointer-events-none absolute -bottom-0.5 right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#0b0d14] shadow-lg"
          >
            {totalDmUnreads > 99 ? '99+' : totalDmUnreads}
          </span>
        )}
      </div>

      {/* Social Feed Workspace Button */}
      {onOpenSocialFeed && (
        <div className="relative group flex items-center justify-center w-full mb-2">
          <div
            className={`absolute left-0 w-[3.5px] rounded-r-full transition-all duration-200 ${
              isSocialFeedOpen
                ? 'h-7 ui-accent-bar opacity-100'
                : 'h-0 ui-accent-bar group-hover:h-4 opacity-0 group-hover:opacity-100'
            }`}
          />
          <button
            type="button"
            data-testid="nav-social-feed-btn"
            onClick={onOpenSocialFeed}
            onMouseEnter={(e) =>
              showTooltip(
                e,
                t(language, 'socialFeedNav'),
                'Gönderiler, 24s Hikayeler ve Keşfet'
              )
            }
            onMouseLeave={hideTooltip}
            className={`w-11 h-11 transition-all duration-200 flex items-center justify-center border shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ${
              isSocialFeedOpen
                ? 'rounded-[15px] bg-gradient-to-br from-rose-500 to-amber-500 text-white border-rose-300/40 shadow-lg shadow-rose-500/25'
                : 'rounded-[22px] hover:rounded-[15px] bg-white/[0.06] hover:bg-white/[0.14] text-rose-200/85 hover:text-white border-white/[0.08] hover:border-white/20'
            }`}
            aria-label={t(language, 'socialFeedNav')}
          >
            <Flame className="w-5 h-5" />
          </button>
          {socialUnreadCount > 0 && (
            <span className="pointer-events-none absolute -bottom-0.5 right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-cyan-500 text-slate-950 text-[10px] font-extrabold flex items-center justify-center ring-2 ring-[#0b0d14] shadow-lg">
              {socialUnreadCount > 99 ? '99+' : socialUnreadCount}
            </span>
          )}
        </div>
      )}

      <div className="w-7 h-[1px] bg-white/[0.08] rounded-full mb-2.5 shrink-0" />

      {/* Scrollable Server List + Server Actions */}
      <div className="flex-1 w-full overflow-y-auto no-scrollbar flex flex-col items-center gap-2.5 py-0.5">
        {folders.map((folder) => {
          const folderServers = folder.serverIds
            .map((id) => servers.find((s) => s.id === id))
            .filter((s): s is Server => Boolean(s));
          if (folderServers.length === 0) return null;
          const folderMentions = folderServers.reduce(
            (sum, srv) => sum + srv.channels.reduce((s2, ch) => s2 + (mentionCounts[ch.id] || 0), 0),
            0
          );

          if (folder.collapsed) {
            return (
              <div
                key={folder.id}
                onDragOver={(e) => {
                  if (draggingServerId) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const srcId = draggingServerId || e.dataTransfer.getData('text/plain');
                  setDraggingServerId(null);
                  if (srcId) updateFolders((prev) => moveServerToFolder(prev, srcId, folder.id));
                }}
                className="relative flex items-center justify-center w-full shrink-0"
              >
                <button
                  type="button"
                  onClick={() => updateFolders((prev) => toggleFolderCollapsed(prev, folder.id))}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setServerMenu(null);
                    setFolderMenu({
                      folder,
                      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 230)),
                      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 260)),
                    });
                  }}
                  onMouseEnter={(e) => showTooltip(e, folder.name, `${folderServers.length} sunucu`)}
                  onMouseLeave={hideTooltip}
                  style={{ borderColor: `${folder.color}66`, backgroundColor: `${folder.color}22` }}
                  className="w-11 h-11 rounded-2xl border p-1.5 grid grid-cols-2 gap-0.5 items-center justify-center hover:brightness-110 transition"
                  aria-label={`Klasör: ${folder.name}`}
                >
                  {folderServers.slice(0, 4).map((srv) => (
                    <div
                      key={srv.id}
                      className="w-full h-full rounded bg-black/40 flex items-center justify-center text-[9px] text-white/90 overflow-hidden"
                    >
                      {srv.icon && !isImageAvatar(srv.icon) ? srv.icon : srv.name.slice(0, 1).toUpperCase()}
                    </div>
                  ))}
                </button>
                {folderMentions > 0 && (
                  <span className="pointer-events-none absolute -bottom-0.5 right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#0b0d14] shadow-lg">
                    {folderMentions > 99 ? '99+' : folderMentions}
                  </span>
                )}
              </div>
            );
          }

          return (
            <div
              key={folder.id}
              onDragOver={(e) => {
                if (draggingServerId) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                const srcId = draggingServerId || e.dataTransfer.getData('text/plain');
                setDraggingServerId(null);
                if (srcId) updateFolders((prev) => moveServerToFolder(prev, srcId, folder.id));
              }}
              style={{ borderColor: `${folder.color}45`, backgroundColor: `${folder.color}12` }}
              className="w-[58px] rounded-2xl border py-1.5 flex flex-col items-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() => updateFolders((prev) => toggleFolderCollapsed(prev, folder.id))}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setServerMenu(null);
                  setFolderMenu({
                    folder,
                    x: Math.max(8, Math.min(e.clientX, window.innerWidth - 230)),
                    y: Math.max(8, Math.min(e.clientY, window.innerHeight - 260)),
                  });
                }}
                onMouseEnter={(e) => showTooltip(e, folder.name, 'Daraltmak için tıkla')}
                onMouseLeave={hideTooltip}
                className="w-8 h-6 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center transition"
                aria-label={`${folder.name} klasörünü daralt`}
              >
                <FolderOpen className="w-3.5 h-3.5" style={{ color: folder.color }} />
              </button>
              {folderServers.map(renderServerItem)}
            </div>
          );
        })}

        {ungroupedServers.map(renderServerItem)}

        <div className="w-7 h-[1px] bg-white/[0.08] rounded-full my-0.5 shrink-0" />

        {/* Create Server */}
        <div className="relative flex items-center justify-center w-full shrink-0">
          <button
            onClick={onOpenCreateServer}
            onMouseEnter={(e) => showTooltip(e, 'Sunucu Oluştur', 'Yeni bir topluluk başlat')}
            onMouseLeave={hideTooltip}
            className="w-11 h-11 rounded-[22px] hover:rounded-[15px] transition-all duration-200 flex items-center justify-center bg-white/[0.04] hover:bg-emerald-500/20 text-emerald-400/90 hover:text-emerald-300 border border-white/[0.07] hover:border-emerald-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
            aria-label="Sunucu Oluştur"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        {/* Explore & Dedicated Servers */}
        <div className="relative flex items-center justify-center w-full shrink-0">
          <button
            onClick={onOpenExplore}
            onMouseEnter={(e) =>
              showTooltip(
                e,
                'Sunucuları Keşfet',
                servers.length === 0 ? 'Katılmak için topluluklara göz at!' : 'Topluluklar & Dedicated odalar'
              )
            }
            onMouseLeave={hideTooltip}
            className={`w-11 h-11 rounded-[22px] hover:rounded-[15px] transition-all duration-200 flex items-center justify-center border shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${
              servers.length === 0
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-400/50 shadow-[0_0_16px_rgba(16,185,129,0.3)]'
                : 'bg-white/[0.04] hover:bg-indigo-500/20 text-white/65 hover:text-indigo-300 border-white/[0.07] hover:border-indigo-400/35'
            }`}
            aria-label="Keşfet & Dedicated Sunucular"
          >
            <Compass className="w-5 h-5" />
          </button>
          {servers.length === 0 && (
            <span className="pointer-events-none absolute -top-0.5 right-2.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0b0d14] animate-pulse" />
          )}
        </div>
      </div>

      {/* Bottom-Pinned Utility Section */}
      {!isInstalledApp && (
        <div className="w-full pt-2.5 mt-2 border-t border-white/[0.07] flex flex-col items-center shrink-0">
          <button
            onClick={onOpenDownload}
            onMouseEnter={(e) => showTooltip(e, 'Masaüstü Uygulaması', 'Windows & macOS uygulamasını indir')}
            onMouseLeave={hideTooltip}
            className="w-11 h-11 rounded-[22px] hover:rounded-[15px] transition-all duration-200 flex items-center justify-center bg-sky-500/10 hover:bg-sky-500/25 text-sky-400 hover:text-sky-200 border border-sky-400/20 hover:border-sky-400/45 shadow-[0_4px_14px_-4px_rgba(56,189,248,0.25)]"
            aria-label="Masaüstü Uygulamasını İndir"
          >
            <Download className="w-[18px] h-[18px]" />
          </button>
        </div>
      )}

      {/* Server Right-Click Notification Context Menu */}
      {serverMenu &&
        createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ left: serverMenu.x, top: serverMenu.y }}
            className="fixed z-[9999] w-52 rounded-2xl bg-[#13151d]/95 border border-white/15 shadow-2xl backdrop-blur-2xl p-1.5 text-xs text-white animate-fade-in"
          >
            <div className="px-2.5 py-1.5 border-b border-white/10 mb-1 flex items-center justify-between gap-2">
              <span className="font-bold truncate">{serverMenu.server.name}</span>
              <span className="text-[10px] text-white/45 shrink-0">Bildirimler</span>
            </div>
            {(
              [
                { id: 'all', label: 'Tüm Mesajlar', icon: Bell },
                { id: 'mentions', label: 'Sadece @Bahsetmeler', icon: Bell },
                { id: 'muted', label: 'Sunucuyu Sessize Al', icon: BellOff },
              ] as Array<{ id: NotificationLevel; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((opt) => {
              const current = notificationPrefs[serverMenu.server.id] || 'all';
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTargetNotificationPref(serverMenu.server.id, opt.id);
                    setServerMenu(null);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl transition text-left ${
                    current === opt.id
                      ? 'bg-red-500/20 text-white font-semibold border border-red-400/30'
                      : 'hover:bg-white/10 text-white/80'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 text-white/70" />
                    <span>{opt.label}</span>
                  </span>
                  {current === opt.id && <span className="w-1.5 h-1.5 rounded-full bg-red-400" />}
                </button>
              );
            })}

            <div className="px-2.5 py-1 mt-1 border-t border-white/10 text-[11px] font-bold uppercase tracking-wider text-white/50">
              {t(language, 'foldersLabel')}
            </div>
            <button
              type="button"
              onClick={async () => {
                const srvId = serverMenu.server.id;
                setServerMenu(null);
                const name = await appPrompt({
                  title: 'Yeni Sunucu Klasörü',
                  message: 'Sunucu klasörü adını girin:',
                  defaultValue: 'Oyunlar',
                  placeholder: 'Örn. Oyunlar, İş, Topluluk',
                });
                if (name && name.trim()) {
                  updateFolders((prev) => createServerFolder(prev, name.trim(), srvId));
                }
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-emerald-300 text-left transition"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>{t(language, 'newFolderAction')}</span>
            </button>
            {folders.map((folder) => {
              const inFolder = folder.serverIds.includes(serverMenu.server.id);
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    updateFolders((prev) => toggleServerInFolder(prev, folder.id, serverMenu.server.id));
                    setServerMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-white/80 text-left transition"
                >
                  <span className="flex items-center gap-2 truncate">
                    {inFolder ? (
                      <FolderMinus className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : (
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color }} />
                    )}
                    <span className="truncate">
                      {inFolder ? `"${folder.name}" Klasöründen Çıkar` : `"${folder.name}" Klasörüne Ekle`}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>,
          document.body
        )}

      {/* Portal Tooltip (never clipped by overflow or backdrop-filter) */}
      {tooltip &&
        createPortal(
          <div
            style={{ left: tooltip.x, top: tooltip.y }}
            className="pointer-events-none fixed -translate-y-1/2 z-[9999] px-3 py-1.5 rounded-xl bg-[#13151d]/95 border border-white/15 shadow-2xl backdrop-blur-xl whitespace-nowrap"
          >
            <div className="text-xs font-bold text-white leading-tight">{tooltip.label}</div>
            {tooltip.sublabel && (
              <div className="text-[10px] text-white/50 mt-0.5 leading-tight">{tooltip.sublabel}</div>
            )}
          </div>,
          document.body
        )}

      {/* Folder Rename / Color / Dissolve Menu */}
      {folderMenu &&
        createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ left: folderMenu.x, top: folderMenu.y }}
            className="fixed z-[9999] w-52 rounded-2xl bg-[#13151d]/95 border border-white/15 shadow-2xl backdrop-blur-2xl p-2 text-xs text-white space-y-2"
          >
            <div className="font-bold text-white/90 truncate px-1">{folderMenu.folder.name}</div>
            <div className="flex items-center gap-1.5 px-1">
              {DEFAULT_FOLDER_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    updateFolders((prev) => renameOrRecolorFolder(prev, folderMenu.folder.id, { color: hex }));
                    setFolderMenu(null);
                  }}
                  style={{ backgroundColor: hex }}
                  className={`w-5 h-5 rounded-full border transition ${
                    folderMenu.folder.color === hex ? 'border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={async () => {
                const fld = folderMenu.folder;
                setFolderMenu(null);
                const nextName = await appPrompt({
                  title: 'Klasörü Yeniden Adlandır',
                  message: 'Yeni klasör adı:',
                  defaultValue: fld.name,
                });
                if (nextName && nextName.trim()) {
                  updateFolders((prev) => renameOrRecolorFolder(prev, fld.id, { name: nextName.trim() }));
                }
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-left text-white/85 transition"
            >
              Adını Değiştir
            </button>
            <button
              type="button"
              onClick={() => {
                updateFolders((prev) => removeServerFolder(prev, folderMenu.folder.id));
                setFolderMenu(null);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-left text-rose-300 flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Klasörü Dağıt</span>
            </button>
          </div>,
          document.body
        )}
    </nav>
  );
};
