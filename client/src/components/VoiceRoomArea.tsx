import React, { useRef, useEffect, useState, Suspense, lazy } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { isUserServerOwner } from '../utils/serverIdentity';
import { t } from '../utils/i18n';
import { ViewerStreamQuality, ScreenShareStats, ScreenShareLaserPoint } from '../types';
import { SoundboardModal } from './SoundboardModal';
import { VoiceRadioWidget } from './VoiceRadioWidget';
import { WhiteboardModal } from './WhiteboardModal';
import { WatchTogetherModal } from './WatchTogetherModal';
import { SpatialAudioModal } from './SpatialAudioModal';
import { MiniGamesModal } from './MiniGamesModal';
const GoLiveModal = lazy(() => import('./GoLiveModal').then((m) => ({ default: m.GoLiveModal })));
const InstantReplayModal = lazy(() =>
  import('./voice/InstantReplayModal').then((m) => ({ default: m.InstantReplayModal }))
);
const TeamSplitterModal = lazy(() =>
  import('./voice/TeamSplitterModal').then((m) => ({ default: m.TeamSplitterModal }))
);
const CollaborativePadModal = lazy(() =>
  import('./chat/CollaborativePadModal').then((m) => ({ default: m.CollaborativePadModal }))
);
import { WhisperListsModal } from './WhisperListsModal';
import { VoiceUserContextMenu } from './VoiceUserContextMenu';
import { AvatarView } from './AvatarView';
import { StageChannelView } from './voice/StageChannelView';
import { ScreenAnnotationOverlay } from './voice/ScreenAnnotationOverlay';
import { LiveCaptionsOverlay } from './voice/LiveCaptionsOverlay';
import { ClipTrimModal } from './voice/ClipTrimModal';
import { SpatialAudioRadarPanel } from './voice/SpatialAudioRadarPanel';
import { MeetingNotesModal } from './voice/MeetingNotesModal';
import { VOICE_FX_PRESETS } from '../utils/voiceFxChain';
import { requestAndroidPip, syncAndroidStreamWatchState } from '../utils/mobileVoiceBridge';
import { InlineMarkdown } from './chat/MessageTextRenderer';
import { shouldDimStageControls } from '../utils/spatialGlass';
import { SegmentedControl } from './ui/SegmentedControl';
import { AudioSpectrumBar } from './voice/AudioSpectrumBar';
import { loadVoiceStageMode, saveVoiceStageMode, type VoiceStageMode } from '../utils/uiLayoutPrefs';
import { isAllowedVoiceReactionEmoji, VOICE_ROOM_REACTION_EMOJIS } from '../utils/swipeToReply';
import { uploadAttachmentFile } from '../utils/uploadAttachment';
import { resolveMediaUrl } from '../utils/authFetch';
import { appToast } from '../utils/appDialogs';
import {
  createStreamClipRecorder,
  downloadClipBlob,
  type StreamClipRecorderHandle,
} from '../utils/streamClipRecorder';
import {
  Mic,
  MicOff,
  Headphones,
  PhoneOff,
  Radio,
  Monitor,
  VolumeX,
  Maximize2,
  Tv,
  Sparkles,
  Music2,
  Volume2,
  Disc,
  Video,
  VideoOff,
  Palette,
  Star,
  Film,
  Compass,
  Gamepad2,
  Minimize2,
  Hand,
  Layers,
  Menu,
  MessageSquare,
  Send,
  X,
  LayoutGrid,
  Focus,
  Droplet,
  PenTool,
  Trash2,
  Captions,
  Paperclip,
  Lock,
  ShieldCheck,
  Copy,
  Check,
  Scissors,
  Download,
  Crown,
  RotateCcw,
} from 'lucide-react';

// Video component for displaying live WebRTC screen share stream
const VideoStreamPlayer: React.FC<{
  stream: MediaStream;
  title: string;
  channelId?: string;
  presenterId?: string;
  isLocalStream?: boolean;
  viewerNames?: string[];
  isFocused?: boolean;
  onToggleFocus?: () => void;
  canSelectQuality?: boolean;
  selectedQuality?: ViewerStreamQuality;
  onSelectQuality?: (quality: ViewerStreamQuality) => void;
  getStreamStats?: (presenterUserId?: string) => Promise<ScreenShareStats | null>;
  laserPoints?: ScreenShareLaserPoint[];
  onSendLaser?: (x: number, y: number) => void;
  annotateLabel?: string;
  clearAnnotateLabel?: string;
}> = ({
  stream,
  title,
  channelId,
  presenterId,
  isLocalStream = false,
  viewerNames = [],
  isFocused,
  onToggleFocus,
  canSelectQuality,
  selectedQuality = 'auto',
  onSelectQuality,
  getStreamStats,
  laserPoints = [],
  onSendLaser,
  annotateLabel = 'Ekran Üzerine Çiz',
  clearAnnotateLabel = 'Çizimleri Temizle',
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastLaserSentRef = useRef(0);
  const gainCtxRef = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);
  const [hdrBoost, setHdrBoost] = useState(false);
  const [isStreamMuted, setIsStreamMuted] = useState<boolean>(isLocalStream);
  const [streamVolume, setStreamVolume] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('cakma_default_stream_volume');
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) return Math.min(1, Math.max(0, parsed / 100));
      }
    } catch {}
    return 0.8;
  });
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState<ScreenShareStats | null>(null);
  const [laserMode, setLaserMode] = useState(false);
  const [annotateMode, setAnnotateMode] = useState(false);
  const [annotateColor, setAnnotateColor] = useState('#f43f5e');
  const [clearAnnotSignal, setClearAnnotSignal] = useState(0);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  useEffect(() => {
    if (!videoRef.current) return;
    const effectiveMuted = isLocalStream || isStreamMuted || streamVolume === 0;
    if (!effectiveMuted && streamVolume > 1 && stream) {
      videoRef.current.muted = true;
      try {
        if (!gainCtxRef.current) {
          const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (Ctx && stream.getAudioTracks().length > 0) {
            const ctx = new Ctx();
            const src = ctx.createMediaStreamSource(stream);
            const gain = ctx.createGain();
            gain.gain.value = streamVolume;
            src.connect(gain);
            gain.connect(ctx.destination);
            gainCtxRef.current = { ctx, gain };
          }
        } else {
          gainCtxRef.current.gain.gain.value = streamVolume;
          if (gainCtxRef.current.ctx.state === 'suspended') {
            void gainCtxRef.current.ctx.resume().catch(() => {});
          }
        }
      } catch {}
    } else {
      if (gainCtxRef.current) {
        gainCtxRef.current.gain.gain.value = 0;
      }
      videoRef.current.muted = effectiveMuted;
      videoRef.current.volume = Math.min(1, Math.max(0, streamVolume));
    }
  }, [isLocalStream, isStreamMuted, streamVolume, stream]);

  useEffect(() => {
    return () => {
      if (gainCtxRef.current) {
        gainCtxRef.current.ctx.close().catch(() => {});
        gainCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!showStats || !getStreamStats) return;
    let active = true;
    const poll = async () => {
      const next = await getStreamStats(isLocalStream ? undefined : presenterId);
      if (active && next) setStats(next);
    };
    poll();
    const timer = window.setInterval(poll, 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [showStats, getStreamStats, isLocalStream, presenterId]);

  const emitLaserFromEvent = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!laserMode || !onSendLaser || !containerRef.current) return;
    const now = Date.now();
    if (now - lastLaserSentRef.current < 65) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    lastLaserSentRef.current = now;
    onSendLaser(x, y);
  };

  const handleFullscreen = () => {
    if (videoRef.current) {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        videoRef.current.requestFullscreen();
      }
    }
  };

  const handlePip = async () => {
    try {
      if (requestAndroidPip()) return;
      if (videoRef.current && 'requestPictureInPicture' in videoRef.current) {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else {
          await (videoRef.current as any).requestPictureInPicture();
        }
      }
    } catch {}
  };

  return (
    <div
      ref={containerRef}
      onClick={emitLaserFromEvent}
      onMouseMove={(e) => {
        if (e.buttons === 1) emitLaserFromEvent(e);
      }}
      className={`relative w-full h-full rounded-2xl overflow-hidden bg-black/80 border border-white/10 shadow-2xl flex items-center justify-center group ${
        laserMode ? 'cursor-crosshair' : ''
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocalStream || isStreamMuted || streamVolume === 0}
        className="w-full h-full object-contain transition-[filter] duration-200"
        style={hdrBoost ? { filter: 'contrast(1.12) saturate(1.18) brightness(1.04)' } : undefined}
      />

      {/* Ephemeral Screen Annotation Layer */}
      {channelId && presenterId && (
        <ScreenAnnotationOverlay
          channelId={channelId}
          targetSharerId={presenterId}
          active={annotateMode}
          color={annotateColor}
          clearSignal={clearAnnotSignal}
        />
      )}

      {/* Ephemeral Laser Pointer Overlay */}
      {laserPoints.map((pt) => (
        <div
          key={pt.id}
          style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-1"
        >
          <span
            className="w-3.5 h-3.5 rounded-full shadow-[0_0_12px_rgba(244,63,94,0.95)] ring-2 ring-white/80 animate-ping"
            style={{ backgroundColor: pt.color }}
          />
          <span className="px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-bold text-white border border-white/15 whitespace-nowrap">
            {pt.fromUsername}
          </span>
        </div>
      ))}

      {/* iOS Floating Stream Badge + Viewer Count */}
      <div className="absolute top-4 left-4 flex items-center gap-2 z-10">
        <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-2 text-xs font-medium text-white shadow-lg">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          <span className="w-2 h-2 rounded-full bg-red-500 -ml-4" />
          <span>CANLI · {title}</span>
          {hdrBoost && (
            <span className="px-1.5 py-0.2 rounded bg-gradient-to-r from-amber-500 to-rose-500 text-[9px] font-black text-white">
              HDR+
            </span>
          )}
        </div>
        <div
          className="bg-black/60 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-white/10 text-[11px] font-semibold text-white/85 shadow-lg"
          title={viewerNames.length > 0 ? `İzleyenler: ${viewerNames.join(', ')}` : 'Odada başka izleyici yok'}
        >
          👁️ {viewerNames.length} İzleyici
        </div>
      </div>

      {/* Action Buttons: Quality + Laser + Stats + HDR+ + PiP + Focus Mode + Fullscreen */}
      <div className="absolute top-4 right-4 flex items-center gap-1.5 flex-wrap justify-end opacity-0 group-hover:opacity-100 transition z-10">
        {canSelectQuality && onSelectQuality && (
          <select
            value={selectedQuality}
            onChange={(e) => onSelectQuality(e.target.value as ViewerStreamQuality)}
            className="px-2.5 py-1.5 bg-black/75 hover:bg-black/90 backdrop-blur-md rounded-full text-xs font-semibold text-white border border-white/15 shadow-lg outline-none cursor-pointer"
            title="İzleme Kalitesini Seç"
          >
            <option value="auto">Kalite: Oto</option>
            <option value="source">Kaynak</option>
            <option value="1080">1080p</option>
            <option value="720">720p</option>
            <option value="480">480p</option>
            <option value="360">360p</option>
          </select>
        )}
        {onSendLaser && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLaserMode((prev) => {
                const next = !prev;
                if (next) setAnnotateMode(false);
                return next;
              });
            }}
            className={`px-3 py-1.5 backdrop-blur-md rounded-full text-xs font-semibold transition border shadow-lg ${
              laserMode
                ? 'bg-rose-500/85 border-rose-300/60 text-white'
                : 'bg-black/60 hover:bg-black/90 border-white/10 text-white/80 hover:text-white'
            }`}
            title="Yayın Üzerinde Lazer İşaretçi (Tıkla veya Sürükle)"
          >
            Lazer
          </button>
        )}
        {channelId && presenterId && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 bg-black/60 backdrop-blur-md rounded-full border border-white/10 p-0.5 shadow-lg"
          >
            <button
              type="button"
              onClick={() => {
                setAnnotateMode((prev) => {
                  const next = !prev;
                  if (next) setLaserMode(false);
                  return next;
                });
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 transition ${
                annotateMode
                  ? 'bg-amber-500 text-black'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
              title={annotateLabel}
            >
              <PenTool className="w-3 h-3" />
              <span>{annotateLabel}</span>
            </button>
            {annotateMode && (
              <>
                {['#f43f5e', '#fbbf24', '#34d399', '#38bdf8'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAnnotateColor(hex)}
                    className={`w-4 h-4 rounded-full border transition ${
                      annotateColor === hex ? 'border-white scale-110' : 'border-black/40 opacity-75'
                    }`}
                    style={{ backgroundColor: hex }}
                    title="Çizim Rengi"
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setClearAnnotSignal((c) => c + 1)}
                  className="p-1 rounded-full hover:bg-rose-500/30 text-rose-300 transition"
                  title={clearAnnotateLabel}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        )}
        {getStreamStats && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowStats((prev) => !prev);
            }}
            className={`px-3 py-1.5 backdrop-blur-md rounded-full text-xs font-semibold transition border shadow-lg ${
              showStats
                ? 'bg-emerald-500/80 border-emerald-300/60 text-white'
                : 'bg-black/60 hover:bg-black/90 border-white/10 text-white/80 hover:text-white'
            }`}
            title="Canlı Yayın İstatistikleri (Codec, FPS, Bitrate)"
          >
            İstatistik
          </button>
        )}
        <button
          type="button"
          onClick={() => setHdrBoost((prev) => !prev)}
          className={`px-3 py-1.5 backdrop-blur-md rounded-full text-xs font-semibold transition border shadow-lg ${
            hdrBoost
              ? 'bg-amber-500/80 border-amber-300/60 text-white'
              : 'bg-black/60 hover:bg-black/90 border-white/10 text-white/80 hover:text-white'
          }`}
          title="HDR+ Canlı Renk ve Kontrast İyileştirme"
        >
          HDR+
        </button>
        <button
          type="button"
          onClick={handlePip}
          className="px-3 py-1.5 bg-black/60 hover:bg-black/90 backdrop-blur-md rounded-full text-xs font-semibold text-white/80 hover:text-white transition border border-white/10 shadow-lg"
          title="Resim İçinde Resim (PiP)"
        >
          PiP
        </button>
        {onToggleFocus && (
          <button
            onClick={onToggleFocus}
            className={`px-3 py-1.5 backdrop-blur-md rounded-full text-xs font-semibold transition border shadow-lg flex items-center gap-1.5 ${
              isFocused
                ? 'bg-blue-500/80 hover:bg-blue-500 text-white border-blue-400/50'
                : 'bg-black/60 hover:bg-black/90 text-white/80 hover:text-white border-white/10'
            }`}
            title={isFocused ? 'Odak Modundan Çık' : 'Ekranı Odakla'}
          >
            {isFocused ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFocused ? 'Odaktan Çık' : 'Odakla'}</span>
          </button>
        )}
        <button
          onClick={handleFullscreen}
          className="p-2 bg-black/60 hover:bg-black/90 backdrop-blur-md rounded-full text-white/80 hover:text-white transition border border-white/10 shadow-lg"
          title="Tam Ekran Yap"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Stats for Nerds Card */}
      {showStats && (
        <div className="absolute bottom-4 left-4 z-10 bg-black/75 backdrop-blur-md border border-white/15 rounded-xl px-3 py-2 text-[11px] font-mono text-white/90 space-y-0.5 shadow-xl">
          <div className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider">Yayın İstatistikleri</div>
          {stats ? (
            <>
              <div>Codec: <span className="text-white font-semibold">{stats.codec}</span></div>
              <div>Çözünürlük: <span className="text-white font-semibold">{stats.width}×{stats.height} @ {stats.fps} fps</span></div>
              <div>Bit Hızı: <span className="text-white font-semibold">{stats.bitrateKbps} kbps ({(stats.bitrateKbps / 1000).toFixed(1)} Mbps)</span></div>
              <div>Paket Kaybı: <span className="text-white font-semibold">{stats.packetsLost}</span></div>
            </>
          ) : (
            <div className="text-white/60">Ölçülüyor...</div>
          )}
        </div>
      )}

      {/* Viewer Stream Audio Control */}
      {!isLocalStream && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-4 right-4 z-10 bg-black/70 backdrop-blur-md border border-white/15 rounded-full px-3 py-1.5 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition shadow-lg"
        >
          <button
            type="button"
            onClick={() => setIsStreamMuted((prev) => !prev)}
            className="text-white/85 hover:text-white transition"
            title={isStreamMuted ? 'Yayın Sesini Aç' : 'Yayın Sesini Kapat'}
          >
            {isStreamMuted || streamVolume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={isStreamMuted ? 0 : streamVolume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setStreamVolume(v);
              if (v > 0 && isStreamMuted) setIsStreamMuted(false);
            }}
            className="w-20 accent-emerald-400 cursor-pointer"
            title={`Yayın Sesi: %${Math.round((isStreamMuted ? 0 : streamVolume) * 100)}`}
          />
          <span className="text-[10px] font-mono text-white/75 w-8 text-right">
            %{Math.round((isStreamMuted ? 0 : streamVolume) * 100)}
          </span>
        </div>
      )}
    </div>
  );
};

interface VoiceRoomAreaProps {
  onOpenMobileNav?: () => void;
}

export const VoiceRoomArea: React.FC<VoiceRoomAreaProps> = ({ onOpenMobileNav }) => {
  const { currentUser, currentServerHost, language } = useAuth();
  const { activeChannel, activeServer, onlineUsers, messagesMap, sendMessage, addReaction } = useChat();
  const { connectedVoiceChannelId, joinVoiceChannel, leaveVoiceChannel, isMuted, isDeafened, isSpeaking, toggleMute, toggleDeafen, isScreenSharing, startScreenShare, stopScreenShare, screenStream, remoteScreenStreams, inputMode, pttKey, isPttActive, isWebcamActive, toggleWebcam, webcamStream, spatialAudioEnabled, setSpatialAudioEnabled, spatialPositions, setPeerSpatialPosition, autoArrangeSpatialPositions, voiceFxPreset, setVoiceFxPreset, activeMeetingNotesBanner, isPrioritySpeakerActive, prioritySpeakerUsername, togglePrioritySpeaker, toggleRaiseHand, voiceE2eeEnabled, sfuE2eeActive, voiceE2eeFingerprint, setVoiceE2eeConfig, voiceTransportMode } = useVoice();
  const { socket, playSoundboard, activeSoundboardEffect, radioBotState, syncRadioState, userVolumes, setUserVolume, userLocalMutes, toggleUserLocalMute, isVoiceRecording, voiceRecordingSeconds, startVoiceRecording, stopVoiceRecording, webcamBlurEnabled, toggleWebcamBlur, webcamBgMode, setWebcamBgMode, activeWhisperFrom, sendWhisper, toggleOverlayWindow, requestScreenShareQuality, updateLiveScreenShareSettings, getScreenShareStats, laserPoints, sendScreenShareLaser, muteAllVoiceChannel, hasServerPermission } = useWorkspace();
  const [stageMode, setStageMode] = useState<VoiceStageMode>(() => loadVoiceStageMode());
  const [spotlightUserId, setSpotlightUserId] = useState<string | null>(null);
  const handleChangeStageMode = (next: VoiceStageMode) => {
    setStageMode(next);
    saveVoiceStageMode(next);
  };

  const [isSoundboardOpen, setIsSoundboardOpen] = useState(false);

  useEffect(() => {
    const handler = () => setIsSoundboardOpen((prev) => !prev);
    window.addEventListener('cakma-open-soundboard', handler);
    return () => window.removeEventListener('cakma-open-soundboard', handler);
  }, []);
  const [isWhisperListsOpen, setIsWhisperListsOpen] = useState(false);
  const [showRadioBot, setShowRadioBot] = useState(false);
  const [showVoiceChat, setShowVoiceChat] = useState(false);
  const [voiceChatInput, setVoiceChatInput] = useState('');
  const [lastReadVoiceChatCount, setLastReadVoiceChatCount] = useState(0);
  const [voiceChatUploading, setVoiceChatUploading] = useState(false);
  const voiceChatFileRef = useRef<HTMLInputElement>(null);
  const voiceChatEndRef = useRef<HTMLDivElement>(null);
  const [showE2eePopover, setShowE2eePopover] = useState(false);
  const [e2eePassInput, setE2eePassInput] = useState('');
  const [e2eeCopied, setE2eeCopied] = useState(false);
  const [audioDuckingEnabled, setAudioDuckingEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('cakma_ducking_enabled');
      return raw !== null ? raw === 'true' : true;
    } catch {
      return true;
    }
  });
  const duckingLevelPercent = (() => {
    try {
      const raw = Number(localStorage.getItem('cakma_ducking_level'));
      return Number.isFinite(raw) && raw >= 10 && raw <= 70 ? raw : 30;
    } catch {
      return 30;
    }
  })();
  const [volumePopoverUserId, setVolumePopoverUserId] = useState<string | null>(null);
  const [isWhiteboardOpen, setIsWhiteboardOpen] = useState(false);
  const [isWatchTogetherOpen, setIsWatchTogetherOpen] = useState(false);
  const [isSpatialAudioOpen, setIsSpatialAudioOpen] = useState(false);
  const [isSpatialRadarOpen, setIsSpatialRadarOpen] = useState(false);
  const [isMeetingNotesOpen, setIsMeetingNotesOpen] = useState(false);
  const [isTempRoomEditOpen, setIsTempRoomEditOpen] = useState(false);
  const [tempRoomNameInput, setTempRoomNameInput] = useState('');
  const [tempRoomLimitInput, setTempRoomLimitInput] = useState(0);
  const [tempRoomPassInput, setTempRoomPassInput] = useState('');
  const [isVoiceFxOpen, setIsVoiceFxOpen] = useState(false);
  const [isGoLiveOpen, setIsGoLiveOpen] = useState(false);
  const [isMiniGamesOpen, setIsMiniGamesOpen] = useState(false);
  const [isTeamSplitterOpen, setIsTeamSplitterOpen] = useState(false);
  const [isCollabPadOpen, setIsCollabPadOpen] = useState(false);
  const [isActivitiesMenuOpen, setIsActivitiesMenuOpen] = useState(false);
  const activitiesMenuRef = useRef<HTMLDivElement | null>(null);
  const [isScreenFocused, setIsScreenFocused] = useState(false);
  const [isMultiStreamGrid, setIsMultiStreamGrid] = useState(false);
  const [liveCaptionsEnabled, setLiveCaptionsEnabled] = useState(false);
  const [selectedScreenPresenterId, setSelectedScreenPresenterId] = useState<string | null>(null);
  const [isStagePointerIdle, setIsStagePointerIdle] = useState(false);
  const stageIdleTimerRef = useRef<number | null>(null);
  const [floatingReactions, setFloatingReactions] = useState<
    Array<{ id: string; emoji: string; username: string; leftPct: number }>
  >([]);

  useEffect(() => {
    if (!socket || !activeChannel?.id) return;
    const onBurst = (payload: {
      id?: string;
      channelId?: string;
      username?: string;
      emoji?: string;
    }) => {
      if (payload?.channelId !== activeChannel.id || !isAllowedVoiceReactionEmoji(payload.emoji)) {
        return;
      }
      const item = {
        id: payload.id || `vr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        emoji: payload.emoji,
        username: payload.username || '',
        leftPct: 18 + Math.floor(Math.random() * 64),
      };
      setFloatingReactions((prev) => [...prev.slice(-14), item]);
      window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== item.id));
      }, 2400);
    };
    socket.on('voice_room_reaction_burst', onBurst);
    return () => {
      socket.off('voice_room_reaction_burst', onBurst);
    };
  }, [socket, activeChannel?.id]);

  const sendVoiceReaction = (emoji: string) => {
    if (!socket || !connectedVoiceChannelId) return;
    socket.emit('voice_room_reaction', { channelId: connectedVoiceChannelId, emoji });
  };

  useEffect(() => {
    return () => {
      if (stageIdleTimerRef.current !== null) {
        window.clearTimeout(stageIdleTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handler = () => setLiveCaptionsEnabled((prev) => !prev);
    window.addEventListener('cakma-toggle-live-captions', handler);
    return () => window.removeEventListener('cakma-toggle-live-captions', handler);
  }, []);

  useEffect(() => {
    if (!isActivitiesMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (activitiesMenuRef.current && !activitiesMenuRef.current.contains(e.target as Node)) {
        setIsActivitiesMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsActivitiesMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isActivitiesMenuOpen]);

  const activeVoiceId = activeChannel?.id || '';
  const currentVoiceMsgsCount = messagesMap[activeVoiceId]?.length || 0;
  const prevVoiceChRef = useRef<string>('');
  useEffect(() => {
    if (prevVoiceChRef.current !== activeVoiceId) {
      prevVoiceChRef.current = activeVoiceId;
      setLastReadVoiceChatCount(currentVoiceMsgsCount);
    } else if (showVoiceChat) {
      setLastReadVoiceChatCount(currentVoiceMsgsCount);
    }
    if (showVoiceChat) {
      voiceChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeVoiceId, currentVoiceMsgsCount, showVoiceChat]);
  const unreadVoiceChatCount = showVoiceChat
    ? 0
    : Math.max(0, currentVoiceMsgsCount - lastReadVoiceChatCount);
  const [viewerQualityByPresenter, setViewerQualityByPresenter] = useState<Record<string, ViewerStreamQuality>>({});
  const [liveFps, setLiveFps] = useState<5 | 30 | 60>(30);
  const [liveBitrateKbps, setLiveBitrateKbps] = useState<number>(10000);
  const [userContextMenu, setUserContextMenu] = useState<{ user: any; x: number; y: number } | null>(null);
  const [clipBufferEnabled, setClipBufferEnabled] = useState(false);
  const [clipBufferSeconds, setClipBufferSeconds] = useState<30 | 60>(() => {
    try {
      return localStorage.getItem('dc_clip_buffer_seconds') === '60' ? 60 : 30;
    } catch {
      return 30;
    }
  });
  const [clipBufferedSeconds, setClipBufferedSeconds] = useState(0);
  const [isSharingClip, setIsSharingClip] = useState(false);
  const clipRecorderRef = useRef<StreamClipRecorderHandle | null>(null);
  const activeClipStream =
    isScreenSharing && screenStream
      ? screenStream
      : (selectedScreenPresenterId ? remoteScreenStreams.get(selectedScreenPresenterId) : undefined) ||
        Array.from(remoteScreenStreams.values())[0] ||
        null;

  const isWatchingVoiceRoomScreen = Boolean(
    activeChannel &&
      (activeChannel.type === 'voice' || activeChannel.type === 'stage') &&
      connectedVoiceChannelId === activeChannel.id &&
      remoteScreenStreams.size > 0
  );

  useEffect(() => {
    syncAndroidStreamWatchState(isWatchingVoiceRoomScreen, 'voice-room');
    return () => {
      syncAndroidStreamWatchState(false, 'voice-room');
    };
  }, [isWatchingVoiceRoomScreen]);

  useEffect(() => {
    if (!clipBufferEnabled || !activeClipStream) {
      clipRecorderRef.current?.stop();
      clipRecorderRef.current = null;
      setClipBufferedSeconds(0);
      return;
    }
    const handle = createStreamClipRecorder(activeClipStream, clipBufferSeconds, (secs) => {
      setClipBufferedSeconds(secs);
    });
    const started = handle.start();
    if (!started) {
      setClipBufferEnabled(false);
      appToast('Tarayıcı/cihaz bu akış için klip tamponu kaydını desteklemiyor.', 'warning');
      return;
    }
    clipRecorderRef.current = handle;
    return () => {
      handle.stop();
      if (clipRecorderRef.current === handle) {
        clipRecorderRef.current = null;
      }
    };
  }, [clipBufferEnabled, activeClipStream, clipBufferSeconds]);

  useEffect(() => {
    if (!clipBufferEnabled || clipBufferedSeconds <= 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        const blob = clipRecorderRef.current?.captureBlob();
        if (!blob) return;
        downloadClipBlob(blob, 'cakma-stream-clip');
        appToast(`Anlık Tekrar (${clipBufferSeconds}s) klibi indirildi!`, 'success');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clipBufferEnabled, clipBufferedSeconds, clipBufferSeconds]);

  useEffect(() => {
    const onGlobalCaptureClip = () => {
      if (!clipBufferEnabled) {
        appToast('Klip yakalamak için yayın klip tamponunu açık konuma getirin.', 'info');
        return;
      }
      const blob = clipRecorderRef.current?.captureBlob();
      if (!blob) {
        appToast('Henüz kaydedilecek klip tamponu oluşmadı.', 'info');
        return;
      }
      setPendingClipTrimBlob(blob);
      appToast('Anlık klip yakalandı! Kırpıp paylaşabilirsiniz.', 'success');
      import('@tauri-apps/api/event')
        .then(({ emit }) => emit('overlay-clip-captured', { seconds: clipBufferedSeconds }))
        .catch(() => {});
    };
    window.addEventListener('cakma-capture-clip', onGlobalCaptureClip);
    return () => window.removeEventListener('cakma-capture-clip', onGlobalCaptureClip);
  }, [clipBufferEnabled, clipBufferedSeconds]);

  const handleShareClipToRoom = () => {
    if (isSharingClip) return;
    const blob = clipRecorderRef.current?.captureBlob();
    if (!blob) {
      appToast('Henüz paylaşılacak klip tamponu oluşmadı.', 'info');
      return;
    }
    setPendingClipTrimBlob(blob);
  };

  const [pendingClipTrimBlob, setPendingClipTrimBlob] = useState<Blob | null>(null);
  const [instantReplayState, setInstantReplayState] = useState<{ blob: Blob; seconds: 15 | 30 } | null>(null);

  const handleOpenInstantReplay = (seconds: 15 | 30) => {
    const blob = clipRecorderRef.current?.captureRecentBlob(seconds);
    if (!blob) {
      appToast('Henüz anlık tekrar oynatılacak tampon oluşmadı.', 'info');
      return;
    }
    setInstantReplayState({ blob, seconds });
  };

  const handleUploadAndShareTrimmedClip = async (finalBlob: Blob, caption: string) => {
    setIsSharingClip(true);
    try {
      const file = new File([finalBlob], `klip-${Date.now()}.webm`, {
        type: finalBlob.type || 'video/webm',
      });
      const attachment = await uploadAttachmentFile(currentServerHost, file);
      sendMessage(caption || '🎬 Anlık Tekrar Klibi', [attachment]);
      appToast('Klip oda sohbetine gönderildi!', 'success');
    } finally {
      setIsSharingClip(false);
    }
  };

  const handleOpenUserContextMenu = (e: React.MouseEvent, user: any) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 270);
    const y = Math.min(e.clientY, window.innerHeight - 340);
    setUserContextMenu({ user, x: Math.max(8, x), y: Math.max(8, y) });
  };

  if (!activeChannel || (activeChannel.type !== 'voice' && activeChannel.type !== 'stage')) return null;

  const isConnected = connectedVoiceChannelId === activeChannel.id;
  const usersInRoom = onlineUsers.filter(
    (u) => u.currentVoiceChannelId === activeChannel.id
  );

  // Determine active screen share / camera streams with multi-stream switching
  const remoteEntries = Array.from(remoteScreenStreams.entries());
  const localCamActive = Boolean(isWebcamActive && webcamStream);
  const totalActiveStreams =
    (isScreenSharing && screenStream ? 1 : 0) +
    (localCamActive ? 1 : 0) +
    remoteEntries.length;
  const activeRemoteStreamEntry =
    (selectedScreenPresenterId && remoteEntries.find(([uid]) => uid === selectedScreenPresenterId)) ||
    remoteEntries[0];
  const activePresenter = activeRemoteStreamEntry
    ? onlineUsers.find((u) => u.id === activeRemoteStreamEntry[0])
    : null;

  const hasAnyScreenShare = (isScreenSharing && !!screenStream) || !!activeRemoteStreamEntry;
  const dimControls = shouldDimStageControls({
    hasActiveStream: hasAnyScreenShare,
    pointerIdle: isStagePointerIdle,
    menuOpen: isActivitiesMenuOpen || isVoiceFxOpen || isGoLiveOpen,
  });
  const bumpStagePointerActivity = () => {
    setIsStagePointerIdle(false);
    if (stageIdleTimerRef.current !== null) {
      window.clearTimeout(stageIdleTimerRef.current);
      stageIdleTimerRef.current = null;
    }
    if (!hasAnyScreenShare) return;
    stageIdleTimerRef.current = window.setTimeout(() => {
      setIsStagePointerIdle(true);
    }, 3200);
  };

  return (
    <div
      onMouseMove={bumpStagePointerActivity}
      onTouchStart={bumpStagePointerActivity}
      className="flex-1 min-w-0 bg-transparent flex flex-col h-full overflow-hidden relative"
    >
      {/* Spatial Glass 2.0 Header */}
      <header className="h-14 px-3 sm:px-6 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 bg-gradient-to-r from-[#0b101d]/85 via-[#0e1526]/75 to-[#0b101d]/85 backdrop-blur-2xl shadow-sm">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {onOpenMobileNav && (
            <button
              type="button"
              onClick={onOpenMobileNav}
              className="md:hidden w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition shrink-0"
              title="Menüyü Aç"
            >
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
                {activeChannel.userLimit && activeChannel.userLimit > 0
                  ? `${usersInRoom.length} / ${activeChannel.userLimit} Katılımcı`
                  : `${usersInRoom.length} Katılımcı`}
              </span>
              <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] bg-white/5 text-white/60 border border-white/10 font-mono px-2 py-0.5 rounded-full shrink-0">
                <span>{activeChannel.bitrateKbps || activeServer?.bitrateKbps || 128} kbps</span>
                <span
                  className={`px-1 rounded text-[9px] font-bold uppercase ${
                    voiceTransportMode === 'sfu'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/10 text-white/60'
                  }`}
                  title={voiceTransportMode === 'sfu' ? 'LiveKit SFU Modu Aktif' : 'P2P Mesh Modu'}
                >
                  {voiceTransportMode === 'sfu' ? 'SFU' : 'P2P'}
                </span>
                {voiceTransportMode === 'sfu' && sfuE2eeActive && (
                  <span
                    className="px-1 rounded text-[9px] font-bold uppercase bg-sky-500/20 text-sky-300"
                    title="LiveKit SFU E2EE Worker Aktif"
                  >
                    SFU E2EE
                  </span>
                )}
              </span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-white/60 overflow-x-auto no-scrollbar py-1 max-w-[56vw] sm:max-w-[72vw] shrink-0">
          {/* Spotlight / Filmstrip / Gallery Switcher */}
          {!hasAnyScreenShare && usersInRoom.length > 0 && (
            <SegmentedControl<VoiceStageMode>
              ariaLabel="Ses sahnesi düzeni"
              value={stageMode}
              onChange={handleChangeStageMode}
              className="shrink-0"
              options={[
                { id: 'spotlight', label: 'Spotlight', icon: <Focus className="w-3 h-3" /> },
                { id: 'filmstrip', label: 'Filmstrip', icon: <Layers className="w-3 h-3" /> },
                { id: 'gallery', label: 'Gallery', icon: <LayoutGrid className="w-3 h-3" /> },
              ]}
            />
          )}
          {/* Moderator Meeting Mode: Mute / Unmute All */}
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
              <span>Herkesi Sustur</span>
            </button>
          )}
          {/* Priority Speaker (TeamSpeak Ducking) */}
          {isConnected &&
            (isUserServerOwner(currentUser, activeServer) ||
              currentUser?.role === 'admin' ||
              hasServerPermission('priority_speaker')) && (
              <button
                type="button"
                onClick={togglePrioritySpeaker}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
                  isPrioritySpeakerActive
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200 shadow-lg shadow-amber-500/20'
                    : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
                }`}
                title="Öncelikli Konuşmacı: Konuştuğunuzda odadaki diğer herkesin sesini otomatik kısar"
              >
                <Crown className={`w-3.5 h-3.5 ${isPrioritySpeakerActive ? 'text-amber-300' : ''}`} />
                <span>Öncelikli</span>
              </button>
            )}
          {prioritySpeakerUsername && (
            <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold shrink-0 animate-pulse">
              <Crown className="w-3 h-3 text-amber-300" />
              <span>{prioritySpeakerUsername} Öncelikli Konuşmacı Aktif</span>
            </span>
          )}
          {/* Voice Room Audio Recorder */}
          {isConnected && (
            <button
              onClick={isVoiceRecording ? stopVoiceRecording : startVoiceRecording}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
                isVoiceRecording
                  ? 'bg-red-500/20 border-red-500 text-red-300 shadow-lg shadow-red-500/20'
                  : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
              }`}
              title={isVoiceRecording ? 'Kaydı Durdur ve İndir' : 'Kanal Sesini Kaydet (Toplantı/Oda Kaydedici)'}
            >
              <Disc className={`w-3.5 h-3.5 ${isVoiceRecording ? 'text-red-400 animate-spin' : ''}`} />
              <span>
                {isVoiceRecording
                  ? `${Math.floor(voiceRecordingSeconds / 60)
                      .toString()
                      .padStart(2, '0')}:${(voiceRecordingSeconds % 60)
                      .toString()
                      .padStart(2, '0')} Kaydediliyor`
                  : t(language, 'channelRecord')}
              </span>
            </button>
          )}

          <button
            onClick={() => setShowRadioBot(!showRadioBot)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
              showRadioBot || radioBotState.isPlaying
                ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
            }`}
            title="Kanal İçi Radyo & Müzik Botu"
          >
            <Music2 className="w-3.5 h-3.5" />
            <span>{t(language, 'radioBot')}</span>
            {radioBotState.isPlaying && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </button>

          <button
            onClick={() => setAudioDuckingEnabled((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
              audioDuckingEnabled
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/60'
            }`}
            title="Audio Ducking: Biri konuşurken Radyo/Müzik sesini otomatik %30'a düşür"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{t(language, 'ducking')}</span>
          </button>

          <button
            onClick={() => setLiveCaptionsEnabled((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
              liveCaptionsEnabled
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
            }`}
            title={t(language, 'liveCaptions')}
          >
            <Captions className="w-3.5 h-3.5" />
            <span>{t(language, 'liveCaptions')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowE2eePopover((v) => !v);
              setIsVoiceFxOpen(false);
              setIsTempRoomEditOpen(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
              voiceE2eeEnabled
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 shadow-sm'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
            }`}
            title="Ses & Medya Uçtan Uca Şifreleme (E2EE)"
          >
            {voiceE2eeEnabled ? <ShieldCheck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{voiceE2eeEnabled ? 'Medya E2EE Açık' : 'Medya E2EE'}</span>
          </button>

          <button
            onClick={() => setShowVoiceChat((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
              showVoiceChat
                ? 'bg-blue-500/20 border-blue-400/50 text-blue-300'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
            }`}
            title="Ses Odası İçi Yazılı Sohbet"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{t(language, 'roomChat')}</span>
            {unreadVoiceChatCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-blue-500/35 text-[10px] font-bold text-white">
                {unreadVoiceChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsSpatialRadarOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
              isSpatialRadarOpen || spatialAudioEnabled
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
            }`}
            title="3B Stereo Ses Sahnesi (Radar)"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>3B Sahne</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsVoiceFxOpen((prev) => !prev);
              setShowE2eePopover(false);
              setIsTempRoomEditOpen(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
              voiceFxPreset !== 'none'
                ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-300'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
            }`}
            title="Gerçek Zamanlı Mikrofon Ses Efekti (Voice FX)"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{voiceFxPreset === 'none' ? 'Ses FX' : `FX: ${voiceFxPreset}`}</span>
          </button>

          {isConnected && (
            <button
              type="button"
              onClick={() => setIsMeetingNotesOpen(true)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all text-xs font-medium shrink-0 ${
                activeMeetingNotesBanner?.active && activeMeetingNotesBanner.channelId === activeChannel.id
                  ? 'bg-rose-500/25 border-rose-400/60 text-rose-200 animate-pulse'
                  : 'bg-white/5 border-white/10 hover:bg-white/10 text-white/80'
              }`}
              title="Ortak Onaylı Toplantı Notu Çıkarıcı"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Toplantı Notu</span>
            </button>
          )}

          {isConnected &&
            activeChannel.isTemporary &&
            activeServer &&
            (activeChannel.createdByUserId === currentUser?.id ||
              (activeChannel.tempOwnerUsername &&
                activeChannel.tempOwnerUsername.toLowerCase() === currentUser?.username?.toLowerCase()) ||
              currentUser?.role === 'admin') && (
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
                <span>Odamı Düzenle</span>
              </button>
            )}

          {hasAnyScreenShare && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 text-red-400 border border-red-500/30 text-[11px] font-medium shrink-0">
              <Tv className="w-3.5 h-3.5 animate-pulse" />
              Ekran Yayını Aktif
            </span>
          )}
        </div>
      </header>

      {/* Header Overflow Popovers (rendered outside scrollable header so they never clip) */}
      {showE2eePopover && (
        <div className="absolute right-4 top-16 z-50 w-72 p-3.5 rounded-2xl bg-[#141722]/98 backdrop-blur-2xl border border-white/15 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Ses / Medya E2EE
            </span>
            <button
              type="button"
              onClick={() => setShowE2eePopover(false)}
              className="text-white/40 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-white/60 leading-snug">
            Odadaki katılımcılarla ortak bir parola belirleyerek WebRTC medya karelerini uçtan uca şifreleyin.
          </p>
          <input
            type="password"
            value={e2eePassInput}
            onChange={(e) => setE2eePassInput(e.target.value)}
            placeholder="Ortak oda parolası..."
            className="w-full bg-black/40 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-white/35 outline-none focus:border-emerald-400"
          />
          {voiceE2eeEnabled && voiceE2eeFingerprint && (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
              <span className="text-[10px] text-emerald-200/80">SAS Doğrulama:</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(voiceE2eeFingerprint).catch(() => {});
                  setE2eeCopied(true);
                  setTimeout(() => setE2eeCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-300 hover:text-emerald-200"
              >
                <span>{voiceE2eeFingerprint}</span>
                {e2eeCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!e2eePassInput.trim()}
              onClick={() => {
                void setVoiceE2eeConfig(true, e2eePassInput.trim());
              }}
              className="flex-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white transition"
            >
              {voiceE2eeEnabled ? 'Anahtarı Güncelle' : 'E2EE Aktifleştir'}
            </button>
            {voiceE2eeEnabled && (
              <button
                type="button"
                onClick={() => {
                  void setVoiceE2eeConfig(false, '');
                  setE2eePassInput('');
                }}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold text-rose-200 transition"
              >
                Kapat
              </button>
            )}
          </div>
        </div>
      )}

      {isVoiceFxOpen && (
        <div className="absolute right-4 top-16 z-50 w-56 rounded-2xl bg-[#141722]/98 backdrop-blur-2xl border border-white/15 p-2 shadow-2xl space-y-1">
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
            Mikrofon Ses Efektleri
          </div>
          {VOICE_FX_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                void setVoiceFxPreset(preset.id);
                setIsVoiceFxOpen(false);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition ${
                voiceFxPreset === preset.id
                  ? 'bg-fuchsia-500/25 text-fuchsia-200 font-bold'
                  : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <div>{preset.label}</div>
              <div className="text-[10px] text-white/45">{preset.description}</div>
            </button>
          ))}
        </div>
      )}

      {isTempRoomEditOpen && activeServer && (
        <div className="absolute right-4 top-16 z-50 w-64 rounded-2xl border border-white/15 bg-[#121622]/95 p-3 shadow-2xl space-y-2.5 text-xs text-white backdrop-blur-2xl">
          <div className="font-bold text-emerald-300">Geçici Oda Ayarları</div>
          <input
            type="text"
            value={tempRoomNameInput}
            onChange={(e) => setTempRoomNameInput(e.target.value)}
            placeholder="Oda adı..."
            className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-emerald-400"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-white/65">Kişi Limiti (0=Sınırsız)</span>
            <input
              type="number"
              min={0}
              max={99}
              value={tempRoomLimitInput}
              onChange={(e) => setTempRoomLimitInput(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
              className="w-16 px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-xs text-center font-mono"
            />
          </div>
          <input
            type="text"
            value={tempRoomPassInput}
            onChange={(e) => setTempRoomPassInput(e.target.value)}
            placeholder="Şifre (boş = şifresiz)"
            className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-emerald-400"
          />
          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setIsTempRoomEditOpen(false)}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px]"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={() => {
                socket?.emit('update_temp_voice_room', {
                  serverId: activeServer.id,
                  channelId: activeChannel.id,
                  name: tempRoomNameInput,
                  userLimit: tempRoomLimitInput,
                  password: tempRoomPassInput,
                });
                setIsTempRoomEditOpen(false);
              }}
              className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-[11px]"
            >
              Kaydet
            </button>
          </div>
        </div>
      )}

      {/* Floating Soundboard Effect Banner */}
      {activeSoundboardEffect && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 bg-gradient-to-r from-pink-600 to-purple-600 text-white px-4 py-2 rounded-full shadow-2xl flex items-center gap-2 text-xs font-bold animate-bounce border border-white/20">
          <Sparkles className="w-4 h-4" />
          <span>{activeSoundboardEffect.username} ses tahtasından efekt çaldı!</span>
        </div>
      )}

      {/* Floating Priority Speaker Banner */}
      {prioritySpeakerUsername && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 bg-amber-500 text-black px-4 py-1.5 rounded-full shadow-2xl flex items-center gap-2 text-xs font-black animate-pulse border border-yellow-300">
          <Star className="w-4 h-4 fill-black" />
          <span>{prioritySpeakerUsername} konuşuyor (Öncelikli Konuşmacı)</span>
        </div>
      )}

      {/* Floating Whisper Banner */}
      {activeWhisperFrom && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 bg-purple-600 text-white px-4 py-1.5 rounded-full shadow-2xl flex items-center gap-2 text-xs font-black animate-pulse border border-purple-300">
          <span>🤫 @{activeWhisperFrom} şu an sana fısıldıyor!</span>
        </div>
      )}

      {/* Radio Bot Widget Drawer */}
      {showRadioBot && (
        <div className="p-4 px-6 border-b border-white/10 bg-slate-950/60 animate-fade-in max-h-[65vh] overflow-y-auto shrink-0">
          <VoiceRadioWidget
            channelId={activeChannel.id}
            channelName={activeChannel.name}
            initialState={radioBotState}
            onSyncState={(state) => syncRadioState(state)}
            ducked={audioDuckingEnabled && usersInRoom.some((u) => u.isSpeaking)}
            duckFactor={duckingLevelPercent / 100}
            socket={socket}
            roomMemberCount={usersInRoom.length}
            currentUsername={currentUser?.username || ''}
            isAdminOrOwner={Boolean(
              currentUser?.role === 'admin' || isUserServerOwner(currentUser, activeServer)
            )}
          />
        </div>
      )}

      {/* Live Consented Meeting Notes Banner */}
      {activeMeetingNotesBanner?.active && activeMeetingNotesBanner.channelId === activeChannel.id && (
        <div className="px-4 py-2 bg-rose-500/15 border-b border-rose-400/30 flex items-center justify-center gap-2 text-xs font-semibold text-rose-200 shrink-0">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
          <span>🔴 @{activeMeetingNotesBanner.startedBy} bu odada ortak toplantı notu kaydı başlattı.</span>
        </div>
      )}

      {/* 3D Spatial Audio Radar Drawer */}
      {isSpatialRadarOpen && (
        <div className="px-4 py-3 border-b border-white/10 bg-[#0b0e17]/80 flex justify-center shrink-0">
          <SpatialAudioRadarPanel
            participants={usersInRoom}
            currentUserId={currentUser?.id}
            spatialAudioEnabled={spatialAudioEnabled}
            onToggleSpatialAudio={setSpatialAudioEnabled}
            spatialPositions={spatialPositions}
            onChangePosition={setPeerSpatialPosition}
            onAutoArrange={autoArrangeSpatialPositions}
            onClose={() => setIsSpatialRadarOpen(false)}
          />
        </div>
      )}

      {/* Split-View Container: Voice Stage + Side-by-Side Room Chat Rail */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
      {/* Main Grid or Screen Share Stage */}
      <div className="flex-1 min-w-0 min-h-0 p-3 sm:p-5 overflow-y-auto flex flex-col items-center justify-center">
        {activeChannel.type === 'stage' && activeServer && !hasAnyScreenShare ? (
          <StageChannelView
            server={activeServer}
            channel={activeChannel}
            usersInRoom={usersInRoom}
            currentUser={currentUser}
            isConnected={isConnected}
            onJoin={() => joinVoiceChannel(activeChannel.id)}
            onContextMenuUser={handleOpenUserContextMenu}
          />
        ) : usersInRoom.length === 0 ? (
          /* Empty Room State - iOS style */
          <div className="text-center max-w-sm space-y-5 p-8 rounded-3xl ios-glass-card border border-white/10 shadow-2xl">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-emerald-500/20 to-cyan-500/20 border border-white/10 flex items-center justify-center mx-auto text-4xl shadow-inner">
              🎙️
            </div>
            <div>
              <h3 className="text-xl font-bold text-white tracking-tight">Oda Müsait</h3>
              <p className="text-xs text-white/60 mt-1 leading-relaxed">
                Ses odasında şu an kimse yok. Arkadaşlarınızla konuşmak veya ekranınızı yayınlamak için odaya katılın.
              </p>
            </div>
            {!isConnected && (
              <button
                onClick={() => joinVoiceChannel(activeChannel.id)}
                className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:opacity-95 text-white font-medium text-sm rounded-full shadow-lg shadow-emerald-500/25 transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center gap-2 mx-auto"
              >
                <Radio className="w-4 h-4" />
                Odaya Bağlan
              </button>
            )}
          </div>
        ) : hasAnyScreenShare ? (
          /* Screen Sharing Stage (Theater or Multi-Stream Grid + Live Annotation) */
          <div className={`w-full h-full min-h-0 flex flex-col gap-3 ${isScreenFocused ? 'max-w-none' : 'max-w-6xl'}`}>
            {totalActiveStreams > 1 && (
              <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-white/50 shrink-0">Aktif Yayınlar ({totalActiveStreams}):</span>
                  {!isMultiStreamGrid &&
                    remoteEntries.map(([uid]) => {
                      const presenter = onlineUsers.find((u) => u.id === uid);
                      const isActive = activeRemoteStreamEntry?.[0] === uid && !(isScreenSharing && screenStream);
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => setSelectedScreenPresenterId(uid)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border transition shrink-0 flex items-center gap-1.5 ${
                            isActive
                              ? 'bg-red-500/20 border-red-400/50 text-red-200'
                              : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                          }`}
                        >
                          <Tv className="w-3 h-3 text-red-400" />
                          <span>{presenter?.username || 'Yayıncı'}</span>
                        </button>
                      );
                    })}
                </div>
                <button
                  type="button"
                  onClick={() => setIsMultiStreamGrid((p) => !p)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition shrink-0 flex items-center gap-1.5 ${
                    isMultiStreamGrid
                      ? 'bg-indigo-500/25 border-indigo-400/50 text-indigo-200'
                      : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>{isMultiStreamGrid ? 'Tek Yayın Odak' : 'Çoklu Yayın Izgarası'}</span>
                </button>
              </div>
            )}
            {/* Instant 30s Rolling Clip Recorder */}
            {typeof MediaRecorder !== 'undefined' && activeClipStream && (
              <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] shrink-0">
                <div className="flex items-center gap-2 text-white/75 font-semibold">
                  <Scissors className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t(language, 'streamClipBuffer')}:</span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-black/30 border border-white/10 text-amber-300">
                    {clipBufferEnabled ? `${clipBufferedSeconds}s / ${clipBufferSeconds}s` : 'Kapalı'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next: 30 | 60 = clipBufferSeconds === 30 ? 60 : 30;
                      setClipBufferSeconds(next);
                      try {
                        localStorage.setItem('dc_clip_buffer_seconds', String(next));
                      } catch {}
                    }}
                    className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-cyan-200 transition"
                    title="Klip tampon süresini 30 sn / 60 sn arasında değiştir (Global kısayol: Alt+F10)"
                  >
                    {clipBufferSeconds}s Modu
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setClipBufferEnabled((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-lg font-semibold border transition flex items-center gap-1.5 ${
                      clipBufferEnabled
                        ? 'bg-rose-500/20 border-rose-400/40 text-rose-200 hover:bg-rose-500/30'
                        : 'bg-white/10 border-white/15 text-white/85 hover:bg-white/20'
                    }`}
                  >
                    <Scissors className="w-3 h-3" />
                    <span>{clipBufferEnabled ? 'Tamponu Durdur' : t(language, 'streamClipBuffer')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!clipBufferEnabled || clipBufferedSeconds <= 0}
                    onClick={() => {
                      const blob = clipRecorderRef.current?.captureBlob();
                      if (!blob) {
                        appToast('Henüz kaydedilecek klip tamponu oluşmadı.', 'info');
                        return;
                      }
                      downloadClipBlob(blob, 'cakma-stream-clip');
                      appToast(`${clipBufferSeconds} saniyelik klip indirildi!`, 'success');
                    }}
                    title={`Son ${clipBufferSeconds} saniyeyi indir (Kısayol: Alt+C · Global: Alt+F10)`}
                    className="px-2.5 py-1 rounded-lg font-semibold border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5"
                  >
                    <Download className="w-3 h-3" />
                    <span>{t(language, 'streamClipSave')} (Alt+C)</span>
                  </button>
                  <button
                    type="button"
                    disabled={!clipBufferEnabled || clipBufferedSeconds <= 0 || isSharingClip}
                    onClick={() => handleShareClipToRoom()}
                    className="px-2.5 py-1 rounded-lg font-semibold border border-cyan-400/40 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5"
                    title="Klibi kırp, başlık ekle ve doğrudan ses odası sohbetinde paylaş"
                  >
                    <Send className="w-3 h-3" />
                    <span>{isSharingClip ? 'Gönderiliyor...' : 'Kırp & Paylaş'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!clipBufferEnabled || clipBufferedSeconds <= 0}
                    onClick={() => handleOpenInstantReplay(15)}
                    className="px-2.5 py-1 rounded-lg font-semibold border border-indigo-400/40 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5"
                    title="Canlı yayını durdurmadan son 15 / 30 saniyeyi 0.5x/1x hızda anlık geri sar"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Anlık Tekrar</span>
                  </button>
                </div>
              </div>
            )}
            {/* Presenter Live Stream Adjustments (FPS / Bitrate without restarting) */}
            {isScreenSharing && screenStream && (
              <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] shrink-0">
                <span className="text-white/60 font-semibold">Canlı Yayın Ayarları (Kesintisiz):</span>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 bg-black/30 rounded-lg p-0.5 border border-white/10">
                    {([5, 30, 60] as const).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => {
                          setLiveFps(fps);
                          updateLiveScreenShareSettings({ fps });
                        }}
                        className={`px-2 py-0.5 rounded-md font-semibold transition ${
                          liveFps === fps ? 'bg-blue-500 text-white' : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {fps} FPS
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 bg-black/30 rounded-lg p-0.5 border border-white/10">
                    {[
                      { kbps: 4000, label: '4 Mbps' },
                      { kbps: 8000, label: '8 Mbps' },
                      { kbps: 15000, label: '15 Mbps' },
                      { kbps: 25000, label: '25 Mbps' },
                    ].map((b) => (
                      <button
                        key={b.kbps}
                        type="button"
                        onClick={() => {
                          setLiveBitrateKbps(b.kbps);
                          updateLiveScreenShareSettings({ bitrateKbps: b.kbps });
                        }}
                        className={`px-2 py-0.5 rounded-md font-semibold transition ${
                          liveBitrateKbps === b.kbps ? 'bg-emerald-500 text-white' : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Live Video Player (Single Focus or Multi-Stream 2x2 Grid) */}
            {isMultiStreamGrid && totalActiveStreams > 1 ? (
              <div className="flex-1 w-full min-h-[260px] flex flex-col gap-2 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                  {(() => {
                    const maxRemoteSlots =
                      4 - (isScreenSharing && screenStream ? 1 : 0) - (localCamActive && webcamStream ? 1 : 0);
                    return (
                      <>
                        {isScreenSharing && screenStream && (
                          <div className="relative min-h-[220px] rounded-2xl overflow-hidden border border-white/10 bg-black/50 group">
                            <VideoStreamPlayer
                              stream={screenStream}
                              title={`${currentUser?.username || 'Sen'} (Ekran Yayını)`}
                              channelId={activeChannel.id}
                              presenterId={currentUser?.id}
                              isLocalStream
                              viewerNames={usersInRoom.filter((u) => u.id !== currentUser?.id).map((u) => u.username)}
                              getStreamStats={getScreenShareStats}
                              laserPoints={laserPoints.filter((pt) => pt.presenterId === currentUser?.id)}
                              onSendLaser={currentUser?.id ? (x, y) => sendScreenShareLaser(currentUser.id, x, y) : undefined}
                              annotateLabel={t(language, 'annotateScreen')}
                              clearAnnotateLabel={t(language, 'clearAnnotations')}
                            />
                            <button
                              type="button"
                              onClick={() => setIsMultiStreamGrid(false)}
                              className="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-black/70 hover:bg-indigo-600/80 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1 opacity-85 group-hover:opacity-100 transition"
                            >
                              <Focus className="w-3 h-3" />
                              <span>Odakla</span>
                            </button>
                          </div>
                        )}
                        {localCamActive && webcamStream && (
                          <div className="relative min-h-[220px] rounded-2xl overflow-hidden border border-white/10 bg-black/50 group">
                            <VideoStreamPlayer
                              stream={webcamStream}
                              title={`${currentUser?.username || 'Sen'} (Kamera)`}
                              isLocalStream
                              viewerNames={usersInRoom.filter((u) => u.id !== currentUser?.id).map((u) => u.username)}
                            />
                          </div>
                        )}
                        {remoteEntries.slice(0, Math.max(0, maxRemoteSlots)).map(([uid, stream]) => {
                          const presenter = onlineUsers.find((u) => u.id === uid);
                          return (
                            <div key={uid} className="relative min-h-[220px] rounded-2xl overflow-hidden border border-white/10 bg-black/50 group">
                              <VideoStreamPlayer
                                stream={stream}
                                title={`${presenter?.username || 'Kullanıcı'} (Ekran Yayını)`}
                                channelId={activeChannel.id}
                                presenterId={uid}
                                viewerNames={usersInRoom.filter((u) => u.id !== uid).map((u) => u.username)}
                                canSelectQuality
                                selectedQuality={
                                  viewerQualityByPresenter[uid] ||
                                  ((typeof window !== 'undefined' && (localStorage.getItem('cakma_default_viewer_quality') as ViewerStreamQuality)) || 'auto')
                                }
                                onSelectQuality={(q) => {
                                  setViewerQualityByPresenter((prev) => ({ ...prev, [uid]: q }));
                                  requestScreenShareQuality(uid, q);
                                }}
                                getStreamStats={getScreenShareStats}
                                laserPoints={laserPoints.filter((pt) => pt.presenterId === uid)}
                                onSendLaser={(x, y) => sendScreenShareLaser(uid, x, y)}
                                annotateLabel={t(language, 'annotateScreen')}
                                clearAnnotateLabel={t(language, 'clearAnnotations')}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedScreenPresenterId(uid);
                                  setIsMultiStreamGrid(false);
                                }}
                                className="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-black/70 hover:bg-indigo-600/80 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1 opacity-85 group-hover:opacity-100 transition"
                              >
                                <Focus className="w-3 h-3" />
                                <span>Odakla</span>
                              </button>
                            </div>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
                {totalActiveStreams > 4 && (
                  <div className="text-[11px] text-white/55 text-center shrink-0">
                    2×2 ızgara ilk 4 yayını gösterir ({totalActiveStreams - 4} diğer yayın için tek odak seçebilirsiniz).
                  </div>
                )}
              </div>
            ) : (
            <div className="flex-1 w-full min-h-[260px] rounded-2xl overflow-hidden border border-white/10 bg-black/50 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.8)]">
              {isScreenSharing && screenStream ? (
                <VideoStreamPlayer
                  stream={screenStream}
                  title={`${currentUser?.username || 'Sen'} (Ekran Yayını)`}
                  channelId={activeChannel.id}
                  presenterId={currentUser?.id}
                  isLocalStream
                  viewerNames={usersInRoom.filter((u) => u.id !== currentUser?.id).map((u) => u.username)}
                  isFocused={isScreenFocused}
                  onToggleFocus={() => setIsScreenFocused((p) => !p)}
                  getStreamStats={getScreenShareStats}
                  laserPoints={laserPoints.filter((pt) => pt.presenterId === currentUser?.id)}
                  onSendLaser={currentUser?.id ? (x, y) => sendScreenShareLaser(currentUser.id, x, y) : undefined}
                  annotateLabel={t(language, 'annotateScreen')}
                  clearAnnotateLabel={t(language, 'clearAnnotations')}
                />
              ) : activeRemoteStreamEntry ? (
                <VideoStreamPlayer
                  stream={activeRemoteStreamEntry[1]}
                  title={`${activePresenter?.username || 'Kullanıcı'} (Ekran Yayını)`}
                  channelId={activeChannel.id}
                  presenterId={activeRemoteStreamEntry[0]}
                  viewerNames={usersInRoom.filter((u) => u.id !== activeRemoteStreamEntry[0]).map((u) => u.username)}
                  isFocused={isScreenFocused}
                  onToggleFocus={() => setIsScreenFocused((p) => !p)}
                  canSelectQuality
                  selectedQuality={
                    viewerQualityByPresenter[activeRemoteStreamEntry[0]] ||
                    ((typeof window !== 'undefined' && (localStorage.getItem('cakma_default_viewer_quality') as ViewerStreamQuality)) || 'auto')
                  }
                  onSelectQuality={(q) => {
                    const pid = activeRemoteStreamEntry[0];
                    setViewerQualityByPresenter((prev) => ({ ...prev, [pid]: q }));
                    requestScreenShareQuality(pid, q);
                  }}
                  getStreamStats={getScreenShareStats}
                  laserPoints={laserPoints.filter((pt) => pt.presenterId === activeRemoteStreamEntry[0])}
                  onSendLaser={(x, y) => sendScreenShareLaser(activeRemoteStreamEntry[0], x, y)}
                  annotateLabel={t(language, 'annotateScreen')}
                  clearAnnotateLabel={t(language, 'clearAnnotations')}
                />
              ) : null}
            </div>
            )}

            {/* Bottom Row of Voice Participants */}
            {!isScreenFocused && (
            <div className="shrink-0 flex items-center justify-center gap-2.5 overflow-x-auto py-1 px-2 no-scrollbar">
              {usersInRoom.map((user) => {
                const isThisMe = user.id === currentUser?.id;
                const speaking = isThisMe ? isSpeaking : user.isSpeaking;
                const muted = isThisMe ? isMuted : user.isMuted;
                const deafened = isThisMe ? isDeafened : user.isDeafened;
                const isPresenter = (isThisMe && isScreenSharing) || (!isThisMe && activePresenter?.id === user.id);

                return (
                  <div
                    key={user.id}
                    onContextMenu={(e) => handleOpenUserContextMenu(e, user)}
                    className={`flex items-center gap-2.5 shrink-0 px-3 py-2 rounded-2xl border backdrop-blur-xl transition-all duration-200 cursor-context-menu ${
                      speaking
                        ? 'bg-emerald-500/15 border-emerald-400/50 shadow-[0_0_20px_rgba(52,211,153,0.2)]'
                        : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07]'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div
                        className={`w-10 h-10 rounded-full bg-white/10 flex items-center justify-center overflow-hidden transition-all duration-200 ${
                          speaking ? 'ring-2 ring-emerald-400' : 'ring-1 ring-white/15'
                        }`}
                      >
                        <AvatarView avatar={user.avatar} alt={user.username} fallback="👤" className="w-full h-full object-cover" />
                      </div>
                      {muted && (
                        <div className="absolute -bottom-1 -right-1 bg-rose-500 text-white p-0.5 rounded-full border border-black/60 shadow">
                          <MicOff className="w-2.5 h-2.5" />
                        </div>
                      )}
                      {!muted && deafened && (
                        <div className="absolute -bottom-1 -right-1 bg-rose-500 text-white p-0.5 rounded-full border border-black/60 shadow">
                          <VolumeX className="w-2.5 h-2.5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 pr-1">
                      <div className="text-xs font-semibold text-white/95 max-w-[130px] truncate flex items-center gap-1.5">
                        <span className="truncate">{user.username}</span>
                        {isThisMe && <span className="text-[10px] text-white/45 font-normal">(Sen)</span>}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {isPresenter ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                            Yayında
                          </span>
                        ) : speaking ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-medium">
                            <AudioSpectrumBar isSpeaking={true} isMuted={muted} />
                            <span>Konuşuyor</span>
                          </span>
                        ) : muted ? (
                          <span className="text-[10px] text-rose-400/80">Mikrofon Kapalı</span>
                        ) : (
                          <span className="text-[10px] text-white/40">Dinliyor</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        ) : (stageMode === 'spotlight' || stageMode === 'filmstrip') && usersInRoom.length > 0 ? (() => {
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
            <div
              className={`w-full max-w-6xl h-full min-h-0 flex gap-3 ${
                isFilmstrip ? 'flex-col lg:flex-row items-stretch' : 'flex-col items-center justify-center'
              }`}
            >
              <div
                onContextMenu={(e) => handleOpenUserContextMenu(e, focalUser)}
                className={`relative w-full ${
                  isFilmstrip ? 'flex-1 min-h-[240px]' : 'max-w-2xl flex-1 min-h-[220px] max-h-[420px]'
                } rounded-3xl ios-glass-card flex flex-col items-center justify-center p-6 shadow-2xl transition-all duration-300 ${
                  focalSpeaking ? 'border-emerald-500/60 bg-emerald-500/[0.08] shadow-emerald-500/20' : ''
                }`}
              >
                <div className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-[10px] font-bold text-amber-200 flex items-center gap-1">
                  {isFilmstrip ? <Layers className="w-3 h-3" /> : <Focus className="w-3 h-3" />}
                  <span>{isFilmstrip ? 'Filmstrip' : 'Spotlight'}</span>
                </div>
                {isFocalMe && isWebcamActive && webcamStream ? (
                  <div className="w-64 h-48 rounded-2xl overflow-hidden border-2 border-emerald-500 shadow-2xl bg-black mb-3">
                    <video
                      ref={(el) => { if (el && el.srcObject !== webcamStream) el.srcObject = webcamStream; }}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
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
                  <AudioSpectrumBar
                    isSpeaking={focalSpeaking}
                    isMuted={focalMuted}
                    mediaStream={isFocalMe && !focalMuted ? webcamStream : undefined}
                  />
                  <span>{focalSpeaking ? 'Konuşuyor' : focalMuted ? 'Sessize Alındı' : 'Dinliyor'}</span>
                </div>
              </div>
              {others.length > 0 && (
                <div
                  className={
                    isFilmstrip
                      ? 'shrink-0 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto lg:w-56 no-scrollbar py-1'
                      : 'shrink-0 w-full flex items-center justify-center gap-2.5 overflow-x-auto no-scrollbar py-1'
                  }
                >
                  {others.map((u) => {
                    const isMe = u.id === currentUser?.id;
                    const spk = isMe ? isSpeaking : u.isSpeaking;
                    const mtd = isMe ? isMuted : u.isMuted;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSpotlightUserId(u.id)}
                        className={`px-3 py-2 rounded-2xl ios-glass-card border flex items-center justify-between gap-2 text-xs transition shrink-0 ${
                          spk ? 'border-emerald-400/60 bg-emerald-500/10' : 'border-white/10 hover:bg-white/10'
                        }`}
                        title="Odağa al"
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
        })() : (
          /* Standard iOS Grid with Voice Pulsating Halo (Centered for any participant count) */
          <div className="w-full max-w-6xl flex flex-wrap items-center justify-center gap-5">
            {usersInRoom.map((user) => {
              const isThisMe = user.id === currentUser?.id;
              const speaking = isThisMe ? isSpeaking : user.isSpeaking;
              const muted = isThisMe ? isMuted : user.isMuted;
              const deafened = isThisMe ? isDeafened : user.isDeafened;

              return (
                <div
                  key={user.id}
                  onContextMenu={(e) => handleOpenUserContextMenu(e, user)}
                  className={`relative w-full max-w-[260px] sm:w-64 aspect-video rounded-3xl spatial-island border backdrop-blur-2xl flex flex-col items-center justify-center p-5 transition-all duration-300 cursor-context-menu ${
                    speaking
                      ? 'spatial-speaking-card border-emerald-400/60 shadow-[0_0_28px_rgba(16,185,129,0.22)]'
                      : 'border-white/10 hover:border-white/20'
                  }`}
                >
                  {/* Remote user volume popup trigger */}
                  {!isThisMe && isConnected && (
                    <div className="absolute top-3 right-3 z-20">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setVolumePopoverUserId(volumePopoverUserId === user.id ? null : user.id);
                        }}
                        className={`p-1.5 rounded-full transition-all text-xs border ${
                          userLocalMutes[user.id]
                            ? 'bg-red-500/20 text-red-400 border-red-500/30'
                            : (userVolumes[user.id] ?? 100) !== 100
                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                            : 'bg-white/5 hover:bg-white/15 text-white/60 hover:text-white border-white/10'
                        }`}
                        title="Kullanıcı Ses Düzeyi (%0 - %200)"
                      >
                        {userLocalMutes[user.id] ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {volumePopoverUserId === user.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-8 z-50 w-52 p-3 rounded-2xl bg-neutral-900/95 backdrop-blur-xl border border-white/15 shadow-2xl space-y-2 text-left"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold text-white">
                            <span>Kullanıcı Sesi</span>
                            <span className="text-emerald-400 font-mono">
                              {userLocalMutes[user.id] ? 'Sessiz' : `%${userVolumes[user.id] ?? 100}`}
                            </span>
                          </div>

                          <input
                            type="range"
                            min="0"
                            max="200"
                            step="5"
                            value={userLocalMutes[user.id] ? 0 : (userVolumes[user.id] ?? 100)}
                            onChange={(e) => setUserVolume(user.id, Number(e.target.value))}
                            className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-white/10 rounded-lg"
                          />

                          <div className="flex items-center justify-between pt-1 text-[11px]">
                            <button
                              onClick={() => toggleUserLocalMute(user.id)}
                              className={`px-2 py-0.5 rounded-md border font-medium transition ${
                                userLocalMutes[user.id]
                                  ? 'bg-red-500 text-white border-red-500'
                                  : 'bg-white/10 hover:bg-white/20 text-white/80 border-white/10'
                              }`}
                            >
                              {userLocalMutes[user.id] ? 'Sesi Aç' : 'Bende Sustur'}
                            </button>
                            <button
                              onClick={() => setUserVolume(user.id, 100)}
                              className="text-white/40 hover:text-white/80 transition"
                            >
                              Sıfırla (%100)
                            </button>
                          </div>

                          {/* TeamSpeak Whisper Button */}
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

                  {/* Avatar with Halo Effect */}
                  <div className="relative mb-3">
                    {isThisMe && isWebcamActive && webcamStream ? (
                      <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-emerald-500 shadow-2xl bg-black">
                        <video
                          ref={(el) => {
                            if (el && el.srcObject !== webcamStream) el.srcObject = webcamStream;
                          }}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover scale-x-[-1]"
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-20 h-20 rounded-full bg-gradient-to-b from-white/15 to-white/5 border border-white/15 flex items-center justify-center text-4xl shadow-2xl transition-all duration-300 overflow-hidden ${
                          speaking ? 'ios-halo scale-105' : ''
                        }`}
                      >
                        <AvatarView avatar={user.avatar} alt={user.username} fallback="🎮" />
                      </div>
                    )}

                    {/* Mute badge */}
                    {muted && (
                      <div className="absolute -bottom-1 -right-1 bg-red-500 p-1.5 rounded-full text-white shadow-lg border border-black/40">
                        <MicOff className="w-3.5 h-3.5" />
                      </div>
                    )}
                    {deafened && (
                      <div className="absolute -bottom-1 -left-1 bg-red-500 p-1.5 rounded-full text-white shadow-lg border border-black/40">
                        <VolumeX className="w-3.5 h-3.5" />
                      </div>
                    )}
                    {user.isHandRaised && (
                      <div
                        className="absolute -top-2 -right-2 bg-amber-500 text-black p-1.5 rounded-full shadow-lg border border-black/30 animate-bounce"
                        title="Söz İstiyor"
                      >
                        <Hand className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>

                  {/* Username & Live Siri / Voice Status */}
                  <div className="text-center space-y-1">
                    <div className="font-semibold text-white text-sm tracking-tight truncate max-w-[220px]">
                      {user.username} {isThisMe && <span className="text-white/40 text-xs">(Sen)</span>}
                    </div>

                    <div>
                      {speaking ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[11px] font-semibold border border-emerald-500/30">
                          <AudioSpectrumBar isSpeaking={true} isMuted={muted} />
                          <span>Konuşuyor</span>
                        </span>
                      ) : muted ? (
                        <span className="text-[11px] text-red-400/90 font-medium">Sessize Alındı</span>
                      ) : (
                        <span className="text-[11px] text-white/40">Dinliyor</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Push-to-Talk notification banner */}
      {inputMode === 'ptt' && isConnected && (
        <div className="bg-[#121214]/80 backdrop-blur-md py-2 px-4 text-center text-xs flex items-center justify-center gap-2 border-t border-white/5">
          <span className="text-white/70">
            Bas-Konuş: Konuşmak için <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-white text-[11px] border border-white/10">[{pttKey}]</kbd> tuşuna basın.
          </span>
          {isPttActive && (
            <span className="text-emerald-400 font-bold animate-pulse ml-2">● MİKROFON AÇIK</span>
          )}
        </div>
      )}

      {/* Floating Live Emoji Reactions Overlay */}
      {floatingReactions.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 top-24 z-40 overflow-hidden" aria-hidden="true">
          {floatingReactions.map((rx) => (
            <div
              key={rx.id}
              style={{ left: `${rx.leftPct}%` }}
              className="absolute bottom-2 flex flex-col items-center animate-bounce select-none"
            >
              <span className="text-3xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]">{rx.emoji}</span>
              {rx.username && (
                <span className="px-1.5 py-0.5 rounded-full bg-black/70 text-[10px] font-bold text-white/90">
                  {rx.username}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Quick Voice Room Reaction Bar */}
      {isConnected && (
        <div
          className={`flex items-center justify-center gap-1.5 pb-1 z-30 transition-opacity duration-500 ${
            dimControls ? 'opacity-15 hover:opacity-100' : 'opacity-100'
          }`}
        >
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 backdrop-blur-md">
            {VOICE_ROOM_REACTION_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => sendVoiceReaction(em)}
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

      {/* Spatial Glass 2.0 Floating Control Dock (Cinema Auto-Hide on Idle Stream) */}
      <footer className="min-h-[4.5rem] py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-center px-2 sm:px-6 shrink-0 z-30">
        <div
          className={`spatial-capsule bg-[#0b101c]/82 border border-white/15 backdrop-blur-2xl shadow-[0_18px_50px_rgba(0,0,0,0.65)] px-3 sm:px-6 py-2 rounded-3xl sm:rounded-full flex flex-wrap sm:flex-nowrap items-center justify-center gap-1.5 sm:gap-3 max-w-[calc(100vw-16px)] transition-all duration-500 ${
            dimControls
              ? 'opacity-20 translate-y-2 hover:opacity-100 hover:translate-y-0 focus-within:opacity-100 focus-within:translate-y-0 scale-[0.98] hover:scale-100'
              : 'opacity-100 translate-y-0'
          }`}
        >
          {!isConnected ? (
            <button
              onClick={() => joinVoiceChannel(activeChannel.id)}
              className="px-6 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:opacity-95 text-white font-medium text-sm rounded-full shadow-lg shadow-emerald-500/25 transition-all flex items-center gap-2"
            >
              <Radio className="w-4 h-4" />
              Ses Odasına Katıl
            </button>
          ) : (
            <>
              {/* Mute Button */}
              <button
                onClick={toggleMute}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${
                  isMuted
                    ? 'bg-red-500 text-white shadow-red-500/30'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title={isMuted ? 'Mikrofonu Aç' : 'Sustur'}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {/* Deafen Button */}
              <button
                onClick={toggleDeafen}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${
                  isDeafened
                    ? 'bg-red-500 text-white shadow-red-500/30'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title={isDeafened ? 'Sağırlaştırmayı Kaldır' : 'Kulaklığı Kapat'}
              >
                <Headphones className="w-5 h-5" />
              </button>

              {/* Screen Share Button */}
              <button
                onClick={isScreenSharing ? stopScreenShare : () => setIsGoLiveOpen(true)}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${
                  isScreenSharing
                    ? 'bg-blue-500 text-white shadow-blue-500/30 ring-2 ring-blue-400 animate-pulse'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title={isScreenSharing ? 'Ekran Paylaşımını Durdur' : 'Ekranını Canlı Yayınla'}
              >
                <Monitor className="w-5 h-5" />
              </button>

              {/* Webcam Video Button */}
              <button
                onClick={toggleWebcam}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${
                  isWebcamActive
                    ? 'bg-emerald-500 text-white shadow-emerald-500/30 ring-2 ring-emerald-400 animate-pulse'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title={isWebcamActive ? 'Kamerayı Kapat' : 'Kamerayı Aç (Görüntülü Sohbet)'}
              >
                {isWebcamActive ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>

              {/* Camera Screen Share & Video already above; keep core controls clean + Activities popover */}
              {/* Raise Hand Button */}
              <button
                onClick={toggleRaiseHand}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${
                  currentUser?.isHandRaised
                    ? 'bg-amber-500 text-black shadow-amber-500/30 ring-2 ring-amber-300'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title="El Kaldır / Söz İste"
              >
                <Hand className="w-5 h-5" />
              </button>

              {/* Priority Speaker Toggle (Admin) */}
              {currentUser?.role === 'admin' && (
                <button
                  onClick={togglePrioritySpeaker}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 shadow-md ${
                    isPrioritySpeakerActive
                      ? 'bg-amber-500 text-black shadow-amber-500/30 ring-2 ring-amber-300 font-bold'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                  title="Öncelikli Konuşmacı (Diğer Sesleri Otomatik Kıs)"
                >
                  <Star className={`w-5 h-5 ${isPrioritySpeakerActive ? 'fill-black' : ''}`} />
                </button>
              )}

              {/* Consolidated Activities & Tools Popover */}
              <div ref={activitiesMenuRef} className="relative">
                {isActivitiesMenuOpen && (
                  <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-40 w-[300px] sm:w-[332px] p-2.5 rounded-2xl spatial-popover shadow-2xl grid grid-cols-2 gap-1.5 animate-capsule-pop">
                    <button
                      type="button"
                      onClick={() => {
                        setIsWatchTogetherOpen(true);
                        setIsActivitiesMenuOpen(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                    >
                      <Film className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Birlikte İzle</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMiniGamesOpen(true);
                        setIsActivitiesMenuOpen(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                    >
                      <Gamepad2 className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Mini Oyunlar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsWhiteboardOpen(true);
                        setIsActivitiesMenuOpen(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                    >
                      <Palette className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Ortak Beyaz Tahta</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSpatialAudioOpen(true);
                        setIsActivitiesMenuOpen(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                    >
                      <Compass className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">3D Uzamsal Ses</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSoundboardOpen(true);
                        setIsActivitiesMenuOpen(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                    >
                      <Sparkles className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Ses Tahtası</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsWhisperListsOpen(true);
                        setIsActivitiesMenuOpen(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                    >
                      <Radio className="w-4 h-4 text-white/75 shrink-0" />
                      <span className="truncate">Fısıltı Listeleri</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsTeamSplitterOpen(true);
                        setIsActivitiesMenuOpen(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                    >
                      <Crown className="w-4 h-4 text-emerald-300 shrink-0" />
                      <span className="truncate">Takımlara Böl</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsCollabPadOpen(true);
                        setIsActivitiesMenuOpen(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                    >
                      <PenTool className="w-4 h-4 text-sky-300 shrink-0" />
                      <span className="truncate">Ortak Kod &amp; Not Defteri</span>
                    </button>

                    <div className="col-span-2 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border bg-white/[0.04] border-white/[0.08] text-xs">
                      <span className="flex items-center gap-1.5 text-white/80 font-semibold shrink-0">
                        <Droplet className="w-3.5 h-3.5 text-white/65" />
                        <span>Sanal Arka Plan</span>
                      </span>
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: 'none', label: 'Yok' },
                            { id: 'blur-soft', label: 'Hafif' },
                            { id: 'blur-strong', label: 'Güçlü' },
                            { id: 'studio-dim', label: 'Stüdyo' },
                            { id: 'office-gradient', label: 'Ofis' },
                            { id: 'cyber-grid', label: 'Cyber' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setWebcamBgMode(opt.id);
                              setIsActivitiesMenuOpen(false);
                            }}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold transition ${
                              webcamBgMode === opt.id
                                ? 'ui-accent-soft'
                                : 'bg-white/[0.05] text-white/65 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        toggleWebcamBlur();
                        setIsActivitiesMenuOpen(false);
                      }}
                      className={`hidden ${
                        webcamBlurEnabled ? 'text-sky-100' : 'text-white/80'
                      }`}
                    />

                    {typeof window !== 'undefined' &&
                      ('__TAURI_INTERNALS__' in window ||
                        window.location.hostname === 'tauri.localhost' ||
                        window.location.protocol === 'tauri:') && (
                        <button
                          type="button"
                          onClick={() => {
                            toggleOverlayWindow();
                            setIsActivitiesMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-semibold transition text-left"
                        >
                          <Layers className="w-4 h-4 text-white/75 shrink-0" />
                          <span className="truncate">Oyun İçi Overlay</span>
                        </button>
                      )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsActivitiesMenuOpen((prev) => !prev)}
                  className={`h-11 px-3.5 rounded-full border flex items-center gap-2 text-xs font-semibold transition-all duration-200 shadow-md ${
                    isActivitiesMenuOpen
                      ? 'bg-indigo-600 border-indigo-400 text-white ring-2 ring-indigo-400/60'
                      : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                  }`}
                  title={t(language, 'activitiesMenu')}
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span className="hidden sm:inline">{t(language, 'activitiesMenu')}</span>
                </button>
              </div>

              <div className="w-[1px] h-6 bg-white/20 mx-1" />

              {/* Hang Up Button */}
              <button
                onClick={leaveVoiceChannel}
                className="px-5 h-11 rounded-full bg-red-500 hover:bg-red-600 text-white font-medium text-sm transition-all duration-200 shadow-lg shadow-red-500/30 flex items-center gap-2"
                title="Ayrıl"
              >
                <PhoneOff className="w-4 h-4" />
                <span className="hidden sm:inline">Ayrıl</span>
              </button>
            </>
          )}
        </div>
      </footer>
        </div>

      {/* Voice Channel Split-View Chat Rail (Side-by-Side on xl:, Drawer on <xl) */}
      {showVoiceChat && (
        <aside className="fixed top-14 right-0 bottom-0 w-80 max-w-[90vw] xl:static xl:w-80 xl:z-auto z-40 bg-[#14151c]/95 xl:bg-black/20 backdrop-blur-2xl border-l border-white/10 flex flex-col shrink-0 shadow-2xl xl:shadow-none animate-fade-in">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-4 h-4 text-blue-400 shrink-0" />
              <span className="text-xs font-bold text-white truncate">#{activeChannel.name} Sohbeti</span>
            </div>
            <button
              type="button"
              onClick={() => setShowVoiceChat(false)}
              className="w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {(messagesMap[activeChannel.id] || []).length === 0 ? (
              <div className="text-center text-[11px] text-white/40 py-8">
                Bu ses odasında henüz yazılı mesaj yok.
              </div>
            ) : (
              (messagesMap[activeChannel.id] || []).map((msg) => (
                <div key={msg.id} className="group bg-white/[0.04] border border-white/[0.06] rounded-xl p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-white truncate">{msg.author.username}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => addReaction(msg.id, '👍')}
                        className="opacity-0 group-hover:opacity-100 px-1 py-0.2 rounded bg-white/10 hover:bg-white/20 text-[10px] transition"
                        title="Beğen"
                      >
                        👍
                      </button>
                      <button
                        type="button"
                        onClick={() => addReaction(msg.id, '🔥')}
                        className="opacity-0 group-hover:opacity-100 px-1 py-0.2 rounded bg-white/10 hover:bg-white/20 text-[10px] transition"
                        title="Ateş"
                      >
                        🔥
                      </button>
                      <span className="text-[9px] text-white/35 ml-0.5">{msg.timestamp}</span>
                    </div>
                  </div>
                  {msg.content && (
                    <div className="text-xs text-white/85 break-words">
                      <InlineMarkdown text={msg.content} />
                    </div>
                  )}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="space-y-1.5 pt-0.5">
                      {msg.attachments.map((att) => {
                        const resolved = resolveMediaUrl(att.url, currentServerHost);
                        if (att.type?.startsWith('image/')) {
                          return (
                            <a key={att.id} href={resolved} target="_blank" rel="noreferrer" className="block">
                              <img
                                src={resolved}
                                alt={att.name}
                                className="max-h-36 rounded-lg border border-white/10 object-cover"
                              />
                            </a>
                          );
                        }
                        return (
                          <a
                            key={att.id}
                            href={resolved}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-cyan-300"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span className="truncate max-w-[180px]">{att.name}</span>
                          </a>
                        );
                      })}
                    </div>
                  )}
                  {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {Object.entries(msg.reactions).map(([emoji, users]) => {
                        const hasMine = Boolean(currentUser && users.includes(currentUser.username));
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => addReaction(msg.id, emoji)}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] border transition ${
                              hasMine
                                ? 'bg-blue-500/20 border-blue-400/50 text-blue-200 font-semibold'
                                : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span>{users.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={voiceChatEndRef} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!voiceChatInput.trim()) return;
              sendMessage(voiceChatInput.trim());
              setVoiceChatInput('');
            }}
            className="p-3 border-t border-white/10 flex items-center gap-2"
          >
            <input
              ref={voiceChatFileRef}
              type="file"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setVoiceChatUploading(true);
                try {
                  const uploaded = await uploadAttachmentFile(currentServerHost, file, 10);
                  sendMessage('', [uploaded]);
                } catch (err: any) {
                  appToast(err?.message || 'Dosya yüklenemedi.', 'error');
                } finally {
                  setVoiceChatUploading(false);
                }
              }}
            />
            <button
              type="button"
              disabled={voiceChatUploading}
              onClick={() => voiceChatFileRef.current?.click()}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white disabled:opacity-40 transition"
              title="Dosya veya Görsel Gönder"
            >
              <Paperclip className="w-3.5 h-3.5" />
            </button>
            <input
              type="text"
              value={voiceChatInput}
              onChange={(e) => setVoiceChatInput(e.target.value)}
              placeholder={t(language, 'typeMessage')}
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-white/35 outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={!voiceChatInput.trim()}
              className="p-2 rounded-xl bg-blue-500 hover:bg-blue-600 text-white disabled:opacity-40 transition"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </aside>
      )}
      </div>

      {/* Soundboard Modal */}
      <SoundboardModal
        isOpen={isSoundboardOpen}
        onClose={() => setIsSoundboardOpen(false)}
        onPlaySound={(soundId) => playSoundboard(soundId)}
        connectedVoiceChannelName={activeChannel.name}
      />

      {/* Whiteboard Live Canvas Modal */}
      <WhiteboardModal
        isOpen={isWhiteboardOpen}
        onClose={() => setIsWhiteboardOpen(false)}
        channelName={activeChannel.name}
      />

      {/* Watch Together YouTube Cinema Modal */}
      {isWatchTogetherOpen && (
        <WatchTogetherModal
          channelId={activeChannel.id}
          onClose={() => setIsWatchTogetherOpen(false)}
        />
      )}

      {/* 3D Spatial Audio Modal */}
      {isSpatialAudioOpen && (
        <SpatialAudioModal
          participants={usersInRoom}
          onClose={() => setIsSpatialAudioOpen(false)}
        />
      )}

      {/* Mini Games Modal */}
      {isMiniGamesOpen && (
        <MiniGamesModal
          channelId={activeChannel.id}
          onClose={() => setIsMiniGamesOpen(false)}
        />
      )}

      {/* TeamSpeak-style Go Live Screen Share Settings Modal */}
      {isGoLiveOpen && (
        <Suspense fallback={null}>
          <GoLiveModal
            isOpen={isGoLiveOpen}
            onClose={() => setIsGoLiveOpen(false)}
            onGoLive={startScreenShare}
          />
        </Suspense>
      )}

      {/* Whisper Lists Modal */}
      {isWhisperListsOpen && (
        <WhisperListsModal onClose={() => setIsWhisperListsOpen(false)} />
      )}

      <MeetingNotesModal
        isOpen={isMeetingNotesOpen}
        onClose={() => setIsMeetingNotesOpen(false)}
        channelId={activeChannel.id}
        channelName={activeChannel.name}
        participants={usersInRoom}
      />

      {/* Voice User Right-Click Context Menu (Portal to body for exact cursor positioning) */}
      <VoiceUserContextMenu
        menu={userContextMenu}
        onClose={() => setUserContextMenu(null)}
        onOpenSpatialAudio={() => setIsSpatialAudioOpen(true)}
      />
      <LiveCaptionsOverlay
        enabled={liveCaptionsEnabled}
        channelId={activeChannel.id}
        channelName={activeChannel.name}
        activeStream={activeClipStream}
        hasActiveStream={hasAnyScreenShare}
        streamLabel={
          isScreenSharing
            ? currentUser?.activity?.name || currentUser?.username || 'Yayın'
            : activePresenter?.activity?.name || activePresenter?.username || 'Yayın'
        }
        onPostMeetingSummary={(md) => sendMessage(md)}
        onClose={() => setLiveCaptionsEnabled(false)}
      />
      {pendingClipTrimBlob && (
        <ClipTrimModal
          blob={pendingClipTrimBlob}
          onClose={() => setPendingClipTrimBlob(null)}
          onShareToRoom={handleUploadAndShareTrimmedClip}
        />
      )}
      {instantReplayState && (
        <Suspense fallback={null}>
          <InstantReplayModal
            blob={instantReplayState.blob}
            windowSeconds={instantReplayState.seconds}
            onChangeWindow={(sec) => handleOpenInstantReplay(sec)}
            onOpenTrim={(blob) => {
              setInstantReplayState(null);
              setPendingClipTrimBlob(blob);
            }}
            onClose={() => setInstantReplayState(null)}
          />
        </Suspense>
      )}
      {isTeamSplitterOpen && (
        <Suspense fallback={null}>
          <TeamSplitterModal
            participantNames={usersInRoom.map((u) => u.username)}
            onSendToChat={(md) => sendMessage(md)}
            onClose={() => setIsTeamSplitterOpen(false)}
          />
        </Suspense>
      )}
      {isCollabPadOpen && (
        <Suspense fallback={null}>
          <CollaborativePadModal
            channelId={activeChannel.id}
            channelName={activeChannel.name}
            socket={socket}
            onShareToChat={(text) => sendMessage(text)}
            onClose={() => setIsCollabPadOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
