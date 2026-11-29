import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Headphones, Compass, Sparkles, X } from 'lucide-react';
import { User } from '../../types';
import { AvatarView } from '../AvatarView';
import { computeAutoStereoPositions, computeSpatialPanAndGain, SpatialPoint } from '../../utils/spatialAudioEngine';

interface SpatialAudioRadarPanelProps {
  participants: User[];
  currentUserId?: string;
  spatialAudioEnabled: boolean;
  onToggleSpatialAudio: (enabled: boolean) => void;
  spatialPositions: Record<string, SpatialPoint>;
  onChangePosition: (userId: string, point: SpatialPoint) => void;
  onAutoArrange: (peerIds: string[]) => void;
  onClose: () => void;
}

export const SpatialAudioRadarPanel: React.FC<SpatialAudioRadarPanelProps> = ({
  participants,
  currentUserId,
  spatialAudioEnabled,
  onToggleSpatialAudio,
  spatialPositions,
  onChangePosition,
  onAutoArrange,
  onClose,
}) => {
  const remotePeers = participants.filter((p) => p.id !== currentUserId);
  const stageRef = useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const updatePointerCoords = useCallback(
    (peerId: string, clientX: number, clientY: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const relX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const relY = 1 - (clientY - rect.top) / rect.height;
      onChangePosition(peerId, {
        x: Number(Math.max(-1, Math.min(1, relX)).toFixed(3)),
        y: Number(Math.max(0.04, Math.min(1, relY)).toFixed(3)),
      });
    },
    [onChangePosition]
  );

  useEffect(() => {
    if (!draggingId) return;
    const onMove = (e: PointerEvent) => {
      updatePointerCoords(draggingId, e.clientX, e.clientY);
    };
    const onUp = () => setDraggingId(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingId, updatePointerCoords]);

  const fallbackLayout = computeAutoStereoPositions(remotePeers.map((p) => p.id));

  return (
    <div className="w-full max-w-2xl rounded-2xl border border-cyan-500/25 bg-[#10131d]/90 backdrop-blur-2xl p-4 shadow-2xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 flex items-center justify-center">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white">3B Stereo Ses Sahnesi (Radar)</h4>
            <p className="text-[11px] text-white/55">
              Kişileri sürükleyerek kulaklığınızda sağ/sol ve uzaklık konumunu ayarlayın
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSpatialAudio(!spatialAudioEnabled)}
            className={`px-3 py-1 rounded-xl text-xs font-bold border transition ${
              spatialAudioEnabled
                ? 'bg-cyan-500 text-black border-cyan-300 shadow-lg shadow-cyan-500/25'
                : 'bg-white/5 text-white/75 border-white/15 hover:bg-white/10'
            }`}
          >
            {spatialAudioEnabled ? '3B Ses Açık' : '3B Ses Kapalı'}
          </button>
          <button
            type="button"
            disabled={remotePeers.length === 0}
            onClick={() => {
              if (!spatialAudioEnabled) onToggleSpatialAudio(true);
              onAutoArrange(remotePeers.map((p) => p.id));
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-cyan-200 border border-white/10 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Otomatik Diz</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition"
            title="Paneli Kapat"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className={`relative w-full h-52 rounded-2xl border overflow-hidden select-none touch-none transition ${
          spatialAudioEnabled
            ? 'border-cyan-400/35 bg-gradient-to-t from-cyan-950/35 via-[#0c101b] to-[#0a0d16]'
            : 'border-white/10 bg-[#0b0e17]/80 opacity-75'
        }`}
      >
        {/* Semicircle Listener Arc Guides */}
        <div className="pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 w-56 h-56 rounded-full border border-cyan-400/20" />
        <div className="pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 w-96 h-96 rounded-full border border-cyan-400/15" />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/10" />

        <span className="pointer-events-none absolute left-3 top-2.5 text-[10px] font-bold text-cyan-300/75">
          ◀ SOL (L)
        </span>
        <span className="pointer-events-none absolute right-3 top-2.5 text-[10px] font-bold text-cyan-300/75">
          SAĞ (R) ▶
        </span>

        {remotePeers.map((peer) => {
          const point = spatialPositions[peer.id] || fallbackLayout[peer.id] || { x: 0, y: 0.35 };
          const leftPct = Math.max(7, Math.min(93, ((point.x + 1) / 2) * 100));
          const topPct = Math.max(12, Math.min(82, (1 - point.y) * 100));
          const { pan, distanceGain } = computeSpatialPanAndGain(point);
          const isDragging = draggingId === peer.id;

          return (
            <button
              key={peer.id}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                if (!spatialAudioEnabled) onToggleSpatialAudio(true);
                setDraggingId(peer.id);
              }}
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              title={`${peer.username} · Pan ${pan >= 0 ? `+${Math.round(pan * 100)}%` : `${Math.round(pan * 100)}%`} · Ses %${Math.round(distanceGain * 100)}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 cursor-grab active:cursor-grabbing group z-20 transition-transform ${
                isDragging ? 'scale-110 z-30' : 'hover:scale-105'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full p-0.5 border-2 transition-all ${
                  peer.isSpeaking
                    ? 'border-emerald-400 ring-4 ring-emerald-500/30 shadow-lg shadow-emerald-500/30'
                    : isDragging
                    ? 'border-cyan-300 ring-4 ring-cyan-400/25'
                    : 'border-white/25 group-hover:border-cyan-300/80'
                }`}
              >
                <AvatarView
                  avatar={peer.avatar}
                  alt={peer.username}
                  className="text-sm flex items-center justify-center w-full h-full"
                  imgClassName="w-full h-full object-cover rounded-full"
                />
              </div>
              <span className="px-1.5 py-0.5 rounded-md bg-black/75 border border-white/10 text-[10px] font-semibold text-white whitespace-nowrap max-w-[96px] truncate">
                {peer.username}
              </span>
            </button>
          );
        })}

        {remotePeers.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-white/45 pointer-events-none">
            Odada başka konuşmacı olduğunda burada konumlandırabilirsiniz.
          </div>
        )}

        {/* Listener Anchor at Bottom Center */}
        <div className="pointer-events-none absolute left-1/2 bottom-2.5 -translate-x-1/2 flex flex-col items-center z-10">
          <div className="w-9 h-9 rounded-full bg-cyan-500 text-black flex items-center justify-center shadow-lg shadow-cyan-500/30 border-2 border-cyan-200">
            <Headphones className="w-4 h-4" />
          </div>
          <span className="text-[10px] font-bold text-cyan-200 mt-0.5 bg-black/60 px-2 py-0.5 rounded-full">
            Sen (Dinleyici)
          </span>
        </div>
      </div>
    </div>
  );
};
