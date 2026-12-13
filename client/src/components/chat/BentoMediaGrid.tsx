import React, { useContext, useState } from 'react';
import { Check, Copy, Download, Eye, EyeOff, Images, Star } from 'lucide-react';
import { SafeChatImage } from './SafeChatImage';
import { isSpoilerAttachment, resolveBentoGridLayout } from '../../utils/chatUiHelpers';
import { AuthContext } from '../../context/AuthContext';
import { t, type AppLanguage } from '../../utils/i18n';
import { toggleFavoriteGif, useFavoriteGifs } from '../../utils/gifFavoritesStore';

export interface BentoMediaItem {
  id: string;
  url: string;
  name: string;
  spoiler?: boolean;
}

interface BentoMediaGridProps {
  items: BentoMediaItem[];
  onOpenLightbox: (url: string) => void;
  language?: AppLanguage;
}

export const BentoMediaGrid: React.FC<BentoMediaGridProps> = ({ items, onOpenLightbox, language: languageProp }) => {
  const authCtx = useContext(AuthContext);
  const language: AppLanguage = authCtx?.language ?? languageProp ?? 'tr';
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const favoriteGifs = useFavoriteGifs();

  if (items.length === 0) return null;

  const toggleReveal = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (items.length === 1) {
    const single = items[0];
    const isSpoiler = isSpoilerAttachment(single) && !revealedIds[single.id];
    const isGif = /\.gif(\?|#|$)/i.test(single.url) || /\.gif$/i.test(single.name);
    const isCopied = copiedId === single.id;
    const isFavGif = isGif && favoriteGifs.some((g) => g.url === single.url.trim());

    const handleCopyLink = (e: React.MouseEvent) => {
      e.stopPropagation();
      navigator.clipboard?.writeText(single.url).then(
        () => {
          setCopiedId(single.id);
          setTimeout(() => setCopiedId((curr) => (curr === single.id ? null : curr)), 1800);
        },
        () => {}
      );
    };

    return (
      <div
        data-testid="chat-media-single-card"
        className="relative group/att inline-block w-fit max-w-full sm:max-w-md overflow-hidden rounded-xl border border-white/10 bg-black/25 align-top"
      >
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
          className={`block max-h-80 max-w-full w-auto h-auto rounded-xl cursor-pointer transition object-contain shadow-lg ${
            isSpoiler ? 'blur-2xl scale-105 brightness-50' : 'hover:opacity-95'
          }`}
        />
        {isGif && !isSpoiler && (
          <span
            data-testid="chat-media-gif-badge"
            className="pointer-events-none absolute bottom-2 left-2 px-1.5 py-0.5 rounded-md bg-black/75 border border-white/15 text-[10px] font-extrabold tracking-wider text-white backdrop-blur-md shadow"
          >
            GIF
          </span>
        )}
        {isSpoiler && (
          <button
            type="button"
            onClick={(e) => toggleReveal(single.id, e)}
            className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 text-white font-bold text-xs uppercase tracking-wider backdrop-blur-sm"
          >
            <EyeOff className="w-5 h-5 text-amber-300" />
            <span>{t(language, 'showSpoiler')}</span>
          </button>
        )}
        {!isSpoiler && (
          <div className="absolute top-2 right-2 opacity-0 group-hover/att:opacity-100 focus-within:opacity-100 transition flex items-center gap-1.5">
            {isGif && (
              <button
                type="button"
                data-testid="chat-media-fav-gif-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavoriteGif({
                    id: single.id,
                    title: single.name.replace(/\.gif$/i, '') || 'GIF',
                    url: single.url,
                  });
                }}
                className={`p-1.5 rounded-lg text-xs backdrop-blur-md shadow transition ${
                  isFavGif
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-black/65 hover:bg-black text-white'
                }`}
                title={isFavGif ? t(language, 'favoriteGifRemove') : t(language, 'favoriteGifAdd')}
                aria-label={isFavGif ? t(language, 'favoriteGifRemove') : t(language, 'favoriteGifAdd')}
              >
                <Star className={`w-3.5 h-3.5 ${isFavGif ? 'fill-current' : ''}`} />
              </button>
            )}
            {isSpoilerAttachment(single) && (
              <button
                type="button"
                onClick={(e) => toggleReveal(single.id, e)}
                className="p-1.5 rounded-lg bg-black/65 hover:bg-black text-white text-xs backdrop-blur-md shadow"
                title={t(language, 'hideSpoiler')}
                aria-label={t(language, 'hideSpoiler')}
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyLink}
              className="p-1.5 rounded-lg bg-black/65 hover:bg-black text-white text-xs backdrop-blur-md shadow"
              title={isCopied ? t(language, 'linkCopied') : t(language, 'copyLink')}
              aria-label={isCopied ? t(language, 'linkCopied') : t(language, 'copyLink')}
            >
              {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <a
              href={single.url}
              download={single.name}
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded-lg bg-black/65 hover:bg-black text-white text-xs backdrop-blur-md shadow"
              title={t(language, 'downloadMedia')}
              aria-label={`${single.name} ${t(language, 'downloadMedia')}`}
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
    <div className="w-full max-w-md space-y-1">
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
