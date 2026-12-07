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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useNetworkPing } from '../context/NetworkMetricsContext';
import { AvatarView } from './AvatarView';
import { StatusIndicator } from './StatusIndicator';
import { ActivitySelectorModal } from './ActivitySelectorModal';
import { User } from '../types';
import {
  QUICK_STATUS_PRESETS,
  STATUS_EXPIRY_KEY,
  computeStatusExpiryTimestamp,
} from '../utils/statusExpiry';
import {
  loadSavedAccounts,
  removeSavedAccount,
  activateSavedAccountSession,
  type SavedAccountSession,
} from '../utils/accountSwitcherStore';

interface FloatingUserPodProps {
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onOpenProfile: (user: User) => void;
  collapsed?: boolean;
}

const STATUS_META = {
  online: { label: 'Çevrimiçi', text: 'text-emerald-300' },
  idle: { label: 'Boşta', text: 'text-amber-300' },
  dnd: { label: 'Rahatsız Etme', text: 'text-rose-300' },
  offline: { label: 'Görünmez', text: 'text-slate-400' },
} as const;

export const FloatingUserPod: React.FC<FloatingUserPodProps> = ({
  onOpenSettings,
  onOpenAuth,
  onOpenProfile,
  collapsed = false,
}) => {
  const { currentUser, isAuthenticated, logout } = useAuth();
  const { servers, groupDms, selectServer, selectChannel } = useChat();
  const { isMuted, isDeafened, isSpeaking, toggleMute, toggleDeafen, connectedVoiceChannelId, leaveVoiceChannel } = useVoice();
  const { updateProfileDetails, updateUserActivity } = useWorkspace();
  const ping = useNetworkPing();

  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [customStatusInput, setCustomStatusInput] = useState('');
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountSession[]>(() => loadSavedAccounts());
  const podRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isStatusMenuOpen) {
      setSavedAccounts(loadSavedAccounts());
    }
  }, [isStatusMenuOpen, currentUser?.username]);

  useEffect(() => {
    setCustomStatusInput(currentUser?.statusMessage || '');
  }, [currentUser?.statusMessage]);

  useEffect(() => {
    if (!isStatusMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (podRef.current && !podRef.current.contains(e.target as Node)) {
        setIsStatusMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsStatusMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [isStatusMenuOpen]);

  const currentStatus = (currentUser?.status || 'online') as keyof typeof STATUS_META;
  const currentStatusMeta = STATUS_META[currentStatus] || STATUS_META.online;

  const connectedVoiceServer = servers.find((s) =>
    s.channels.some((c) => c.id === connectedVoiceChannelId)
  );
  const connectedVoiceChannel = connectedVoiceServer?.channels.find(
    (c) => c.id === connectedVoiceChannelId
  );
  const connectedGroupVoice = groupDms.find(
    (g) => (g.voiceChannelId || `voice-${g.id}`) === connectedVoiceChannelId
  );
  const voiceRoomLabel = connectedVoiceChannel?.name || connectedGroupVoice?.name;

  if (collapsed) {
    return (
      <div
        ref={podRef}
        className="hidden md:flex flex-col items-center gap-1.5 spatial-capsule rounded-[22px] p-1.5 animate-capsule-pop"
      >
        {voiceRoomLabel && (
          <button
            type="button"
            onClick={leaveVoiceChannel}
            title={`Ses bağlantısını kes (${voiceRoomLabel} · ${ping}ms)`}
            aria-label="Ses odasından ayrıl"
            className="w-9 h-7 rounded-xl bg-emerald-500/20 hover:bg-rose-500/25 border border-emerald-400/35 hover:border-rose-400/40 text-emerald-300 hover:text-rose-200 flex items-center justify-center transition"
          >
            <Radio className="w-3.5 h-3.5 animate-pulse" />
          </button>
        )}
        <button
          type="button"
          onClick={isAuthenticated && currentUser ? () => onOpenProfile(currentUser) : onOpenAuth}
          title={currentUser?.username || 'Giriş Yap'}
          aria-label="Profil"
          className="relative w-10 h-10 rounded-full hover:scale-105 transition-transform"
        >
          <div
            className={`w-10 h-10 rounded-full bg-white/10 flex items-center justify-center overflow-hidden ${
              isSpeaking ? 'ios-halo-subtle' : ''
            }`}
          >
            <AvatarView avatar={currentUser?.avatar} alt={currentUser?.username} fallback="🎮" />
          </div>
          <StatusIndicator
            status={currentUser?.status || 'online'}
            size="sm"
            className="absolute -bottom-0.5 -right-0.5 ring-2 ring-[#0b0d14]"
          />
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleMute}
            title={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Sustur'}
            aria-label={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Sustur'}
            className={`w-7 h-7 rounded-xl flex items-center justify-center transition ${
              isMuted ? 'bg-rose-500/25 text-rose-300' : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Ayarlar"
            aria-label="Ayarlar"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-white/70 hover:bg-white/10 hover:text-white transition"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={podRef}
      className="hidden md:flex relative flex-col spatial-capsule rounded-[22px] overflow-visible animate-capsule-pop"
    >
      {/* Quick Status Popover */}
      {isStatusMenuOpen && isAuthenticated && (
        <div className="absolute bottom-full left-0 right-0 mb-2.5 z-50 rounded-2xl spatial-popover p-3 space-y-2.5 animate-capsule-pop">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/55">
              Durum &amp; Oturum
            </span>
            <span className={`text-[10px] font-semibold ${currentStatusMeta.text}`}>
              {currentStatusMeta.label}
            </span>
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
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left transition border ${
                    isSelected
                      ? 'ui-accent-soft text-white'
                      : 'bg-white/[0.04] border-white/[0.06] text-white/75 hover:bg-white/10'
                  }`}
                >
                  <StatusIndicator status={opt.id} size="sm" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold truncate">{opt.label}</div>
                    <div className="text-[10px] text-white/45 truncate">{opt.desc}</div>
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
                className="px-2 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/[0.06] text-left text-[11px] font-medium text-white/80 hover:text-white truncate transition"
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
                className="flex-1 min-w-0 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-white/35 focus:outline-none ui-focus-accent"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-xl ui-accent-bg text-[11px] font-semibold transition shrink-0"
              >
                Kaydet
              </button>
            </div>
            <div className="flex items-center justify-between pt-0.5">
              {currentUser?.statusMessage ? (
                <button
                  type="button"
                  onClick={() => {
                    setCustomStatusInput('');
                    updateProfileDetails({ statusMessage: '' });
                    setIsStatusMenuOpen(false);
                  }}
                  className="text-[10px] text-white/45 hover:text-white/80 transition"
                >
                  Mesajı temizle
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  setIsStatusMenuOpen(false);
                  logout();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-300 hover:text-rose-200 transition"
              >
                <LogOut className="w-3 h-3" />
                <span>Çıkış Yap</span>
              </button>
            </div>
          </form>

          {/* Multi-Account Token Switcher */}
          <div className="pt-2 border-t border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/45">
              <span>Kayıtlı Hesaplar ({savedAccounts.length}/5)</span>
              <button
                type="button"
                onClick={() => {
                  setIsStatusMenuOpen(false);
                  logout();
                  onOpenAuth();
                }}
                className="text-sky-300 hover:text-sky-200 font-semibold"
              >
                + Hesap Ekle
              </button>
            </div>
            {savedAccounts.length > 0 && (
              <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                {savedAccounts.map((acc) => {
                  const isCurrent = acc.username.toLowerCase() === (currentUser?.username || '').toLowerCase();
                  return (
                    <div
                      key={`${acc.username}-${acc.serverHost}`}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-xl border text-[11px] ${
                        isCurrent
                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                          : 'bg-white/[0.04] border-white/[0.06] text-white/80 hover:bg-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isCurrent}
                        onClick={() => {
                          activateSavedAccountSession(acc);
                          window.location.reload();
                        }}
                        className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
                      >
                        <span className="truncate font-semibold">{acc.username}</span>
                        {isCurrent && (
                          <span className="text-[9px] px-1 rounded bg-emerald-500/25 text-emerald-200 shrink-0">
                            Aktif
                          </span>
                        )}
                      </button>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() =>
                            setSavedAccounts(removeSavedAccount(acc.username, acc.serverHost))
                          }
                          className="text-[10px] text-white/40 hover:text-rose-300 px-1"
                          title="Kayıttan kaldır"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Voice Connection Strip */}
      {voiceRoomLabel && (
        <div
          onClick={() => {
            if (connectedVoiceServer && connectedVoiceChannel) {
              selectServer(connectedVoiceServer.id);
              selectChannel(connectedVoiceChannel.id);
            } else if (connectedGroupVoice) {
              selectServer('direct-messages');
              selectChannel(connectedGroupVoice.id);
            }
          }}
          className="px-3 py-1.5 border-b border-white/[0.08] bg-emerald-500/10 hover:bg-emerald-500/15 rounded-t-[22px] flex items-center justify-between gap-2 cursor-pointer transition"
          title="Ses odasına dön"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <Radio className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span className="text-[11px] font-semibold text-emerald-200 truncate">
              {voiceRoomLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                leaveVoiceChannel();
              }}
              className="w-6 h-6 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white flex items-center justify-center transition"
              title="Ses Odasından Ayrıl"
              aria-label="Ses Odasından Ayrıl"
            >
              <PhoneOff className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Main User + Dock Controls Row */}
      <div className="px-2.5 py-2 flex items-center justify-between gap-2">
        <div
          onClick={isAuthenticated && currentUser ? () => onOpenProfile(currentUser) : onOpenAuth}
          className="flex items-center gap-2.5 p-1 rounded-2xl hover:bg-white/[0.07] cursor-pointer transition min-w-0 flex-1 group"
          title={isAuthenticated ? 'Profilimi Görüntüle ve Düzenle' : 'Giriş Yap'}
        >
          <div className="relative shrink-0">
            <div
              className={`w-9 h-9 rounded-full bg-white/10 flex items-center justify-center overflow-hidden transition-all ${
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
              title={`Durum: ${currentStatusMeta.label} (Değiştir)`}
              aria-label="Durum Menüsünü Aç"
              className="absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-[#0b0d14] hover:scale-125 transition-transform flex items-center justify-center"
            >
              <StatusIndicator status={currentUser?.status || 'online'} size="sm" />
            </button>
          </div>

          <div className="leading-tight min-w-0 flex-1">
            <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
              <span className="truncate group-hover:brightness-110 transition">
                {currentUser?.username || 'Giriş Yap'}
              </span>
              {currentUser?.role === 'admin' && (
                <span className="text-[9px] bg-amber-500/20 text-amber-300 font-bold px-1.5 py-0.2 rounded border border-amber-500/30 shrink-0">
                  ROOT
                </span>
              )}
            </div>
            <div className="text-[10px] text-white/50 truncate font-medium">
              {currentUser?.activity?.name
                ? `🎮 ${currentUser.activity.name}`
                : currentUser?.statusMessage || currentStatusMeta.label}
            </div>
          </div>
        </div>

        {/* Crisp Unified Dock Buttons */}
        <div className="flex items-center gap-1 bg-white/[0.04] p-1 rounded-xl border border-white/[0.07] shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
              isMuted
                ? 'bg-rose-500/25 text-rose-300 border border-rose-500/35'
                : 'text-white/75 hover:bg-white/10 hover:text-white'
            }`}
            title={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Sustur'}
            aria-label={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Sustur'}
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={toggleDeafen}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
              isDeafened
                ? 'bg-rose-500/25 text-rose-300 border border-rose-500/35'
                : 'text-white/75 hover:bg-white/10 hover:text-white'
            }`}
            title={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}
            aria-label={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}
          >
            <Headphones className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsActivityModalOpen(true)}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
              currentUser?.activity
                ? 'ui-accent-soft border'
                : 'text-white/75 hover:bg-white/10 hover:text-white'
            }`}
            title="Oyun / Aktivite Durumunu Ayarla"
            aria-label="Oyun veya Aktivite Durumunu Ayarla"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/75 hover:bg-white/10 hover:text-white transition"
              title="Ayarlar"
              aria-label="Ayarlar"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-7 h-7 rounded-lg flex items-center justify-center ui-accent-bg transition"
              title="Giriş Yap / Kaydol"
              aria-label="Giriş Yap"
            >
              <LogIn className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <ActivitySelectorModal
        isOpen={isActivityModalOpen}
        onClose={() => setIsActivityModalOpen(false)}
        currentActivity={currentUser?.activity}
        onSaveActivity={(act) => updateUserActivity(act)}
      />
    </div>
  );
};
