import React from 'react';
import { RotateCcw, Trophy, UserCheck } from 'lucide-react';
import type { MiniGameState } from '../../types';

export const MiniGameXoxPanel: React.FC<{
  channelId: string;
  currentUserId: string | undefined;
  miniGameState: MiniGameState | null;
  board: Array<'X' | 'O' | null>;
  onCellClick: (idx: number) => void;
  onReset: (channelId: string) => void;
  onJoin: (channelId: string) => void;
}> = ({ channelId, currentUserId, miniGameState, board, onCellClick, onReset, onJoin }) => (
  <div className="space-y-5 flex flex-col items-center">
    <div className="flex items-center justify-between w-full text-xs">
      <div className="flex items-center gap-2">
        <span className="font-bold text-cyan-400">❌ {miniGameState?.playerNames?.X || 'Oyuncu 1'}</span>
        <span className="text-white/30">vs</span>
        <span className="font-bold text-pink-400">⭕ {miniGameState?.playerNames?.O || 'Oyuncu 2'}</span>
      </div>

      <div className="text-[11px]">
        {miniGameState?.winner ? (
          <span className="font-bold text-emerald-400">
            {miniGameState.winner === 'draw' ? '🤝 Berabere Bitti!' : `🏆 Kazanan: ${miniGameState.winner}!`}
          </span>
        ) : (
          <span className="text-white/70">
            Sıra:{' '}
            <strong className={miniGameState?.turn === 'X' ? 'text-cyan-400' : 'text-pink-400'}>
              {miniGameState?.turn}
            </strong>
          </span>
        )}
      </div>
    </div>

    <div className="grid grid-cols-3 gap-2 w-64 h-64 p-2 rounded-2xl bg-white/[0.03] border border-white/10">
      {board.map((cell, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => onCellClick(idx)}
          disabled={Boolean(cell || miniGameState?.winner)}
          className={`rounded-xl border flex items-center justify-center text-3xl font-black transition-all ${
            cell === 'X'
              ? 'border-cyan-500/50 bg-cyan-500/20 text-cyan-400 shadow-md shadow-cyan-500/20'
              : cell === 'O'
              ? 'border-pink-500/50 bg-pink-500/20 text-pink-400 shadow-md shadow-pink-500/20'
              : 'border-white/10 bg-white/[0.02] hover:bg-white/10 text-white/20'
          }`}
        >
          {cell}
        </button>
      ))}
    </div>

    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onReset(channelId)}
        className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition flex items-center gap-2"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Yeni Tur Başlat</span>
      </button>

      {!miniGameState?.players?.O && miniGameState?.players?.X !== currentUserId && (
        <button
          type="button"
          onClick={() => onJoin(channelId)}
          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition flex items-center gap-2 shadow-lg shadow-purple-600/30"
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>2. Oyuncu Olarak Katıl (⭕)</span>
        </button>
      )}
    </div>
  </div>
);

export const MiniGameTypeRacerPanel: React.FC<{
  currentPrompt: string;
  typedText: string;
  isCompleted: boolean;
  wpm: number;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onTypeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onReset: () => void;
}> = ({ currentPrompt, typedText, isCompleted, wpm, inputRef, onTypeChange, onReset }) => (
  <div className="space-y-5">
    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 text-xs leading-relaxed select-none">
      {currentPrompt.split('').map((char, index) => {
        let colorClass = 'text-white/60';
        if (index < typedText.length) {
          colorClass = typedText[index] === char ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold bg-red-500/20';
        }
        return <span key={index} className={colorClass}>{char}</span>;
      })}
    </div>

    <div>
      <input
        ref={inputRef}
        type="text"
        value={typedText}
        onChange={onTypeChange}
        disabled={isCompleted}
        placeholder="Yukarıdaki metni buraya yazmaya başla..."
        className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-purple-500 focus:outline-none text-xs text-white placeholder-white/30"
      />
    </div>

    {isCompleted ? (
      <div className="p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between animate-fade-in shadow-lg">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-400" />
          <span>Tebrikler! Metni tamamladınız. Hızınız: <strong>{wpm} WPM</strong></span>
        </div>
        <button type="button" onClick={onReset} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition">
          Sonraki Cümle
        </button>
      </div>
    ) : (
      <div className="flex items-center justify-between text-xs text-white/50">
        <span>İlerleme: %{Math.round((typedText.length / currentPrompt.length) * 100)}</span>
        <button type="button" onClick={onReset} className="text-white/50 hover:text-white transition flex items-center gap-1">
          <RotateCcw className="w-3 h-3" />
          <span>Cümleyi Değiştir</span>
        </button>
      </div>
    )}
  </div>
);
