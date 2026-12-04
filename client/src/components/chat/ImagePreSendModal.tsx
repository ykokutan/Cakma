import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Crop,
  X,
  Check,
  Sparkles,
  PenTool,
  ArrowUpRight,
  Square,
  EyeOff,
  RotateCw,
  Undo2,
  Trash2,
  MousePointer2,
} from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { t } from '../../utils/i18n';
import {
  ANNOTATION_COLORS,
  type AnnotationStroke,
  type AnnotationTool,
  type CropAspectRatio,
  type NormalizedPoint,
  type RotationDegrees,
  computeCropRect,
  computeRotatedDimensions,
  drawRotatedImage,
  renderAnnotationsOnCanvas,
  rotateQuarterTurn,
} from '../../utils/imageEditorCanvas';

interface ImagePreSendModalProps {
  file: File | null;
  initialCaption?: string;
  onCancel: () => void;
  onConfirm: (file: File, caption: string) => void;
}

const formatKb = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
};

export const ImagePreSendModal: React.FC<ImagePreSendModalProps> = ({
  file,
  initialCaption = '',
  onCancel,
  onConfirm,
}) => {
  const auth = useContext(AuthContext);
  const language = auth?.language || 'tr';

  const [caption, setCaption] = useState(initialCaption);
  const [aspect, setAspect] = useState<CropAspectRatio>('original');
  const [rotation, setRotation] = useState<RotationDegrees>(0);
  const [activeTool, setActiveTool] = useState<AnnotationTool>('none');
  const [activeColor, setActiveColor] = useState<string>(ANNOTATION_COLORS[0]);
  const [strokes, setStrokes] = useState<AnnotationStroke[]>([]);
  const [draftStroke, setDraftStroke] = useState<AnnotationStroke | null>(null);
  const [webpOptimize, setWebpOptimize] = useState(true);
  const [webpQuality, setWebpQuality] = useState(0.84);
  const [isProcessing, setIsProcessing] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingPointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    setCaption(initialCaption);
    setAspect('original');
    setRotation(0);
    setActiveTool('none');
    setStrokes([]);
    setDraftStroke(null);
    setLoadedImage(null);
  }, [file, initialCaption]);

  useEffect(() => {
    if (!file) {
      setObjectUrl('');
      setLoadedImage(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    const img = new Image();
    img.onload = () => setLoadedImage(img);
    img.onerror = () => setLoadedImage(null);
    img.src = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Redraw preview canvas whenever image, rotation, aspect, or strokes change
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !loadedImage) return;

    const natW = loadedImage.naturalWidth || 1;
    const natH = loadedImage.naturalHeight || 1;
    const rotDims = computeRotatedDimensions(natW, natH, rotation);
    const maxPreview = 720;
    const scale = Math.min(1, maxPreview / Math.max(rotDims.width, rotDims.height));
    const pw = Math.max(1, Math.round(rotDims.width * scale));
    const ph = Math.max(1, Math.round(rotDims.height * scale));

    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, pw, ph);
    drawRotatedImage(ctx, loadedImage, natW, natH, pw, ph, rotation);

    const allStrokes = draftStroke ? [...strokes, draftStroke] : strokes;
    if (allStrokes.length > 0) {
      renderAnnotationsOnCanvas(ctx, pw, ph, allStrokes);
    }

    // Subtle crop frame overlay when a crop ratio other than original is chosen
    if (aspect !== 'original') {
      const crop = computeCropRect(pw, ph, aspect);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      // Dim outside crop rectangle
      if (crop.sy > 0) {
        ctx.fillRect(0, 0, pw, crop.sy);
        ctx.fillRect(0, crop.sy + crop.sh, pw, ph - (crop.sy + crop.sh));
      }
      if (crop.sx > 0) {
        ctx.fillRect(0, crop.sy, crop.sx, crop.sh);
        ctx.fillRect(crop.sx + crop.sw, crop.sy, pw - (crop.sx + crop.sw), crop.sh);
      }
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(crop.sx + 1, crop.sy + 1, Math.max(1, crop.sw - 2), Math.max(1, crop.sh - 2));
      ctx.restore();
    }
  }, [loadedImage, rotation, aspect, strokes, draftStroke]);

  if (!file || !objectUrl) return null;

  const canOptimizeWebp =
    file.type === 'image/png' || file.type === 'image/jpeg' || file.type === 'image/webp';
  const hasEdits = rotation !== 0 || strokes.length > 0;

  const toNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormalizedPoint | null => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'none') return;
    const pt = toNormalizedPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingPointerIdRef.current = e.pointerId;
    setDraftStroke({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tool: activeTool,
      color: activeColor,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerIdRef.current !== e.pointerId || !draftStroke) return;
    const pt = toNormalizedPoint(e);
    if (!pt) return;
    setDraftStroke((prev) => {
      if (!prev) return null;
      if (prev.tool === 'pen' || prev.tool === 'blur') {
        const last = prev.points[prev.points.length - 1];
        if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
        return { ...prev, points: [...prev.points, pt] };
      }
      return { ...prev, points: [prev.points[0], pt] };
    });
  };

  const finalizeDraftStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerIdRef.current === null) return;
    if (e && drawingPointerIdRef.current !== e.pointerId) return;
    drawingPointerIdRef.current = null;
    if (draftStroke) {
      setStrokes((prev) => [...prev, draftStroke]);
      setDraftStroke(null);
    }
  };

  const handleRotate = () => {
    setRotation((prev) => rotateQuarterTurn(prev));
  };

  const handleConfirm = async () => {
    if (!file) return;
    setIsProcessing(true);
    try {
      const img =
        loadedImage ||
        (await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Görsel okunamadı.'));
          el.src = objectUrl;
        }));
      const natW = img.naturalWidth || 1;
      const natH = img.naturalHeight || 1;
      const rotDims = computeRotatedDimensions(natW, natH, rotation);

      const maxDim = 1920;
      const rotScale = Math.min(1, maxDim / Math.max(rotDims.width, rotDims.height));
      const fullW = Math.max(1, Math.round(rotDims.width * rotScale));
      const fullH = Math.max(1, Math.round(rotDims.height * rotScale));

      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = fullW;
      rotCanvas.height = fullH;
      const rotCtx = rotCanvas.getContext('2d');
      if (!rotCtx) {
        onConfirm(file, caption);
        return;
      }

      drawRotatedImage(rotCtx, img, natW, natH, fullW, fullH, rotation);
      if (strokes.length > 0) {
        renderAnnotationsOnCanvas(rotCtx, fullW, fullH, strokes);
      }

      const crop = computeCropRect(fullW, fullH, aspect);
      const outCanvas = document.createElement('canvas');
      outCanvas.width = crop.sw;
      outCanvas.height = crop.sh;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) {
        onConfirm(file, caption);
        return;
      }
      outCtx.drawImage(rotCanvas, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.sw, crop.sh);

      const outType =
        webpOptimize && canOptimizeWebp
          ? 'image/webp'
          : file.type === 'image/png' || file.type === 'image/webp'
            ? file.type
            : 'image/jpeg';
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, outType, webpOptimize ? webpQuality : 0.92)
      );
      if (!blob || (aspect === 'original' && !hasEdits && blob.size >= file.size)) {
        onConfirm(file, caption);
        return;
      }
      const nextName =
        outType === 'image/webp' ? `${file.name.replace(/\.[^.]+$/, '')}.webp` : file.name;
      const processed = new File([blob], nextName, { type: outType });
      onConfirm(processed, caption);
    } catch {
      onConfirm(file, caption);
    } finally {
      setIsProcessing(false);
    }
  };

  const toolButtons: { id: AnnotationTool; label: string; icon: React.ReactNode }[] = [
    { id: 'none', label: 'Seç', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
    { id: 'pen', label: 'Kalem', icon: <PenTool className="w-3.5 h-3.5" /> },
    { id: 'arrow', label: 'Ok', icon: <ArrowUpRight className="w-3.5 h-3.5" /> },
    { id: 'rect', label: 'Kutu', icon: <Square className="w-3.5 h-3.5" /> },
    { id: 'blur', label: 'Sansür', icon: <EyeOff className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#0e1320] text-white shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs font-bold min-w-0">
            <Crop className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>{t(language, 'imagePreviewTitle')}</span>
            <span className="text-[11px] font-normal text-white/45 truncate max-w-[200px]">
              ({file.name} · {formatKb(file.size)})
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
            aria-label={t(language, 'close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Interactive Annotation & Rotation Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center gap-1 flex-wrap">
              {toolButtons.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTool(tool.id)}
                  title={tool.label}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition border ${
                    activeTool === tool.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-white/5 border-white/10 text-white/65 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {tool.icon}
                  <span>{tool.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {/* 4-color palette */}
              <div className="flex items-center gap-1 pr-1.5 border-r border-white/10">
                {ANNOTATION_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => {
                      setActiveColor(swatch);
                      if (activeTool === 'none' || activeTool === 'blur') {
                        setActiveTool('pen');
                      }
                    }}
                    aria-label={`Renk ${swatch}`}
                    style={{ backgroundColor: swatch }}
                    className={`w-4 h-4 rounded-full transition ${
                      activeColor === swatch
                        ? 'ring-2 ring-white scale-110'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleRotate}
                title="90° Saat Yönünde Döndür"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white/75 hover:text-white transition"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                title="Son Çizimi Geri Al"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-35 border border-white/10 text-white/75 hover:text-white transition"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => setStrokes([])}
                title="Tüm Çizimleri Temizle"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 disabled:opacity-35 border border-white/10 text-white/75 hover:text-rose-200 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive Canvas Preview Stage */}
          <div className="flex items-center justify-center bg-black/65 rounded-xl border border-white/10 p-2 min-h-[220px] max-h-72 overflow-hidden relative">
            <canvas
              ref={previewCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finalizeDraftStroke}
              onPointerCancel={finalizeDraftStroke}
              onPointerLeave={finalizeDraftStroke}
              className={`max-h-64 max-w-full rounded-lg touch-none select-none ${
                activeTool === 'none' ? 'cursor-default' : 'cursor-crosshair'
              }`}
            />
            {rotation !== 0 && (
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 border border-white/15 text-[10px] font-mono text-cyan-300 pointer-events-none">
                {rotation}°
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-white/60">{t(language, 'cropAspectLabel')}</span>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'original', label: t(language, 'cropOriginal') },
                  { id: '16:9', label: '16:9' },
                  { id: '1:1', label: t(language, 'cropSquare') },
                ] as { id: CropAspectRatio; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAspect(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
                    aspect === opt.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-white/5 border-white/10 text-white/65 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {canOptimizeWebp && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-[11px]">
              <label className="flex items-center gap-2 cursor-pointer text-white/85 font-semibold">
                <input
                  type="checkbox"
                  checked={webpOptimize}
                  onChange={(e) => setWebpOptimize(e.target.checked)}
                  className="rounded accent-cyan-400"
                />
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>WebP Akıllı Sıkıştırma</span>
              </label>
              {webpOptimize && (
                <div className="flex items-center gap-1">
                  {[
                    { q: 0.78, label: 'Hızlı (%78)' },
                    { q: 0.84, label: 'Dengeli (%84)' },
                    { q: 0.92, label: 'Yüksek (%92)' },
                  ].map((preset) => (
                    <button
                      key={preset.q}
                      type="button"
                      onClick={() => setWebpQuality(preset.q)}
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition ${
                        webpQuality === preset.q
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-white/60 mb-1">
              {t(language, 'optionalCaption')}
            </label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleConfirm();
                }
              }}
              placeholder={t(language, 'captionPlaceholder')}
              className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-white/10 bg-black/30">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white/80 transition"
          >
            {t(language, 'cancel')}
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => void handleConfirm()}
            className="px-4 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isProcessing ? t(language, 'preparing') : t(language, 'upload')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
