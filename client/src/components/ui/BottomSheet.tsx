import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxHeightClass?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  children,
  maxHeightClass = 'max-h-[82dvh]',
}) => {
  const [dragY, setDragY] = useState(0);
  const dragStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setDragY(0);
      dragStartYRef.current = null;
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const content = (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Menü'}
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragStartYRef.current === null ? 'transform 0.22s var(--ease-spring)' : 'none',
        }}
        className={`w-full max-w-lg ${maxHeightClass} rounded-t-3xl spatial-modal-shell border-t border-white/15 shadow-2xl flex flex-col overflow-hidden animate-sheet-up`}
      >
        {/* Drag Handle */}
        <div
          onPointerDown={(e) => {
            dragStartYRef.current = e.clientY;
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragStartYRef.current === null) return;
            const delta = Math.max(0, e.clientY - dragStartYRef.current);
            setDragY(delta);
          }}
          onPointerUp={() => {
            if (dragStartYRef.current === null) return;
            const shouldClose = dragY > 80;
            dragStartYRef.current = null;
            setDragY(0);
            if (shouldClose) onClose();
          }}
          onPointerCancel={() => {
            dragStartYRef.current = null;
            setDragY(0);
          }}
          className="pt-2.5 pb-1.5 px-4 flex flex-col items-center gap-2 touch-none cursor-grab active:cursor-grabbing shrink-0"
        >
          <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
          {title && (
            <div className="w-full flex items-center justify-between pt-1">
              <span className="text-xs font-bold uppercase tracking-wider text-white/75">{title}</span>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-6 pt-1">{children}</div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
