import { describe, it, expect } from 'vitest';
import {
  SWIPE_TO_REPLY_TRIGGER_PX,
  evaluateSwipeToReply,
  isAllowedVoiceReactionEmoji,
} from '../swipeToReply';
import { matchesSmartSearch, parseSmartSearchQuery } from '../chatExportAndFilters';
import type { Message } from '../../types';

describe('v4.0.1 Mobile Swipe-to-Reply, Voice Reactions & Advanced Search Filters', () => {
  it('evaluates horizontal swipe-to-reply thresholds and ignores vertical scrolls', () => {
    expect(evaluateSwipeToReply(15, 0)).toEqual({ triggered: false, offsetPx: 15 });
    expect(evaluateSwipeToReply(SWIPE_TO_REPLY_TRIGGER_PX, 10)).toEqual({
      triggered: true,
      offsetPx: SWIPE_TO_REPLY_TRIGGER_PX,
    });
    expect(evaluateSwipeToReply(25, 45)).toEqual({ triggered: false, offsetPx: 0 });
  });

  it('validates allowlisted floating voice reaction emojis strictly', () => {
    expect(isAllowedVoiceReactionEmoji('🔥')).toBe(true);
    expect(isAllowedVoiceReactionEmoji('🎉')).toBe(true);
    expect(isAllowedVoiceReactionEmoji('<script>')).toBe(false);
    expect(isAllowedVoiceReactionEmoji('')).toBe(false);
  });

  it('supports in:#channel, before:YYYY-MM-DD, and after:YYYY-MM-DD in smart search filters', () => {
    const parsed = parseSmartSearchQuery('from:alice in:#genel after:2026-12-01 before:2026-12-10 bütçe');
    expect(parsed.fromUser).toBe('alice');
    expect(parsed.inChannel).toBe('genel');
    expect(parsed.text).toBe('bütçe');
    expect(parsed.afterEpochMs).toBe(Date.parse('2026-12-01T00:00:00.000Z'));
    expect(parsed.beforeEpochMs).toBe(Date.parse('2026-12-10T23:59:59.999Z'));

    const matchMsg: Message = {
      id: `msg-${Date.parse('2026-12-05T10:00:00.000Z')}-1`,
      serverId: 's-1',
      channelId: 'ch-genel',
      author: { id: 'u1', username: 'alice', avatar: 'A' },
      content: '2026 bütçe planı hazır',
      timestamp: '2026-12-05T10:00:00.000Z',
      reactions: {},
    };
    const outOfRangeMsg: Message = {
      ...matchMsg,
      id: `msg-${Date.parse('2026-12-20T10:00:00.000Z')}-2`,
      timestamp: '2026-12-20T10:00:00.000Z',
    };
    const wrongChannelMsg: Message = {
      ...matchMsg,
      id: 'm-3',
      channelId: 'ch-duyuru',
    };

    expect(matchesSmartSearch(matchMsg, parsed, undefined, 'genel')).toBe(true);
    expect(matchesSmartSearch(outOfRangeMsg, parsed, undefined, 'genel')).toBe(false);
    expect(matchesSmartSearch(wrongChannelMsg, parsed, undefined, 'duyuru')).toBe(false);
  });
});
