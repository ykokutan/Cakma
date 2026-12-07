import React from 'react';
import {
  ArrowUpRight,
  Camera,
  ChevronDown,
  Clipboard,
  Crosshair,
  Download,
  Eraser,
  Hand,
  Keyboard,
  Maximize2,
  Minimize2,
  Monitor,
  MousePointerClick,
  Move,
  Paperclip,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Wifi,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type {
  DirectCallQualityStats,
  RemoteAssistAnnotationStroke,
  RemoteAssistPermissions,
  RemoteAssistState,
  User,
} from '../../types';
import { classifyConnectionQuality } from '../../utils/remoteAssistHelpers';

export const ANNOTATION_COLORS = ['#f43f5e', '#38bdf8', '#facc15', '#34d399'] as const;
export type OverlayTool = 'none' | 'laser' | 'pen' | 'arrow' | 'rect';

const QUICK_SHORTCUTS = [
  { label: 'Ctrl+C', mods: ['ctrl'] as const, key: 'c', code: 'KeyC', title: 'Kopyala' },
  { label: 'Ctrl+V', mods: ['ctrl'] as const, key: 'v', code: 'KeyV', title: 'Yapıştır' },
  { label: 'Ctrl+X', mods: ['ctrl'] as const, key: 'x', code: 'KeyX', title: 'Kes' },
  { label: 'Ctrl+Z', mods: ['ctrl'] as const, key: 'z', code: 'KeyZ', title: 'Geri Al' },
  { label: 'Ctrl+A', mods: ['ctrl'] as const, key: 'a', code: 'KeyA', title: 'Tümünü Seç' },
  { label: 'Alt+Tab', mods: ['alt'] as const, key: 'Tab', code: 'Tab', title: 'Pencere Değiştir' },
  { label: 'Alt+F4', mods: ['alt'] as const, key: 'F4', code: 'F4', title: 'Pencereyi Kapat' },
  { label: 'Win+D', mods: ['meta'] as const, key: 'd', code: 'KeyD', title: 'Masaüstünü Göster' },
  { label: 'Win+R', mods: ['meta'] as const, key: 'r', code: 'KeyR', title: 'Çalıştır' },
  { label: 'Win+E', mods: ['meta'] as const, key: 'e', code: 'KeyE', title: 'Dosya Gezgini' },
  { label: 'Win+Shift+S', mods: ['meta', 'shift'] as const, key: 's', code: 'KeyS', title: 'Ekran Alıntısı' },
  { label: 'PrtSc', mods: [] as const, key: 'PrintScreen', code: 'PrintScreen', title: 'PrintScreen' },
  { label: 'Home', mods: [] as const, key: 'Home', code: 'Home', title: 'Home' },
  { label: 'End', mods: [] as const, key: 'End', code: 'End', title: 'End' },
  { label: 'PgUp', mods: [] as const, key: 'PageUp', code: 'PageUp', title: 'PageUp' },
  { label: 'PgDn', mods: [] as const, key: 'PageDown', code: 'PageDown', title: 'PageDown' },
  { label: 'Görev Yön.', mods: ['ctrl', 'shift'] as const, key: 'Escape', code: 'Escape', title: 'Ctrl+Shift+Esc' },
  { label: 'Esc', mods: [] as const, key: 'Escape', code: 'Escape', title: 'Escape' },
  { label: 'Del', mods: [] as const, key: 'Delete', code: 'Delete', title: 'Delete' },
];

export interface RemoteAssistHeaderBarProps {
  partner: User;
  stream: MediaStream | undefined;
  isControlling: boolean;
  canSendPointerControl: boolean;
  isRequesting: boolean;
  remoteAssist: RemoteAssistState;
  directCallQuality: DirectCallQualityStats | null;
  zoom: number;
  panMode: boolean;
  setPanMode: React.Dispatch<React.SetStateAction<boolean>>;
  applyZoom: (nextZoom: number) => void;
  overlayTool: OverlayTool;
  setOverlayTool: (tool: OverlayTool) => void;
  annotationColor: string;
  setAnnotationColor: (color: string) => void;
  setLocalLaserPos: (pos: { x: number; y: number } | null) => void;
  remoteAnnotations: RemoteAssistAnnotationStroke[];
  showReqPerms: boolean;
  setShowReqPerms: React.Dispatch<React.SetStateAction<boolean>>;
  reqPerms: RemoteAssistPermissions;
  setReqPerms: React.Dispatch<React.SetStateAction<RemoteAssistPermissions>>;
  clipboardToast: string | null;
  onSendClipboard: () => Promise<void>;
  onCaptureSnapshot: () => Promise<void>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  showShortcuts: boolean;
  setShowShortcuts: React.Dispatch<React.SetStateAction<boolean>>;
  showKeyboard: boolean;
  setShowKeyboard: React.Dispatch<React.SetStateAction<boolean>>;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  onClose: () => void;
  pendingSnapshotUrl: string | null;
  setPendingSnapshotUrl: (v: string | null) => void;
  quickText: string;
  setQuickText: (v: string) => void;
  onSendQuickText: (e?: React.FormEvent) => void;
  onSendKeyCombo: (mods: Array<'ctrl' | 'alt' | 'shift' | 'meta'>, key: string, code: string) => Promise<void>;
  showUacTip: boolean;
  setShowUacTip: (v: boolean) => void;
}

export const RemoteAssistHeaderBar: React.FC<RemoteAssistHeaderBarProps> = ({
  partner,
  stream,
  isControlling,
  canSendPointerControl,
  isRequesting,
  remoteAssist,
  directCallQuality,
  zoom,
  panMode,
  setPanMode,
  applyZoom,
  overlayTool,
  setOverlayTool,
  annotationColor,
  setAnnotationColor,
  setLocalLaserPos,
  remoteAnnotations,
  showReqPerms,
  setShowReqPerms,
  reqPerms,
  setReqPerms,
  clipboardToast,
  onSendClipboard,
  onCaptureSnapshot,
  fileInputRef,
  showShortcuts,
  setShowShortcuts,
  showKeyboard,
  setShowKeyboard,
  isFullscreen,
  toggleFullscreen,
  onClose,
  pendingSnapshotUrl,
  setPendingSnapshotUrl,
  quickText,
  setQuickText,
  onSendQuickText,
  onSendKeyCombo,
  showUacTip,
  setShowUacTip,
}) => {
  const {
    remoteAssistSafeMode,
    setRemoteAssistSafeMode,
    requestRemoteAssist,
    stopRemoteAssist,
    pauseRemoteAssist,
    selectRemoteMonitor,
    pullRemoteClipboard,
    sendRemoteLaser,
    clearRemoteAnnotations,
    sendScreenshotToDirectPartner,
  } = useWorkspace();

  const qualityBadge = directCallQuality
    ? classifyConnectionQuality(directCallQuality.rttMs, directCallQuality.packetLossPct)
    : null;
  const isAnnotationTool = overlayTool === 'pen' || overlayTool === 'arrow' || overlayTool === 'rect';

  return (
    <>
      <div className="px-4 py-2.5 border-b border-white/10 bg-[#121520] flex flex-wrap items-center justify-between gap-2.5 shrink-0 select-none">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
            <Monitor className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-white truncate">{partner.username} — Uzaktan Yardım</span>
              {isControlling ? (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 border ${remoteAssist.paused ? 'bg-amber-500/20 border-amber-400/40 text-amber-300' : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'}`}>
                  <ShieldCheck className="w-3 h-3" />
                  {remoteAssist.paused ? 'Duraklatıldı' : remoteAssist.hostDesktopCapable ? 'Tam Kontrol Aktif' : 'Web İzleme'}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/65 text-[10px] font-semibold">İzleme Modu</span>
              )}

              {directCallQuality && qualityBadge && (
                <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-mono text-white/75 flex items-center gap-1.5" title="Canlı WebRTC & Girdi Hattı Telemetrisi">
                  <Wifi className="w-3 h-3 text-emerald-400" />
                  <span>
                    {directCallQuality.width > 0 ? `${directCallQuality.width}×${directCallQuality.height}` : 'Bağlı'}
                    {directCallQuality.fps > 0 ? ` • ${directCallQuality.fps}fps` : ''}
                    {` • ${directCallQuality.rttMs}ms`}
                    {directCallQuality.bitrateKbps > 0 ? ` • ${directCallQuality.bitrateKbps}kbps` : ''}
                    {` • ${remoteAssist.inputTransport === 'datachannel' ? 'P2P DC' : 'Relay'}`}
                  </span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-white/45 truncate">
              {isControlling
                ? remoteAssist.paused
                  ? 'Host veya sizin tarafınızdan geçici olarak duraklatıldı.'
                  : remoteAssist.hostDesktopCapable
                  ? 'Fare, klavye ve çizimler düşük gecikmeyle iletiliyor. Yakınlaştırmak için Ctrl+Tekerlek kullanabilirsiniz.'
                  : 'Karşı taraf web tarayıcıda olduğu için tam OS kontrolü için masaüstü uygulaması gerekir.'
                : 'Kontrol isteyebilir veya lazer/çizim araçlarıyla ekran üzerinde işaretleme yapabilirsiniz.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {remoteAssist.status === 'controlling' && (
            <span
              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold flex items-center gap-1 ${remoteAssistSafeMode ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300' : 'bg-amber-500/15 border-amber-400/35 text-amber-300'}`}
              title="Uzak sistem kısayol koruması durumu"
            >
              {remoteAssistSafeMode ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
              <span>{remoteAssistSafeMode ? 'Güvenli Mod Açık' : 'Tam Kısayol'}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setRemoteAssistSafeMode(!remoteAssistSafeMode)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition ${remoteAssistSafeMode ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/30 text-emerald-200' : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/30 text-amber-200'}`}
            title="Alt+F4, Win+R/X/L/E, Ctrl+Shift+Esc gibi kritik OS kısayollarını yerel tarafta engelle"
          >
            {remoteAssistSafeMode ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
            <span className="hidden xl:inline">{remoteAssistSafeMode ? 'Kısayol Koruması' : 'Kısayol Açık'}</span>
          </button>

          {remoteAssist.hostMonitors.length > 1 && (
            <select
              value={remoteAssist.selectedMonitorIndex ?? 0}
              onChange={(e) => selectRemoteMonitor(Number(e.target.value))}
              className="bg-white/10 border border-white/15 rounded-xl px-2 py-1.5 text-[11px] text-white outline-none focus:border-sky-400"
              title="Hedef Monitör"
            >
              {remoteAssist.hostMonitors.map((m) => (
                <option key={m.index} value={m.index} className="bg-[#121520] text-white">{m.name}</option>
              ))}
            </select>
          )}

          {isControlling ? (
            <>
              <button type="button" onClick={() => pauseRemoteAssist(!remoteAssist.paused)} className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-200 text-xs font-bold flex items-center gap-1 transition">
                {remoteAssist.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{remoteAssist.paused ? 'Devam' : 'Duraklat'}</span>
              </button>
              <button type="button" onClick={stopRemoteAssist} className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-lg shadow-rose-500/25">
                <Hand className="w-3.5 h-3.5" />
                <span>Kontrolü Bırak</span>
              </button>
            </>
          ) : (
            <div className="relative flex items-center">
              <button type="button" disabled={isRequesting || !stream} onClick={() => requestRemoteAssist(reqPerms)} className="px-3 py-1.5 rounded-l-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-lg shadow-sky-500/25">
                <MousePointerClick className="w-3.5 h-3.5" />
                <span>{isRequesting ? 'Onay Bekleniyor...' : 'Kontrol İste'}</span>
              </button>
              <button type="button" disabled={isRequesting || !stream} onClick={() => setShowReqPerms((v) => !v)} className="px-1.5 py-1.5 rounded-r-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white border-l border-white/20 transition" title="İzin Profili Seç">
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {showReqPerms && (
                <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl border border-white/15 bg-[#151926] p-3 shadow-2xl z-30 space-y-2 text-xs">
                  <div className="font-bold text-white/90 text-[11px]">Talep Edilecek İzinler</div>
                  {([
                    { key: 'control', label: 'Fare & Klavye Kontrolü' },
                    { key: 'clipboard', label: 'Pano Paylaşımı' },
                    { key: 'annotate', label: 'Lazer & Canlı Çizim' },
                  ] as const).map((item) => (
                    <label key={item.key} className="flex items-center gap-2 cursor-pointer text-white/80">
                      <input type="checkbox" checked={reqPerms[item.key]} onChange={(e) => setReqPerms((p) => ({ ...p, [item.key]: e.target.checked }))} className="accent-sky-400" />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center rounded-xl bg-white/[0.06] border border-white/10 p-0.5">
            <button type="button" disabled={!stream || zoom <= 1} onClick={() => applyZoom(zoom - 0.25)} className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 text-white/85" title="Uzaklaştır">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button type="button" disabled={!stream} onClick={() => applyZoom(zoom === 1 ? 1.5 : 1)} className="px-1.5 text-[11px] font-mono text-white/85 hover:text-white" title="Sığdır / %150">
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" disabled={!stream || zoom >= 2.5} onClick={() => applyZoom(zoom + 0.25)} className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 text-white/85" title="Yakınlaştır (Ctrl+Tekerlek)">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {zoom > 1 && (
              <>
                <button type="button" onClick={() => setPanMode((v) => !v)} className={`p-1.5 rounded-lg transition ${panMode ? 'bg-sky-500 text-white' : 'hover:bg-white/10 text-white/80'}`} title="Görüntüyü Kaydır (veya orta fare tuşuyla sürükle)">
                  <Move className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => applyZoom(1)} className="p-1.5 rounded-lg hover:bg-white/10 text-white/80" title="Ekrana Sığdır">
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          <div className="flex items-center rounded-xl bg-white/[0.06] border border-white/10 p-0.5 gap-0.5">
            {([
              { id: 'laser', icon: Crosshair, title: 'Lazer İşaretçi' },
              { id: 'pen', icon: Pencil, title: 'Kalemle Çiz' },
              { id: 'arrow', icon: ArrowUpRight, title: 'Ok Çiz' },
              { id: 'rect', icon: Square, title: 'Kutu İşaretle' },
            ] as const).map((tool) => {
              const Icon = tool.icon;
              const active = overlayTool === tool.id;
              const allowed = !isControlling || remoteAssist.permissions.annotate;
              return (
                <button
                  key={tool.id}
                  type="button"
                  disabled={!stream || !allowed}
                  onClick={() => {
                    if (overlayTool === 'laser') { setLocalLaserPos(null); sendRemoteLaser(0, 0, false); }
                    setOverlayTool(active ? 'none' : tool.id);
                  }}
                  className={`p-1.5 rounded-lg transition disabled:opacity-35 ${active ? 'bg-rose-500 text-white' : 'hover:bg-white/10 text-white/80'}`}
                  title={tool.title}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
            {isAnnotationTool && (
              <div className="flex items-center gap-1 px-1">
                {ANNOTATION_COLORS.map((clr) => (
                  <button key={clr} type="button" onClick={() => setAnnotationColor(clr)} className={`w-3.5 h-3.5 rounded-full border ${annotationColor === clr ? 'border-white scale-125' : 'border-transparent'}`} style={{ backgroundColor: clr }} />
                ))}
              </div>
            )}
            {remoteAnnotations.length > 0 && (
              <button type="button" onClick={clearRemoteAnnotations} className="p-1.5 rounded-lg hover:bg-white/10 text-white/80" title="Çizimleri Temizle">
                <Eraser className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center rounded-xl bg-white/[0.06] border border-white/10 p-0.5">
            <button type="button" onClick={() => void onSendClipboard()} disabled={!stream || (isControlling && !remoteAssist.permissions.clipboard)} className="px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 hover:bg-white/10 disabled:opacity-40 text-white/85" title="Yerel panonu karşıya gönder">
              <Clipboard className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden lg:inline">{clipboardToast || 'Pano Gönder'}</span>
            </button>
            <button type="button" onClick={pullRemoteClipboard} disabled={!stream || (isControlling && !remoteAssist.permissions.clipboard)} className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-40 text-sky-300" title="Karşı bilgisayardan panoyu çek">
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>

          <button type="button" onClick={() => void onCaptureSnapshot()} disabled={!stream} className="p-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white/85 transition" title="Anlık Ekran Görüntüsü Al">
            <Camera className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/85 transition" title="Dosya Gönder (veya pencereye sürükle-bırak)">
            <Paperclip className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setShowShortcuts((v) => !v)} className={`p-2 rounded-xl transition ${showShortcuts ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40' : 'bg-white/10 hover:bg-white/20 text-white/80'}`} title="Hızlı Kısayollar Çubuğu">
            <Zap className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setShowKeyboard((v) => !v)} className={`p-2 rounded-xl transition ${showKeyboard ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40' : 'bg-white/10 hover:bg-white/20 text-white/80'}`} title="Ekran Klavyesini Aç/Kapat">
            <Keyboard className="w-4 h-4" />
          </button>
          <button type="button" onClick={toggleFullscreen} className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition" title={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}>
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/20 text-white/80 hover:text-rose-300 transition" title="Pencereyi Kapat">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {pendingSnapshotUrl && (
        <div className="px-4 py-1.5 border-b border-emerald-400/30 bg-emerald-500/15 flex items-center justify-between gap-3 text-xs text-emerald-100 shrink-0">
          <span>📸 Ekran görüntüsü alındı ve panoya kopyalandı.</span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { sendScreenshotToDirectPartner(pendingSnapshotUrl); setPendingSnapshotUrl(null); }} className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold transition">
              DM&apos;e Gönder
            </button>
            <button type="button" onClick={() => setPendingSnapshotUrl(null)} className="text-white/60 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {showShortcuts && (
        <div className="px-4 py-2 border-b border-white/10 bg-[#0f131d] flex flex-wrap items-center justify-between gap-2 shrink-0 select-none">
          <div className="flex flex-wrap items-center gap-1">
            {QUICK_SHORTCUTS.map((sc) => (
              <button
                key={sc.label}
                type="button"
                disabled={!canSendPointerControl}
                onClick={() => void onSendKeyCombo([...sc.mods], sc.key, sc.code)}
                title={sc.title}
                className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-sky-500/25 disabled:opacity-40 border border-white/10 hover:border-sky-400/40 text-[10px] font-mono text-white/85 transition"
              >
                {sc.label}
              </button>
            ))}
          </div>

          <form onSubmit={onSendQuickText} onKeyDown={(e) => e.stopPropagation()} onKeyUp={(e) => e.stopPropagation()} className="flex items-center gap-1.5">
            <input
              type="text"
              disabled={!canSendPointerControl}
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="Unicode metin gönder (ğüşıöç)..."
              className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-xs text-white placeholder:text-white/35 outline-none focus:border-sky-400/50 w-44 sm:w-56 disabled:opacity-40"
            />
            <button type="submit" disabled={!canSendPointerControl || !quickText} className="px-2.5 py-1 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 disabled:opacity-40 border border-sky-400/30 text-sky-200 text-xs font-semibold flex items-center gap-1 transition" title="Metni karşı bilgisayara yazdır">
              <Send className="w-3 h-3" />
              <span>Gönder</span>
            </button>
          </form>
        </div>
      )}

      {showUacTip && (
        <div className="px-4 py-1.5 border-b border-amber-400/20 bg-amber-500/10 flex items-center justify-between gap-3 text-[11px] text-amber-100/90 shrink-0 select-none">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="leading-snug truncate">
              <strong className="text-amber-300">İpucu:</strong> Karşı bilgisayarda Yönetici (UAC) pencerelerine müdahale edebilmek için Çakma&apos;yı <strong>&ldquo;Yönetici olarak çalıştır&rdquo;</strong> ile başlatın. Acil kesme kısayolu: <span className="font-mono">Ctrl+Alt+Esc</span> / <span className="font-mono">Pause</span>.
            </span>
          </div>
          <button type="button" onClick={() => setShowUacTip(false)} className="p-1 rounded-lg hover:bg-white/10 text-amber-200/70 hover:text-white transition shrink-0" title="İpucunu Kapat">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
