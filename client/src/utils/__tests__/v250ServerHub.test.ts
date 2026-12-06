import { beforeEach, describe, expect, it } from 'vitest';
import type { DiscoverableServerSummary } from '../../types';
import {
  SERVER_BANNER_PRESETS,
  SERVER_TEMPLATE_PREVIEWS,
  collectPopularTags,
  filterAndSortDiscoverableServers,
  pickSpotlightServer,
} from '../exploreHelpers';
import {
  DEDICATED_BOOKMARKS_STORAGE_KEY,
  buildDedicatedHealthUrl,
  loadDedicatedBookmarks,
  normalizeDedicatedHost,
  removeDedicatedBookmark,
  toggleDedicatedBookmarkFavorite,
  upsertDedicatedBookmark,
} from '../dedicatedBookmarks';

function makeSummary(overrides: Partial<DiscoverableServerSummary> = {}): DiscoverableServerSummary {
  return {
    id: 'srv-1',
    name: 'Test Sunucusu',
    icon: 'TS',
    description: 'Açıklama',
    category: 'community',
    tags: [],
    memberCount: 10,
    onlineCount: 2,
    voiceActiveCount: 0,
    textChannelCount: 1,
    voiceChannelCount: 1,
    channelPreview: [{ id: 'ch-1', name: 'genel', type: 'text' }],
    bitrateKbps: 128,
    sfuMode: 'auto',
    isJoined: false,
    isOwner: false,
    ...overrides,
  };
}

describe('v2.5.0 Server Hub pure helpers', () => {
  it('collects popular tags sorted by frequency and filters servers by exact tag', () => {
    const s1 = makeSummary({ id: 's1', name: 'A', tags: ['TypeScript', 'fps', 'LiveKit'] });
    const s2 = makeSummary({ id: 's2', name: 'B', tags: ['typescript', 'typescript', 'node'] });
    const s3 = makeSummary({ id: 's3', name: 'C', tags: ['fps', 'rust'] });

    const tags = collectPopularTags([s1, s2, s3], 4);
    expect(tags[0]).toEqual({ tag: 'fps', count: 2 });
    expect(tags[1]).toEqual({ tag: 'typescript', count: 2 });

    expect(
      filterAndSortDiscoverableServers([s1, s2, s3], { tag: 'typescript' }).map((s) => s.id)
    ).toEqual(['s1', 's2']);
  });

  it('picks spotlight server weighted by voice, online, and member counts', () => {
    expect(pickSpotlightServer([])).toBeNull();
    const quietLarge = makeSummary({ id: 'large', memberCount: 80, onlineCount: 1, voiceActiveCount: 0 });
    const livelyMedium = makeSummary({ id: 'lively', memberCount: 30, onlineCount: 12, voiceActiveCount: 5 });
    expect(pickSpotlightServer([quietLarge, livelyMedium])?.id).toBe('lively');
  });

  it('exposes banner presets and all 6 template previews', () => {
    expect(SERVER_BANNER_PRESETS.length).toBeGreaterThanOrEqual(5);
    expect(SERVER_TEMPLATE_PREVIEWS.map((t) => t.id)).toEqual([
      'gaming',
      'community',
      'friends',
      'work',
      'study',
      'empty',
    ]);
  });

  describe('dedicatedBookmarks', () => {
    const store = new Map<string, string>();
    beforeEach(() => {
      store.clear();
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, String(v));
          },
          removeItem: (k: string) => {
            store.delete(k);
          },
        },
      });
    });

    it('normalizes hosts, builds health URLs, pins favorites first, and removes bookmarks', () => {
      expect(normalizeDedicatedHost('https://Ses.Example.com:4001/')).toBe('ses.example.com:4001');
      expect(buildDedicatedHealthUrl('127.0.0.1:4001')).toBe('http://127.0.0.1:4001/api/health');
      expect(buildDedicatedHealthUrl('ses.example.com')).toBe('https://ses.example.com/api/health');

      let items = loadDedicatedBookmarks();
      expect(items).toEqual([]);

      items = upsertDedicatedBookmark(items, { host: '127.0.0.1:4001', label: 'Ev Sunucusu', lastLatencyMs: 8 });
      items = upsertDedicatedBookmark(items, { host: 'ses.example.com:4001', label: 'Klan VPS' });
      items = toggleDedicatedBookmarkFavorite(items, '127.0.0.1:4001');

      expect(items[0].host).toBe('127.0.0.1:4001');
      expect(items[0].favorite).toBe(true);
      expect(store.get(DEDICATED_BOOKMARKS_STORAGE_KEY)).toBeTruthy();

      const reloaded = loadDedicatedBookmarks();
      expect(reloaded).toHaveLength(2);
      expect(reloaded[0].favorite).toBe(true);

      const afterRemove = removeDedicatedBookmark(reloaded, '127.0.0.1:4001');
      expect(afterRemove.map((i) => i.host)).toEqual(['ses.example.com:4001']);
    });
  });
});
