import React, { useEffect, useRef, useState } from 'react';
import {
  Gamepad2,
  Headphones,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Settings,
  Shield,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useNetworkPing } from '../../context/NetworkMetricsContext';
import { QUICK_STATUS_PRESETS, STATUS_EXPIRY_KEY, computeStatusExpiryTimestamp } from '../../utils/statusExpiry';
import type { Channel, GroupDmRoom, User } from '../../types';
import { StatusIndicator } from '../StatusIndicator';
import { AvatarView } from '../AvatarView';

interface ChannelSidebarMobileProfileBarProps {
  onOpenStore: () => void;
  onOpenAdminDashboard: () => void;
  onOpenProfile: (user: User) => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onOpenActivityModal: () => void;
}

const getStatusMeta = (status?: string) => {
  switch (status) {
    case 'idle':
      return { label: 'Boşta', text: 'text-amber-300' };
    case 'dnd':
      return { label: 'Rahatsız Etme', text: 'text-red-300' };
    case 'offline':
      return { label: 'Görünmez', text: 'text-slate-400' };
    default:
      return { label: 'Çevrimiçi', text: 'text-emerald-300' };
  }
};

export const ChannelSidebarMobileProfileBar: React.FC<ChannelSidebarMobileProfileBarProps> = ({
  onOpenStore,
  onOpenAdminDashboard,
  onOpenProfile,
  onOpenAuth,
  onOpenSettings,
  onOpenActivityModal,
}) => {
  const { currentUser, isAuthenticated, logout } = useAuth();
  const { activeServer, groupDms } = useChat();
  const { connectedVoiceChannelId, leaveVoiceChannel, isMuted, isDeafened, isSpeaking, toggleMute, toggleDeafen } =
    useVoice();
  const { openDiagnostics, storeSettings, updateProfileDetails } = useWorkspace();
  const ping = useNetworkPing();

  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const [customStatusInput, setCustomStatusInput] = useState(currentUser?.statusMessage || '');
  const statusMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCustomStatusInput(currentUser?.statusMessage || '');
  }, [currentUser?.statusMessage]);

  useEffect(() => {
    if (!isStatusMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (statusMenuRef.current && !statusMenuRef.current.contains(e.target as Node)) {
        setIsStatusMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [isStatusMenuOpen]);

  const connectedVoiceChannel: Channel | undefined = activeServer?.channels.find(
    (c) => c.id === connectedVoiceChannelId
  );
  const connectedGroupVoice: GroupDmRoom | undefined = groupDms.find(
    (g) => (g.voiceChannelId || `voice-${g.id}`) === connectedVoiceChannelId
  );
  const currentStatusMeta = getStatusMeta(currentUser?.status);

  return (
    <>
      {/* Connected Voice Capsule (Mobile drawer only; desktop uses FloatingUserPod) */}
      {(connectedVoiceChannel || connectedGroupVoice) && (
        <div
          onClick={openDiagnostics}
          className="md:hidden mx-3 mb-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-between gap-2 cursor-pointer transition group"
          title="Bağlantı ve Ağ Teşhisi Detaylarını Aç"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse shrink-0" />
            <span className="text-xs font-semibold text-emerald-300 truncate">
              {connectedVoiceChannel?.name || connectedGroupVoice?.name}
            </span>
            <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded-md font-mono font-bold shrink-0">
              {ping}ms
            </span>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              leaveVoiceChannel();
            }}
            className="w-6 h-6 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-400 hover:text-white flex items-center justify-center transition shrink-0"
            title="Ses Odasından Ayrıl"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* LICENSE & DEDICATED SERVER STORE BUTTON (Hidden when store is closed) */}
      {(storeSettings?.isOpen ?? true) && (
        <button
          onClick={onOpenStore}
          className="mx-3 mb-2 px-3 py-2 rounded-2xl shrink-0 ui-accent-soft border hover:brightness-110 text-white font-semibold text-xs flex items-center justify-between transition group cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 opacity-90 group-hover:scale-110 transition" />
            <span>Lisans Mağazası</span>
          </div>
          <span className="text-[10px] bg-black/25 text-white/90 border border-white/15 px-2 py-0.5 rounded-full font-mono font-bold">
            ₺{currentUser?.walletBalance ?? 1000}
          </span>
        </button>
      )}

      {/* EXCLUSIVE ADMIN CONSOLE BUTTON (Shown only if role is admin) */}
      {currentUser?.role === 'admin' && (
        <button
          onClick={onOpenAdminDashboard}
          className="mx-3 mb-2 px-3 py-2 rounded-2xl shrink-0 bg-white/[0.04] hover:bg-amber-500/15 border border-white/10 hover:border-amber-500/30 text-amber-300/90 font-semibold text-xs flex items-center justify-between transition group cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition" />
            <span>Sistem Yönetimi</span>
          </div>
          <span className="text-[10px] text-amber-400/70 group-hover:translate-x-0.5 transition">→</span>
        </button>
      )}

      {/* iOS Profile Bar (Mobile drawer only; desktop renders FloatingUserPod across nav columns) */}
      <footer ref={statusMenuRef} className="md:hidden relative p-2.5 border-t border-white/[0.08] bg-black/40 flex flex-col gap-2 shrink-0">
        {isStatusMenuOpen && isAuthenticated && (
          <div className="absolute bottom-full left-2 right-2 mb-2 z-50 rounded-2xl bg-[#161822]/95 border border-white/15 p-3 shadow-2xl backdrop-blur-2xl space-y-2.5 animate-slide-up">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">Durumunu Değiştir</span>
              <span className={`text-[10px] font-semibold ${currentStatusMeta.text}`}>{currentStatusMeta.label}</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'online' as const, label: 'Çevrimiçi', desc: 'Aktif' },
                { id: 'idle' as const, label: 'Boşta', desc: 'Uzakta' },
                { id: 'dnd' as const, label: 'Rahatsız Etme', desc: 'Sessiz' },
                { id: 'offline' as const, label: 'Görünmez', desc: 'Gizli' },
              ].map((opt) => {
                const isSelected = (currentUser?.status || 'online') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      updateProfileDetails({ status: opt.id });
                      setIsStatusMenuOpen(false);
                    }}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-left transition border ${
                      isSelected
                        ? 'bg-white/15 border-white/25 text-white'
                        : 'bg-white/[0.04] border-white/[0.06] text-white/75 hover:bg-white/10'
                    }`}
                  >
                    <StatusIndicator status={opt.id} size="sm" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold truncate">{opt.label}</div>
                      <div className="text-[11px] text-white/50 truncate">{opt.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_STATUS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    const expiresAt = computeStatusExpiryTimestamp(preset.durationPreset);
                    try {
                      if (expiresAt) localStorage.setItem(STATUS_EXPIRY_KEY, String(expiresAt));
                      else localStorage.removeItem(STATUS_EXPIRY_KEY);
                    } catch {}
                    setCustomStatusInput(preset.statusMessage);
                    updateProfileDetails({
                      status: preset.status,
                      statusMessage: preset.statusMessage,
                    });
                    setIsStatusMenuOpen(false);
                  }}
                  className="px-2 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/[0.06] text-left text-[11px] font-semibold text-white/80 hover:text-white truncate transition"
                  title={preset.label}
                >
                  {preset.statusMessage}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateProfileDetails({ statusMessage: customStatusInput.trim() });
                setIsStatusMenuOpen(false);
              }}
              className="pt-2 border-t border-white/10 space-y-1.5"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={50}
                  value={customStatusInput}
                  onChange={(e) => setCustomStatusInput(e.target.value)}
                  placeholder="Durum mesajı yaz..."
                  className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold transition shrink-0"
                >
                  Kaydet
                </button>
              </div>
              {currentUser?.statusMessage && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomStatusInput('');
                    updateProfileDetails({ statusMessage: '' });
                    setIsStatusMenuOpen(false);
                  }}
                  className="w-full text-[10px] text-white/40 hover:text-white/80 text-right transition"
                >
                  Durum mesajını temizle
                </button>
              )}
            </form>
          </div>
        )}

        <div className="flex items-center justify-between gap-1.5">
          <div
            onClick={isAuthenticated && currentUser ? () => onOpenProfile(currentUser) : onOpenAuth}
            className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-white/[0.08] cursor-pointer transition min-w-0 flex-1 group"
            title={isAuthenticated ? 'Profilimi Görüntüle ve Düzenle' : 'Giriş Yap'}
          >
            <div className="relative shrink-0">
              <div
                className={`w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-base transition-all overflow-hidden ${
                  isSpeaking ? 'ios-halo-subtle' : ''
                }`}
              >
                <AvatarView avatar={currentUser?.avatar} alt={currentUser?.username} fallback="🎮" />
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isAuthenticated) setIsStatusMenuOpen((p) => !p);
                }}
                title={`Durum: ${currentStatusMeta.label} (Değiştirmek için tıkla)`}
                className="absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-black shadow hover:scale-125 transition-transform flex items-center justify-center"
              >
                <StatusIndicator status={currentUser?.status || 'online'} size="sm" />
              </button>
            </div>

            <div className="leading-tight min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                <span className="truncate group-hover:text-blue-400 transition">
                  {currentUser?.username || 'Giriş Yap'}
                </span>
                {currentUser?.role === 'admin' ? (
                  <span className="text-[9px] bg-amber-500/20 text-amber-300 font-bold px-1.5 py-0.2 rounded border border-amber-500/30 shrink-0">
                    ADMIN
                  </span>
                ) : (
                  <span className="text-[9px] bg-blue-500/20 text-blue-300 font-medium px-1.5 py-0.2 rounded border border-blue-500/30 shrink-0">
                    Üye
                  </span>
                )}
              </div>
              <div className="text-[10px] text-white/50 truncate font-medium">
                {currentUser?.statusMessage || currentStatusMeta.label}
              </div>
            </div>
          </div>

          {isAuthenticated ? (
            <button
              onClick={logout}
              className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/[0.05] hover:bg-rose-500/20 text-white/50 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 transition shrink-0"
              title="Çıkış Yap"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={onOpenAuth}
              className="w-7 h-7 rounded-lg flex items-center justify-center bg-blue-500/20 hover:bg-blue-500 text-blue-300 hover:text-white border border-blue-500/30 transition shrink-0"
              title="Giriş Yap / Kaydol"
            >
              <LogIn className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-1 bg-white/[0.04] p-1 rounded-xl border border-white/[0.06]">
          <button
            type="button"
            onClick={toggleMute}
            className={`flex-1 h-7 rounded-lg flex items-center justify-center transition ${
              isMuted
                ? 'bg-red-500/25 text-red-400 border border-red-500/30'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`}
            title={isMuted ? 'Mikrofonu Aç' : 'Sustur'}
            aria-label={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Sustur'}
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={toggleDeafen}
            className={`flex-1 h-7 rounded-lg flex items-center justify-center transition ${
              isDeafened
                ? 'bg-red-500/25 text-red-400 border border-red-500/30'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`}
            title={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}
            aria-label={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}
          >
            <Headphones className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenActivityModal}
            className={`flex-1 h-7 rounded-lg flex items-center justify-center transition ${
              currentUser?.activity
                ? 'bg-purple-600/30 text-purple-300 border border-purple-500/40 animate-pulse'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`}
            title="Oyun / Aktivite Durumunu Ayarla"
            aria-label="Oyun veya Aktivite Durumunu Ayarla"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex-1 h-7 rounded-lg flex items-center justify-center text-white/70 hover:bg-white/10 hover:text-white transition"
            title="Ayarlar"
            aria-label="Ayarlar"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>
    </>
  );
};
