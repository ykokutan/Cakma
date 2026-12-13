import React from 'react';
import { Compass, Plus } from 'lucide-react';

interface ChatNoServerEmptyStateProps {
  onOpenExplore?: () => void;
  onOpenCreateServer?: () => void;
}

export const ChatNoServerEmptyState: React.FC<ChatNoServerEmptyStateProps> = ({
  onOpenExplore,
  onOpenCreateServer,
}) => (
  <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
    <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
      <Compass className="w-6 h-6" />
    </div>
    <div className="text-sm font-bold text-white">Henüz bir kanal veya sunucu seçili değil</div>
    <p className="text-xs text-white/50 max-w-sm">
      Sunucuları Keşfet üzerinden topluluklara katılabilir veya kendi sunucunu oluşturabilirsin.
    </p>
    <div className="flex items-center gap-2">
      {onOpenExplore && (
        <button
          type="button"
          onClick={onOpenExplore}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1.5"
        >
          <Compass className="w-3.5 h-3.5" /> Sunucuları Keşfet
        </button>
      )}
      {onOpenCreateServer && (
        <button
          type="button"
          onClick={onOpenCreateServer}
          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> Sunucu Oluştur
        </button>
      )}
    </div>
  </div>
);
