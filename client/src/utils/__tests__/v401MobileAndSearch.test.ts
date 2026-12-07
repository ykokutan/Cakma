import { describe, it, expect } from 'vitest';
import {
  SWIPE_TO_REPLY_TRIGGER_PX,
  evaluateSwipeToReply,
  isAllowedVoiceReactionEmoji,
} from '../swipeToReply';

describe('v4.0.1 Mobile Swipe-to-Reply & Voice Reaction Helpers', () => {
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
});
