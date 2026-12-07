import { describe, it, expect, beforeEach } from 'vitest';
import type { Message } from '../../types';
import {
  canGoBack,
  canGoForward,
  detectPastedCodeLanguage,
  estimateReadingMinutes,
  extractMarkdownHeadings,
  highlightMatchSegments,
  loadRecentChannels,
  parseQuickSwitcherQuery,
  pushNavHistory,
  recordRecentChannel,
  shouldGroupConsecutiveMessages,
} from '../proUxHelpers';
import {
  appToast,
  clearToastHistory,
  getToastHistory,
  markAllToastsRead,
} from '../appDialogs';

function makeMsg(overrides: Partial<Message> = {}): Message {
  return {
    id: 'msg-1700000000000',
    serverId: 'srv-1',
    channelId: 'ch-1',
    content: 'Merhaba',
    timestamp: '14:00',
    author: {
      id: 'u1',
      username: 'alice',
      avatar: '🦊',
    },
    ...overrides,
  };
}

describe('v4.0.4 Pro UX Helpers', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      },
    });
    clearToastHistory();
  });

  it('tracks Back/Forward channel navigation stack and deduplicates consecutive repeats', () => {
    let nav = { entries: [] as Array<{ serverId: string; channelId: string }>, index: -1 };
    nav = pushNavHistory(nav, { serverId: 's1', channelId: 'c1' });
    nav = pushNavHistory(nav, { serverId: 's1', channelId: 'c1' });
    expect(nav.entries).toHaveLength(1);
    expect(canGoBack(nav)).toBe(false);

    nav = pushNavHistory(nav, { serverId: 's1', channelId: 'c2' });
    expect(nav.entries).toHaveLength(2);
    expect(canGoBack(nav)).toBe(true);
    expect(canGoForward(nav)).toBe(false);

    const backed = { ...nav, index: 0 };
    expect(canGoForward(backed)).toBe(true);
    const branched = pushNavHistory(backed, { serverId: 's2', channelId: 'c3' });
    expect(branched.entries).toHaveLength(2);
    expect(branched.entries[1].channelId).toBe('c3');
  });

  it('parses Quick Switcher prefixes (#, @, >, *) and highlights matching segments', () => {
    expect(parseQuickSwitcherQuery('#genel')).toEqual({ scope: 'channel', term: 'genel' });
    expect(parseQuickSwitcherQuery('@ali')).toEqual({ scope: 'user', term: 'ali' });
    expect(parseQuickSwitcherQuery('>zen')).toEqual({ scope: 'action', term: 'zen' });
    expect(parseQuickSwitcherQuery('*fav')).toEqual({ scope: 'favorites', term: 'fav' });
    expect(parseQuickSwitcherQuery('duyuru')).toEqual({ scope: 'all', term: 'duyuru' });

    const segs = highlightMatchSegments('Genel Sohbet', 'soh');
    expect(segs).toEqual([
      { text: 'Genel ', matched: false },
      { text: 'Soh', matched: true },
      { text: 'bet', matched: false },
    ]);
  });

  it('groups consecutive messages from the same author within 5 minutes and isolates replies/system', () => {
    const base = makeMsg({ id: 'msg-1700000000000', timestamp: '14:00' });
    const within3Min = makeMsg({ id: 'msg-1700000180000', timestamp: '14:03' });
    const after8Min = makeMsg({ id: 'msg-1700000480000', timestamp: '14:08' });
    const replyWithin = makeMsg({
      id: 'msg-1700000060000',
      timestamp: '14:01',
      replyTo: { id: 'msg-1700000000000', username: 'alice', content: 'Merhaba' },
    });

    expect(shouldGroupConsecutiveMessages(base, within3Min)).toBe(true);
    expect(shouldGroupConsecutiveMessages(base, after8Min)).toBe(false);
    expect(shouldGroupConsecutiveMessages(base, replyWithin)).toBe(false);
  });

  it('detects multi-line pasted code languages, extracts Wiki headings & reading time, and tracks toast history', () => {
    expect(detectPastedCodeLanguage('{\n  "ok": true,\n  "version": "4.0.4"\n}')).toBe('json');
    expect(detectPastedCodeLanguage('export function hello() {\n  const x = 1;\n  return x;\n}')).toBe('ts');
    expect(detectPastedCodeLanguage('tek satir normal mesaj')).toBeNull();

    const md = '# Giriş\nMerhaba\n## Kurulum\nDetay\n```ts\n# kod icindeki yorum\n```\n### İleri Ayarlar';
    const headings = extractMarkdownHeadings(md);
    expect(headings.map((h) => ({ level: h.level, text: h.text }))).toEqual([
      { level: 1, text: 'Giriş' },
      { level: 2, text: 'Kurulum' },
      { level: 3, text: 'İleri Ayarlar' },
    ]);
    expect(estimateReadingMinutes(Array(420).fill('kelime').join(' '))).toBe(3);

    recordRecentChannel({ serverId: 's1', channelId: 'c1', label: '#genel' });
    expect(loadRecentChannels()[0]?.channelId).toBe('c1');

    appToast('Test bildirimi', 'success');
    expect(getToastHistory()).toHaveLength(1);
    expect(getToastHistory()[0].read).toBe(false);
    markAllToastsRead();
    expect(getToastHistory()[0].read).toBe(true);
  });
});
