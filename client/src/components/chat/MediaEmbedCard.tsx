import React, { useMemo, useState } from 'react';
import { ExternalLink, Music2, Play } from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import { parseMediaEmbedFromText } from '../../utils/mediaEmbedParser';

interface MediaEmbedCardProps {
  text: string;
  language?: AppLanguage;
}

export const MediaEmbedCard: React.FC<MediaEmbedCardProps> = ({ text, language = 'tr' }) => {
  const embed = useMemo(() => parseMediaEmbedFromText(text), [text]);
  const [activated, setActivated] = useState(false);

  if (!embed) return null;

  if (embed.provider === 'youtube') {
    return (
      <div
        data-testid="chat-media-embed-card"
        data-embed-provider="youtube"
        className="mt-2 w-full max-w-md overflow-hidden rounded-2xl border border-rose-400/25 bg-black/40 shadow-lg"
      >
        <div className="flex items-center justify-between px-3 py-1.5 bg-white/[0.04] border-b border-white/[0.06] text-[11px]">
          <span className="font-bold text-rose-300 flex items-center gap-1.5">
            <Play className="w-3 h-3 fill-current" />
            <span>{embed.title}</span>
          </span>
          <a
            href={embed.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-white/55 hover:text-white inline-flex items-center gap-1 transition"
            title={t(language, 'openExternally')}
            aria-label={t(language, 'openExternally')}
          >
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        {activated ? (
          <iframe
            data-testid="chat-media-embed-iframe"
            src={embed.embedUrl}
            title={embed.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full aspect-video border-0 bg-black block"
          />
        ) : (
          <button
            type="button"
            onClick={() => setActivated(true)}
            aria-label={t(language, 'clickToPlayVideo')}
            className="relative w-full aspect-video bg-black group/yt overflow-hidden block text-left"
          >
            <img
              src={embed.thumbnailUrl}
              alt={embed.title}
              loading="lazy"
              className="w-full h-full object-cover group-hover/yt:scale-[1.02] transition-transform duration-200"
            />
            <div className="absolute inset-0 bg-black/35 group-hover/yt:bg-black/20 transition flex flex-col items-center justify-center gap-2">
              <div className="w-12 h-12 rounded-full bg-rose-600/95 group-hover/yt:bg-rose-500 text-white flex items-center justify-center shadow-2xl border border-white/20 transition">
                <Play className="w-5 h-5 fill-current ml-0.5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-black/70 text-[11px] font-semibold text-white border border-white/15 backdrop-blur-md">
                {t(language, 'clickToPlayVideo')}
              </span>
            </div>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="chat-media-embed-card"
      data-embed-provider="spotify"
      className="mt-2 w-full max-w-md overflow-hidden rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-emerald-500/[0.12] via-black/45 to-black/60 shadow-lg"
    >
      {activated ? (
        <iframe
          data-testid="chat-media-embed-iframe"
          src={embed.embedUrl}
          title={embed.title}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          className="w-full h-[152px] border-0 block"
        />
      ) : (
        <div className="flex items-center justify-between gap-3 px-3.5 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              <Music2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{embed.title}</div>
              <div className="text-[11px] text-emerald-200/75 truncate">{embed.sourceUrl}</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActivated(true)}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition shadow"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{t(language, 'clickToPlaySpotify')}</span>
            </button>
            <a
              href={embed.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition"
              title={t(language, 'openExternally')}
              aria-label={t(language, 'openExternally')}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
