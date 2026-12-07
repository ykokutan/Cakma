import React, { useEffect, useRef, useState } from 'react';
import { Monitor } from 'lucide-react';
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
import { ScreenSharePreset, ScreenShareSettings } from '../types';
import { isTauriRuntime } from '../utils/authFetch';
import { GoLiveSourceAndPreviewPane } from './voice/GoLiveSourceAndPreviewPane';
import { GoLiveSettingsPanel } from './voice/GoLiveSettingsPanel';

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

type ExtendedDisplayMediaOptions = DisplayMediaStreamOptions & {
  systemAudio?: 'include' | 'exclude';
  windowAudio?: 'system' | 'window' | 'exclude';
  selfBrowserSurface?: 'include' | 'exclude';
};

export const GoLiveModal: React.FC<GoLiveModalProps> = ({ isOpen, onClose, onGoLive }) => {
  const [settings, setSettings] = useState<ScreenShareSettings>(() => {
    const defaultHdr = typeof window !== 'undefined' && localStorage.getItem('cakma_default_stream_hdr') === 'true';
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...DEFAULT_SETTINGS, hdrEnabled: defaultHdr, ...JSON.parse(saved) };
    } catch {}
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
          invoke<{ process_loopback_supported: boolean; os_platform: string; backend: string }>('get_audio_capture_capabilities').catch(() => null),
        ]);
        setDesktopMonitors(Array.isArray(catalog.monitors) ? catalog.monitors : []);
        setDesktopWindows(Array.isArray(catalog.windows) ? catalog.windows : []);
        if (catalog.windows.length === 0 && catalog.monitors.length > 0) setSourceTab('monitors');
        if (caps) setAudioCaps(caps);
      } else {
        const [monitors, windows, caps] = await Promise.all([
          invoke<DesktopMonitorSource[]>('get_display_monitors').catch(() => []),
          invoke<DesktopWindowSource[]>('list_capturable_windows').catch(() => []),
          invoke<{ process_loopback_supported: boolean; os_platform: string; backend: string }>('get_audio_capture_capabilities').catch(() => null),
        ]);
        setDesktopMonitors(Array.isArray(monitors) ? monitors : []);
        setDesktopWindows(Array.isArray(windows) ? windows : []);
        if (caps) setAudioCaps(caps);
      }
    } catch {} finally {
      setDesktopLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && isTauriApp) {
      if (isWinTauri && !previewStream) setIsPickingSource(true);
      void refreshDesktopSources();
    }
  }, [isOpen, isTauriApp, isWinTauri]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = previewStream;
  }, [previewStream]);

  useEffect(() => {
    if (!isOpen && previewStream) {
      previewStream.getTracks().forEach((tr) => tr.stop());
      setPreviewStream(null);
    }
    if (!isOpen) {
      setSelectedSource(null);
      setIsPickingSource(true);
      setErrorMsg(null);
      setIsStarting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!previewStream) return;
    if (getNativeStreamInfo(previewStream)) {
      const dims = settings.resolution !== 'source' ? RESOLUTION_DIMS[settings.resolution] : null;
      void updateNativeStreamVideo(previewStream, { maxWidth: dims?.width, maxHeight: dims?.height, fps: settings.fps });
      return;
    }
    const videoTrack = previewStream.getVideoTracks()[0];
    if (!videoTrack) return;
    const constraints: MediaTrackConstraints = { frameRate: { ideal: settings.fps, max: settings.fps } };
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
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const handlePresetChange = (preset: ScreenSharePreset) => {
    const mapped = PRESET_MAP[preset];
    updateSettings({ preset, resolution: mapped.resolution, fps: mapped.fps, bitrateKbps: mapped.bitrateKbps });
  };

  const handleSelectDesktopSource = async (source: SelectedDesktopSource) => {
    setErrorMsg(null);
    setSelectedSource(source);
    try {
      previewStream?.getTracks().forEach((tr) => tr.stop());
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

      const displayOpts: ExtendedDisplayMediaOptions = {
        video: videoConstraint,
        audio: settings.audioEnabled ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false,
        ...(settings.audioEnabled
          ? { systemAudio: settings.appAudioOnly ? 'exclude' : 'include', windowAudio: settings.appAudioOnly ? 'window' : 'system', selfBrowserSurface: 'exclude' }
          : {}),
      };
      const stream = await navigator.mediaDevices.getDisplayMedia(displayOpts);
      previewStream?.getTracks().forEach((tr) => tr.stop());
      const vt = stream.getVideoTracks()[0];
      if (vt) vt.onended = () => setPreviewStream(null);
      setPreviewStream(stream);
    } catch {
      setErrorMsg('Ekran seçimi iptal edildi veya izin verilmedi.');
    }
  };

  const handleCancel = () => {
    if (previewStream) {
      previewStream.getTracks().forEach((tr) => tr.stop());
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
          previewStream?.getTracks().forEach((tr) => tr.stop());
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
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Yayın başlatılamadı.');
    } finally {
      setIsStarting(false);
    }
  };

  const estimatedMbps = ((settings.bitrateKbps + (settings.audioEnabled ? settings.audioBitrateKbps : 0)) / 1000).toFixed(1);
  const previewVideoSettings = previewStream?.getVideoTracks()[0]?.getSettings?.();
  const nativeStreamMeta = getNativeStreamInfo(previewStream);
  const displaySupportsHdr =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(dynamic-range: high)').matches;

  return (
    <div className={`fixed inset-x-0 bottom-0 ${isTauriRuntime() ? 'top-9' : 'top-0'} z-50 flex items-center justify-center bg-black/75 backdrop-blur-xl p-3 sm:p-5 animate-fade-in`}>
      <div role="dialog" aria-modal="true" aria-label="Canlı Yayın Stüdyosu" className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-[30px] border border-white/15 bg-[#090e1a]/94 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl text-slate-100 overflow-hidden animate-spring-in">
        <div className="px-5 py-3.5 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-indigo-300 shrink-0">
              <Monitor className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white tracking-tight truncate">Canlı Yayın Stüdyosu</div>
              <div className="text-[11px] text-white/50 truncate">Kaynak seçin, kalite profilini ayarlayın ve düşük gecikmeyle yayınlayın</div>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/12 border border-cyan-400/30 text-[11px] font-mono text-cyan-200 shrink-0">
            ~{estimatedMbps} Mbps · {settings.fps} FPS
          </span>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <GoLiveSourceAndPreviewPane
            isWinTauri={isWinTauri}
            isPickingSource={isPickingSource}
            setIsPickingSource={setIsPickingSource}
            sourceTab={sourceTab}
            setSourceTab={setSourceTab}
            desktopLoading={desktopLoading}
            desktopWindows={desktopWindows}
            desktopMonitors={desktopMonitors}
            selectedSource={selectedSource}
            previewStream={previewStream}
            videoRef={videoRef}
            settings={settings}
            estimatedMbps={estimatedMbps}
            previewVideoSettings={previewVideoSettings}
            nativeStreamMeta={nativeStreamMeta}
            onRefreshDesktopSources={refreshDesktopSources}
            onSelectDesktopSource={handleSelectDesktopSource}
            onPickSource={handlePickSource}
          />
          <GoLiveSettingsPanel
            settings={settings}
            errorMsg={errorMsg}
            showAdvanced={showAdvanced}
            setShowAdvanced={setShowAdvanced}
            audioCaps={audioCaps}
            displaySupportsHdr={displaySupportsHdr}
            isStarting={isStarting}
            updateSettings={updateSettings}
            onPresetChange={handlePresetChange}
            onCancel={handleCancel}
            onStartBroadcast={handleStartBroadcast}
          />
        </div>
      </div>
    </div>
  );
};
