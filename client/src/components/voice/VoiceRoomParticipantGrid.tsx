import React from 'react';
import { Focus, Hand, Layers, MicOff, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useVoice } from '../../context/VoiceContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { t } from '../../utils/i18n';
import type { VoiceStageMode } from '../../utils/uiLayoutPrefs';
import type { User } from '../../types';
import { AvatarView } from '../AvatarView';
import { AudioSpectrumBar } from './AudioSpectrumBar';

export interface VoiceRoomParticipantGridProps {
  usersInRoom: User[];
  isConnected: boolean;
  stageMode: VoiceStageMode;
  spotlightUserId: string | null;
  setSpotlightUserId: (id: string | null) => void;
  volumePopoverUserId: string | null;
  setVolumePopoverUserId: (id: string | null) => void;
  onOpenUserContextMenu: (e: React.MouseEvent, user: User) => void;
}

export const VoiceRoomParticipantGrid: React.FC<VoiceRoomParticipantGridProps> = ({
  usersInRoom,
  isConnected,
  stageMode,
  spotlightUserId,
  setSpotlightUserId,
  volumePopoverUserId,
  setVolumePopoverUserId,
  onOpenUserContextMenu,
}) => {
  const { currentUser, language } = useAuth();
  const { isMuted, isDeafened, isSpeaking, isWebcamActive, webcamStream } = useVoice();
  const { userVolumes, setUserVolume, userLocalMutes, toggleUserLocalMute, sendWhisper } = useWorkspace();

  if ((stageMode === 'spotlight' || stageMode === 'filmstrip') && usersInRoom.length > 0) {
    const focalUser =
      (spotlightUserId ? usersInRoom.find((u) => u.id === spotlightUserId) : undefined) ||
      usersInRoom.find((u) => (u.id === currentUser?.id ? isSpeaking : u.isSpeaking)) ||
      usersInRoom.find((u) => u.id === currentUser?.id && isWebcamActive) ||
      usersInRoom[0];
    const others = usersInRoom.filter((u) => u.id !== focalUser.id);
    const isFocalMe = focalUser.id === currentUser?.id;
    const focalSpeaking = isFocalMe ? isSpeaking : focalUser.isSpeaking;
    const focalMuted = isFocalMe ? isMuted : focalUser.isMuted;
    const isFilmstrip = stageMode === 'filmstrip';

    return (
      <div className={`w-full max-w-6xl h-full min-h-0 flex gap-3 ${isFilmstrip ? 'flex-col lg:flex-row items-stretch' : 'flex-col items-center justify-center'}`}>
        <div
          onContextMenu={(e) => onOpenUserContextMenu(e, focalUser)}
          className={`relative w-full ${isFilmstrip ? 'flex-1 min-h-[240px]' : 'max-w-2xl flex-1 min-h-[220px] max-h-[420px]'} rounded-3xl ios-glass-card flex flex-col items-center justify-center p-6 shadow-2xl transition-all duration-300 ${focalSpeaking ? 'border-emerald-400/70 ring-2 ring-emerald-400/75 bg-emerald-500/[0.08] shadow-[0_0_24px_rgba(16,185,129,0.28)]' : ''}`}
        >
          <div className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-[10px] font-bold text-amber-200 flex items-center gap-1">
            {isFilmstrip ? <Layers className="w-3 h-3" /> : <Focus className="w-3 h-3" />}
            <span>{isFilmstrip ? 'Filmstrip' : 'Spotlight'}</span>
          </div>
          {isFocalMe && isWebcamActive && webcamStream ? (
            <div className="w-64 h-48 rounded-2xl overflow-hidden border-2 border-emerald-500 shadow-2xl bg-black mb-3">
              <video ref={(el) => { if (el && el.srcObject !== webcamStream) el.srcObject = webcamStream; }} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
            </div>
          ) : (
            <div className={`w-28 h-28 rounded-full bg-gradient-to-b from-white/15 to-white/5 border border-white/15 flex items-center justify-center text-5xl shadow-2xl mb-4 overflow-hidden ${focalSpeaking ? 'ios-halo scale-105' : ''}`}>
              <AvatarView avatar={focalUser.avatar} alt={focalUser.username} fallback="🎮" />
            </div>
          )}
          <div className="text-base font-bold text-white flex items-center gap-2">
            <span>{focalUser.username}</span>
            {isFocalMe && <span className="text-white/40 text-xs">(Sen)</span>}
            {focalMuted && <MicOff className="w-4 h-4 text-red-400" />}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-white/60 mt-1">
            <AudioSpectrumBar isSpeaking={focalSpeaking} isMuted={focalMuted} mediaStream={isFocalMe && !focalMuted ? webcamStream : undefined} />
            <span>{focalSpeaking ? t(language, 'voiceSpeaking') : focalMuted ? t(language, 'voiceMutedLabel') : t(language, 'voiceListening')}</span>
          </div>
        </div>
        {others.length > 0 && (
          <div className={isFilmstrip ? 'shrink-0 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto lg:w-56 no-scrollbar py-1' : 'shrink-0 w-full flex items-center justify-center gap-2.5 overflow-x-auto no-scrollbar py-1'}>
            {others.map((u) => {
              const isMe = u.id === currentUser?.id;
              const spk = isMe ? isSpeaking : u.isSpeaking;
              const mtd = isMe ? isMuted : u.isMuted;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSpotlightUserId(u.id)}
                  className={`px-3 py-2 rounded-2xl ios-glass-card border flex items-center justify-between gap-2 text-xs transition shrink-0 ${spk ? 'border-emerald-400/60 bg-emerald-500/10' : 'border-white/10 hover:bg-white/10'}`}
                  title={t(language, 'focusUser')}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-7 h-7 rounded-full overflow-hidden bg-white/10 shrink-0 ${spk ? 'ring-2 ring-emerald-400' : ''}`}>
                      <AvatarView avatar={u.avatar} alt={u.username} fallback="🎮" />
                    </div>
                    <span className="font-semibold text-white truncate max-w-[110px]">{u.username}</span>
                  </div>
                  <AudioSpectrumBar isSpeaking={spk} isMuted={mtd} />
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl flex flex-wrap items-center justify-center gap-5">
      {usersInRoom.map((user) => {
        const isThisMe = user.id === currentUser?.id;
        const speaking = isThisMe ? isSpeaking : user.isSpeaking;
        const muted = isThisMe ? isMuted : user.isMuted;
        const deafened = isThisMe ? isDeafened : user.isDeafened;

        return (
          <div
            key={user.id}
            onContextMenu={(e) => onOpenUserContextMenu(e, user)}
            className={`relative w-full max-w-[260px] sm:w-64 aspect-video rounded-3xl spatial-island border backdrop-blur-2xl flex flex-col items-center justify-center p-5 transition-all duration-300 cursor-context-menu ${speaking ? 'spatial-speaking-card border-emerald-400/70 ring-2 ring-emerald-400/75 shadow-[0_0_24px_rgba(16,185,129,0.28)]' : 'border-white/10 hover:border-white/20'}`}
          >
            {!isThisMe && isConnected && (
              <div className="absolute top-3 right-3 z-20">
                <button
                  onClick={(e) => { e.stopPropagation(); setVolumePopoverUserId(volumePopoverUserId === user.id ? null : user.id); }}
                  className={`p-1.5 rounded-full transition-all text-xs border ${userLocalMutes[user.id] ? 'bg-red-500/20 text-red-400 border-red-500/30' : (userVolumes[user.id] ?? 100) !== 100 ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' : 'bg-white/5 hover:bg-white/15 text-white/60 hover:text-white border-white/10'}`}
                  title="Kullanıcı Ses Düzeyi (%0 - %200)"
                >
                  {userLocalMutes[user.id] ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                {volumePopoverUserId === user.id && (
                  <div onClick={(e) => e.stopPropagation()} className="absolute right-0 top-8 z-50 w-52 p-3 rounded-2xl bg-neutral-900/95 backdrop-blur-xl border border-white/15 shadow-2xl space-y-2 text-left">
                    <div className="flex items-center justify-between text-xs font-semibold text-white">
                      <span>Kullanıcı Sesi</span>
                      <span className="text-emerald-400 font-mono">{userLocalMutes[user.id] ? 'Sessiz' : `%${userVolumes[user.id] ?? 100}`}</span>
                    </div>
                    <input type="range" min="0" max="200" step="5" value={userLocalMutes[user.id] ? 0 : (userVolumes[user.id] ?? 100)} onChange={(e) => setUserVolume(user.id, Number(e.target.value))} className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-white/10 rounded-lg" />
                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      <button onClick={() => toggleUserLocalMute(user.id)} className={`px-2 py-0.5 rounded-md border font-medium transition ${userLocalMutes[user.id] ? 'bg-red-500 text-white border-red-500' : 'bg-white/10 hover:bg-white/20 text-white/80 border-white/10'}`}>
                        {userLocalMutes[user.id] ? 'Sesi Aç' : 'Bende Sustur'}
                      </button>
                      <button onClick={() => setUserVolume(user.id, 100)} className="text-white/40 hover:text-white/80 transition">Sıfırla (%100)</button>
                    </div>
                    <div className="pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onMouseDown={() => sendWhisper(user.id, true)}
                        onMouseUp={() => sendWhisper(user.id, false)}
                        onTouchStart={() => sendWhisper(user.id, true)}
                        onTouchEnd={() => sendWhisper(user.id, false)}
                        className="w-full py-1.5 rounded-lg bg-purple-600/30 hover:bg-purple-600/50 text-purple-300 border border-purple-500/40 text-[11px] font-bold flex items-center justify-center gap-1.5 transition active:scale-95"
                        title="Basılı tutarak sadece bu kullanıcıya fısıldayın"
                      >
                        <span>🤫 Fısılda (Basılı Tut)</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="relative mb-3">
              {isThisMe && isWebcamActive && webcamStream ? (
                <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-emerald-500 shadow-2xl bg-black">
                  <video ref={(el) => { if (el && el.srcObject !== webcamStream) el.srcObject = webcamStream; }} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
                </div>
              ) : (
                <div className={`w-20 h-20 rounded-full bg-gradient-to-b from-white/15 to-white/5 border border-white/15 flex items-center justify-center text-4xl shadow-2xl transition-all duration-300 overflow-hidden ${speaking ? 'ios-halo scale-105' : ''}`}>
                  <AvatarView avatar={user.avatar} alt={user.username} fallback="🎮" />
                </div>
              )}
              {muted && <div className="absolute -bottom-1 -right-1 bg-red-500 p-1.5 rounded-full text-white shadow-lg border border-black/40"><MicOff className="w-3.5 h-3.5" /></div>}
              {deafened && <div className="absolute -bottom-1 -left-1 bg-red-500 p-1.5 rounded-full text-white shadow-lg border border-black/40"><VolumeX className="w-3.5 h-3.5" /></div>}
              {user.isHandRaised && <div className="absolute -top-2 -right-2 bg-amber-500 text-black p-1.5 rounded-full shadow-lg border border-black/30 animate-bounce" title="Söz İstiyor"><Hand className="w-3.5 h-3.5" /></div>}
            </div>

            <div className="text-center space-y-1">
              <div className="font-semibold text-white text-sm tracking-tight truncate max-w-[220px]">
                {user.username} {isThisMe && <span className="text-white/40 text-xs">(Sen)</span>}
              </div>
              <div>
                {speaking ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[11px] font-semibold border border-emerald-500/30">
                    <AudioSpectrumBar isSpeaking={true} isMuted={muted} />
                    <span>{t(language, 'voiceSpeaking')}</span>
                  </span>
                ) : muted ? (
                  <span className="text-[11px] text-red-400/90 font-medium">{t(language, 'voiceMutedLabel')}</span>
                ) : (
                  <span className="text-[11px] text-white/40">{t(language, 'voiceListening')}</span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
