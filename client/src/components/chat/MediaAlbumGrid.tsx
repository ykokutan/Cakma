import React from 'react';
import { Download, Images } from 'lucide-react';
import { SafeChatImage } from './SafeChatImage';

export interface MediaAlbumItem {
  id: string;
  url: string;
  name: string;
}

export interface AlbumLayoutSpec {
  visibleCount: number;
  overflowCount: number;
  columns: 1 | 2;
}

export function computeAlbumTileLayout(totalCount: number): AlbumLayoutSpec {
  if (totalCount <= 1) {
    return { visibleCount: Math.max(0, totalCount), overflowCount: 0, columns: 1 };
  }
  if (totalCount <= 4) {
    return { visibleCount: totalCount, overflowCount: 0, columns: 2 };
  }
  return { visibleCount: 4, overflowCount: totalCount - 4, columns: 2 };
}

interface MediaAlbumGridProps {
  items: MediaAlbumItem[];
  onOpenLightbox: (url: string) => void;
}

export const MediaAlbumGrid: React.FC<MediaAlbumGridProps> = ({ items, onOpenLightbox }) => {
  if (items.length === 0) return null;
  if (items.length === 1) {
    const single = items[0];
    return (
      <div className="relative group/att inline-block w-fit max-w-full sm:max-w-md overflow-hidden rounded-xl align-top">
        <SafeChatImage
          src={single.url}
          alt={single.name}
          onClick={() => onOpenLightbox(single.url)}
          className="block max-h-80 max-w-full w-auto h-auto rounded-xl cursor-pointer hover:opacity-95 transition object-contain shadow-lg"
        />
        <div className="absolute top-2 right-2 opacity-0 group-hover/att:opacity-100 transition flex items-center gap-1.5">
          <a
            href={single.url}
            download={single.name}
            className="p-1.5 rounded-lg bg-black/60 hover:bg-black text-white text-xs backdrop-blur-md shadow"
            title="İndir"
            aria-label={`${single.name} indir`}
          >
            <Download className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    );
  }

  const layout = computeAlbumTileLayout(items.length);
  const visibleItems = items.slice(0, layout.visibleCount);

  return (
    <div className="max-w-md space-y-1">
      <div className="grid grid-cols-2 gap-1.5 rounded-xl overflow-hidden">
        {visibleItems.map((item, idx) => {
          const isThreeLead = visibleItems.length === 3 && idx === 0;
          const isLastWithOverflow = idx === visibleItems.length - 1 && layout.overflowCount > 0;
          return (
            <div
              key={item.id}
              onClick={() => onOpenLightbox(item.url)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenLightbox(item.url);
                }
              }}
              aria-label={`${item.name} görselini büyüt`}
              className={`relative group/att overflow-hidden rounded-lg bg-black/40 border border-white/10 cursor-pointer ${
                isThreeLead ? 'row-span-2 h-56' : 'h-28 sm:h-32'
              }`}
            >
              <SafeChatImage
                src={item.url}
                alt={item.name}
                className="w-full h-full object-cover group-hover/att:scale-[1.03] transition-transform duration-200"
              />
              {isLastWithOverflow ? (
                <div className="absolute inset-0 bg-black/65 backdrop-blur-[2px] flex items-center justify-center">
                  <span className="text-lg font-extrabold text-white tracking-tight">
                    +{layout.overflowCount}
                  </span>
                </div>
              ) : (
                <div
                  className="absolute top-1.5 right-1.5 opacity-0 group-hover/att:opacity-100 transition"
                  onClick={(e) => e.stopPropagation()}
                >
                  <a
                    href={item.url}
                    download={item.name}
                    className="p-1.5 rounded-lg bg-black/65 hover:bg-black text-white text-xs backdrop-blur-md shadow block"
                    title="İndir"
                    aria-label={`${item.name} indir`}
                  >
                    <Download className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-1.5 text-[10px] text-white/45">
        <Images className="w-3 h-3 text-cyan-400/80" />
        <span>{items.length} görsel albümü · büyütmek için tıkla</span>
      </div>
    </div>
  );
};
