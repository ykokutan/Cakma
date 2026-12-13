import React from 'react';
import {
  Compass,
  Crown,
  Droplet,
  Film,
  Gamepad2,
  Hand,
  Headphones,
  Layers,
  LayoutGrid,
  Mic,
  MicOff,
  Monitor,
  Palette,
  PenTool,
  PhoneOff,
  Radio,
  Sparkles,
  Star,
  Video,
  VideoOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { t } from '../../utils/i18n';
import { VOICE_ROOM_REACTION_EMOJIS } from '../../utils/swipeToReply';

export interface VoiceRoomControlDockProps {
  isConnected: boolean;
  dimControls: boolean;
  floatingReactions: Array<{ id: string; emoji: string; username: string; leftPct: number }>;
  onSendVoiceReaction: (emoji: string) => void;
  activitiesMenuRef: React.RefObject<HTMLDivElement | null>;
  isActivitiesMenuOpen: boolean;
  setIsActivitiesMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenGoLive: () => void;
  onOpenWatchTogether: () => void;
  onOpenMiniGames: () => void;
  onOpenWhiteboard: () => void;
  onOpenSpatialAudio: () => void;
  onOpenSoundboard: () => void;
  onOpenWhisperLists: () => void;
  onOpenTeamSplitter: () => void;
  onOpenCollabPad: () => void;
}

export const VoiceRoomControlDock: React.FC<VoiceRoomControlDockProps> = ({
  isConnected,
  dimControls,
  floatingReactions,
  onSendVoiceReaction,
  activitiesMenuRef,
  isActivitiesMenuOpen,
  setIsActivitiesMenuOpen,
  onOpenGoLive,
  onOpenWatchTogether,
  onOpenMiniGames,
  onOpenWhiteboard,
  onOpenSpatialAudio,
  onOpenSoundboard,
  onOpenWhisperLists,
  onOpenTeamSplitter,
  onOpenCollabPad,
}) => {
  const { currentUser, language } = useAuth();
  const { activeChannel } = useChat();
  const {
    joinVoiceChannel,
    leaveVoiceChannel,
    isMuted,
    isDeafened,
    toggleMute,
    toggleDeafen,
    isScreenSharing,
    stopScreenShare,
    inputMode,
    pttKey,
    isPttActive,
    isWebcamActive,
    toggleWebcam,
    isPrioritySpeakerActive,
    togglePrioritySpeaker,
    toggleRaiseHand,
    noiseAggressiveness,
    setNoiseAggressiveness,
  } = useVoice();
  const { webcamBlurEnabled, toggleWebcamBlur, webcamBgMode, setWebcamBgMode, toggleOverlayWindow } = useWorkspace();
  const lastNoiseAggRef = React.useRef<number>(noiseAggressiveness > 0.02 ? noiseAggressiveness : 0.72);
  const isNoiseSuppressionOn = noiseAggressiveness > 0.02;

  const handleToggleNoiseSuppression = () => {
    if (isNoiseSuppressionOn) {
      lastNoiseAggRef.current = noiseAggressiveness;
      setNoiseAggressiveness(0);
    } else {
      setNoiseAggressiveness(lastNoiseAggRef.current > 0.02 ? lastNoiseAggRef.current : 0.72);
    }
  };

  if (!activeChannel) return null;

  return (
    <>
      {inputMode === 'ptt' && isConnected && (
        <div className="bg-[#121214]/80 backdrop-blur-md py-2 px-4 text-center text-xs flex items-center justify-center gap-2 border-t border-white/5">
          <span className="text-white/70">
            Bas-Konuş: Konuşmak için <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-white text-[11px] border border-white/10">[{pttKey}]</kbd> tuşuna basın.
          </span>
          {isPttActive && <span className="text-emerald-400 font-bold animate-pulse ml-2">● MİKROFON AÇIK</span>}
        </div>
      )}

      {floatingReactions.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 top-24 z-40 overflow-hidden" aria-hidden="true">
          {floatingReactions.map((rx) => (
            <div key={rx.id} style={{ left: `${rx.leftPct}%` }} className="absolute bottom-2 flex flex-col items-center animate-bounce select-none">
              <span className="text-3xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]">{rx.emoji}</span>
              {rx.username && <span className="px-1.5 py-0.5 rounded-full bg-black/70 text-[10px] font-bold text-white/90">{rx.username}</span>}
            </div>
          ))}
        </div>
      )}

      {isConnected && (
        <div className={`flex items-center justify-center gap-1.5 pb-1 z-30 transition-opacity duration-500 ${dimControls ? 'opacity-15 hover:opacity-100' : 'opacity-100'}`}>
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 backdrop-blur-md">
            {VOICE_ROOM_REACTION_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => onSendVoiceReaction(em)}
                className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-sm transition hover:scale-125"
                title={`Ses odasına ${em} tepkisi gönder`}
                aria-label={`Ses odasına ${em} tepkisi gönder`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      )}

      <footer className="min-h-[4.5rem] py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-center px-2 sm:px-6 shrink-0 z-30">
        <div
          className={`spatial-capsule bg-[#0b101c]/82 border border-white/15 backdrop-blur-2xl shadow-[0_18px_50px_rgba(0,0,0,0.65)] px-3 sm:px-6 py-2 rounded-3xl sm:rounded-full flex flex-wrap sm:flex-nowrap items-center justify-center gap-1.5 sm:gap-3 max-w-[calc(100vw-16px)] transition-all duration-500 ${
            dimControls ? 'opacity-20 translate-y-2 hover:opacity-100 hover:translate-y-0 focus-within:opacity-100 focus-within:translate-y-0 scale-[0.98] hover:scale-100' : 'opacity-100 translate-y-0'
          }`}
        >
          {!isConnected ? (
            <button onClick={() => joinVoiceChannel(activeChannel.id)} className="px-6 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:opacity-95 text-white font-medium text-sm rounded-full shadow-lg shadow-emerald-500/25 transition-all flex items-center gap-2">
              <Radio className="w-4 h-4" />
              Ses Odasına Katıl
            </button>
          ) : (
            <>
              <button onClick={toggleMute} className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${isMuted ? 'bg-red-500 text-white shadow-red-500/30' : 'bg-white/10 hover:bg-white/20 text-white'}`} title={isMuted ? 'Mikrofonu Aç' : 'Sustur'}>
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button onClick={toggleDeafen} className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${isDeafened ? 'bg-red-500 text-white shadow-red-500/30' : 'bg-white/10 hover:bg-white/20 text-white'}`} title={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}>
                <Headphones className="w-5 h-5" />
              </button>

              <button
                type="button"
                data-testid="voice-dock-dsp-toggle"
                onClick={handleToggleNoiseSuppression}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${isNoiseSuppressionOn ? 'bg-emerald-500/85 text-white shadow-emerald-500/25 ring-1 ring-emerald-300/50' : 'bg-white/10 hover:bg-white/20 text-white/60 hover:text-white'}`}
                title={t(language, isNoiseSuppressionOn ? 'noiseSuppressionOn' : 'noiseSuppressionOff')}
                aria-label={t(language, isNoiseSuppressionOn ? 'noiseSuppressionOn' : 'noiseSuppressionOff')}
              >
                <Sparkles className="w-4 h-4" />
              </button>

              <button onClick={isScreenSharing ? stopScreenShare : onOpenGoLive} className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${isScreenSharing ? 'bg-blue-500 text-white shadow-blue-500/30 ring-2 ring-blue-400 animate-pulse' : 'bg-white/10 hover:bg-white/20 text-white'}`} title={isScreenSharing ? 'Ekran Paylaşımını Durdur' : 'Ekranını Canlı Yayınla'}>
                <Monitor className="w-5 h-5" />
              </button>

              <button onClick={toggleWebcam} className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${isWebcamActive ? 'bg-emerald-500 text-white shadow-emerald-500/30 ring-2 ring-emerald-400 animate-pulse' : 'bg-white/10 hover:bg-white/20 text-white'}`} title={isWebcamActive ? 'Kamerayı Kapat' : 'Kamerayı Aç (Görüntülü Sohbet)'}>
                {isWebcamActive ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>

              <button onClick={toggleRaiseHand} className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${currentUser?.isHandRaised ? 'bg-amber-500 text-black shadow-amber-500/30 ring-2 ring-amber-300' : 'bg-white/10 hover:bg-white/20 text-white'}`} title="El Kaldır / Söz İste">
                <Hand className="w-5 h-5" />
              </button>

              {currentUser?.role === 'admin' && (
                <button onClick={togglePrioritySpeaker} className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${isPrioritySpeakerActive ? 'bg-amber-500 text-black shadow-amber-500/30 ring-2 ring-amber-300 font-bold' : 'bg-white/10 hover:bg-white/20 text-white'}`} title={t(language, 'prioritySpeakerBtn')} aria-label={t(language, 'prioritySpeakerBtn')}>
                  <Star className={`w-5 h-5 ${isPrioritySpeakerActive ? 'fill-black' : ''}`} />
                </button>
              )}

              <div ref={activitiesMenuRef} className="relative">
                {isActivitiesMenuOpen && (
                  <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-40 w-[300px] sm:w-[332px] p-2.5 rounded-2xl spatial-popover shadow-2xl grid grid-cols-2 gap-1.5 animate-capsule-pop">
                    <button type="button" onClick={() => { onOpenWatchTogether(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                      <Film className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Birlikte İzle</span>
                    </button>
                    <button type="button" onClick={() => { onOpenMiniGames(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                      <Gamepad2 className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Mini Oyunlar</span>
                    </button>
                    <button type="button" onClick={() => { onOpenWhiteboard(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                      <Palette className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Ortak Beyaz Tahta</span>
                    </button>
                    <button type="button" onClick={() => { onOpenSpatialAudio(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                      <Compass className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">3D Uzamsal Ses</span>
                    </button>
                    <button type="button" onClick={() => { onOpenSoundboard(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                      <Sparkles className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Ses Tahtası</span>
                    </button>
                    <button type="button" onClick={() => { onOpenWhisperLists(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                      <Radio className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Fısıltı Listeleri</span>
                    </button>
                    <button type="button" onClick={() => { onOpenTeamSplitter(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                      <Crown className="w-4 h-4 text-emerald-300 shrink-0" />
                      <span className="truncate">Takımlara Böl</span>
                    </button>
                    <button type="button" onClick={() => { onOpenCollabPad(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                      <PenTool className="w-4 h-4 text-sky-300 shrink-0" />
                      <span className="truncate">Ortak Kod &amp; Not Defteri</span>
                    </button>

                    <div className="col-span-2 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border bg-white/[0.04] border-white/[0.08] text-xs">
                      <span className="flex items-center gap-1.5 text-white/80 font-semibold shrink-0">
                        <Droplet className="w-3.5 h-3.5 text-white/65" />
                        <span>Sanal Arka Plan</span>
                      </span>
                      <div className="flex items-center gap-1">
                        {([
                          { id: 'none', label: 'Yok' },
                          { id: 'blur-soft', label: 'Hafif' },
                          { id: 'blur-strong', label: 'Güçlü' },
                          { id: 'studio-dim', label: 'Stüdyo' },
                          { id: 'office-gradient', label: 'Ofis' },
                          { id: 'cyber-grid', label: 'Cyber' },
                        ] as const).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => { setWebcamBgMode(opt.id); setIsActivitiesMenuOpen(false); }}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold transition ${webcamBgMode === opt.id ? 'ui-accent-soft' : 'bg-white/[0.05] text-white/65 hover:text-white'}`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button type="button" onClick={() => { toggleWebcamBlur(); setIsActivitiesMenuOpen(false); }} className={`hidden ${webcamBlurEnabled ? 'text-sky-100' : 'text-white/80'}`} />

                    {typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || window.location.hostname === 'tauri.localhost' || window.location.protocol === 'tauri:') && (
                      <button type="button" onClick={() => { toggleOverlayWindow(); setIsActivitiesMenuOpen(false); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left">
                        <Layers className="w-4 h-4 text-white/75 shrink-0" />
                        <span className="truncate">Oyun İçi Overlay</span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsActivitiesMenuOpen((prev) => !prev)}
                  className={`h-11 px-3.5 rounded-full border flex items-center gap-2 text-xs font-semibold transition-all duration-200 shadow-md ${isActivitiesMenuOpen ? 'bg-indigo-600 border-indigo-400 text-white ring-2 ring-indigo-400/60' : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'}`}
                  title={t(language, 'activitiesMenu')}
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span className="hidden sm:inline">{t(language, 'activitiesMenu')}</span>
                </button>
              </div>

              <div className="w-[1px] h-6 bg-white/20 mx-1" />

              <button onClick={leaveVoiceChannel} className="px-5 h-11 rounded-full bg-red-500 hover:bg-red-600 text-white font-medium text-sm transition-all duration-200 shadow-lg shadow-red-500/30 flex items-center gap-2" title="Ayrıl">
                <PhoneOff className="w-4 h-4" />
                <span className="hidden sm:inline">Ayrıl</span>
              </button>
            </>
          )}
        </div>
      </footer>
    </>
  );
};
