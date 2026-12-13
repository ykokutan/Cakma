export type InlineMediaEmbed =
  | {
      provider: 'youtube';
      videoId: string;
      sourceUrl: string;
      embedUrl: string;
      thumbnailUrl: string;
      title: string;
    }
  | {
      provider: 'spotify';
      kind: 'track' | 'album' | 'playlist' | 'episode';
      itemId: string;
      sourceUrl: string;
      embedUrl: string;
      title: string;
    };

const URL_EXTRACT_RE = /https?:\/\/[^\s<>"'`)\]]+/gi;
const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{6,20}$/;
const SPOTIFY_ID_RE = /^[a-zA-Z0-9]{10,36}$/;

export function parseMediaEmbedFromText(text: string): InlineMediaEmbed | null {
  if (!text || (!text.includes('youtu') && !text.includes('open.spotify.com'))) {
    return null;
  }
  const matches = text.match(URL_EXTRACT_RE);
  if (!matches) return null;

  for (const rawUrl of matches) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      continue;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;

    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      if (YOUTUBE_ID_RE.test(seg)) {
        return {
          provider: 'youtube',
          videoId: seg,
          sourceUrl: parsed.toString(),
          embedUrl: `https://www.youtube-nocookie.com/embed/${seg}?autoplay=1`,
          thumbnailUrl: `https://i.ytimg.com/vi/${seg}/hqdefault.jpg`,
          title: 'YouTube Video',
        };
      }
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      let candidateId = '';
      if (parts[0] === 'watch') {
        candidateId = parsed.searchParams.get('v') || '';
      } else if (parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed') {
        candidateId = parts[1] || '';
      }
      if (YOUTUBE_ID_RE.test(candidateId)) {
        return {
          provider: 'youtube',
          videoId: candidateId,
          sourceUrl: parsed.toString(),
          embedUrl: `https://www.youtube-nocookie.com/embed/${candidateId}?autoplay=1`,
          thumbnailUrl: `https://i.ytimg.com/vi/${candidateId}/hqdefault.jpg`,
          title: 'YouTube Video',
        };
      }
    }

    if (host === 'open.spotify.com' && parsed.protocol === 'https:') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      // Support optional locale prefix like /intl-tr/track/<id>
      const offset = parts[0]?.startsWith('intl-') ? 1 : 0;
      const kind = parts[offset];
      const itemId = parts[offset + 1] || '';
      if (
        (kind === 'track' || kind === 'album' || kind === 'playlist' || kind === 'episode') &&
        SPOTIFY_ID_RE.test(itemId)
      ) {
        const label =
          kind === 'track'
            ? 'Spotify Track'
            : kind === 'album'
              ? 'Spotify Album'
              : kind === 'playlist'
                ? 'Spotify Playlist'
                : 'Spotify Episode';
        return {
          provider: 'spotify',
          kind,
          itemId,
          sourceUrl: parsed.toString(),
          embedUrl: `https://open.spotify.com/embed/${kind}/${itemId}`,
          title: label,
        };
      }
    }
  }

  return null;
}
