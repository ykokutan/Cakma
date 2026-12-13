import React, { useContext, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, PenTool, Trash2, Volume2, VolumeX, ZoomIn } from 'lucide-react';
import type { ScreenShareLaserPoint, ScreenShareStats, ViewerStreamQuality } from '../../types';
import { AuthContext } from '../../context/AuthContext';
import { t, type AppLanguage } from '../../utils/i18n';
import { requestAndroidPip } from '../../utils/mobileVoiceBridge';
import { ScreenAnnotationOverlay } from './ScreenAnnotationOverlay';

type PipCapableVideo = HTMLVideoElement & {
  requestPictureInPicture?: () => Promise<PictureInPictureWindow>;
};

export interface VoiceStreamPlayerProps {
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
}

export const VoiceStreamPlayer: React.FC<VoiceStreamPlayerProps> = ({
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
  const authCtx = useContext(AuthContext);
  const language: AppLanguage = authCtx?.language ?? 'tr';
  const [streamZoom, setStreamZoom] = useState<1 | 1.5 | 2>(1);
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
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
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
          if (gainCtxRef.current.ctx.state === 'suspended') void gainCtxRef.current.ctx.resume().catch(() => {});
        }
      } catch {}
    } else {
      if (gainCtxRef.current) gainCtxRef.current.gain.gain.value = 0;
      videoRef.current.muted = effectiveMuted;
      videoRef.current.volume = Math.min(1, Math.max(0, streamVolume));
    }
  }, [isLocalStream, isStreamMuted, streamVolume, stream]);

  useEffect(() => {
    return () => {
      gainCtxRef.current?.ctx.close().catch(() => {});
      gainCtxRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!showStats || !getStreamStats) return;
    let active = true;
    const poll = async () => {
      const next = await getStreamStats(isLocalStream ? undefined : presenterId);
      if (active && next) setStats(next);
    };
    void poll();
    const timer = window.setInterval(poll, 1000);
    return () => { active = false; window.clearInterval(timer); };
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
    const target = containerRef.current || videoRef.current;
    if (!target) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void target.requestFullscreen();
  };

  const cycleStreamZoom = () => {
    setStreamZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1));
  };

  const handlePip = async () => {
    try {
      if (requestAndroidPip()) return;
      const vid = videoRef.current as PipCapableVideo | null;
      if (vid?.requestPictureInPicture) {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await vid.requestPictureInPicture();
      }
    } catch {}
  };

  return (
    <div
      ref={containerRef}
      onClick={emitLaserFromEvent}
      onMouseMove={(e) => { if (e.buttons === 1) emitLaserFromEvent(e); }}
      className={`relative w-full h-full rounded-2xl overflow-hidden bg-black/80 border border-white/10 shadow-2xl flex items-center justify-center group ${laserMode ? 'cursor-crosshair' : ''}`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocalStream || isStreamMuted || streamVolume === 0}
        className="w-full h-full object-contain transition-[filter,transform] duration-200 origin-center"
        style={{
          filter: hdrBoost ? 'contrast(1.12) saturate(1.18) brightness(1.04)' : undefined,
          transform: streamZoom > 1 ? `scale(${streamZoom})` : undefined,
        }}
      />

      {channelId && presenterId && (
        <ScreenAnnotationOverlay channelId={channelId} targetSharerId={presenterId} active={annotateMode} color={annotateColor} clearSignal={clearAnnotSignal} />
      )}

      {laserPoints.map((pt) => (
        <div key={pt.id} style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-1">
          <span className="w-3.5 h-3.5 rounded-full shadow-[0_0_12px_rgba(244,63,94,0.95)] ring-2 ring-white/80 animate-ping" style={{ backgroundColor: pt.color }} />
          <span className="px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-bold text-white border border-white/15 whitespace-nowrap">{pt.fromUsername}</span>
        </div>
      ))}

      <div className="absolute top-4 left-4 flex items-center gap-2 z-10">
        <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-2 text-xs font-medium text-white shadow-lg">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          <span className="w-2 h-2 rounded-full bg-red-500 -ml-4" />
          <span>CANLI · {title}</span>
          {hdrBoost && <span className="px-1.5 py-0.2 rounded bg-gradient-to-r from-amber-500 to-rose-500 text-[9px] font-black text-white">HDR+</span>}
        </div>
        <div className="bg-black/60 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-white/10 text-[11px] font-semibold text-white/85 shadow-lg" title={viewerNames.length > 0 ? `İzleyenler: ${viewerNames.join(', ')}` : 'Odada başka izleyici yok'}>
          👁️ {viewerNames.length} İzleyici
        </div>
      </div>

      <div className="absolute top-4 right-4 flex items-center gap-1.5 flex-wrap justify-end opacity-0 group-hover:opacity-100 transition z-10">
        {canSelectQuality && onSelectQuality && (
          <select value={selectedQuality} onChange={(e) => onSelectQuality(e.target.value as ViewerStreamQuality)} className="px-2.5 py-1.5 bg-black/75 hover:bg-black/90 backdrop-blur-md rounded-full text-xs font-semibold text-white border border-white/15 shadow-lg outline-none cursor-pointer" title="İzleme Kalitesini Seç">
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
            onClick={(e) => { e.stopPropagation(); setLaserMode((prev) => { const next = !prev; if (next) setAnnotateMode(false); return next; }); }}
            className={`px-3 py-1.5 backdrop-blur-md rounded-full text-xs font-semibold transition border shadow-lg ${laserMode ? 'bg-rose-500/85 border-rose-300/60 text-white' : 'bg-black/60 hover:bg-black/90 border-white/10 text-white/80 hover:text-white'}`}
            title="Yayın Üzerinde Lazer İşaretçi (Tıkla veya Sürükle)"
          >
            Lazer
          </button>
        )}
        {channelId && presenterId && (
          <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 bg-black/60 backdrop-blur-md rounded-full border border-white/10 p-0.5 shadow-lg">
            <button type="button" onClick={() => setAnnotateMode((prev) => { const next = !prev; if (next) setLaserMode(false); return next; })} className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 transition ${annotateMode ? 'bg-amber-500 text-black' : 'text-white/80 hover:text-white hover:bg-white/10'}`} title={annotateLabel}>
              <PenTool className="w-3 h-3" />
              <span>{annotateLabel}</span>
            </button>
            {annotateMode && (
              <>
                {['#f43f5e', '#fbbf24', '#34d399', '#38bdf8'].map((hex) => (
                  <button key={hex} type="button" onClick={() => setAnnotateColor(hex)} className={`w-4 h-4 rounded-full border transition ${annotateColor === hex ? 'border-white scale-110' : 'border-black/40 opacity-75'}`} style={{ backgroundColor: hex }} title="Çizim Rengi" />
                ))}
                <button type="button" onClick={() => setClearAnnotSignal((c) => c + 1)} className="p-1 rounded-full hover:bg-rose-500/30 text-rose-300 transition" title={clearAnnotateLabel}>
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        )}
        {getStreamStats && (
          <button type="button" onClick={(e) => { e.stopPropagation(); setShowStats((prev) => !prev); }} className={`px-3 py-1.5 backdrop-blur-md rounded-full text-xs font-semibold transition border shadow-lg ${showStats ? 'bg-emerald-500/80 border-emerald-300/60 text-white' : 'bg-black/60 hover:bg-black/90 border-white/10 text-white/80 hover:text-white'}`} title="Canlı Yayın İstatistikleri (Codec, FPS, Bitrate)">
            İstatistik
          </button>
        )}
        <button type="button" onClick={() => setHdrBoost((prev) => !prev)} className={`px-3 py-1.5 backdrop-blur-md rounded-full text-xs font-semibold transition border shadow-lg ${hdrBoost ? 'bg-amber-500/80 border-amber-300/60 text-white' : 'bg-black/60 hover:bg-black/90 border-white/10 text-white/80 hover:text-white'}`} title="HDR+ Canlı Renk ve Kontrast İyileştirme">HDR+</button>
        <button
          type="button"
          data-testid="stream-zoom-btn"
          onClick={(e) => { e.stopPropagation(); cycleStreamZoom(); }}
          className={`px-2.5 py-1.5 backdrop-blur-md rounded-full text-xs font-mono font-semibold transition border shadow-lg flex items-center gap-1 ${streamZoom > 1 ? 'bg-cyan-500/80 border-cyan-300/60 text-white' : 'bg-black/60 hover:bg-black/90 border-white/10 text-white/80 hover:text-white'}`}
          title={t(language, 'streamZoomLabel')}
        >
          <ZoomIn className="w-3.5 h-3.5" />
          <span>{streamZoom}x</span>
        </button>
        <button type="button" onClick={() => void handlePip()} className="px-3 py-1.5 bg-black/60 hover:bg-black/90 backdrop-blur-md rounded-full text-xs font-semibold text-white/80 hover:text-white transition border border-white/10 shadow-lg" title="Resim İçinde Resim (PiP)">PiP</button>
        {onToggleFocus && (
          <button onClick={onToggleFocus} className={`px-3 py-1.5 backdrop-blur-md rounded-full text-xs font-semibold transition border shadow-lg flex items-center gap-1.5 ${isFocused ? 'bg-blue-500/80 hover:bg-blue-500 text-white border-blue-400/50' : 'bg-black/60 hover:bg-black/90 text-white/80 hover:text-white border-white/10'}`} title={isFocused ? 'Odak Modundan Çık' : 'Ekranı Odakla'}>
            {isFocused ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFocused ? 'Odaktan Çık' : 'Odakla'}</span>
          </button>
        )}
        <button
          type="button"
          data-testid="stream-fullscreen-btn"
          onClick={handleFullscreen}
          className="p-2 bg-black/60 hover:bg-black/90 backdrop-blur-md rounded-full text-white/80 hover:text-white transition border border-white/10 shadow-lg"
          title={t(language, 'streamFullscreen')}
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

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

      {!isLocalStream && (
        <div onClick={(e) => e.stopPropagation()} className="absolute bottom-4 right-4 z-10 bg-black/70 backdrop-blur-md border border-white/15 rounded-full px-3 py-1.5 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition shadow-lg">
          <button type="button" onClick={() => setIsStreamMuted((prev) => !prev)} className="text-white/85 hover:text-white transition" title={isStreamMuted ? 'Yayın Sesini Aç' : 'Yayın Sesini Kapat'}>
            {isStreamMuted || streamVolume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={isStreamMuted ? 0 : streamVolume}
            onChange={(e) => { const v = Number(e.target.value); setStreamVolume(v); if (v > 0 && isStreamMuted) setIsStreamMuted(false); }}
            className="w-20 accent-emerald-400 cursor-pointer"
            title={`Yayın Sesi: %${Math.round((isStreamMuted ? 0 : streamVolume) * 100)}`}
          />
          <span className="text-[10px] font-mono text-white/75 w-8 text-right">%{Math.round((isStreamMuted ? 0 : streamVolume) * 100)}</span>
        </div>
      )}
    </div>
  );
};
