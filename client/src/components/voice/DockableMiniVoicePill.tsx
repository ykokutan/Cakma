import React from 'react';
import { Headphones, Maximize2, Mic, MicOff, PhoneOff, VolumeX } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { AvatarView } from '../AvatarView';
import { AudioSpectrumBar } from './AudioSpectrumBar';

export const DockableMiniVoicePill: React.FC = () => {
  const { currentUser } = useAuth();
  const { servers, groupDms, activeChannel, activeServer, selectServer, selectChannel, onlineUsers } = useChat();
  const {
    connectedVoiceChannelId,
    isMuted,
    isDeafened,
    isSpeaking,
    toggleMute,
    toggleDeafen,
    leaveVoiceChannel,
  } = useVoice();

  if (!connectedVoiceChannelId || activeChannel?.id === connectedVoiceChannelId) {
    return null;
  }

  let roomName = 'Ses Odası';
  let ownerServerId: string | null = null;
  for (const srv of servers) {
    const ch = srv.channels.find((c) => c.id === connectedVoiceChannelId);
    if (ch) {
      roomName = ch.name;
      ownerServerId = srv.id;
      break;
    }
  }
  if (!ownerServerId) {
    const gdm = groupDms.find(
      (g) => (g.voiceChannelId || `voice-${g.id}`) === connectedVoiceChannelId
    );
    if (gdm) roomName = gdm.name;
  }

  const roomSpeakers = onlineUsers.filter((u) => u.currentVoiceChannelId === connectedVoiceChannelId);
  const focalSpeaker =
    roomSpeakers.find((u) => (u.id === currentUser?.id ? isSpeaking : u.isSpeaking)) ||
    roomSpeakers[0] ||
    currentUser;
  const anySpeaking = Boolean(
    isSpeaking || roomSpeakers.some((u) => u.isSpeaking)
  );

  const handleReturnToStage = () => {
    if (ownerServerId) {
      if (activeServer?.id !== ownerServerId) {
        selectServer(ownerServerId);
      }
      selectChannel(connectedVoiceChannelId);
    }
  };

  return (
    <div
      role="region"
      aria-label="Aktif Ses Odası Mini Kapsülü"
      className="fixed bottom-20 md:bottom-4 right-4 z-40 spatial-capsule border border-emerald-400/35 rounded-full px-3 py-1.5 flex items-center gap-2.5 shadow-2xl animate-capsule-pop max-w-[92vw]"
    >
      <div className="relative shrink-0">
        <div
          className={`w-7 h-7 rounded-full overflow-hidden bg-white/10 ${
            anySpeaking ? 'ring-2 ring-emerald-400' : ''
          }`}
        >
          <AvatarView
            avatar={focalSpeaker?.avatar}
            alt={focalSpeaker?.username || roomName}
            fallback="🎙️"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={handleReturnToStage}
        className="text-left min-w-0 max-w-[140px] group"
        title="Ses Sahnesine Dön"
      >
        <div className="text-[11px] font-bold text-emerald-300 truncate flex items-center gap-1 group-hover:underline">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="truncate">{roomName}</span>
        </div>
        <div className="text-[10px] text-white/60 truncate">
          {focalSpeaker?.username || 'Bağlı'}
        </div>
      </button>

      <AudioSpectrumBar isSpeaking={anySpeaking} isMuted={isMuted && !roomSpeakers.some((u) => u.id !== currentUser?.id && u.isSpeaking)} />

      <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-white/10">
        <button
          type="button"
          onClick={toggleMute}
          className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
            isMuted ? 'bg-rose-500 text-white' : 'hover:bg-white/15 text-white/80'
          }`}
          title={isMuted ? 'Mikrofonu Aç' : 'Sustur'}
          aria-label={isMuted ? 'Mikrofonu Aç' : 'Sustur'}
        >
          {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={toggleDeafen}
          className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
            isDeafened ? 'bg-rose-500 text-white' : 'hover:bg-white/15 text-white/80'
          }`}
          title={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}
          aria-label={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}
        >
          {isDeafened ? <VolumeX className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
        </button>
        {ownerServerId && (
          <button
            type="button"
            onClick={handleReturnToStage}
            className="w-7 h-7 rounded-full hover:bg-white/15 text-cyan-300 flex items-center justify-center transition"
            title="Ses Odasına Git"
            aria-label="Ses Odasına Git"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={leaveVoiceChannel}
          className="w-7 h-7 rounded-full bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white flex items-center justify-center transition"
          title="Ses Odasından Ayrıl"
          aria-label="Ses Odasından Ayrıl"
        >
          <PhoneOff className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
