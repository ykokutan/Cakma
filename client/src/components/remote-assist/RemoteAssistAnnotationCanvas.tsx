import React from 'react';
import { ShieldAlert } from 'lucide-react';
import type { RemoteAssistAnnotationStroke, User } from '../../types';
import { ANNOTATION_COLORS } from './RemoteAssistHeaderBar';

export interface RemoteAssistAnnotationCanvasProps {
  partner: User;
  stream: MediaStream | undefined;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  pan: { x: number; y: number };
  zoom: number;
  contentRect: { left: number; top: number; width: number; height: number };
  allStrokes: RemoteAssistAnnotationStroke[];
  localLaserPos: { x: number; y: number } | null;
  remoteLaser: { x: number; y: number; active: boolean } | null;
  onVideoDims: (dims: { w: number; h: number }) => void;
}

export const RemoteAssistAnnotationCanvas: React.FC<RemoteAssistAnnotationCanvasProps> = ({
  partner,
  stream,
  videoRef,
  pan,
  zoom,
  contentRect,
  allStrokes,
  localLaserPos,
  remoteLaser,
  onVideoDims,
}) => {
  if (!stream) {
    return (
      <div className="text-center space-y-2 text-white/50 p-6">
        <ShieldAlert className="w-10 h-10 mx-auto text-amber-400/70" />
        <div className="text-sm font-semibold text-white/80">{partner.username} henüz ekranını paylaşmıyor</div>
        <div className="text-xs text-white/45">
          Arkadaşınız görüşme kartındaki &ldquo;Ekran Paylaş&rdquo; butonuna bastığında ekranı burada canlı görünecektir.
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full h-full relative"
      style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth > 0 && v.videoHeight > 0) onVideoDims({ w: v.videoWidth, h: v.videoHeight });
        }}
        onResize={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth > 0 && v.videoHeight > 0) onVideoDims({ w: v.videoWidth, h: v.videoHeight });
        }}
        className="w-full h-full object-contain pointer-events-none select-none"
      />

      {contentRect.width > 0 && contentRect.height > 0 && (
        <div
          className="pointer-events-none absolute"
          style={{ left: `${contentRect.left}px`, top: `${contentRect.top}px`, width: `${contentRect.width}px`, height: `${contentRect.height}px` }}
        >
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="w-full h-full overflow-visible">
            <defs>
              {ANNOTATION_COLORS.map((clr) => (
                <marker key={clr} id={`ra-arrow-${clr.slice(1)}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={clr} />
                </marker>
              ))}
            </defs>
            {allStrokes.map((st) => {
              if (!st.points || st.points.length < 2) return null;
              const p0 = st.points[0];
              const p1 = st.points[st.points.length - 1];
              if (st.tool === 'arrow') {
                const markerId = `ra-arrow-${st.color.replace('#', '')}`;
                return <line key={st.id} x1={p0.x * 1000} y1={p0.y * 1000} x2={p1.x * 1000} y2={p1.y * 1000} stroke={st.color} strokeWidth={4} strokeLinecap="round" markerEnd={`url(#${markerId})`} />;
              }
              if (st.tool === 'rect') {
                const rx = Math.min(p0.x, p1.x) * 1000;
                const ry = Math.min(p0.y, p1.y) * 1000;
                const rw = Math.abs(p1.x - p0.x) * 1000;
                const rh = Math.abs(p1.y - p0.y) * 1000;
                return <rect key={st.id} x={rx} y={ry} width={rw} height={rh} fill="none" stroke={st.color} strokeWidth={4} rx={6} />;
              }
              const d = st.points.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x * 1000} ${pt.y * 1000}`).join(' ');
              return <path key={st.id} d={d} fill="none" stroke={st.color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />;
            })}
          </svg>

          {(localLaserPos || remoteLaser?.active) && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
              style={{
                left: `${((localLaserPos?.x ?? remoteLaser?.x ?? 0.5) * 100).toFixed(2)}%`,
                top: `${((localLaserPos?.y ?? remoteLaser?.y ?? 0.5) * 100).toFixed(2)}%`,
              }}
            >
              <div className="w-5 h-5 rounded-full bg-rose-500/80 ring-4 ring-rose-400/40 animate-ping absolute inset-0" />
              <div className="w-3.5 h-3.5 rounded-full bg-rose-500 border-2 border-white shadow-[0_0_16px_rgba(244,63,94,0.95)] relative" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
