import React, { useContext, useEffect, useRef, useState } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, RotateCw, ChevronLeft, ChevronRight, Download, Copy, Check } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { t, type AppLanguage } from '../utils/i18n';

export interface LightboxImageItem {
  url: string;
  name?: string;
  author?: string;
}

interface ChatLightboxProps {
  images: LightboxImageItem[];
  currentIndex: number;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
  language?: AppLanguage;
}

export const ChatLightbox: React.FC<ChatLightboxProps> = ({
  images,
  currentIndex,
  onChangeIndex,
  onClose,
  language: languageProp,
}) => {
  const authCtx = useContext(AuthContext);
  const language: AppLanguage = authCtx?.language ?? languageProp ?? 'tr';
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [copied, setCopied] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const panOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const safeIndex = images.length > 0 ? ((currentIndex % images.length) + images.length) % images.length : 0;
  const active = images[safeIndex];

  const resetView = () => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    resetView();
    setCopied(false);
  }, [safeIndex, active?.url]);

  useEffect(() => {
    if (zoom <= 1) {
      setPan({ x: 0, y: 0 });
    }
  }, [zoom]);

  useEffect(() => {
    const activeThumb = stripRef.current?.querySelector<HTMLButtonElement>(`[data-thumb-idx="${safeIndex}"]`);
    activeThumb?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [safeIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        e.preventDefault();
        onChangeIndex((safeIndex - 1 + images.length) % images.length);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        e.preventDefault();
        onChangeIndex((safeIndex + 1) % images.length);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))));
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
      } else if (e.key === '0') {
        e.preventDefault();
        resetView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [images.length, safeIndex, onChangeIndex, onClose]);

  if (!active) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-4 animate-fade-in select-none"
    >
      {/* Top Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl flex items-center justify-between gap-3 mb-3 px-4 py-2 rounded-2xl bg-black/60 border border-white/15 backdrop-blur-xl text-white"
      >
        <div className="min-w-0 flex items-center gap-2 text-xs">
          <span className="font-semibold truncate max-w-[240px]">
            {active.name || t(language, 'imagePreview')}
          </span>
          {active.author && (
            <span className="text-white/50 truncate">· @{active.author}</span>
          )}
          {images.length > 1 && (
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-white/75">
              {safeIndex + 1} / {images.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white transition"
            title={t(language, 'zoomOut')}
            aria-label={t(language, 'zoomOut')}
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-mono text-white/75 w-11 text-center" data-testid="lightbox-zoom-value">
            %{Math.round(zoom * 100)}
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white transition"
            title={t(language, 'zoomIn')}
            aria-label={t(language, 'zoomIn')}
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white transition"
            title={t(language, 'rotateImage')}
            aria-label={t(language, 'rotateImage')}
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white/70 hover:text-white transition"
            title={t(language, 'resetZoom')}
            aria-label={t(language, 'resetZoom')}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-white/15 mx-1" />
          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white transition"
            title={copied ? t(language, 'linkCopied') : t(language, 'copyLink')}
            aria-label={copied ? t(language, 'linkCopied') : t(language, 'copyLink')}
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          </button>
          <a
            href={active.url}
            download={active.name || 'gorsel.png'}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white transition"
            title={t(language, 'downloadMedia')}
            aria-label={t(language, 'downloadMedia')}
          >
            <Download className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white transition ml-1"
            title={`${t(language, 'closeAction')} (Esc)`}
            aria-label={`${t(language, 'closeAction')} (Esc)`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div
        className="relative flex-1 w-full max-w-6xl min-h-0 flex items-center justify-center overflow-hidden"
        onTouchStart={(e) => {
          if (zoom === 1 && images.length > 1 && e.touches.length === 1) {
            touchSwipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }
        }}
        onTouchEnd={(e) => {
          if (zoom === 1 && images.length > 1 && touchSwipeStartRef.current && e.changedTouches.length === 1) {
            const dx = e.changedTouches[0].clientX - touchSwipeStartRef.current.x;
            const dy = e.changedTouches[0].clientY - touchSwipeStartRef.current.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
              if (dx < 0) onChangeIndex((safeIndex + 1) % images.length);
              else onChangeIndex((safeIndex - 1 + images.length) % images.length);
            }
          }
          touchSwipeStartRef.current = null;
        }}
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex((safeIndex - 1 + images.length) % images.length);
            }}
            className="fixed left-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/65 hover:bg-black/90 border border-white/15 text-white flex items-center justify-center shadow-xl transition"
            title={t(language, 'prevImage')}
            aria-label={t(language, 'prevImage')}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <img
          src={active.url}
          alt={active.name || t(language, 'imagePreview')}
          draggable={false}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (zoom > 1) {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            } else {
              setZoom(2);
            }
          }}
          onWheel={(e) => {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.2 : -0.2;
            setZoom((z) => Math.min(4, Math.max(0.5, Number((z + delta).toFixed(2)))));
          }}
          onPointerDown={(e) => {
            if (zoom <= 1) return;
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            dragStartRef.current = { x: e.clientX, y: e.clientY };
            panOriginRef.current = { ...pan };
            setIsDragging(true);
          }}
          onPointerMove={(e) => {
            if (!isDragging || !dragStartRef.current) return;
            setPan({
              x: panOriginRef.current.x + (e.clientX - dragStartRef.current.x),
              y: panOriginRef.current.y + (e.clientY - dragStartRef.current.y),
            });
          }}
          onPointerUp={() => {
            dragStartRef.current = null;
            setIsDragging(false);
          }}
          onPointerCancel={() => {
            dragStartRef.current = null;
            setIsDragging(false);
          }}
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom}) rotate(${rotation}deg)`,
          }}
          className={`max-h-[76vh] max-w-full rounded-2xl object-contain shadow-2xl touch-none ${
            isDragging ? 'transition-none cursor-grabbing' : 'transition-transform duration-150'
          } ${zoom > 1 && !isDragging ? 'cursor-grab' : zoom <= 1 ? 'cursor-zoom-in' : ''}`}
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex((safeIndex + 1) % images.length);
            }}
            className="fixed right-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/65 hover:bg-black/90 border border-white/15 text-white flex items-center justify-center shadow-xl transition"
            title={t(language, 'nextImage')}
            aria-label={t(language, 'nextImage')}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Filmstrip */}
      {images.length > 1 && (
        <div
          ref={stripRef}
          onClick={(e) => e.stopPropagation()}
          className="mt-3 max-w-4xl w-full flex items-center justify-center gap-2 overflow-x-auto px-3 py-2 rounded-2xl bg-black/60 border border-white/15 backdrop-blur-xl scrollbar-thin"
        >
          {images.map((item, idx) => {
            const isSelected = idx === safeIndex;
            return (
              <button
                key={`${item.url}-${idx}`}
                type="button"
                data-thumb-idx={idx}
                onClick={() => onChangeIndex(idx)}
                title={item.name || `Görsel ${idx + 1}`}
                className={`relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border-2 transition ${
                  isSelected
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40 scale-105 opacity-100'
                    : 'border-white/15 opacity-55 hover:opacity-90'
                }`}
              >
                <img
                  src={item.url}
                  alt={item.name || `Küçük resim ${idx + 1}`}
                  draggable={false}
                  className="w-full h-full object-cover"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
