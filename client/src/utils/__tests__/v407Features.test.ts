import { describe, it, expect, beforeEach } from 'vitest';
import { parseMediaEmbedFromText } from '../mediaEmbedParser';
import {
  hydrateGifPrefsFromCloud,
  isGifFavorited,
  recordRecentGif,
  resetGifFavoritesStoreForTests,
  sanitizeGifItemList,
  toggleFavoriteGif,
} from '../gifFavoritesStore';
import { applyChannelAutocomplete, findChannelAutocompleteMatches } from '../channelMentionHelper';
import type { Channel } from '../../types';

describe('v4.0.7 Chat, Media Embeds, GIF Favorites & Channel Mention Helpers', () => {
  beforeEach(() => {
    resetGifFavoritesStoreForTests();
  });

  it('parses YouTube watch, short, and Spotify track/album/playlist links cleanly', () => {
    const ytWatch = parseMediaEmbedFromText('İzle: https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(ytWatch).toMatchObject({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1',
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    });

    const ytShort = parseMediaEmbedFromText('https://youtu.be/abc123XYZ_-');
    expect(ytShort).toMatchObject({
      provider: 'youtube',
      videoId: 'abc123XYZ_-',
    });

    const ytShortsPath = parseMediaEmbedFromText('https://youtube.com/shorts/short99ABC');
    expect(ytShortsPath).toMatchObject({
      provider: 'youtube',
      videoId: 'short99ABC',
    });

    const spTrack = parseMediaEmbedFromText('Dinle https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=123');
    expect(spTrack).toMatchObject({
      provider: 'spotify',
      kind: 'track',
      itemId: '4cOdK2wGLETKBW3PvgPWqT',
      embedUrl: 'https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT',
    });

    const spAlbumLocale = parseMediaEmbedFromText('https://open.spotify.com/intl-tr/album/1ATL5GLyefJaxhQzSPVrLX');
    expect(spAlbumLocale).toMatchObject({
      provider: 'spotify',
      kind: 'album',
      itemId: '1ATL5GLyefJaxhQzSPVrLX',
    });

    expect(parseMediaEmbedFromText('Sadece düz metin')).toBeNull();
    expect(parseMediaEmbedFromText('https://example.com/not-media')).toBeNull();
    expect(parseMediaEmbedFromText('http://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT')).toBeNull();
  });

  it('toggles favorite GIFs, records recents, sanitizes URLs, and merges cloud preferences', () => {
    const gifUrl = 'https://media.tenor.com/demo123/funny.gif';
    expect(isGifFavorited(gifUrl)).toBe(false);

    const added = toggleFavoriteGif({ id: 'g1', title: 'Funny Cat', url: gifUrl });
    expect(added).toBe(true);
    expect(isGifFavorited(gifUrl)).toBe(true);

    const removed = toggleFavoriteGif({ id: 'g1', title: 'Funny Cat', url: gifUrl });
    expect(removed).toBe(false);
    expect(isGifFavorited(gifUrl)).toBe(false);

    expect(toggleFavoriteGif({ url: 'javascript:alert(1)', title: 'Bad' })).toBe(false);

    recordRecentGif({ id: 'r1', title: 'Wave', url: gifUrl });
    recordRecentGif({ id: 'r2', title: 'Wave', url: gifUrl });

    const sanitized = sanitizeGifItemList(
      [
        { id: 'ok1', title: 'Ok', url: gifUrl },
        { id: 'dup', title: 'Dup', url: gifUrl },
        { id: 'xss', title: 'XSS', url: 'javascript:alert(1)' },
        { id: 'rel', title: 'Local Upload', url: '/uploads/demo.gif' },
      ],
      60
    );
    expect(sanitized.map((s) => s.url)).toEqual([gifUrl, '/uploads/demo.gif']);

    hydrateGifPrefsFromCloud({
      favoriteGifs: [{ id: 'cloud1', title: 'Cloud GIF', url: 'https://media.tenor.com/cloud.gif' }],
      recentGifs: [{ id: 'cloudr', title: 'Recent', url: '/uploads/recent.gif' }],
    });
    expect(isGifFavorited('https://media.tenor.com/cloud.gif')).toBe(true);
  });

  it('matches #channel autocomplete queries and applies channel completions cleanly', () => {
    const channels: Channel[] = [
      { id: 'c1', serverId: 'srv-1', name: 'genel', type: 'text' },
      { id: 'c2', serverId: 'srv-1', name: 'oyun-sohbet', type: 'text' },
      { id: 'c3', serverId: 'srv-1', name: 'duyurular', type: 'announcement' },
    ];

    const res = findChannelAutocompleteMatches('Selam #oy', channels, 6);
    expect(res?.query).toBe('oy');
    expect(res?.matches.map((c) => c.name)).toEqual(['oyun-sohbet']);

    expect(applyChannelAutocomplete('Selam #oy', 'oyun-sohbet')).toBe('Selam #oyun-sohbet ');
    expect(findChannelAutocompleteMatches('mail#tag değil', channels, 6)).toBeNull();
  });
});
