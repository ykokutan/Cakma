import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Paperclip } from 'lucide-react';
import { useVoice } from '../context/VoiceContext';
import { useSocial } from '../context/SocialContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useDirectCallQuality } from '../context/PresenceStore';
import type { RemoteAssistAnnotationStroke, RemoteAssistPermissions } from '../types';
import {
  clampPanOffset,
  clientPointToNormalizedVideo,
  computeVideoContentRect,
} from '../utils/remoteAssistHelpers';
import {
  ANNOTATION_COLORS,
  RemoteAssistHeaderBar,
  type OverlayTool,
} from './remote-assist/RemoteAssistHeaderBar';
import { RemoteAssistAnnotationCanvas } from './remote-assist/RemoteAssistAnnotationCanvas';
import { RemoteAssistVirtualKeyboard } from './remote-assist/RemoteAssistVirtualKeyboard';

interface RemoteAssistModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MODIFIER_CODE_MAP: Record<'ctrl' | 'alt' | 'shift' | 'meta', { key: string; code: string }> = {
  ctrl: { key: 'Control', code: 'ControlLeft' },
  alt: { key: 'Alt', code: 'AltLeft' },
  shift: { key: 'Shift', code: 'ShiftLeft' },
  meta: { key: 'Meta', code: 'MetaLeft' },
};

const delay = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

export const RemoteAssistModal: React.FC<RemoteAssistModalProps> = ({ isOpen, onClose }) => {
  const { remoteScreenStreams } = useVoice();
  const { directCall, remoteAssist } = useSocial();
  const {
    sendRemoteInput,
    sendRemoteClipboard,
    remoteLaser,
    sendRemoteLaser,
    remoteAnnotations,
    sendRemoteAnnotation,
    sendFileToDirectPartner,
  } = useWorkspace();
  const directCallQuality = useDirectCallQuality();

  const videoRef = useRef<HTMLVideoElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastMoveSentRef = useRef<number>(0);
  const pressedKeysRef = useRef<Map<string, { key: string; code: string }>>(new Map());
  const pressedButtonsRef = useRef<Set<number>>(new Set());

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(true);
  const [showUacTip, setShowUacTip] = useState(true);
  const [showReqPerms, setShowReqPerms] = useState(false);
  const [reqPerms, setReqPerms] = useState<RemoteAssistPermissions>({ control: true, clipboard: true, annotate: true });

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const panDragRef = useRef<{ active: boolean; startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const [videoDims, setVideoDims] = useState({ w: 1920, h: 1080 });

  const [overlayTool, setOverlayTool] = useState<OverlayTool>('none');
  const [annotationColor, setAnnotationColor] = useState<string>(ANNOTATION_COLORS[0]);
  const [localLaserPos, setLocalLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [draftStroke, setDraftStroke] = useState<RemoteAssistAnnotationStroke | null>(null);

  const [clipboardToast, setClipboardToast] = useState<string | null>(null);
  const [pendingSnapshotUrl, setPendingSnapshotUrl] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [quickText, setQuickText] = useState('');
  const [stickyMods, setStickyMods] = useState({ ctrl: false, alt: false, shift: false, meta: false });

  const partner = directCall?.partner;
  const stream = partner ? remoteScreenStreams.get(partner.id) : undefined;
  const isControlling = remoteAssist.status === 'controlling';
  const canSendPointerControl = isControlling && !remoteAssist.paused && remoteAssist.permissions.control;
  const isRequesting = remoteAssist.status === 'requesting';
  const activeMonitor =
    remoteAssist.hostMonitors.find((m) => m.index === remoteAssist.selectedMonitorIndex) ||
    remoteAssist.hostMonitors.find((m) => m.is_primary) ||
    remoteAssist.hostMonitors[0] ||
    null;

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream, isOpen]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !isOpen) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      setViewportSize({ w: r.width, h: r.height });
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(updateSize);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [isOpen, showShortcuts, showUacTip, showKeyboard]);

  const releaseAllRemoteInputs = () => {
    for (const [, info] of pressedKeysRef.current.entries()) sendRemoteInput({ kind: 'keyup', key: info.key, code: info.code });
    pressedKeysRef.current.clear();
    for (const btn of pressedButtonsRef.current.values()) sendRemoteInput({ kind: 'mouseup', button: btn });
    pressedButtonsRef.current.clear();
  };

  useEffect(() => {
    if (!isOpen || !canSendPointerControl) {
      releaseAllRemoteInputs();
      return;
    }
    const onWinKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      e.preventDefault();
      pressedKeysRef.current.set(e.code, { key: e.key, code: e.code });
      sendRemoteInput({ kind: 'keydown', key: e.key, code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey });
    };
    const onWinKeyUp = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      e.preventDefault();
      pressedKeysRef.current.delete(e.code);
      sendRemoteInput({ kind: 'keyup', key: e.key, code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey });
    };
    const onWinMouseUp = (e: MouseEvent) => {
      panDragRef.current = null;
      if (pressedButtonsRef.current.has(e.button)) {
        pressedButtonsRef.current.delete(e.button);
        sendRemoteInput({ kind: 'mouseup', button: e.button });
      }
    };
    const onWinBlur = () => releaseAllRemoteInputs();

    window.addEventListener('keydown', onWinKeyDown);
    window.addEventListener('keyup', onWinKeyUp);
    window.addEventListener('mouseup', onWinMouseUp);
    window.addEventListener('blur', onWinBlur);
    return () => {
      window.removeEventListener('keydown', onWinKeyDown);
      window.removeEventListener('keyup', onWinKeyUp);
      window.removeEventListener('mouseup', onWinMouseUp);
      window.removeEventListener('blur', onWinBlur);
      releaseAllRemoteInputs();
    };
  }, [isOpen, canSendPointerControl]);

  if (!isOpen || !directCall || !partner) return null;

  const contentRect = computeVideoContentRect(viewportSize.w, viewportSize.h, videoDims.w, videoDims.h);
  const monitorPayload = activeMonitor
    ? { monitor_x: activeMonitor.x, monitor_y: activeMonitor.y, monitor_w: activeMonitor.width, monitor_h: activeMonitor.height }
    : {};

  const getNormalizedCoords = (e: React.MouseEvent<HTMLElement>) => {
    const vp = viewportRef.current;
    if (!vp) return null;
    return clientPointToNormalizedVideo(e.clientX, e.clientY, vp.getBoundingClientRect(), videoDims.w, videoDims.h, zoom, pan.x, pan.y);
  };

  const applyZoom = (nextZoom: number) => {
    const clamped = Math.min(2.5, Math.max(1, Math.round(nextZoom * 100) / 100));
    setZoom(clamped);
    if (clamped <= 1) {
      setPan({ x: 0, y: 0 });
      setPanMode(false);
    } else {
      const clampedPan = clampPanOffset(pan.x, pan.y, clamped, viewportSize.w, viewportSize.h);
      setPan({ x: clampedPan.panX, y: clampedPan.panY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (panDragRef.current?.active) {
      const clampedPan = clampPanOffset(
        panDragRef.current.baseX + (e.clientX - panDragRef.current.startX),
        panDragRef.current.baseY + (e.clientY - panDragRef.current.startY),
        zoom,
        viewportSize.w,
        viewportSize.h
      );
      setPan({ x: clampedPan.panX, y: clampedPan.panY });
      return;
    }
    if (draftStroke) {
      const coords = getNormalizedCoords(e);
      if (!coords) return;
      setDraftStroke((prev) => {
        if (!prev) return null;
        if (prev.tool === 'pen') {
          const last = prev.points[prev.points.length - 1];
          if (last && Math.hypot(coords.x - last.x, coords.y - last.y) < 0.005) return prev;
          return { ...prev, points: [...prev.points.slice(-118), coords] };
        }
        return { ...prev, points: [prev.points[0], coords] };
      });
      return;
    }
    const isLaser = overlayTool === 'laser';
    if (!canSendPointerControl && !isLaser) return;
    const now = performance.now();
    if (now - lastMoveSentRef.current < 24) return;
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    lastMoveSentRef.current = now;
    if (canSendPointerControl) sendRemoteInput({ kind: 'move', x: coords.x, y: coords.y, ...monitorPayload });
    if (isLaser) { setLocalLaserPos(coords); sendRemoteLaser(coords.x, coords.y, true); }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.button === 1 || (panMode && e.button === 0)) && zoom > 1) {
      e.preventDefault();
      panDragRef.current = { active: true, startX: e.clientX, startY: e.clientY, baseX: pan.x, baseY: pan.y };
      return;
    }
    if (overlayTool === 'pen' || overlayTool === 'arrow' || overlayTool === 'rect') {
      if (e.button !== 0 || !stream) return;
      e.preventDefault();
      const coords = getNormalizedCoords(e);
      if (!coords) return;
      setDraftStroke({ id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, tool: overlayTool, color: annotationColor, points: [coords], createdAt: Date.now() });
      return;
    }
    if (!canSendPointerControl) return;
    e.preventDefault();
    containerRef.current?.focus();
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    pressedButtonsRef.current.add(e.button);
    sendRemoteInput({ kind: 'mousedown', x: coords.x, y: coords.y, button: e.button, ...monitorPayload });
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (panDragRef.current?.active) { panDragRef.current = null; return; }
    if (draftStroke) {
      if (draftStroke.points.length >= 2) sendRemoteAnnotation({ ...draftStroke, createdAt: Date.now() });
      setDraftStroke(null);
      return;
    }
    if (!canSendPointerControl) return;
    e.preventDefault();
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    pressedButtonsRef.current.delete(e.button);
    sendRemoteInput({ kind: 'mouseup', x: coords.x, y: coords.y, button: e.button, ...monitorPayload });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey && stream) { e.preventDefault(); applyZoom(zoom + (e.deltaY < 0 ? 0.25 : -0.25)); return; }
    if (!canSendPointerControl) return;
    sendRemoteInput({ kind: 'wheel', delta_x: e.deltaX, delta_y: e.deltaY });
  };

  const handleSendClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) { setClipboardToast('Pano boş'); setTimeout(() => setClipboardToast(null), 2000); return; }
      sendRemoteClipboard(text);
      setClipboardToast('Pano gönderildi!');
      setTimeout(() => setClipboardToast(null), 2200);
    } catch {
      setClipboardToast('Pano okunamadı');
      setTimeout(() => setClipboardToast(null), 2200);
    }
  };

  const handleCaptureSnapshot = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    try {
      const blob = await (await fetch(dataUrl)).blob();
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }
    } catch {}
    setPendingSnapshotUrl(dataUrl);
    window.setTimeout(() => setPendingSnapshotUrl((cur) => (cur === dataUrl ? null : cur)), 6500);
  };

  const sendKeyCombo = async (mods: Array<'ctrl' | 'alt' | 'shift' | 'meta'>, key: string, code: string) => {
    if (!canSendPointerControl) return;
    for (const m of mods) { const def = MODIFIER_CODE_MAP[m]; sendRemoteInput({ kind: 'keydown', key: def.key, code: def.code }); }
    if (mods.length > 0) await delay(25);
    sendRemoteInput({ kind: 'keydown', key, code, ctrl: mods.includes('ctrl'), alt: mods.includes('alt'), shift: mods.includes('shift'), meta: mods.includes('meta') });
    await delay(35);
    sendRemoteInput({ kind: 'keyup', key, code, ctrl: mods.includes('ctrl'), alt: mods.includes('alt'), shift: mods.includes('shift'), meta: mods.includes('meta') });
    if (mods.length > 0) await delay(25);
    for (const m of [...mods].reverse()) { const def = MODIFIER_CODE_MAP[m]; sendRemoteInput({ kind: 'keyup', key: def.key, code: def.code }); }
    containerRef.current?.focus();
  };

  const handleVirtualKey = async (key: string, code: string) => {
    if (!canSendPointerControl) return;
    const activeMods = (['ctrl', 'alt', 'shift', 'meta'] as const).filter((m) => stickyMods[m]);
    await sendKeyCombo(activeMods, key, code);
    if (activeMods.length > 0) setStickyMods({ ctrl: false, alt: false, shift: false, meta: false });
  };

  const handleSendQuickText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSendPointerControl || !quickText) return;
    const textToSend = quickText;
    setQuickText('');
    sendRemoteInput({ kind: 'text', text: textToSend });
    containerRef.current?.focus();
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) containerRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    else document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
  };

  const allStrokes: RemoteAssistAnnotationStroke[] = draftStroke ? [...remoteAnnotations, draftStroke] : remoteAnnotations;

  return createPortal(
    <div className="fixed inset-0 z-[9995] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 animate-fade-in">
      <div
        ref={containerRef}
        tabIndex={0}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingFile(true); }}
        onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); if (e.currentTarget === e.target) setIsDraggingFile(false); }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDraggingFile(false);
          if (e.dataTransfer?.files?.length) Array.from(e.dataTransfer.files).forEach((f) => void sendFileToDirectPartner(f));
        }}
        className="relative w-full max-w-7xl h-[88vh] rounded-3xl bg-[#0b0d14] border border-white/15 shadow-[0_30px_90px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden outline-none"
      >
        {isDraggingFile && (
          <div className="absolute inset-0 z-50 bg-sky-600/30 backdrop-blur-md border-2 border-dashed border-sky-400 flex flex-col items-center justify-center gap-2 text-white pointer-events-none">
            <Paperclip className="w-10 h-10 text-sky-300" />
            <div className="text-base font-bold">{partner.username} kullanıcısına dosya gönder</div>
            <div className="text-xs text-white/75">Bıraktığınız dosya DM sohbeti üzerinden iletilir (Maks 5MB)</div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) { Array.from(e.target.files).forEach((f) => void sendFileToDirectPartner(f)); e.target.value = ''; }
          }}
        />

        <RemoteAssistHeaderBar
          partner={partner}
          stream={stream}
          isControlling={isControlling}
          canSendPointerControl={canSendPointerControl}
          isRequesting={isRequesting}
          remoteAssist={remoteAssist}
          directCallQuality={directCallQuality}
          zoom={zoom}
          panMode={panMode}
          setPanMode={setPanMode}
          applyZoom={applyZoom}
          overlayTool={overlayTool}
          setOverlayTool={setOverlayTool}
          annotationColor={annotationColor}
          setAnnotationColor={setAnnotationColor}
          setLocalLaserPos={setLocalLaserPos}
          remoteAnnotations={remoteAnnotations}
          showReqPerms={showReqPerms}
          setShowReqPerms={setShowReqPerms}
          reqPerms={reqPerms}
          setReqPerms={setReqPerms}
          clipboardToast={clipboardToast}
          onSendClipboard={handleSendClipboard}
          onCaptureSnapshot={handleCaptureSnapshot}
          fileInputRef={fileInputRef}
          showShortcuts={showShortcuts}
          setShowShortcuts={setShowShortcuts}
          showKeyboard={showKeyboard}
          setShowKeyboard={setShowKeyboard}
          isFullscreen={isFullscreen}
          toggleFullscreen={toggleFullscreen}
          onClose={onClose}
          pendingSnapshotUrl={pendingSnapshotUrl}
          setPendingSnapshotUrl={setPendingSnapshotUrl}
          quickText={quickText}
          setQuickText={setQuickText}
          onSendQuickText={handleSendQuickText}
          onSendKeyCombo={sendKeyCombo}
          showUacTip={showUacTip}
          setShowUacTip={setShowUacTip}
        />

        <div
          ref={viewportRef}
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            panDragRef.current = null;
            if (overlayTool === 'laser') { setLocalLaserPos(null); sendRemoteLaser(0, 0, false); }
          }}
          onWheel={handleWheel}
          onContextMenu={(e) => { if (canSendPointerControl) e.preventDefault(); }}
          className={`relative flex-1 bg-black flex items-center justify-center overflow-hidden ${panMode && zoom > 1 ? 'cursor-grab active:cursor-grabbing' : canSendPointerControl || overlayTool !== 'none' ? 'cursor-crosshair' : 'cursor-default'}`}
        >
          <RemoteAssistAnnotationCanvas
            partner={partner}
            stream={stream}
            videoRef={videoRef}
            pan={pan}
            zoom={zoom}
            contentRect={contentRect}
            allStrokes={allStrokes}
            localLaserPos={localLaserPos}
            remoteLaser={remoteLaser}
            onVideoDims={setVideoDims}
          />
        </div>

        {showKeyboard && (
          <RemoteAssistVirtualKeyboard
            canSendPointerControl={canSendPointerControl}
            stickyMods={stickyMods}
            setStickyMods={setStickyMods}
            onVirtualKey={handleVirtualKey}
          />
        )}
      </div>
    </div>,
    document.body
  );
};
