import React, { useState } from 'react';
import { Download, Eye, EyeOff, Images } from 'lucide-react';
import { SafeChatImage } from './SafeChatImage';
import { isSpoilerAttachment, resolveBentoGridLayout } from '../../utils/chatUiHelpers';

export interface BentoMediaItem {
  id: string;
  url: string;
  name: string;
  spoiler?: boolean;
}

interface BentoMediaGridProps {
  items: BentoMediaItem[];
  onOpenLightbox: (url: string) => void;
}

export const BentoMediaGrid: React.FC<BentoMediaGridProps> = ({ items, onOpenLightbox }) => {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  if (items.length === 0) return null;

  const toggleReveal = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (items.length === 1) {
    const single = items[0];
    const isSpoiler = isSpoilerAttachment(single) && !revealedIds[single.id];
    return (
      <div className="relative group/att overflow-hidden rounded-xl max-w-md border border-white/10 bg-black/30">
        <SafeChatImage
          src={single.url}
          alt={single.name}
          onClick={() => {
            if (isSpoiler) {
              setRevealedIds((prev) => ({ ...prev, [single.id]: true }));
            } else {
              onOpenLightbox(single.url);
            }
          }}
          className={`max-h-64 max-w-full rounded-xl cursor-pointer transition object-cover shadow-lg ${
            isSpoiler ? 'blur-2xl scale-105 brightness-50' : 'hover:opacity-95'
          }`}
        />
        {isSpoiler && (
          <button
            type="button"
            onClick={(e) => toggleReveal(single.id, e)}
            className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 text-white font-bold text-xs uppercase tracking-wider backdrop-blur-sm"
          >
            <EyeOff className="w-5 h-5 text-amber-300" />
            <span>SPOILER · Göster</span>
          </button>
        )}
        {!isSpoiler && (
          <div className="absolute top-2 right-2 opacity-0 group-hover/att:opacity-100 transition flex items-center gap-1.5">
            {isSpoilerAttachment(single) && (
              <button
                type="button"
                onClick={(e) => toggleReveal(single.id, e)}
                className="p-1.5 rounded-lg bg-black/60 hover:bg-black text-white text-xs backdrop-blur-md shadow"
                title="Spoiler Olarak Gizle"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            )}
            <a
              href={single.url}
              download={single.name}
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded-lg bg-black/60 hover:bg-black text-white text-xs backdrop-blur-md shadow"
              title="İndir"
              aria-label={`${single.name} indir`}
            >
              <Download className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    );
  }

  const layout = resolveBentoGridLayout(items.length);
  const visibleItems = items.slice(0, layout.visibleCount);

  return (
    <div className="max-w-md space-y-1">
      <div className={`${layout.gridClass} rounded-2xl overflow-hidden border border-white/10 p-1 bg-black/25`}>
        {visibleItems.map((item, idx) => {
          const isSpoiler = isSpoilerAttachment(item) && !revealedIds[item.id];
          const isLastWithOverflow = idx === visibleItems.length - 1 && layout.overflowCount > 0;
          const tileClass = layout.tileClasses[idx] || 'h-32';
          return (
            <div
              key={item.id}
              onClick={() => {
                if (isSpoiler) {
                  setRevealedIds((prev) => ({ ...prev, [item.id]: true }));
                } else {
                  onOpenLightbox(item.url);
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (isSpoiler) {
                    setRevealedIds((prev) => ({ ...prev, [item.id]: true }));
                  } else {
                    onOpenLightbox(item.url);
                  }
                }
              }}
              aria-label={`${item.name} görselini büyüt`}
              className={`relative group/att overflow-hidden rounded-xl bg-black/40 border border-white/10 cursor-pointer ${tileClass}`}
            >
              <SafeChatImage
                src={item.url}
                alt={item.name}
                className={`w-full h-full object-cover transition-all duration-200 ${
                  isSpoiler ? 'blur-2xl scale-110 brightness-50' : 'group-hover/att:scale-[1.03]'
                }`}
              />
              {isSpoiler && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/40 text-white text-[10px] font-bold uppercase tracking-wider">
                  <EyeOff className="w-4 h-4 text-amber-300" />
                  <span>SPOILER</span>
                </div>
              )}
              {isLastWithOverflow && !isSpoiler && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center text-white font-bold text-sm gap-1.5">
                  <Images className="w-4 h-4" />
                  <span>+{layout.overflowCount}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
