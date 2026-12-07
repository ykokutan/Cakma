import React from 'react';
import { AppWindow, Monitor, RefreshCw } from 'lucide-react';
import type {
  DesktopMonitorSource,
  DesktopWindowSource,
  SelectedDesktopSource,
} from '../../utils/nativeDesktopCapture';
import type { ScreenShareSettings } from '../../types';

export interface GoLiveSourceAndPreviewPaneProps {
  isWinTauri: boolean;
  isPickingSource: boolean;
  setIsPickingSource: (v: boolean) => void;
  sourceTab: 'windows' | 'monitors';
  setSourceTab: (tab: 'windows' | 'monitors') => void;
  desktopLoading: boolean;
  desktopWindows: DesktopWindowSource[];
  desktopMonitors: DesktopMonitorSource[];
  selectedSource: SelectedDesktopSource | null;
  previewStream: MediaStream | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  settings: ScreenShareSettings;
  estimatedMbps: string;
  previewVideoSettings: MediaTrackSettings | undefined;
  nativeStreamMeta: { captureBackend?: string; transportPipeline?: string } | null | undefined;
  onRefreshDesktopSources: () => Promise<void>;
  onSelectDesktopSource: (source: SelectedDesktopSource) => Promise<void>;
  onPickSource: () => Promise<void>;
}

export const GoLiveSourceAndPreviewPane: React.FC<GoLiveSourceAndPreviewPaneProps> = ({
  isWinTauri,
  isPickingSource,
  setIsPickingSource,
  sourceTab,
  setSourceTab,
  desktopLoading,
  desktopWindows,
  desktopMonitors,
  selectedSource,
  previewStream,
  videoRef,
  settings,
  estimatedMbps,
  previewVideoSettings,
  nativeStreamMeta,
  onRefreshDesktopSources,
  onSelectDesktopSource,
  onPickSource,
}) => {
  return (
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
                    sourceTab === 'windows' ? 'bg-white/15 text-white shadow-sm' : 'text-white/60 hover:text-white'
                  }`}
                >
                  <AppWindow className="w-3.5 h-3.5" />
                  <span>Pencereler ({desktopWindows.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSourceTab('monitors')}
                  className={`px-3 py-1 rounded-full flex items-center gap-1.5 transition ${
                    sourceTab === 'monitors' ? 'bg-white/15 text-white shadow-sm' : 'text-white/60 hover:text-white'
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
                  onClick={() => void onRefreshDesktopSources()}
                  className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 flex items-center gap-1 text-[11px] text-cyan-300 transition"
                >
                  <RefreshCw className={`w-3 h-3 ${desktopLoading ? 'animate-spin' : ''}`} />
                  <span>Yenile</span>
                </button>
              </div>
            </div>

            <div className="max-h-[228px] overflow-y-auto pr-1">
              {desktopLoading && desktopWindows.length === 0 && desktopMonitors.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">Açık pencereler ve ekranlar taranıyor...</div>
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
                            void onSelectDesktopSource({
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
                              <img src={win.thumbnail_data_url} alt={win.title} className="w-full h-full object-contain" draggable={false} />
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
                          void onSelectDesktopSource({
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
                            <img src={mon.thumbnail_data_url} alt={mon.name} className="w-full h-full object-contain" draggable={false} />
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
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">{mon.width}×{mon.height}</span>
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
                <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-contain" />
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
                  onClick={() => void onPickSource()}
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
                  onClick={() => void onPickSource()}
                  className="rounded-lg bg-white/10 hover:bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white border border-white/10 transition"
                >
                  Ekran / Pencere Seç
                </button>
              </div>
            )}
          </div>
        )}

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
  );
};
