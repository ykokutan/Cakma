import React, { useEffect, useRef, useState } from 'react';
import {
  Monitor,
  Volume2,
  VolumeX,
  Globe,
  Users,
  Lock,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  Server,
  Share2,
  HelpCircle,
  RefreshCw,
  AppWindow,
} from 'lucide-react';
import {
  DesktopMonitorSource,
  DesktopWindowSource,
  SelectedDesktopSource,
  getNativeStreamInfo,
  getSelectedSourceKey,
  isWindowsTauriApp,
  listDesktopCaptureSources,
  startNativeDesktopStream,
  updateNativeStreamVideo,
} from '../utils/nativeDesktopCapture';
import {
  ScreenShareConnectionMode,
  ScreenSharePreset,
  ScreenSharePrivacy,
  ScreenShareSettings,
} from '../types';
import { isTauriRuntime } from '../utils/authFetch';

interface GoLiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoLive: (settings: ScreenShareSettings, previewStream?: MediaStream | null) => Promise<void>;
}

const STORAGE_KEY = 'cakma_screen_share_settings';

const DEFAULT_SETTINGS: ScreenShareSettings = {
  preset: 'source',
  audioEnabled: true,
  masterVolume: 100,
  privacy: 'public',
  resolution: 'source',
  fps: 30,
  bitrateKbps: 10000,
  audioBitrateKbps: 320,
  viewerLimit: 0,
  connectionMode: 'p2p',
  hdrEnabled: false,
  appAudioOnly: true,
};

const PRESET_MAP: Record<
  ScreenSharePreset,
  { resolution: ScreenShareSettings['resolution']; fps: 5 | 30 | 60; bitrateKbps: number }
> = {
  '360': { resolution: '360', fps: 30, bitrateKbps: 1500 },
  '480': { resolution: '480', fps: 30, bitrateKbps: 2500 },
  '720': { resolution: '720', fps: 30, bitrateKbps: 4500 },
  '1080': { resolution: '1080', fps: 60, bitrateKbps: 8000 },
  '1440': { resolution: '1440', fps: 60, bitrateKbps: 12000 },
  source: { resolution: 'source', fps: 30, bitrateKbps: 10000 },
  presentation: { resolution: 'source', fps: 5, bitrateKbps: 3000 },
};

const RESOLUTION_DIMS: Record<Exclude<ScreenShareSettings['resolution'], 'source'>, { width: number; height: number }> = {
  '360': { width: 640, height: 360 },
  '480': { width: 854, height: 480 },
  '720': { width: 1280, height: 720 },
  '1080': { width: 1920, height: 1080 },
  '1440': { width: 2560, height: 1440 },
};

export const GoLiveModal: React.FC<GoLiveModalProps> = ({ isOpen, onClose, onGoLive }) => {
  const [settings, setSettings] = useState<ScreenShareSettings>(() => {
    const defaultHdr = typeof window !== 'undefined' && localStorage.getItem('cakma_default_stream_hdr') === 'true';
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...DEFAULT_SETTINGS, hdrEnabled: defaultHdr, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return { ...DEFAULT_SETTINGS, hdrEnabled: defaultHdr };
  });

  const [showAdvanced, setShowAdvanced] = useState(true);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [desktopMonitors, setDesktopMonitors] = useState<DesktopMonitorSource[]>([]);
  const [desktopWindows, setDesktopWindows] = useState<DesktopWindowSource[]>([]);
  const [selectedSource, setSelectedSource] = useState<SelectedDesktopSource | null>(null);
  const [isPickingSource, setIsPickingSource] = useState(true);
  const [sourceTab, setSourceTab] = useState<'windows' | 'monitors'>('windows');
  const [audioCaps, setAudioCaps] = useState<{
    process_loopback_supported: boolean;
    os_platform: string;
    backend: string;
  } | null>(null);
  const [desktopLoading, setDesktopLoading] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isTauriApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const isWinTauri = isWindowsTauriApp();

  const refreshDesktopSources = async () => {
    if (!isTauriApp) return;
    setDesktopLoading(true);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      if (isWinTauri) {
        const [catalog, caps] = await Promise.all([
          listDesktopCaptureSources().catch(() => ({ supported: false, monitors: [], windows: [] })),
          invoke<{ process_loopback_supported: boolean; os_platform: string; backend: string }>(
            'get_audio_capture_capabilities'
          ).catch(() => null),
        ]);
        setDesktopMonitors(Array.isArray(catalog.monitors) ? catalog.monitors : []);
        setDesktopWindows(Array.isArray(catalog.windows) ? catalog.windows : []);
        if (catalog.windows.length === 0 && catalog.monitors.length > 0) {
          setSourceTab('monitors');
        }
        if (caps) setAudioCaps(caps);
      } else {
        const [monitors, windows, caps] = await Promise.all([
          invoke<DesktopMonitorSource[]>('get_display_monitors').catch(() => []),
          invoke<DesktopWindowSource[]>('list_capturable_windows').catch(() => []),
          invoke<{ process_loopback_supported: boolean; os_platform: string; backend: string }>(
            'get_audio_capture_capabilities'
          ).catch(() => null),
        ]);
        setDesktopMonitors(Array.isArray(monitors) ? monitors : []);
        setDesktopWindows(Array.isArray(windows) ? windows : []);
        if (caps) setAudioCaps(caps);
      }
    } catch {
      // Silently ignore on non-Tauri or unsupported runtimes
    } finally {
      setDesktopLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && isTauriApp) {
      if (isWinTauri && !previewStream) {
        setIsPickingSource(true);
      }
      void refreshDesktopSources();
    }
  }, [isOpen, isTauriApp, isWinTauri]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = previewStream;
    }
  }, [previewStream]);

  useEffect(() => {
    if (!isOpen && previewStream) {
      previewStream.getTracks().forEach((t) => t.stop());
      setPreviewStream(null);
    }
    if (!isOpen) {
      setSelectedSource(null);
      setIsPickingSource(true);
      setErrorMsg(null);
      setIsStarting(false);
    }
  }, [isOpen]);

  // Apply resolution/fps changes live to preview track if already captured
  useEffect(() => {
    if (!previewStream) return;
    if (getNativeStreamInfo(previewStream)) {
      const dims = settings.resolution !== 'source' ? RESOLUTION_DIMS[settings.resolution] : null;
      void updateNativeStreamVideo(previewStream, {
        maxWidth: dims?.width,
        maxHeight: dims?.height,
        fps: settings.fps,
      });
      return;
    }

    const videoTrack = previewStream.getVideoTracks()[0];
    if (!videoTrack) return;

    const constraints: MediaTrackConstraints = {
      frameRate: { ideal: settings.fps, max: settings.fps },
    };
    if (settings.resolution !== 'source') {
      const dims = RESOLUTION_DIMS[settings.resolution];
      constraints.width = { ideal: dims.width, max: dims.width };
      constraints.height = { ideal: dims.height, max: dims.height };
    }
    videoTrack.applyConstraints(constraints).catch(() => {});
  }, [settings.resolution, settings.fps, previewStream]);

  if (!isOpen) return null;

  const updateSettings = (patch: Partial<ScreenShareSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handlePresetChange = (preset: ScreenSharePreset) => {
    const mapped = PRESET_MAP[preset];
    updateSettings({
      preset,
      resolution: mapped.resolution,
      fps: mapped.fps,
      bitrateKbps: mapped.bitrateKbps,
    });
  };

  const handleSelectDesktopSource = async (source: SelectedDesktopSource) => {
    setErrorMsg(null);
    setSelectedSource(source);
    try {
      if (previewStream) {
        previewStream.getTracks().forEach((t) => t.stop());
      }
      const dims = settings.resolution !== 'source' ? RESOLUTION_DIMS[settings.resolution] : null;
      const stream = await startNativeDesktopStream(source, {
        maxWidth: dims?.width,
        maxHeight: dims?.height,
        fps: settings.fps,
        audioEnabled: settings.audioEnabled,
        appAudioOnly: settings.appAudioOnly ?? true,
      });
      const vt = stream.getVideoTracks()[0];
      if (vt) {
        vt.onended = () => {
          setPreviewStream(null);
          setIsPickingSource(true);
        };
      }
      setPreviewStream(stream);
      setIsPickingSource(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Seçilen kaynak yakalanamadı.');
    }
  };

  const handlePickSource = async () => {
    setErrorMsg(null);
    if (isWinTauri) {
      setIsPickingSource(true);
      void refreshDesktopSources();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg('Ekran paylaşımı için güvenli bağlantı (HTTPS veya masaüstü uygulaması) gereklidir.');
      return;
    }
    try {
      const videoConstraint: MediaTrackConstraints & { cursor?: string } = {
        cursor: 'always',
        frameRate: { ideal: settings.fps, max: settings.fps },
      };
      if (settings.resolution !== 'source') {
        const dims = RESOLUTION_DIMS[settings.resolution];
        videoConstraint.width = { ideal: dims.width, max: dims.width };
        videoConstraint.height = { ideal: dims.height, max: dims.height };
      }

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: videoConstraint,
        audio: settings.audioEnabled
          ? ({
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            } as MediaTrackConstraints)
          : false,
        ...(settings.audioEnabled
          ? {
              systemAudio: settings.appAudioOnly ? 'exclude' : 'include',
              windowAudio: settings.appAudioOnly ? 'window' : 'system',
              selfBrowserSurface: 'exclude',
            }
          : {}),
      } as any);

      if (previewStream) {
        previewStream.getTracks().forEach((t) => t.stop());
      }

      const vt = stream.getVideoTracks()[0];
      if (vt) {
        vt.onended = () => {
          setPreviewStream(null);
        };
      }
      setPreviewStream(stream);
    } catch {
      setErrorMsg('Ekran seçimi iptal edildi veya izin verilmedi.');
    }
  };

  const handleCancel = () => {
    if (previewStream) {
      previewStream.getTracks().forEach((t) => t.stop());
      setPreviewStream(null);
    }
    onClose();
  };

  const handleStartBroadcast = async () => {
    if (isWinTauri && !selectedSource) {
      setIsPickingSource(true);
      setErrorMsg('Lütfen yukarıdan paylaşmak istediğiniz pencereyi veya ekranı seçin.');
      return;
    }

    setIsStarting(true);
    setErrorMsg(null);
    try {
      let broadcastStream = previewStream;
      if (isWinTauri && selectedSource) {
        const info = getNativeStreamInfo(previewStream);
        const needsRecreate =
          !previewStream ||
          !info ||
          info.sourceKey !== getSelectedSourceKey(selectedSource) ||
          info.audioEnabled !== settings.audioEnabled ||
          info.appAudioOnly !== (settings.appAudioOnly ?? true);
        if (needsRecreate) {
          if (previewStream) {
            previewStream.getTracks().forEach((t) => t.stop());
          }
          const dims = settings.resolution !== 'source' ? RESOLUTION_DIMS[settings.resolution] : null;
          broadcastStream = await startNativeDesktopStream(selectedSource, {
            maxWidth: dims?.width,
            maxHeight: dims?.height,
            fps: settings.fps,
            audioEnabled: settings.audioEnabled,
            appAudioOnly: settings.appAudioOnly ?? true,
          });
        }
      }
      await onGoLive(settings, broadcastStream);
      setPreviewStream(null);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Yayın başlatılamadı.');
    } finally {
      setIsStarting(false);
    }
  };

  const presets: { id: ScreenSharePreset; label: string }[] = [
    { id: '360', label: '360p' },
    { id: '480', label: '480p' },
    { id: '720', label: '720p' },
    { id: '1080', label: '1080p' },
    { id: '1440', label: '1440p' },
    { id: 'source', label: 'Kaynak' },
    { id: 'presentation', label: 'Sunum' },
  ];

  const resolutions: { id: ScreenShareSettings['resolution']; label: string }[] = [
    { id: '360', label: '360p' },
    { id: '480', label: '480p' },
    { id: '720', label: '720p' },
    { id: '1080', label: '1080p' },
    { id: '1440', label: '1440p' },
    { id: 'source', label: 'Kaynak' },
  ];

  const audioBitrates: (64 | 96 | 128 | 192 | 256 | 320)[] = [64, 96, 128, 192, 256, 320];
  const estimatedMbps = ((settings.bitrateKbps + (settings.audioEnabled ? settings.audioBitrateKbps : 0)) / 1000).toFixed(1);
  const previewVideoSettings = previewStream?.getVideoTracks()[0]?.getSettings?.();
  const nativeStreamMeta = getNativeStreamInfo(previewStream);
  const displaySupportsHdr =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(dynamic-range: high)').matches;

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${isTauriRuntime() ? 'top-9' : 'top-0'} z-50 flex items-center justify-center bg-black/75 backdrop-blur-xl p-3 sm:p-5 animate-fade-in`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Canlı Yayın Stüdyosu"
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-[30px] border border-white/15 bg-[#090e1a]/94 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl text-slate-100 overflow-hidden animate-spring-in"
      >
        {/* Studio Header */}
        <div className="px-5 py-3.5 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-indigo-300 shrink-0">
              <Monitor className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white tracking-tight truncate">
                Canlı Yayın Stüdyosu
              </div>
              <div className="text-[11px] text-white/50 truncate">
                Kaynak seçin, kalite profilini ayarlayın ve düşük gecikmeyle yayınlayın
              </div>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/12 border border-cyan-400/30 text-[11px] font-mono text-cyan-200 shrink-0">
            ~{estimatedMbps} Mbps · {settings.fps} FPS
          </span>
        </div>

        {/* 2-Column Studio Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Column: Live Preview & Desktop Source Picker */}
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-3 border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto flex flex-col justify-between bg-[#070b14]/50">
            <div className="space-y-3">
          {isWinTauri && (isPickingSource || !previewStream) ? (
            <div className="rounded-2xl border border-white/10 bg-[#080d18]/90 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="spatial-capsule p-0.5 rounded-full flex items-center gap-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setSourceTab('windows')}
                    className={`px-3 py-1 rounded-full flex items-center gap-1.5 transition ${
                      sourceTab === 'windows'
                        ? 'bg-white/15 text-white shadow-sm'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    <AppWindow className="w-3.5 h-3.5" />
                    <span>Pencereler ({desktopWindows.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceTab('monitors')}
                    className={`px-3 py-1 rounded-full flex items-center gap-1.5 transition ${
                      sourceTab === 'monitors'
                        ? 'bg-white/15 text-white shadow-sm'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Ekranlar ({desktopMonitors.length})</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {previewStream && (
                    <button
                      type="button"
                      onClick={() => setIsPickingSource(false)}
                      className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white transition"
                    >
                      Önizlemeye Dön
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void refreshDesktopSources()}
                    className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 flex items-center gap-1 text-[11px] text-cyan-300 transition"
                  >
                    <RefreshCw className={`w-3 h-3 ${desktopLoading ? 'animate-spin' : ''}`} />
                    <span>Yenile</span>
                  </button>
                </div>
              </div>

              <div className="max-h-[228px] overflow-y-auto pr-1">
                {desktopLoading && desktopWindows.length === 0 && desktopMonitors.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Açık pencereler ve ekranlar taranıyor...
                  </div>
                ) : sourceTab === 'windows' ? (
                  desktopWindows.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Paylaşılabilir açık pencere bulunamadı. Ekranlar sekmesini seçebilirsiniz.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {desktopWindows.map((win) => {
                        const isSel = selectedSource?.kind === 'window' && selectedSource.hwnd === win.hwnd;
                        return (
                          <button
                            key={`win-card-${win.hwnd}`}
                            type="button"
                            onClick={() =>
                              void handleSelectDesktopSource({
                                kind: 'window',
                                hwnd: win.hwnd,
                                title: win.title,
                                pid: win.pid,
                                processName: win.process_name,
                                width: win.width,
                                height: win.height,
                              })
                            }
                            className={`rounded-xl p-1.5 text-left border transition-all flex flex-col gap-1.5 ${
                              isSel
                                ? 'ui-accent-soft ring-2 ring-[var(--ui-accent)] bg-white/[0.09]'
                                : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.08]'
                            }`}
                          >
                            <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black/60 border border-white/[0.06] flex items-center justify-center">
                              {win.thumbnail_data_url ? (
                                <img
                                  src={win.thumbnail_data_url}
                                  alt={win.title}
                                  className="w-full h-full object-contain"
                                  draggable={false}
                                />
                              ) : (
                                <AppWindow className="w-5 h-5 text-white/35" />
                              )}
                              {win.process_name && (
                                <span className="absolute bottom-1 left-1 px-1 py-0.2 rounded bg-black/75 text-[8px] font-mono text-cyan-200 max-w-[90%] truncate">
                                  {win.process_name}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-medium text-white truncate px-0.5">
                              {win.is_minimized ? '🗕 ' : ''}{win.title}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {desktopMonitors.map((mon) => {
                      const isSel = selectedSource?.kind === 'monitor' && selectedSource.index === mon.index;
                      return (
                        <button
                          key={`mon-card-${mon.index}`}
                          type="button"
                          onClick={() =>
                            void handleSelectDesktopSource({
                              kind: 'monitor',
                              index: mon.index,
                              name: mon.name,
                              width: mon.width,
                              height: mon.height,
                            })
                          }
                          className={`rounded-xl p-2 text-left border transition-all flex flex-col gap-1.5 ${
                            isSel
                              ? 'ui-accent-soft ring-2 ring-[var(--ui-accent)] bg-white/[0.09]'
                              : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.08]'
                          }`}
                        >
                          <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black/60 border border-white/[0.06] flex items-center justify-center">
                            {mon.thumbnail_data_url ? (
                              <img
                                src={mon.thumbnail_data_url}
                                alt={mon.name}
                                className="w-full h-full object-contain"
                                draggable={false}
                              />
                            ) : (
                              <Monitor className="w-7 h-7 text-blue-300/60" />
                            )}
                            {mon.is_primary && (
                              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[9px] font-bold">
                                Ana Ekran
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 px-0.5">
                            <span className="text-[11px] font-medium text-white truncate">{mon.name}</span>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              {mon.width}×{mon.height}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-white/10 bg-[#070b14] flex items-center justify-center group">
              {previewStream ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-contain"
                  />
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
                    <div className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold backdrop-blur-md">
                      ● Canlı Önizleme
                    </div>
                    {selectedSource && (
                      <div className="px-2 py-1 rounded-full bg-black/65 border border-white/15 text-white text-[10px] font-medium backdrop-blur-md max-w-[200px] truncate">
                        {selectedSource.kind === 'monitor' ? selectedSource.name : selectedSource.title}
                      </div>
                    )}
                    {previewVideoSettings?.width && previewVideoSettings?.height && (
                      <div className="px-2 py-1 rounded-full bg-black/65 border border-white/15 text-cyan-200 text-[10px] font-mono backdrop-blur-md">
                        {previewVideoSettings.width}×{previewVideoSettings.height}
                        {previewVideoSettings.frameRate ? ` @ ${Math.round(previewVideoSettings.frameRate)} fps` : ''}
                      </div>
                    )}
                    {nativeStreamMeta?.captureBackend && (
                      <div className="px-2 py-1 rounded-full bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-[10px] font-mono font-bold backdrop-blur-md">
                        {nativeStreamMeta.captureBackend === 'wgc-d3d11' ? 'GPU WGC' : 'GDI'}
                      </div>
                    )}
                    {nativeStreamMeta?.transportPipeline === 'webcodecs-raw' && (
                      <div className="px-2 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[10px] font-mono font-bold backdrop-blur-md">
                        WebCodecs RAW
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handlePickSource}
                    className="absolute top-2.5 right-2.5 flex items-center gap-1.5 rounded-lg bg-black/70 hover:bg-blue-600/90 px-2.5 py-1.5 text-xs font-medium text-white border border-white/15 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Kaynağı Değiştir
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 text-center px-4">
                  <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                    <Monitor className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-200">Yayın Önizlemesi</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Önizleme için kaynak seçebilir veya ayarları yapıp doğrudan &quot;Yayını Başlat&quot; diyebilirsiniz.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handlePickSource}
                    className="rounded-lg bg-white/10 hover:bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white border border-white/10 transition"
                  >
                    Ekran / Pencere Seç
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Live Stream Quality Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-white/[0.04] border border-white/10 text-[11px] text-slate-200">
            <span className="font-semibold">
              🎬 {settings.resolution === 'source' ? 'Kaynak Çözünürlük' : `${settings.resolution}p`} · {settings.fps} FPS · {settings.bitrateKbps.toLocaleString('tr-TR')} Kbps
            </span>
            <span className="text-cyan-300 font-mono">
              ~{estimatedMbps} Mbps yükleme • {settings.audioEnabled ? `Ses %${settings.masterVolume}` : 'Ses Kapalı'}
            </span>
          </div>
            </div>
        </div>

        {/* Right Column: Settings Body + Sticky CTA Footer */}
        <div className="lg:col-span-5 flex flex-col min-h-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Temel Ayarlar */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Temel Ayarlar
            </h3>

            {/* Hazır Profil */}
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300 shrink-0"
                title="Çözünürlük, FPS ve bit hızını tek tıkla kullanım senaryonuza göre ayarlar."
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                <span>Hazır Profil</span>
              </div>
              <div className="flex flex-wrap items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetChange(p.id)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition ${
                      settings.preset === p.id
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Uygulama / Sistem Sesi */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
                  title="Paylaşılan pencere veya sistem sesinin izleyicilere iletilmesini sağlar."
                >
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                  <span>Uygulama / Sistem Sesi</span>
                </div>
                <button
                  type="button"
                  onClick={() => updateSettings({ audioEnabled: !settings.audioEnabled })}
                  className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${
                    settings.audioEnabled ? 'bg-emerald-500' : 'bg-slate-600'
                  }`}
                  title={settings.audioEnabled ? 'Yayın Sesi Açık' : 'Yayın Sesi Kapalı'}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      settings.audioEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div
                className={`rounded-xl border border-white/10 bg-[#121a2d] p-3 space-y-2 transition-opacity ${
                  settings.audioEnabled ? 'opacity-100' : 'opacity-45 pointer-events-none'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    {settings.masterVolume > 0 && settings.audioEnabled ? (
                      <Volume2 className="w-4 h-4 text-blue-400" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-400" />
                    )}
                    <span>Ana Ses Seviyesi</span>
                  </div>
                  <div className="flex items-center gap-2.5 flex-1 max-w-[230px]">
                    <span className="text-[11px] font-mono text-slate-300 w-9 text-right">
                      {settings.masterVolume}%
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.masterVolume}
                      onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
                      className="w-full accent-blue-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-white">Yalnızca Seçili Pencere/Oyun Sesi (WASAPI)</span>
                      {audioCaps?.process_loopback_supported && settings.appAudioOnly && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-[9px] font-bold text-emerald-300">
                          {audioCaps.backend} Hazır
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Sistem genelindeki sesler yerine mümkün olduğunda yalnızca seçili pencerenin sesini yakalar.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSettings({ appAudioOnly: !settings.appAudioOnly })}
                    className={`w-9 h-5 rounded-full transition-colors relative shrink-0 ${
                      settings.appAudioOnly ? 'bg-emerald-500' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                        settings.appAudioOnly ? 'left-4' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Ses ekosu/gürültü filtresi kapalı olarak ham stüdyo kalitesinde aktarılır ve Ana Ses Seviyesi ile dengelenir.
                </p>
              </div>
            </div>

            {/* Gizlilik */}
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
                title="Yayını kimlerin izleyebileceğini belirler."
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                <span>Gizlilik</span>
              </div>
              <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                {(
                  [
                    { id: 'public', label: 'Herkese Açık', icon: Globe },
                    { id: 'contacts', label: 'Arkadaşlar', icon: Users },
                    { id: 'private', label: 'Özel', icon: Lock },
                  ] as { id: ScreenSharePrivacy; label: string; icon: any }[]
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateSettings({ privacy: id })}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md transition ${
                      settings.privacy === id
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Gelişmiş Ayarlar */}
          <div className="pt-1 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300 transition"
            >
              <span>Gelişmiş Ayarlar</span>
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showAdvanced && (
              <div className="mt-2 space-y-2.5">
                {/* Çözünürlük */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-xs text-slate-300"
                    title="Yayının video çözünürlüğünü belirler. Kaynak seçeneği monitörünüzün doğal çözünürlüğünü kullanır."
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                    <span>Çözünürlük</span>
                  </div>
                  <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                    {resolutions.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => updateSettings({ resolution: r.id })}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md transition ${
                          settings.resolution === r.id
                            ? 'bg-blue-600 text-white shadow'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Kare Hızı (FPS) */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-xs text-slate-300"
                    title="Oyunlar için 60 FPS, masaüstü ve sunumlar için 30 FPS veya 5 FPS önerilir."
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                    <span>Kare Hızı (FPS)</span>
                  </div>
                  <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                    {([5, 30, 60] as const).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => updateSettings({ fps })}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition ${
                          settings.fps === fps
                            ? 'bg-blue-600 text-white shadow'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {fps}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Video Bit Hızı */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-xs text-slate-300"
                    title="Yüksek bit hızı görüntüyü netleştirir ancak daha fazla yükleme (upload) hızı gerektirir."
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                    <span>Video Bit Hızı</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({ bitrateKbps: Math.max(500, settings.bitrateKbps - 500) })
                      }
                      className="w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/30 text-red-400 flex items-center justify-center transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={500}
                      max={25000}
                      step={500}
                      value={settings.bitrateKbps}
                      onChange={(e) =>
                        updateSettings({
                          bitrateKbps: Math.min(25000, Math.max(500, Number(e.target.value) || 500)),
                        })
                      }
                      className="w-20 rounded-full bg-[#161f33] border border-white/10 px-2.5 py-1 text-center text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                    />
                    <span className="text-xs text-slate-400">Kbps</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({ bitrateKbps: Math.min(25000, settings.bitrateKbps + 500) })
                      }
                      className="w-6 h-6 rounded-full bg-white/10 hover:bg-emerald-500/30 text-emerald-400 flex items-center justify-center transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Ses Bit Hızı */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-xs text-slate-300"
                    title="Yayın sesinin kalitesini belirler. Müzik ve oyunlar için 192-320 Kbps önerilir."
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                    <span>Ses Bit Hızı (Kbps)</span>
                  </div>
                  <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                    {audioBitrates.map((ab) => (
                      <button
                        key={ab}
                        type="button"
                        onClick={() => updateSettings({ audioBitrateKbps: ab })}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md transition ${
                          settings.audioBitrateKbps === ab
                            ? 'bg-blue-600 text-white shadow'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {ab}
                      </button>
                    ))}
                  </div>
                </div>

                {/* HDR Yayın Modu (10-bit AV1 / VP9) */}
                <div className="p-2.5 rounded-xl bg-[#161f33]/80 border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-500 to-rose-500 text-[10px] font-black text-white tracking-wider">
                        HDR
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                          <span>HDR Yayın Modu (10-bit AV1 / VP9)</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                              displaySupportsHdr
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-white/10 text-slate-400'
                            }`}
                          >
                            {displaySupportsHdr ? 'HDR Ekran Algılandı' : 'SDR Ekran'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          10-bit destekli AV1/VP9 codec önceliği ve yüksek bitrate (≥18 Mbps) kullanır.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nextHdr = !settings.hdrEnabled;
                        updateSettings({
                          hdrEnabled: nextHdr,
                          bitrateKbps: nextHdr ? Math.max(settings.bitrateKbps, 18000) : settings.bitrateKbps,
                        });
                      }}
                      className={`w-10 h-5 rounded-full transition-colors relative shrink-0 ${
                        settings.hdrEnabled ? 'bg-amber-500' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                          settings.hdrEnabled ? 'left-5' : 'left-0.5'
                        }`}
                      />
                    </button>
                  </div>
                  {settings.hdrEnabled && (
                    <p className="text-[10px] text-amber-300/85 leading-relaxed">
                      Not: WebRTC codec tercihi AV1/VP9 10-bit olarak ayarlanır; Windows/WebView2 ekran yakalamanın donanımsal HDR metadata geçişi ekran sürücüsü ve tarayıcı motoruna bağlıdır.
                    </p>
                  )}
                </div>

                {/* İzleyici Sınırı */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-xs text-slate-300"
                    title="Aynı anda yayını izleyebilecek maksimum kişi sayısı (0 = Sınırsız)."
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                    <span>İzleyici Sınırı <span className="text-[10px] text-slate-500">(0 = Sınırsız)</span></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({ viewerLimit: Math.max(0, settings.viewerLimit - 1) })
                      }
                      className="w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/30 text-red-400 flex items-center justify-center transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={settings.viewerLimit}
                      onChange={(e) =>
                        updateSettings({
                          viewerLimit: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-16 rounded-full bg-[#161f33] border border-white/10 px-2.5 py-1 text-center text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({ viewerLimit: Math.min(100, settings.viewerLimit + 1) })
                      }
                      className="w-6 h-6 rounded-full bg-white/10 hover:bg-emerald-500/30 text-emerald-400 flex items-center justify-center transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Bağlantı Modu */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-xs text-slate-300"
                    title="Doğrudan (P2P) en düşük gecikmeyi sunar; Sunucu modu kalabalık odalarda daha kararlıdır."
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                    <span>Bağlantı Modu</span>
                  </div>
                  <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                    {(
                      [
                        { id: 'p2p', label: 'Doğrudan (P2P)', icon: Share2 },
                        { id: 'server', label: 'Sunucu', icon: Server },
                      ] as { id: ScreenShareConnectionMode; label: string; icon: any }[]
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateSettings({ connectionMode: id })}
                        className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md transition ${
                          settings.connectionMode === id
                            ? 'bg-blue-600 text-white shadow'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-white/10 bg-[#070b14]/90 shrink-0">
          <button
            type="button"
            onClick={handleCancel}
            className="text-xs font-semibold text-white/75 hover:text-white px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 transition"
          >
            Geri
          </button>
          <button
            type="button"
            onClick={handleStartBroadcast}
            disabled={isStarting}
            className="rounded-xl bg-gradient-to-r from-indigo-500 to-blue-600 hover:brightness-110 disabled:opacity-50 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-indigo-500/25 transition"
          >
            {isStarting ? 'Başlatılıyor...' : 'Yayını Başlat'}
          </button>
        </div>
        </div>
        </div>
      </div>
    </div>
  );
};
