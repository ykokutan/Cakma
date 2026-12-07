import React, { useEffect, useState } from 'react';
import { Minus, Square, Copy, X, Search, Volume2, HelpCircle, ChevronLeft, ChevronRight, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { t } from '../utils/i18n';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useNetworkPing, useNetworkConnectionState } from '../context/NetworkMetricsContext';
import { getToastHistory, subscribeToastHistory } from '../utils/appDialogs';

interface WindowTitleBarProps {
  onOpenQuickSwitcher?: () => void;
  onOpenShortcuts?: () => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  onOpenNotifications?: () => void;
}

export const WindowTitleBar: React.FC<WindowTitleBarProps> = ({
  onOpenQuickSwitcher,
  onOpenShortcuts,
  canGoBack = false,
  canGoForward = false,
  onGoBack,
  onGoForward,
  onOpenNotifications,
}) => {
  const { isAuthenticated, language } = useAuth();
  const { activeServer, activeChannel, servers, selectServer, selectChannel } = useChat();
  const { connectedVoiceChannelId, voiceTransportMode } = useVoice();
  const { setIsDiagnosticsOpen } = useWorkspace();
  const ping = useNetworkPing();
  const connectionState = useNetworkConnectionState();
  const [isMaximized, setIsMaximized] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState<number>(
    () => getToastHistory().filter((n) => !n.read).length
  );

  useEffect(() => {
    return subscribeToastHistory((items) => {
      setUnreadNotifs(items.filter((n) => !n.read).length);
    });
  }, []);

  const activeVoiceServer = connectedVoiceChannelId
    ? servers.find((s) => s.channels.some((c) => c.id === connectedVoiceChannelId))
    : undefined;
  const activeVoiceChannel = activeVoiceServer?.channels.find((c) => c.id === connectedVoiceChannelId);
  const activeVoiceChannelName = activeVoiceChannel?.name;

  const isTauri =
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window ||
      window.location.hostname === 'tauri.localhost' ||
      window.location.protocol === 'tauri:');

  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const win = getCurrentWindow();
        setIsMaximized(await win.isMaximized());
        unlisten = await win.onResized(async () => {
          try {
            setIsMaximized(await win.isMaximized());
          } catch {}
        });
      } catch {}
    })();
    return () => {
      if (unlisten) unlisten();
    };
  }, [isTauri]);

  if (!isTauri && !isAuthenticated) return null;

  const handleMinimize = async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().minimize();
    } catch {}
  };

  const handleToggleMaximize = async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();
      await win.toggleMaximize();
      setIsMaximized(await win.isMaximized());
    } catch {}
  };

  const handleClose = async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().close();
    } catch {}
  };

  return (
    <div
      data-tauri-drag-region={isTauri ? true : undefined}
      onDoubleClick={isTauri ? handleToggleMaximize : undefined}
      className={`${
        isTauri ? 'h-9 flex' : 'hidden md:flex h-10'
      } w-full shrink-0 items-center justify-between px-3.5 bg-transparent select-none z-50`}
    >
      {/* Left: Brand & Active Location */}
      <div data-tauri-drag-region={isTauri ? true : undefined} className="flex items-center gap-2 min-w-0">
        <img
          src="/app-icon.png"
          alt="Çakma"
          className="w-4 h-4 rounded-[5px] shadow-sm shrink-0 pointer-events-none object-cover ring-1 ring-white/15"
          draggable={false}
        />
        <span
          data-tauri-drag-region={isTauri ? true : undefined}
          className="text-[11px] font-bold text-white/90 tracking-tight pointer-events-none"
        >
          Çakma
        </span>
        {isAuthenticated && (onGoBack || onGoForward) && (
          <div className="hidden md:flex items-center gap-0.5 ml-1">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={onGoBack}
              title={`${t(language, 'prevChannelLabel')} (Alt+←)`}
              aria-label={t(language, 'prevChannelLabel')}
              className="w-6 h-6 rounded-lg hover:bg-white/10 disabled:opacity-30 text-white/70 hover:text-white flex items-center justify-center transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canGoForward}
              onClick={onGoForward}
              title={`${t(language, 'nextChannelLabel')} (Alt+→)`}
              aria-label={t(language, 'nextChannelLabel')}
              className="w-6 h-6 rounded-lg hover:bg-white/10 disabled:opacity-30 text-white/70 hover:text-white flex items-center justify-center transition"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {isAuthenticated && activeServer && (
          <button
            type="button"
            onClick={onOpenQuickSwitcher}
            title="Hızlı Geçiş ile konumu değiştir (Ctrl+K)"
            className="hidden sm:flex items-center gap-1.5 text-[10px] text-white/55 hover:text-white spatial-capsule px-2.5 py-0.5 rounded-full truncate max-w-[260px] transition cursor-pointer"
          >
            <span className="truncate font-medium text-white/75">{activeServer.name}</span>
            {activeChannel && (
              <>
                <span className="text-white/25">/</span>
                <span className="truncate text-white/90 font-semibold">#{activeChannel.name}</span>
              </>
            )}
          </button>
        )}
        {isAuthenticated &&
          connectedVoiceChannelId &&
          activeChannel?.id !== connectedVoiceChannelId &&
          activeVoiceServer &&
          activeVoiceChannel && (
            <button
              type="button"
              onClick={() => {
                selectServer(activeVoiceServer.id);
                selectChannel(activeVoiceChannel.id);
              }}
              title="Aktif ses odasına dön"
              aria-label={`${activeVoiceChannelName || 'Ses Odası'} ${voiceTransportMode === 'sfu' ? 'SFU' : 'P2P'} — Aktif ses odasına dön`}
              className="hidden lg:inline-flex items-center gap-1.5 text-[10px] text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/25 px-2.5 py-0.5 rounded-full max-w-[190px] transition cursor-pointer backdrop-blur-md"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <Volume2 className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate font-semibold">{activeVoiceChannelName || 'Ses Odası'}</span>
              <span className="text-[9px] font-mono uppercase px-1 rounded bg-emerald-500/20 text-emerald-200 shrink-0">
                {voiceTransportMode === 'sfu' ? 'SFU' : 'P2P'}
              </span>
            </button>
          )}
      </div>

      {/* Center: Spotlight Quick Switcher Capsule */}
      {isAuthenticated && onOpenQuickSwitcher && (
        <button
          type="button"
          onClick={onOpenQuickSwitcher}
          className="hidden md:flex items-center justify-between gap-4 min-w-[210px] px-3.5 py-1 rounded-full spatial-capsule hover:brightness-110 text-[10px] text-white/60 hover:text-white transition"
          title="Hızlı Geçiş (Ctrl+K)"
        >
          <span className="flex items-center gap-1.5">
            <Search className="w-3 h-3 text-white/55" />
            <span>Hızlı Geçiş</span>
          </span>
          <kbd className="px-1.5 py-0.2 rounded bg-white/10 text-[9px] text-white/55 font-mono">Ctrl+K</kbd>
        </button>
      )}

      {/* Right: Ping, Shortcuts & Tauri Window Controls */}
      <div className="flex items-center gap-1 shrink-0">
        {isAuthenticated && (
          <button
            type="button"
            onClick={() => setIsDiagnosticsOpen(true)}
            title="Ağ Teşhisi & Bağlantı İstatistikleri"
            aria-label={`${
              connectionState === 'reconnecting'
                ? 'Yeniden bağlanıyor...'
                : connectionState === 'disconnected'
                ? 'Çevrimdışı'
                : `${ping}ms`
            } — Ağ Teşhisi ve Bağlantı İstatistikleri`}
            className={`hidden sm:inline-flex items-center gap-1.5 mr-1 px-2 py-0.5 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.1] text-[10px] font-mono transition ${
              connectionState !== 'connected'
                ? 'text-rose-300'
                : ping < 60
                ? 'text-emerald-300'
                : ping < 130
                ? 'text-amber-300'
                : 'text-rose-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                connectionState !== 'connected'
                  ? 'bg-rose-400 animate-pulse'
                  : ping < 60
                  ? 'bg-emerald-400'
                  : ping < 130
                  ? 'bg-amber-400'
                  : 'bg-rose-400'
              }`}
            />
            <span>
              {connectionState === 'reconnecting'
                ? 'Yeniden bağlanıyor...'
                : connectionState === 'disconnected'
                ? 'Çevrimdışı'
                : `${ping}ms`}
            </span>
          </button>
        )}
        {isAuthenticated && onOpenNotifications && (
          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative hidden sm:flex w-6 h-6 mr-0.5 rounded-lg hover:bg-white/10 text-white/55 hover:text-white items-center justify-center transition"
            title={t(language, 'notifHistoryTitle')}
            aria-label={t(language, 'notifHistoryTitle')}
          >
            <Bell className="w-3.5 h-3.5" />
            {unreadNotifs > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>
        )}
        {isAuthenticated && onOpenShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="hidden sm:flex w-6 h-6 mr-1 rounded-lg hover:bg-white/10 text-white/55 hover:text-white items-center justify-center transition"
            title="Klavye Kısayolları (Ctrl+/)"
            aria-label="Klavye Kısayolları"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        )}
        {isTauri && (
          <>
            <button
              type="button"
              onClick={handleMinimize}
              className="w-7 h-6 rounded-lg hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition"
              title="Küçült"
              aria-label="Pencereyi Küçült"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleToggleMaximize}
              className="w-7 h-6 rounded-lg hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition"
              title={isMaximized ? 'Önceki Boyut' : 'Ekranı Kapla'}
              aria-label={isMaximized ? 'Pencereyi Önceki Boyuta Getir' : 'Pencereyi Ekranı Kapla'}
            >
              {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="w-7 h-6 rounded-lg hover:bg-rose-500/80 text-white/60 hover:text-white flex items-center justify-center transition"
              title="Kapat (Sistem Tepsisine Küçült)"
              aria-label="Pencereyi Kapat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
