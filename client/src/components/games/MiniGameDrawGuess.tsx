import React from 'react';
import { Brush, Send, Trash2 } from 'lucide-react';
import type { Socket } from 'socket.io-client';

export interface DrawStrokePoint {
  x: number;
  y: number;
}

export interface DrawGuessStroke {
  points: DrawStrokePoint[];
  color: string;
  width: number;
}

export interface DrawGuessPublicState {
  channelId: string;
  drawerSocketId: string;
  drawerName: string;
  maskedWord: string;
  revealedWord?: string;
  round: number;
  scores: Record<string, number>;
  guesses: Array<{ author: string; text: string; correct: boolean }>;
  winnerName: string | null;
}

export const DRAW_COLORS = ['#ffffff', '#f43f5e', '#f59e0b', '#10b981', '#38bdf8', '#a855f7'];

export function paintStrokeOnCanvas(ctx: CanvasRenderingContext2D, stroke: DrawGuessStroke) {
  if (!stroke.points || stroke.points.length === 0) return;
  ctx.save();
  ctx.strokeStyle = stroke.color || '#ffffff';
  ctx.lineWidth = stroke.width || 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
  for (let i = 1; i < stroke.points.length; i++) {
    ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
  }
  if (stroke.points.length === 1) {
    ctx.lineTo(stroke.points[0].x + 0.1, stroke.points[0].y + 0.1);
  }
  ctx.stroke();
  ctx.restore();
}

export interface MiniGameDrawGuessPanelProps {
  channelId: string;
  socket: Socket | null;
  drawState: DrawGuessPublicState | null;
  isDrawer: boolean;
  secretWord: string;
  brushColor: string;
  setBrushColor: (c: string) => void;
  guessText: string;
  setGuessText: (v: string) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onFinishStroke: () => void;
  onSubmitGuess: (e: React.FormEvent) => void;
}

export const MiniGameDrawGuessPanel: React.FC<MiniGameDrawGuessPanelProps> = ({
  channelId,
  socket,
  drawState,
  isDrawer,
  secretWord,
  brushColor,
  setBrushColor,
  guessText,
  setGuessText,
  canvasRef,
  onPointerDown,
  onPointerMove,
  onFinishStroke,
  onSubmitGuess,
}) => {
  if (!drawState) {
    return (
      <div className="py-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 mx-auto flex items-center justify-center">
          <Brush className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h4 className="text-sm font-bold text-white">Çiz &amp; Tahmin Et Odası Hazır</h4>
          <p className="text-xs text-white/50 max-w-sm mx-auto">
            İlk çizen kişi gizli kelimeyi çizer, odadaki diğer oyuncular sohbet kutusundan tahmin ederek puan kazanır.
          </p>
        </div>
        <button
          type="button"
          onClick={() => socket?.emit('drawguess_start', { channelId })}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/25 transition"
        >
          Oyunu Başlat
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2.5 py-1 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-200 font-bold">
            Tur {drawState.round}
          </span>
          <span className="text-white/70">
            Çizen: <strong className="text-emerald-300">@{drawState.drawerName}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          {isDrawer && secretWord ? (
            <span className="px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold">
              Gizli Kelime: {secretWord}
            </span>
          ) : (
            <span className="px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-white font-mono font-bold tracking-widest">
              {drawState.revealedWord || drawState.maskedWord}
            </span>
          )}
          <button
            type="button"
            onClick={() => socket?.emit('drawguess_next_round', { channelId })}
            className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
          >
            Sonraki Tur
          </button>
        </div>
      </div>

      {drawState.winnerName && (
        <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs flex items-center justify-between">
          <span>
            🏆 <strong>@{drawState.winnerName}</strong> kelimeyi doğru bildi (+15 puan)! Kelime: <strong>{drawState.revealedWord}</strong>
          </span>
        </div>
      )}

      <div className="rounded-2xl border border-white/15 bg-[#090b12] p-2 space-y-2">
        {isDrawer && (
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5">
              {DRAW_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setBrushColor(col)}
                  style={{ backgroundColor: col }}
                  className={`w-5 h-5 rounded-full border transition ${
                    brushColor === col ? 'border-white scale-110 ring-2 ring-white/40' : 'border-white/20 opacity-75'
                  }`}
                  title="Fırça rengi"
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => socket?.emit('drawguess_clear', { channelId })}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-rose-500/25 text-[11px] text-white/80 hover:text-rose-200 flex items-center gap-1 transition"
            >
              <Trash2 className="w-3 h-3" />
              <span>Temizle</span>
            </button>
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={480}
          height={250}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onFinishStroke}
          onPointerLeave={onFinishStroke}
          className={`w-full h-56 rounded-xl bg-[#0e111b] border border-white/10 touch-none ${isDrawer ? 'cursor-crosshair' : 'cursor-default'}`}
        />
      </div>

      {Object.keys(drawState.scores).length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {Object.entries(drawState.scores)
            .sort((a, b) => b[1] - a[1])
            .map(([player, score]) => (
              <span key={player} className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200 font-semibold">
                @{player}: {score}p
              </span>
            ))}
        </div>
      )}

      <div className="space-y-2">
        {drawState.guesses.length > 0 && (
          <div className="max-h-24 overflow-y-auto rounded-xl bg-black/35 border border-white/10 p-2 space-y-1 text-xs">
            {drawState.guesses.map((g, i) => (
              <div key={i} className={g.correct ? 'text-emerald-300 font-bold' : 'text-white/75'}>
                <strong className="text-sky-300">@{g.author}:</strong> {g.text}
              </div>
            ))}
          </div>
        )}

        {!isDrawer && !drawState.winnerName && (
          <form onSubmit={onSubmitGuess} className="flex items-center gap-2">
            <input
              type="text"
              value={guessText}
              onChange={(e) => setGuessText(e.target.value)}
              placeholder="Tahmininizi yazın..."
              className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white placeholder:text-white/35 outline-none focus:border-emerald-400"
            />
            <button type="submit" className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">
              <Send className="w-3.5 h-3.5" />
              <span>Tahmin Et</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
