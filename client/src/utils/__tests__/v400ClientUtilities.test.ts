import { describe, it, expect } from 'vitest';
import { parseDeepLinkIntent } from '../androidDeepLinks';
import {
  MAX_MULTI_MEDIA_QUEUE,
  compressImageFileToWebP,
  computeResizedDimensions,
  formatCompressionSummary,
} from '../mediaCompressor';
import { mergeBookmarkLists } from '../../context/hooks/useBookmarkAndSyncState';
import type { Message } from '../../types';

describe('v4.0.0 Client Growth & Productivity Utilities', () => {
  it('parses web invite queries, /invite/:code paths, and cakma:// native deep links', () => {
    expect(parseDeepLinkIntent('https://ses.yahyakemalokutan.com/invite/GAMING42')).toEqual({
      kind: 'invite',
      code: 'GAMING42',
    });
    expect(parseDeepLinkIntent('https://ses.yahyakemalokutan.com/?invite=VIP99')).toEqual({
      kind: 'invite',
      code: 'VIP99',
    });
    expect(parseDeepLinkIntent('cakma://invite/ANDROID7')).toEqual({
      kind: 'invite',
      code: 'ANDROID7',
    });
    expect(parseDeepLinkIntent('cakma://dm/ahmet')).toEqual({
      kind: 'dm',
      username: 'ahmet',
    });
    expect(parseDeepLinkIntent('https://ses.yahyakemalokutan.com/')).toEqual({
      kind: 'none',
    });
  });

  it('computes resized image bounds cleanly and passes non-compressible files unchanged', async () => {
    expect(MAX_MULTI_MEDIA_QUEUE).toBe(6);
    expect(computeResizedDimensions(3840, 2160, 1920)).toEqual({ width: 1920, height: 1080 });
    expect(computeResizedDimensions(800, 600, 1920)).toEqual({ width: 800, height: 600 });

    const gif = new File([new Uint8Array([1, 2, 3, 4])], 'anim.gif', { type: 'image/gif' });
    const res = await compressImageFileToWebP(gif);
    expect(res.compressed).toBe(false);
    expect(res.file).toBe(gif);

    expect(
      formatCompressionSummary([
        { file: gif, compressed: true, originalBytes: 204800, finalBytes: 102400 },
      ])
    ).toContain('1 görsel WebP ile optimize edildi');
  });

  it('merges server and local bookmarks without duplicates while preserving metadata', () => {
    const baseMsg: Message = {
      id: 'm1',
      serverId: 's1',
      channelId: 'c1',
      author: { id: 'u1', username: 'alice', avatar: 'A' },
      content: 'Merhaba',
      timestamp: '12:00',
      reactions: {},
    };
    const localMsg: Message = { ...baseMsg, id: 'm2', content: 'Yerel' };
    const merged = mergeBookmarkLists(
      [{ message: baseMsg, note: 'Sunucu notu', tag: 'önemli' }],
      [baseMsg, localMsg],
      { m2: { note: 'Yerel not', tag: 'todo' } }
    );
    expect(merged.messages.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(merged.meta.m1?.note).toBe('Sunucu notu');
    expect(merged.localOnlyToPush).toHaveLength(1);
    expect(merged.localOnlyToPush[0].message.id).toBe('m2');
  });
});
