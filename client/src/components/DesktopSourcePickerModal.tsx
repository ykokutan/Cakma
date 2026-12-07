import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AppWindow,
  Monitor,
  RefreshCw,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DesktopCaptureCatalog,
  SelectedDesktopSource,
  listDesktopCaptureSources,
} from '../utils/nativeDesktopCapture';

export interface DesktopSourcePickerOptions {
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  allowAudio?: boolean;
  defaultAudioEnabled?: boolean;
  defaultAppAudioOnly?: boolean;
}

export interface DesktopSourcePickerResult {
  source: SelectedDesktopSource;
  audioEnabled: boolean;
  appAudioOnly: boolean;
}

type PickerRequest = {
  options: DesktopSourcePickerOptions;
  resolve: (result: DesktopSourcePickerResult | null) => void;
};

const listeners = new Set<(req: PickerRequest) => void>();

export function pickDesktopCaptureSource(
  options: DesktopSourcePickerOptions = {}
): Promise<DesktopSourcePickerResult | null> {
  return new Promise((resolve) => {
    if (listeners.size === 0) {
      resolve(null);
      return;
    }
    const req: PickerRequest = { options, resolve };
    listeners.forEach((fn) => fn(req));
  });
}

export const DesktopSourcePickerHost: React.FC = () => {
  const [request, setRequest] = useState<PickerRequest | null>(null);
  const [catalog, setCatalog] = useState<DesktopCaptureCatalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'windows' | 'monitors'>('windows');
  const [search, setSearch] = useState('');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [appAudioOnly, setAppAudioOnly] = useState(true);
  const [selected, setSelected] = useState<SelectedDesktopSource | null>(null);

  const loadSources = async () => {
    setLoading(true);
    try {
      const cat = await listDesktopCaptureSources();
      setCatalog(cat);
      if (cat.windows.length === 0 && cat.monitors.length > 0) {
        setActiveTab('monitors');
      }
    } catch {
      setCatalog({ supported: false, monitors: [], windows: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handler = (req: PickerRequest) => {
      setRequest(req);
      setSearch('');
      setSelected(null);
      setAudioEnabled(req.options.defaultAudioEnabled ?? true);
      setAppAudioOnly(req.options.defaultAppAudioOnly ?? true);
      setActiveTab('windows');
      void loadSources();
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  useEffect(() => {
    if (!request) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        request.resolve(null);
        setRequest(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request]);

  const filteredWindows = useMemo(() => {
    const list = catalog?.windows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (w) =>
        w.title.toLowerCase().includes(q) ||
        w.process_name.toLowerCase().includes(q)
    );
  }, [catalog, search]);

  const filteredMonitors = useMemo(() => {
    const list = catalog?.monitors ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) => m.name.toLowerCase().includes(q));
  }, [catalog, search]);

  if (!request) return null;

  const {
    title = 'Paylaşılacak Pencere veya Ekranı Seç',
    subtitle = 'Uygulama dışına çıkmadan canlı önizlemeli kaynak seçimi yapın.',
    confirmLabel = 'Paylaş',
    allowAudio = true,
  } = request.options;

  const closeWith = (res: DesktopSourcePickerResult | null) => {
    request.resolve(res);
    setRequest(null);
  };

  const handleConfirm = (src?: SelectedDesktopSource) => {
    const chosen = src ?? selected;
    if (!chosen) return;
    closeWith({
      source: chosen,
      audioEnabled: allowAudio ? audioEnabled : false,
      appAudioOnly: chosen.kind === 'window' ? appAudioOnly : false,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-md animate-fade-in"
      onClick={() => closeWith(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] spatial-modal-shell rounded-[28px] overflow-hidden text-white flex flex-col animate-spring-in"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-white/[0.02]">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">{title}</h2>
            <p className="text-[11px] text-white/55 truncate mt-0.5">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadSources()}
              className="h-8 px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-white/85 flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Yenile</span>
            </button>
            <button
              type="button"
              onClick={() => closeWith(null)}
              className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/75 hover:text-white flex items-center justify-center transition"
              title="İptal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs & Filter Bar */}
        <div className="px-5 py-3 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2.5 bg-white/[0.015]">
          <div className="spatial-capsule p-1 rounded-full flex items-center gap-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('windows')}
              className={`px-3.5 py-1 rounded-full flex items-center gap-1.5 transition ${
                activeTab === 'windows'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <AppWindow className="w-3.5 h-3.5" />
              <span>Uygulama Pencereleri ({catalog?.windows.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('monitors')}
              className={`px-3.5 py-1 rounded-full flex items-center gap-1.5 transition ${
                activeTab === 'monitors'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Ekranlar ({catalog?.monitors.length ?? 0})</span>
            </button>
          </div>

          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pencere veya ekran ara..."
              className="w-full pl-8 pr-3 py-1.5 rounded-full bg-white/[0.05] border border-white/10 text-xs text-white placeholder-white/40 outline-none focus:border-white/25 transition"
            />
          </div>
        </div>

        {/* Thumbnail Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading && !catalog ? (
            <div className="py-16 text-center text-xs text-white/50">
              Açık pencereler ve ekranlar taranıyor...
            </div>
          ) : activeTab === 'windows' ? (
            filteredWindows.length === 0 ? (
              <div className="py-14 text-center text-xs text-white/45 space-y-2">
                <p>Paylaşılabilir açık uygulama penceresi bulunamadı.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('monitors')}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
                >
                  Ekranlar sekmesine geç
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {filteredWindows.map((win) => {
                  const isSel = selected?.kind === 'window' && selected.hwnd === win.hwnd;
                  const src: SelectedDesktopSource = {
                    kind: 'window',
                    hwnd: win.hwnd,
                    title: win.title,
                    pid: win.pid,
                    processName: win.process_name,
                    width: win.width,
                    height: win.height,
                  };
                  return (
                    <button
                      key={`pick-win-${win.hwnd}`}
                      type="button"
                      onClick={() => setSelected(src)}
                      onDoubleClick={() => handleConfirm(src)}
                      className={`group rounded-2xl p-2 text-left border transition-all flex flex-col gap-2 ${
                        isSel
                          ? 'ui-accent-soft ring-2 ring-[var(--ui-accent)] bg-white/[0.08]'
                          : 'bg-white/[0.035] hover:bg-white/[0.075] border-white/[0.08]'
                      }`}
                    >
                      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black/50 border border-white/[0.08] flex items-center justify-center">
                        {win.thumbnail_data_url ? (
                          <img
                            src={win.thumbnail_data_url}
                            alt={win.title}
                            className="w-full h-full object-contain"
                            draggable={false}
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-white/40 text-[10px]">
                            <AppWindow className="w-6 h-6" />
                            <span>{win.is_minimized ? 'Simge Durumunda' : 'Önizleme Yok'}</span>
                          </div>
                        )}
                        {win.process_name && (
                          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 border border-white/10 text-[9px] font-mono text-white/80">
                            {win.process_name}
                          </span>
                        )}
                      </div>
                      <div className="px-1">
                        <div className="text-xs font-semibold text-white truncate">{win.title}</div>
                        <div className="text-[10px] text-white/45 font-mono">
                          {win.width}×{win.height}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : filteredMonitors.length === 0 ? (
            <div className="py-14 text-center text-xs text-white/45">
              Eşleşen ekran bulunamadı.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredMonitors.map((mon) => {
                const isSel = selected?.kind === 'monitor' && selected.index === mon.index;
                const src: SelectedDesktopSource = {
                  kind: 'monitor',
                  index: mon.index,
                  name: mon.name,
                  width: mon.width,
                  height: mon.height,
                };
                return (
                  <button
                    key={`pick-mon-${mon.index}`}
                    type="button"
                    onClick={() => setSelected(src)}
                    onDoubleClick={() => handleConfirm(src)}
                    className={`group rounded-2xl p-2.5 text-left border transition-all flex flex-col gap-2 ${
                      isSel
                        ? 'ui-accent-soft ring-2 ring-[var(--ui-accent)] bg-white/[0.08]'
                        : 'bg-white/[0.035] hover:bg-white/[0.075] border-white/[0.08]'
                    }`}
                  >
                    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black/50 border border-white/[0.08] flex items-center justify-center">
                      {mon.thumbnail_data_url ? (
                        <img
                          src={mon.thumbnail_data_url}
                          alt={mon.name}
                          className="w-full h-full object-contain"
                          draggable={false}
                        />
                      ) : (
                        <Monitor className="w-8 h-8 text-white/40" />
                      )}
                      {mon.is_primary && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold backdrop-blur-md">
                          Ana Ekran
                        </span>
                      )}
                    </div>
                    <div className="px-1 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{mon.name}</span>
                      <span className="text-[10px] font-mono text-white/55 shrink-0">
                        {mon.width}×{mon.height}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
          {allowAudio ? (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setAudioEnabled((v) => !v)}
                className={`px-3 py-1.5 rounded-full border flex items-center gap-1.5 font-medium transition ${
                  audioEnabled
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-white/[0.05] border-white/10 text-white/60'
                }`}
              >
                {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{audioEnabled ? 'Ses Paylaşımı Açık' : 'Ses Kapalı'}</span>
              </button>
              {audioEnabled && selected?.kind === 'window' && (
                <button
                  type="button"
                  onClick={() => setAppAudioOnly((v) => !v)}
                  className={`px-3 py-1.5 rounded-full border text-[11px] font-medium transition ${
                    appAudioOnly
                      ? 'ui-accent-soft'
                      : 'bg-white/[0.05] border-white/10 text-white/65'
                  }`}
                >
                  {appAudioOnly ? 'Yalnızca Uygulama Sesi (WASAPI Eko Korumalı)' : 'Tüm Sistem Sesi'}
                </button>
              )}
            </div>
          ) : (
            <span className="text-[11px] text-white/45">
              Çift tıklayarak da hemen seçebilirsiniz.
            </span>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => closeWith(null)}
              className="px-4 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white/80 transition"
            >
              İptal
            </button>
            <button
              type="button"
              disabled={!selected}
              onClick={() => handleConfirm()}
              className="px-5 py-1.5 rounded-full ui-accent-bg disabled:opacity-35 text-xs font-semibold transition shadow-lg"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
