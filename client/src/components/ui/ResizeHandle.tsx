import React, { useRef, useState } from 'react';

export interface ResizeHandleProps {
  ariaLabel: string;
  direction?: 'left-to-right' | 'right-to-left';
  currentWidth: number;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  onResize: (nextWidth: number) => void;
  onReset?: () => void;
  className?: string;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  ariaLabel,
  direction = 'left-to-right',
  currentWidth,
  defaultWidth,
  minWidth,
  maxWidth,
  onResize,
  onReset,
  className = '',
}) => {
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef<number>(0);
  const startWidthRef = useRef<number>(currentWidth);

  const sign = direction === 'left-to-right' ? 1 : -1;

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={currentWidth}
      data-dragging={dragging ? 'true' : 'false'}
      title={`${ariaLabel} (Çift tık: varsayılan genişlik)`}
      onDoubleClick={() => {
        if (onReset) onReset();
        else onResize(defaultWidth);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onResize(currentWidth - 16 * sign);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          onResize(currentWidth + 16 * sign);
        } else if (e.key === 'Home') {
          e.preventDefault();
          onResize(defaultWidth);
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        startXRef.current = e.clientX;
        startWidthRef.current = currentWidth;
        setDragging(true);
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        const delta = (e.clientX - startXRef.current) * sign;
        onResize(startWidthRef.current + delta);
      }}
      onPointerUp={() => {
        if (!dragging) return;
        setDragging(false);
      }}
      onPointerCancel={() => setDragging(false)}
      className={`ui-resize-handle shrink-0 ${className}`}
    >
      <div className="ui-resize-handle-bar" />
    </div>
  );
};
