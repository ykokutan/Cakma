import React, { Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Hash,
  PhoneOff,
  Settings,
  Shield as ChannelShieldIcon,
  Trash2,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import type { Channel, Server, User, UserActivity } from '../../types';
import type { NotificationLevel } from '../../utils/notificationPrefs';
import { t, type AppLanguage } from '../../utils/i18n';
import { appConfirm } from '../../utils/appDialogs';
import { resolvePublicServerOrigin } from '../../utils/authFetch';
import { VoiceUserContextMenu } from '../VoiceUserContextMenu';
import { ActivitySelectorModal } from '../ActivitySelectorModal';
import { ChannelPasswordModal } from '../ChannelPasswordModal';
import { ServerAnalyticsModal } from '../ServerAnalyticsModal';

const ServerEventsModal = lazy(() =>
  import('../ServerEventsModal').then((m) => ({ default: m.ServerEventsModal }))
);
const CreateGroupDmModal = lazy(() =>
  import('../chat/CreateGroupDmModal').then((m) => ({ default: m.CreateGroupDmModal }))
);
const ChannelPermissionsModal = lazy(() =>
  import('../server/ChannelPermissionsModal').then((m) => ({ default: m.ChannelPermissionsModal }))
);
const TicketsAndFormsModal = lazy(() =>
  import('../server/TicketsAndFormsModal').then((m) => ({ default: m.TicketsAndFormsModal }))
);
const OnboardingModal = lazy(() =>
  import('../server/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);

export interface ChannelSidebarModalsAndMenusProps {
  language: AppLanguage;
  currentUser: User | null;
  currentServerHost: string;
  activeServer: Server | null;
  connectedVoiceChannelId: string | null;
  canManageChannels: boolean;
  notificationPrefs: Record<string, NotificationLevel>;
  voicePasswordError: string | null;
  isActivityModalOpen: boolean;
  setIsActivityModalOpen: (v: boolean) => void;
  passwordModalChannel: { id: string; name: string } | null;
  setPasswordModalChannel: (v: { id: string; name: string } | null) => void;
  clearVoicePasswordError: () => void;
  handlePasswordSubmit: (password: string) => void;
  isAnalyticsOpen: boolean;
  setIsAnalyticsOpen: (v: boolean) => void;
  isInviteModalOpen: boolean;
  setIsInviteModalOpen: (v: boolean) => void;
  isCreatingInvite: boolean;
  generatedInviteCode: string | null;
  inviteCopied: boolean;
  setInviteCopied: (v: boolean) => void;
  isEventsOpen: boolean;
  setIsEventsOpen: (v: boolean) => void;
  isTicketsOpen: boolean;
  setIsTicketsOpen: (v: boolean) => void;
  isCreateGroupDmOpen: boolean;
  setIsCreateGroupDmOpen: (v: boolean) => void;
  permChannel: Channel | null;
  setPermChannel: (ch: Channel | null) => void;
  isOnboardingOpen: boolean;
  setIsOnboardingOpen: (v: boolean) => void;
  voiceUserMenu: { user: User; x: number; y: number } | null;
  setVoiceUserMenu: (v: { user: User; x: number; y: number } | null) => void;
  channelMenu: { channel: Channel; x: number; y: number } | null;
  setChannelMenu: (v: { channel: Channel; x: number; y: number } | null) => void;
  editingChannel: { channel: Channel; bitrateKbps: number; userLimit: number } | null;
  setEditingChannel: React.Dispatch<
    React.SetStateAction<{ channel: Channel; bitrateKbps: number; userLimit: number } | null>
  >;
  hoveredStreamPreview: {
    channelId: string;
    channelName: string;
    top: number;
    left: number;
    items: Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }>;
    loading: boolean;
  } | null;
  renderChannelTypeIcon: (channel: Channel, isConnectedHere?: boolean, isMutedPref?: boolean) => React.ReactNode;
  handleVoiceChannelClick: (channel: Channel) => void;
  leaveVoiceChannel: () => void;
  selectChannel: (channelId: string) => void;
  setTargetNotificationPref: (targetId: string, level: NotificationLevel) => void;
  reorderChannel: (serverId: string, channelId: string, direction: 'up' | 'down') => void;
  adminDeleteChannel: (serverId: string, channelId: string) => void;
  updateChannelSettings: (serverId: string, channelId: string, settings: { bitrateKbps?: number; userLimit?: number }) => void;
  updateUserActivity: (activity: UserActivity | null) => void;
}

export const ChannelSidebarModalsAndMenus: React.FC<ChannelSidebarModalsAndMenusProps> = ({
  language,
  currentUser,
  currentServerHost,
  activeServer,
  connectedVoiceChannelId,
  canManageChannels,
  notificationPrefs,
  voicePasswordError,
  isActivityModalOpen,
  setIsActivityModalOpen,
  passwordModalChannel,
  setPasswordModalChannel,
  clearVoicePasswordError,
  handlePasswordSubmit,
  isAnalyticsOpen,
  setIsAnalyticsOpen,
  isInviteModalOpen,
  setIsInviteModalOpen,
  isCreatingInvite,
  generatedInviteCode,
  inviteCopied,
  setInviteCopied,
  isEventsOpen,
  setIsEventsOpen,
  isTicketsOpen,
  setIsTicketsOpen,
  isCreateGroupDmOpen,
  setIsCreateGroupDmOpen,
  permChannel,
  setPermChannel,
  isOnboardingOpen,
  setIsOnboardingOpen,
  voiceUserMenu,
  setVoiceUserMenu,
  channelMenu,
  setChannelMenu,
  editingChannel,
  setEditingChannel,
  hoveredStreamPreview,
  renderChannelTypeIcon,
  handleVoiceChannelClick,
  leaveVoiceChannel,
  selectChannel,
  setTargetNotificationPref,
  reorderChannel,
  adminDeleteChannel,
  updateChannelSettings,
  updateUserActivity,
}) => {
  return (
    <>
      <ActivitySelectorModal
        isOpen={isActivityModalOpen}
        onClose={() => setIsActivityModalOpen(false)}
        currentActivity={currentUser?.activity}
        onSaveActivity={(act) => updateUserActivity(act)}
      />

      {passwordModalChannel && (
        <ChannelPasswordModal
          channelId={passwordModalChannel.id}
          channelName={passwordModalChannel.name}
          errorMessage={voicePasswordError}
          onClose={() => {
            setPasswordModalChannel(null);
            clearVoicePasswordError();
          }}
          onSubmit={handlePasswordSubmit}
        />
      )}

      {isAnalyticsOpen && activeServer && (
        <ServerAnalyticsModal
          serverId={activeServer.id}
          serverName={activeServer.name}
          onClose={() => setIsAnalyticsOpen(false)}
        />
      )}

      {isInviteModalOpen &&
        activeServer &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
            <div className="w-full max-w-md rounded-3xl bg-slate-900/95 border border-white/15 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Sunucuya Davet Et</h3>
                    <p className="text-[11px] text-white/50">{activeServer.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 text-white/60 hover:text-white flex items-center justify-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isCreatingInvite ? (
                <div className="py-6 text-center text-xs text-white/60">Davet bağlantısı oluşturuluyor...</div>
              ) : generatedInviteCode ? (
                <div className="space-y-3">
                  <p className="text-xs text-white/70">
                    Arkadaşlarını bu sunucuya davet etmek için aşağıdaki bağlantıyı veya davet kodunu paylaşabilirsin:
                  </p>
                  <div className="flex items-center gap-2 p-2 rounded-2xl bg-black/40 border border-white/10">
                    <input
                      type="text"
                      readOnly
                      value={`${resolvePublicServerOrigin(currentServerHost)}/?invite=${generatedInviteCode}`}
                      className="flex-1 bg-transparent text-xs text-indigo-300 font-mono outline-none px-2"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `${resolvePublicServerOrigin(currentServerHost)}/?invite=${generatedInviteCode}`
                        );
                        setInviteCopied(true);
                        setTimeout(() => setInviteCopied(false), 2000);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                        inviteCopied ? 'bg-emerald-500 text-white' : 'bg-indigo-500 hover:bg-indigo-600 text-white'
                      }`}
                    >
                      {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{inviteCopied ? 'Kopyalandı' : 'Kopyala'}</span>
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-white/40 px-1">
                    <span>
                      Davet Kodu: <strong className="text-white/80 font-mono">{generatedInviteCode}</strong>
                    </span>
                    <span>Süresiz • Sınırsız kullanım</span>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-center text-xs text-red-400">
                  Davet linki oluşturulamadı (yetkiniz olmayabilir).
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {isEventsOpen && (
        <Suspense fallback={null}>
          <ServerEventsModal onClose={() => setIsEventsOpen(false)} />
        </Suspense>
      )}

      {isTicketsOpen && activeServer && activeServer.id !== 'direct-messages' && (
        <Suspense fallback={null}>
          <TicketsAndFormsModal server={activeServer} onClose={() => setIsTicketsOpen(false)} />
        </Suspense>
      )}

      {isCreateGroupDmOpen && (
        <Suspense fallback={null}>
          <CreateGroupDmModal onClose={() => setIsCreateGroupDmOpen(false)} />
        </Suspense>
      )}

      {permChannel && activeServer && (
        <Suspense fallback={null}>
          <ChannelPermissionsModal server={activeServer} channel={permChannel} onClose={() => setPermChannel(null)} />
        </Suspense>
      )}

      {isOnboardingOpen && activeServer && (
        <Suspense fallback={null}>
          <OnboardingModal server={activeServer} onClose={() => setIsOnboardingOpen(false)} />
        </Suspense>
      )}

      <VoiceUserContextMenu menu={voiceUserMenu} onClose={() => setVoiceUserMenu(null)} />

      {channelMenu &&
        createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ left: channelMenu.x, top: channelMenu.y }}
            className="fixed z-[9999] w-52 rounded-2xl bg-[#13151d]/95 border border-white/15 shadow-2xl backdrop-blur-2xl p-1.5 text-xs text-white animate-fade-in"
          >
            <div className="px-2.5 py-1.5 border-b border-white/10 mb-1 flex items-center gap-2 text-[11px] font-bold text-white/80 truncate">
              {renderChannelTypeIcon(channelMenu.channel)}
              <span className="truncate">{channelMenu.channel.name}</span>
            </div>

            {channelMenu.channel.type === 'voice' || channelMenu.channel.type === 'stage' ? (
              connectedVoiceChannelId === channelMenu.channel.id ? (
                <button
                  type="button"
                  onClick={() => {
                    leaveVoiceChannel();
                    setChannelMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-rose-500/20 text-rose-300 transition text-left"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>Odadan Ayrıl</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    handleVoiceChannelClick(channelMenu.channel);
                    setChannelMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-emerald-500/20 text-emerald-300 transition text-left"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Odaya Katıl</span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => {
                  selectChannel(channelMenu.channel.id);
                  setChannelMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
              >
                <Hash className="w-3.5 h-3.5 text-white/70" />
                <span>Kanalı Aç / Okundu Say</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(channelMenu.channel.name);
                setChannelMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
            >
              <Copy className="w-3.5 h-3.5 text-white/60" />
              <span>Kanal Adını Kopyala</span>
            </button>

            <div className="my-1 border-t border-white/10 pt-1">
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
                Bildirim Tercihi
              </div>
              {(
                [
                  { id: 'all', label: 'Tüm Mesajlar', icon: Bell },
                  { id: 'mentions', label: 'Sadece @Bahsetmeler', icon: Bell },
                  { id: 'muted', label: 'Kanalı Sessize Al', icon: BellOff },
                ] as Array<{ id: NotificationLevel; label: string; icon: React.ComponentType<{ className?: string }> }>
              ).map((opt) => {
                const current = notificationPrefs[channelMenu.channel.id] || 'all';
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTargetNotificationPref(channelMenu.channel.id, opt.id);
                      setChannelMenu(null);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl transition text-left ${
                      current === opt.id ? 'ui-accent-soft border font-semibold' : 'hover:bg-white/10 text-white/75'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 text-white/60" />
                      <span>{opt.label}</span>
                    </span>
                    {current === opt.id && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>

            {canManageChannels && activeServer && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPermChannel(channelMenu.channel);
                    setChannelMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-indigo-500/15 text-indigo-300 transition text-left"
                >
                  <ChannelShieldIcon className="w-3.5 h-3.5" />
                  <span>{t(language, 'channelPermissions')}</span>
                </button>
                {(channelMenu.channel.type === 'voice' || channelMenu.channel.type === 'stage') && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChannel({
                        channel: channelMenu.channel,
                        bitrateKbps: channelMenu.channel.bitrateKbps || activeServer.bitrateKbps || 128,
                        userLimit: channelMenu.channel.userLimit || 0,
                      });
                      setChannelMenu(null);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-blue-500/15 text-blue-300 transition text-left"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Oda Ayarlarını Düzenle</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    reorderChannel(activeServer.id, channelMenu.channel.id, 'up');
                    setChannelMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
                >
                  <ChevronUp className="w-3.5 h-3.5 text-white/60" />
                  <span>Yukarı Taşı</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    reorderChannel(activeServer.id, channelMenu.channel.id, 'down');
                    setChannelMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-white/60" />
                  <span>Aşağı Taşı</span>
                </button>

                {currentUser?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const target = channelMenu.channel;
                      setChannelMenu(null);
                      if (
                        await appConfirm({
                          title: 'Kanalı Sil',
                          message: `"${target.name}" kanalını silmek istediğinize emin misiniz?`,
                          danger: true,
                          confirmLabel: 'Sil',
                        })
                      ) {
                        adminDeleteChannel(activeServer.id, target.id);
                      }
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-rose-500/20 text-rose-400 transition text-left mt-0.5 border-t border-white/10 pt-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Kanalı Sil</span>
                  </button>
                )}
              </>
            )}
          </div>,
          document.body
        )}

      {editingChannel &&
        activeServer &&
        createPortal(
          <div
            onClick={() => setEditingChannel(null)}
            className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm ios-glass rounded-2xl border border-white/15 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white truncate">#{editingChannel.channel.name} — Oda Ayarları</h4>
                <button
                  type="button"
                  onClick={() => setEditingChannel(null)}
                  className="text-white/50 hover:text-white text-xs"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">
                    Ses Kalitesi (Bitrate)
                  </label>
                  <select
                    value={editingChannel.bitrateKbps}
                    onChange={(e) =>
                      setEditingChannel((prev) => (prev ? { ...prev, bitrateKbps: Number(e.target.value) } : null))
                    }
                    className="w-full bg-black/40 border border-white/15 text-white text-xs rounded-xl px-3 py-2 outline-none"
                  >
                    <option value={64}>64 kbps (Ekonomi)</option>
                    <option value={96}>96 kbps (Konuşma)</option>
                    <option value={128}>128 kbps (Standart HD)</option>
                    <option value={192}>192 kbps (Yüksek)</option>
                    <option value={256}>256 kbps (Stüdyo)</option>
                    <option value={320}>320 kbps (Ultra HD)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">
                    Kişi Limiti (0 = Sınırsız)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={editingChannel.userLimit}
                    onChange={(e) =>
                      setEditingChannel((prev) =>
                        prev
                          ? { ...prev, userLimit: Math.min(99, Math.max(0, Number(e.target.value) || 0)) }
                          : null
                      )
                    }
                    className="w-full bg-black/40 border border-white/15 text-white text-xs rounded-xl px-3 py-2 outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingChannel(null)}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-white/80"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateChannelSettings(activeServer.id, editingChannel.channel.id, {
                      bitrateKbps: editingChannel.bitrateKbps,
                      userLimit: editingChannel.userLimit,
                    });
                    setEditingChannel(null);
                  }}
                  className="px-4 py-1.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-xs font-semibold text-white"
                >
                  Kaydet
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {hoveredStreamPreview &&
        createPortal(
          <div
            style={{ top: hoveredStreamPreview.top, left: hoveredStreamPreview.left }}
            className="fixed z-[9990] w-68 max-w-[272px] rounded-2xl border border-blue-400/35 bg-[#10131e]/96 backdrop-blur-2xl p-2.5 shadow-2xl pointer-events-none space-y-2 animate-fade-in"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-white truncate">🔊 {hoveredStreamPreview.channelName}</span>
              <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[9px] font-bold uppercase shrink-0">
                CANLI ÖNİZLEME
              </span>
            </div>
            {hoveredStreamPreview.items.length > 0 ? (
              <div className="space-y-1.5">
                {hoveredStreamPreview.items.slice(0, 2).map((item) => (
                  <div key={item.userId} className="space-y-1">
                    <img
                      src={item.dataUrl}
                      alt={`${item.username} yayını`}
                      className="w-full aspect-video object-cover rounded-xl border border-white/10 bg-black"
                    />
                    <div className="text-[10px] text-white/70 truncate">📺 {item.username} ekran paylaşıyor</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-28 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center text-[11px] text-white/55 text-center px-3">
                {hoveredStreamPreview.loading
                  ? 'Yayın karesi yükleniyor...'
                  : 'Yayın önizleme karesi birkaç saniye içinde hazır olacak.'}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
