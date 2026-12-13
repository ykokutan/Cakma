import React from 'react';
import { Compass, Flame, Headphones, Layers, MessageCircle, Mic, MicOff, PhoneOff, VolumeX } from 'lucide-react';
import { AudioSpectrumBar } from './voice/AudioSpectrumBar';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useSocial } from '../context/SocialContext';
import { AvatarView } from './AvatarView';
import { User } from '../types';

interface MobileBottomDockProps {
  isMobileNavOpen: boolean;
  onToggleMobileNav: () => void;
  onOpenExplore: () => void;
  onOpenSettings: () => void;
  onOpenProfile?: (user: User) => void;
  isSocialFeedOpen?: boolean;
  socialUnreadCount?: number;
  onOpenSocialFeed?: () => void;
  onCloseSocialFeed?: () => void;
}

export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  isMobileNavOpen,
  onToggleMobileNav,
  onOpenExplore,
  onOpenSettings,
  isSocialFeedOpen = false,
  socialUnreadCount = 0,
  onOpenSocialFeed,
  onCloseSocialFeed,
}) => {
  const { currentUser } = useAuth();
  const { activeServer, selectServer, selectChannel, servers, groupDms, unreadCounts, mentionCounts } = useChat();
  const { connectedVoiceChannelId, isMuted, isDeafened, isSpeaking, toggleMute, toggleDeafen, leaveVoiceChannel } = useVoice();
  const { unreadDMByUser } = useSocial();

  const isDMActive = activeServer?.id === 'direct-messages';
  const totalDmUnreads = Object.values(unreadDMByUser || {}).reduce(
    (sum, count) => sum + (Number(count) || 0),
    0
  );
  const totalServerMentions = servers
    .filter((s) => s.id !== 'direct-messages')
    .reduce(
      (sum, srv) =>
        sum + srv.channels.reduce((acc, ch) => acc + (mentionCounts[ch.id] || 0), 0),
      0
    );
  const totalServerUnreads = servers
    .filter((s) => s.id !== 'direct-messages')
    .reduce(
      (sum, srv) =>
        sum + srv.channels.reduce((acc, ch) => acc + (unreadCounts[ch.id] || 0), 0),
      0
    );

  const connectedVoiceServer = servers.find((s) =>
    s.channels.some((c) => c.id === connectedVoiceChannelId)
  );
  const connectedVoiceChannel = connectedVoiceServer?.channels.find(
    (c) => c.id === connectedVoiceChannelId
  );
  const connectedGroupVoice = groupDms.find(
    (g) => (g.voiceChannelId || `voice-${g.id}`) === connectedVoiceChannelId
  );
  const voiceRoomName = connectedVoiceChannel?.name || connectedGroupVoice?.name;

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-30 pointer-events-none px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-col gap-1.5">
      {voiceRoomName && (
        <div
          onClick={() => {
            if (connectedVoiceServer && connectedVoiceChannel) {
              selectServer(connectedVoiceServer.id);
              selectChannel(connectedVoiceChannel.id);
            }
          }}
          className="pointer-events-auto spatial-capsule rounded-2xl px-3 py-2 flex items-center justify-between gap-2 animate-capsule-pop"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-xs font-semibold text-emerald-200 truncate">
              {voiceRoomName}
            </span>
            <AudioSpectrumBar isSpeaking={isSpeaking} isMuted={isMuted} />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleMute();
              }}
              aria-label={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Sustur'}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                isMuted
                  ? 'bg-rose-500/25 text-rose-300 border border-rose-500/35'
                  : 'bg-white/10 text-white/85'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleDeafen();
              }}
              aria-label={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                isDeafened
                  ? 'bg-rose-500/25 text-rose-300 border border-rose-500/35'
                  : 'bg-white/10 text-white/85'
              }`}
            >
              {isDeafened ? <VolumeX className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                leaveVoiceChannel();
              }}
              aria-label="Ses Odasından Ayrıl"
              className="w-8 h-8 rounded-xl bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white flex items-center justify-center transition"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobil Navigasyon"
        className={`pointer-events-auto spatial-capsule rounded-[24px] p-1.5 grid ${
          onOpenSocialFeed ? 'grid-cols-5' : 'grid-cols-4'
        } gap-1`}
      >
        <button
          type="button"
          onClick={onToggleMobileNav}
          className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl text-[10px] font-semibold transition ${
            !isSocialFeedOpen && (isMobileNavOpen || !isDMActive)
              ? 'ui-accent-soft border text-white'
              : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <Layers className="w-4 h-4 mb-0.5" />
          <span>Sunucular</span>
          {(totalServerMentions > 0 || totalServerUnreads > 0) && (
            <span className="absolute top-1 right-4 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
              {totalServerMentions > 0
                ? totalServerMentions > 9
                  ? '9+'
                  : totalServerMentions
                : totalServerUnreads > 9
                ? '9+'
                : totalServerUnreads}
            </span>
          )}
        </button>

        {onOpenSocialFeed && (
          <button
            type="button"
            onClick={onOpenSocialFeed}
            className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl text-[10px] font-semibold transition ${
              isSocialFeedOpen && !isMobileNavOpen
                ? 'ui-accent-soft border text-white'
                : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <Flame className="w-4 h-4 mb-0.5 text-rose-300" />
            <span>Akış</span>
            {socialUnreadCount > 0 && (
              <span className="absolute top-1 right-3 min-w-[15px] h-3.5 px-1 rounded-full bg-cyan-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
                {socialUnreadCount > 9 ? '9+' : socialUnreadCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onCloseSocialFeed?.();
            selectServer('direct-messages');
          }}
          className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl text-[10px] font-semibold transition ${
            !isSocialFeedOpen && isDMActive && !isMobileNavOpen
              ? 'ui-accent-soft border text-white'
              : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <MessageCircle className="w-4 h-4 mb-0.5" />
          <span>Mesajlar</span>
          {totalDmUnreads > 0 && (
            <span className="absolute top-1 right-4 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
              {totalDmUnreads > 9 ? '9+' : totalDmUnreads}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenExplore}
          className="flex flex-col items-center justify-center py-1.5 rounded-2xl text-[10px] font-semibold text-white/65 hover:text-white hover:bg-white/[0.06] transition"
        >
          <Compass className="w-4 h-4 mb-0.5" />
          <span>Keşfet</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex flex-col items-center justify-center py-1.5 rounded-2xl text-[10px] font-semibold text-white/65 hover:text-white hover:bg-white/[0.06] transition"
        >
          <div className="w-4 h-4 rounded-full overflow-hidden mb-0.5 ring-1 ring-white/25">
            <AvatarView avatar={currentUser?.avatar} alt={currentUser?.username} fallback="👤" />
          </div>
          <span>Ayarlar</span>
        </button>
      </nav>
    </div>
  );
};
