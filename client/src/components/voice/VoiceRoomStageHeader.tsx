import React from 'react';
import {
  Captions,
  Check,
  Compass,
  Copy,
  Crown,
  Disc,
  Focus,
  Layers,
  LayoutGrid,
  Lock,
  Menu,
  MessageSquare,
  MicOff,
  Music2,
  Radio,
  ShieldCheck,
  Sparkles,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useNetworkTelemetry } from '../../context/NetworkMetricsContext';
import { t } from '../../utils/i18n';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { VOICE_FX_PRESETS } from '../../utils/voiceFxChain';
import type { VoiceStageMode } from '../../utils/uiLayoutPrefs';
import type { User } from '../../types';
import { SegmentedControl } from '../ui/SegmentedControl';

export interface VoiceRoomStageHeaderProps {
  onOpenMobileNav?: () => void;
  usersInRoom: User[];
  isConnected: boolean;
  hasAnyScreenShare: boolean;
  stageMode: VoiceStageMode;
  onChangeStageMode: (next: VoiceStageMode) => void;
  showRadioBot: boolean;
  setShowRadioBot: React.Dispatch<React.SetStateAction<boolean>>;
  audioDuckingEnabled: boolean;
  setAudioDuckingEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  liveCaptionsEnabled: boolean;
  setLiveCaptionsEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  showE2eePopover: boolean;
  setShowE2eePopover: React.Dispatch<React.SetStateAction<boolean>>;
  e2eePassInput: string;
  setE2eePassInput: (v: string) => void;
  e2eeCopied: boolean;
  setE2eeCopied: (v: boolean) => void;
  showVoiceChat: boolean;
  setShowVoiceChat: React.Dispatch<React.SetStateAction<boolean>>;
  unreadVoiceChatCount: number;
  isSpatialRadarOpen: boolean;
  setIsSpatialRadarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isVoiceFxOpen: boolean;
  setIsVoiceFxOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenMeetingNotes: () => void;
  isTempRoomEditOpen: boolean;
  setIsTempRoomEditOpen: React.Dispatch<React.SetStateAction<boolean>>;
  tempRoomNameInput: string;
  setTempRoomNameInput: (v: string) => void;
  tempRoomLimitInput: number;
  setTempRoomLimitInput: (v: number) => void;
  tempRoomPassInput: string;
  setTempRoomPassInput: (v: string) => void;
}

export const VoiceRoomStageHeader: React.FC<VoiceRoomStageHeaderProps> = ({
  onOpenMobileNav,
  usersInRoom,
  isConnected,
  hasAnyScreenShare,
  stageMode,
  onChangeStageMode,
  showRadioBot,
  setShowRadioBot,
  audioDuckingEnabled,
  setAudioDuckingEnabled,
  liveCaptionsEnabled,
  setLiveCaptionsEnabled,
  showE2eePopover,
  setShowE2eePopover,
  e2eePassInput,
  setE2eePassInput,
  e2eeCopied,
  setE2eeCopied,
  showVoiceChat,
  setShowVoiceChat,
  unreadVoiceChatCount,
  isSpatialRadarOpen,
  setIsSpatialRadarOpen,
  isVoiceFxOpen,
  setIsVoiceFxOpen,
  onOpenMeetingNotes,
  isTempRoomEditOpen,
  setIsTempRoomEditOpen,
  tempRoomNameInput,
  setTempRoomNameInput,
  tempRoomLimitInput,
  setTempRoomLimitInput,
  tempRoomPassInput,
  setTempRoomPassInput,
}) => {
  const { currentUser, language } = useAuth();
  const { activeChannel, activeServer } = useChat();
  const netTelemetry = useNetworkTelemetry();
  const {
    spatialAudioEnabled,
    voiceFxPreset,
    setVoiceFxPreset,
    activeMeetingNotesBanner,
    isPrioritySpeakerActive,
    prioritySpeakerUsername,
    togglePrioritySpeaker,
    voiceE2eeEnabled,
    sfuE2eeActive,
    voiceE2eeFingerprint,
    setVoiceE2eeConfig,
    voiceTransportMode,
  } = useVoice();
  const [showDiagnostics, setShowDiagnostics] = React.useState(false);
  const {
    socket,
    radioBotState,
    isVoiceRecording,
    voiceRecordingSeconds,
    startVoiceRecording,
    stopVoiceRecording,
    muteAllVoiceChannel,
    hasServerPermission,
  } = useWorkspace();

  if (!activeChannel) return null;

  const rttMs = netTelemetry.ping || 0;
  const effLatency = rttMs / 2 + netTelemetry.jitter * 2 + 10;
  const rFactor = Math.max(
    0,
    Math.min(
      100,
      93.2 -
        (effLatency > 160 ? (effLatency - 160) / 10 + 4 : effLatency / 40) -
        netTelemetry.packetLoss * 2.5
    )
  );
  const voiceMos = Math.max(
    1,
    Math.min(4.5, 1 + 0.035 * rFactor + rFactor * (rFactor - 60) * (100 - rFactor) * 7e-6)
  );
  const qualityTier = voiceMos >= 4.0 ? 'excellent' : voiceMos >= 3.3 ? 'good' : 'poor';
  const qualityLabel =
    qualityTier === 'excellent'
      ? t(language, 'voiceQualityExcellent')
      : qualityTier === 'good'
        ? t(language, 'voiceQualityGood')
        : t(language, 'voiceQualityPoor');

  return (
    <>
      <header className="h-14 px-3 sm:px-6 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 bg-gradient-to-r from-[#0b101d]/85 via-[#0e1526]/75 to-[#0b101d]/85 backdrop-blur-2xl shadow-sm">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {onOpenMobileNav && (
            <button type="button" onClick={onOpenMobileNav} className="md:hidden w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition shrink-0" title="Menüyü Aç">
              <Menu className="w-4 h-4" />
            </button>
          )}
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Radio className="w-4 h-4 animate-pulse" />
          </div>
          <div className="min-w-0">
            <h2 className="font-semibold text-white text-sm tracking-tight flex items-center gap-2 truncate">
              <span className="truncate">{activeChannel.name}</span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 font-semibold px-2 py-0.5 rounded-full shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {activeChannel.userLimit && activeChannel.userLimit > 0 ? `${usersInRoom.length} / ${activeChannel.userLimit} ${t(language, 'participantsCount')}` : `${usersInRoom.length} ${t(language, 'participantsCount')}`}
              </span>
              <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] bg-white/5 text-white/60 border border-white/10 font-mono px-2 py-0.5 rounded-full shrink-0">
                <span>{activeChannel.bitrateKbps || activeServer?.bitrateKbps || 128} kbps</span>
                <span className={`px-1 rounded text-[9px] font-bold uppercase ${voiceTransportMode === 'sfu' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/60'}`} title={voiceTransportMode === 'sfu' ? 'LiveKit SFU Modu Aktif' : 'P2P Mesh Modu'}>
                  {voiceTransportMode === 'sfu' ? 'SFU' : 'P2P'}
                </span>
                {voiceTransportMode === 'sfu' && sfuE2eeActive && (
                  <span className="px-1 rounded text-[9px] font-bold uppercase bg-sky-500/20 text-sky-300" title="LiveKit SFU E2EE Worker Aktif">
                    SFU E2EE
                  </span>
                )}
              </span>
              {isConnected && (
                <div className="relative hidden sm:inline-flex items-center shrink-0">
                  <button
                    type="button"
                    data-testid="voice-quality-badge"
                    onClick={() => setShowDiagnostics((v) => !v)}
                    title={`${t(language, 'voiceQualityLabel')}: ${qualityLabel} (MOS ${voiceMos.toFixed(1)} · ${rttMs}ms · loss %${netTelemetry.packetLoss.toFixed(1)})`}
                    className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border cursor-pointer transition hover:brightness-110 shrink-0 ${
                      qualityTier === 'excellent'
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : qualityTier === 'good'
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        qualityTier === 'excellent'
                          ? 'bg-emerald-400'
                          : qualityTier === 'good'
                            ? 'bg-amber-400'
                            : 'bg-rose-400 animate-pulse'
                      }`}
                    />
                    <span>MOS {voiceMos.toFixed(1)}</span>
                    <span className="text-white/55">· {rttMs}ms</span>
                  </button>
                  {showDiagnostics && (
                    <div
                      data-testid="voice-diagnostics-popover"
                      className="absolute top-full left-0 mt-2 z-50 w-64 rounded-2xl bg-[#0d1220]/95 border border-white/15 p-3 shadow-2xl backdrop-blur-xl text-left space-y-2"
                    >
                      <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                        <span className="text-[11px] font-bold text-white tracking-tight">
                          {t(language, 'voiceDiagnosticsTitle')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowDiagnostics(false)}
                          className="text-white/45 hover:text-white transition"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                        <div className="text-white/55">{t(language, 'voiceRttLabel')}</div>
                        <div className="text-right font-semibold text-white">{rttMs} ms</div>
                        <div className="text-white/55">{t(language, 'voiceJitterLabel')}</div>
                        <div className="text-right font-semibold text-white">{netTelemetry.jitter.toFixed(1)} ms</div>
                        <div className="text-white/55">{t(language, 'voicePacketLossLabel')}</div>
                        <div className="text-right font-semibold text-white">%{netTelemetry.packetLoss.toFixed(1)}</div>
                        <div className="text-white/55">{t(language, 'voiceTransportLabel')}</div>
                        <div className="text-right font-semibold text-emerald-300">
                          {voiceTransportMode === 'sfu' ? 'SFU' : 'P2P'}
                          {voiceE2eeEnabled || sfuE2eeActive ? ' · E2EE' : ''}
                        </div>
                        <div className="text-white/55">{t(language, 'voiceBitrateLabel')}</div>
                        <div className="text-right font-semibold text-white">
                          {activeChannel.bitrateKbps || activeServer?.bitrateKbps || 128} kbps
                        </div>
                      </div>
                      <div className="pt-1 border-t border-white/10">
                        <svg viewBox="0 0 120 28" className="w-full h-7 overflow-visible" aria-hidden="true">
                          <polyline
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            className="text-emerald-400"
                            points={(() => {
                              const pts = netTelemetry.pingHistory.length > 1
                                ? netTelemetry.pingHistory.slice(-16)
                                : [rttMs || 15, rttMs || 15];
                              const maxPing = Math.max(40, ...pts);
                              return pts
                                .map((p, idx) => {
                                  const x = (idx / Math.max(1, pts.length - 1)) * 120;
                                  const y = 26 - Math.min(24, (p / maxPing) * 22);
                                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                                })
                                .join(' ');
                            })()}
                          />
                        </svg>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-white/60 overflow-x-auto no-scrollbar py-1 max-w-[56vw] sm:max-w-[72vw] shrink-0">
          {!hasAnyScreenShare && usersInRoom.length > 0 && (
            <SegmentedControl<VoiceStageMode>
              ariaLabel="Ses sahnesi düzeni"
              value={stageMode}
              onChange={onChangeStageMode}
              className="shrink-0"
              options={[
                { id: 'spotlight', label: 'Spotlight', icon: <Focus className="w-3 h-3" /> },
                { id: 'filmstrip', label: 'Filmstrip', icon: <Layers className="w-3 h-3" /> },
                { id: 'gallery', label: 'Gallery', icon: <LayoutGrid className="w-3 h-3" /> },
              ]}
            />
          )}
          {(currentUser?.role === 'admin' || isUserServerOwner(currentUser, activeServer)) && usersInRoom.length > 1 && (
            <button
              type="button"
              onClick={() => {
                const anyUnmuted = usersInRoom.some((u) => u.id !== currentUser?.id && u.role !== 'admin' && !u.isServerMuted);
                muteAllVoiceChannel(activeChannel.id, anyUnmuted);
              }}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 transition text-xs font-medium shrink-0"
              title="Toplantı Modu: Odadaki katılımcıları sunucudan topluca sustur / aç"
            >
              <MicOff className="w-3.5 h-3.5" />
              <span>{t(language, 'muteAllVoice')}</span>
            </button>
          )}
          {isConnected && (isUserServerOwner(currentUser, activeServer) || currentUser?.role === 'admin' || hasServerPermission('priority_speaker')) && (
            <button
              type="button"
              onClick={togglePrioritySpeaker}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${isPrioritySpeakerActive ? 'bg-amber-500/25 border-amber-400/60 text-amber-200 shadow-lg shadow-amber-500/20' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`}
              title="Öncelikli Konuşmacı: Konuştuğunuzda odadaki diğer herkesin sesini otomatik kısar"
            >
              <Crown className={`w-3.5 h-3.5 ${isPrioritySpeakerActive ? 'text-amber-300' : ''}`} />
              <span>{t(language, 'prioritySpeakerBtn')}</span>
            </button>
          )}
          {prioritySpeakerUsername && (
            <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold shrink-0 animate-pulse">
              <Crown className="w-3 h-3 text-amber-300" />
              <span>{prioritySpeakerUsername} Öncelikli Konuşmacı Aktif</span>
            </span>
          )}
          {isConnected && (
            <button
              onClick={isVoiceRecording ? stopVoiceRecording : startVoiceRecording}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${isVoiceRecording ? 'bg-red-500/20 border-red-500 text-red-300 shadow-lg shadow-red-500/20' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`}
              title={isVoiceRecording ? 'Kaydı Durdur ve İndir' : 'Kanal Sesini Kaydet (Toplantı/Oda Kaydedici)'}
            >
              <Disc className={`w-3.5 h-3.5 ${isVoiceRecording ? 'text-red-400 animate-spin' : ''}`} />
              <span>
                {isVoiceRecording
                  ? `${Math.floor(voiceRecordingSeconds / 60).toString().padStart(2, '0')}:${(voiceRecordingSeconds % 60).toString().padStart(2, '0')} Kaydediliyor`
                  : t(language, 'channelRecord')}
              </span>
            </button>
          )}

          <button onClick={() => setShowRadioBot(!showRadioBot)} className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${showRadioBot || radioBotState.isPlaying ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`} title="Kanal İçi Radyo & Müzik Botu">
            <Music2 className="w-3.5 h-3.5" />
            <span>{t(language, 'radioBot')}</span>
            {radioBotState.isPlaying && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
          </button>

          <button onClick={() => setAudioDuckingEnabled((prev) => !prev)} className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${audioDuckingEnabled ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/60'}`} title="Audio Ducking: Biri konuşurken Radyo/Müzik sesini otomatik %30'a düşür">
            <Volume2 className="w-3.5 h-3.5" />
            <span>{t(language, 'ducking')}</span>
          </button>

          <button onClick={() => setLiveCaptionsEnabled((prev) => !prev)} className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${liveCaptionsEnabled ? 'bg-sky-500/20 border-sky-400/50 text-sky-300' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`} title={t(language, 'liveCaptions')}>
            <Captions className="w-3.5 h-3.5" />
            <span>{t(language, 'liveCaptions')}</span>
          </button>

          <button type="button" onClick={() => { setShowE2eePopover((v) => !v); setIsVoiceFxOpen(false); setIsTempRoomEditOpen(false); }} className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${voiceE2eeEnabled ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 shadow-sm' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`} title="Ses & Medya Uçtan Uca Şifreleme (E2EE)">
            {voiceE2eeEnabled ? <ShieldCheck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{voiceE2eeEnabled ? 'Medya E2EE Açık' : 'Medya E2EE'}</span>
          </button>

          <button onClick={() => setShowVoiceChat((prev) => !prev)} className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${showVoiceChat ? 'bg-blue-500/20 border-blue-400/50 text-blue-300' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`} title="Ses Odası İçi Yazılı Sohbet">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{t(language, 'roomChat')}</span>
            {unreadVoiceChatCount > 0 && <span className="px-1.5 py-0.2 rounded-full bg-blue-500/35 text-[10px] font-bold text-white">{unreadVoiceChatCount}</span>}
          </button>

          <button type="button" onClick={() => setIsSpatialRadarOpen((prev) => !prev)} className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${isSpatialRadarOpen || spatialAudioEnabled ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`} title="3B Stereo Ses Sahnesi (Radar)">
            <Compass className="w-3.5 h-3.5" />
            <span>3B Sahne</span>
          </button>

          <button type="button" onClick={() => { setIsVoiceFxOpen((prev) => !prev); setShowE2eePopover(false); setIsTempRoomEditOpen(false); }} className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${voiceFxPreset !== 'none' ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-300' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`} title="Gerçek Zamanlı Mikrofon Ses Efekti (Voice FX)">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{voiceFxPreset === 'none' ? 'Ses FX' : `FX: ${voiceFxPreset}`}</span>
          </button>

          {isConnected && (
            <button type="button" onClick={onOpenMeetingNotes} className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${activeMeetingNotesBanner?.active && activeMeetingNotesBanner.channelId === activeChannel.id ? 'bg-rose-500/25 border-rose-400/60 text-rose-200 animate-pulse' : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'}`} title="Ortak Onaylı Toplantı Notu Çıkarıcı">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{t(language, 'meetingNotesBtn')}</span>
            </button>
          )}

          {isConnected && activeChannel.isTemporary && activeServer && (activeChannel.createdByUserId === currentUser?.id || (activeChannel.tempOwnerUsername && activeChannel.tempOwnerUsername.toLowerCase() === currentUser?.username?.toLowerCase()) || currentUser?.role === 'admin') && (
            <button
              type="button"
              onClick={() => {
                setTempRoomNameInput(activeChannel.name);
                setTempRoomLimitInput(activeChannel.userLimit || 0);
                setTempRoomPassInput(activeChannel.password || '');
                setIsTempRoomEditOpen((v) => !v);
                setShowE2eePopover(false);
                setIsVoiceFxOpen(false);
              }}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-medium transition shrink-0"
              title="Geçici Odanın Adını, Kişi Limitini veya Şifresini Düzenle"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t(language, 'editMyRoom')}</span>
            </button>
          )}

          {hasAnyScreenShare && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 text-red-400 border border-red-500/30 text-[11px] font-medium shrink-0">
              <Tv className="w-3.5 h-3.5 animate-pulse" />
              {t(language, 'screenShareActive')}
            </span>
          )}
        </div>
      </header>

      {showE2eePopover && (
        <div className="absolute right-4 top-16 z-50 w-72 p-3.5 rounded-2xl bg-[#141722]/98 backdrop-blur-2xl border border-white/15 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Ses / Medya E2EE
            </span>
            <button type="button" onClick={() => setShowE2eePopover(false)} className="text-white/40 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-white/60 leading-snug">Odadaki katılımcılarla ortak bir parola belirleyerek WebRTC medya karelerini uçtan uca şifreleyin.</p>
          <input type="password" value={e2eePassInput} onChange={(e) => setE2eePassInput(e.target.value)} placeholder="Ortak oda parolası..." className="w-full bg-black/40 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-white/35 outline-none focus:border-emerald-400" />
          {voiceE2eeEnabled && voiceE2eeFingerprint && (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
              <span className="text-[10px] text-emerald-200/80">SAS Doğrulama:</span>
              <button
                type="button"
                onClick={() => { navigator.clipboard?.writeText(voiceE2eeFingerprint).catch(() => {}); setE2eeCopied(true); setTimeout(() => setE2eeCopied(false), 1500); }}
                className="inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-300 hover:text-emerald-200"
              >
                <span>{voiceE2eeFingerprint}</span>
                {e2eeCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button type="button" disabled={!e2eePassInput.trim()} onClick={() => void setVoiceE2eeConfig(true, e2eePassInput.trim())} className="flex-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white transition">
              {voiceE2eeEnabled ? 'Anahtarı Güncelle' : 'E2EE Aktifleştir'}
            </button>
            {voiceE2eeEnabled && (
              <button type="button" onClick={() => { void setVoiceE2eeConfig(false, ''); setE2eePassInput(''); }} className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold text-rose-200 transition">
                {t(language, 'closeAction')}
              </button>
            )}
          </div>
        </div>
      )}

      {isVoiceFxOpen && (
        <div className="absolute right-4 top-16 z-50 w-56 rounded-2xl bg-[#141722]/98 backdrop-blur-2xl border border-white/15 p-2 shadow-2xl space-y-1">
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">Mikrofon Ses Efektleri</div>
          {VOICE_FX_PRESETS.map((preset) => (
            <button key={preset.id} type="button" onClick={() => { void setVoiceFxPreset(preset.id); setIsVoiceFxOpen(false); }} className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition ${voiceFxPreset === preset.id ? 'bg-fuchsia-500/25 text-fuchsia-200 font-bold' : 'text-white/80 hover:bg-white/10'}`}>
              <div>{preset.label}</div>
              <div className="text-[10px] text-white/45">{preset.description}</div>
            </button>
          ))}
        </div>
      )}

      {isTempRoomEditOpen && activeServer && (
        <div className="absolute right-4 top-16 z-50 w-64 rounded-2xl border border-white/15 bg-[#121622]/95 p-3 shadow-2xl space-y-2.5 text-xs text-white backdrop-blur-2xl">
          <div className="font-bold text-emerald-300">Geçici Oda Ayarları</div>
          <input type="text" value={tempRoomNameInput} onChange={(e) => setTempRoomNameInput(e.target.value)} placeholder="Oda adı..." className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-emerald-400" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-white/65">Kişi Limiti (0=Sınırsız)</span>
            <input type="number" min={0} max={99} value={tempRoomLimitInput} onChange={(e) => setTempRoomLimitInput(Math.max(0, Math.min(99, Number(e.target.value) || 0)))} className="w-16 px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-xs text-center font-mono" />
          </div>
          <input type="text" value={tempRoomPassInput} onChange={(e) => setTempRoomPassInput(e.target.value)} placeholder="Şifre (boş = şifresiz)" className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-emerald-400" />
          <div className="flex justify-end gap-1.5 pt-1">
            <button type="button" onClick={() => setIsTempRoomEditOpen(false)} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px]">{t(language, 'cancelAction')}</button>
            <button
              type="button"
              onClick={() => {
                socket?.emit('update_temp_voice_room', { serverId: activeServer.id, channelId: activeChannel.id, name: tempRoomNameInput, userLimit: tempRoomLimitInput, password: tempRoomPassInput });
                setIsTempRoomEditOpen(false);
              }}
              className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-[11px]"
            >
              {t(language, 'save')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
