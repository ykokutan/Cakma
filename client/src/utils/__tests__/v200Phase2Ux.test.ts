import { describe, expect, it } from 'vitest';
import {
  computeCropRect,
  computeRotatedDimensions,
  rotateQuarterTurn,
} from '../imageEditorCanvas';
import { computeAlbumTileLayout } from '../../components/chat/MediaAlbumGrid';
import { nextVideoPlaybackRate } from '../../components/chat/EnhancedVideoPlayer';
import { clampSwipeReplyOffset, evaluateMessageSwipeReply } from '../touchGestures';

describe('v2.0.0 Phase 2 rich chat UX helpers', () => {
  it('rotates 90-degree increments cleanly and swaps width/height on odd turns', () => {
    expect(rotateQuarterTurn(0)).toBe(90);
    expect(rotateQuarterTurn(90)).toBe(180);
    expect(rotateQuarterTurn(180)).toBe(270);
    expect(rotateQuarterTurn(270)).toBe(0);

    expect(computeRotatedDimensions(1920, 1080, 0)).toEqual({ width: 1920, height: 1080 });
    expect(computeRotatedDimensions(1920, 1080, 90)).toEqual({ width: 1080, height: 1920 });
    expect(computeRotatedDimensions(1920, 1080, 180)).toEqual({ width: 1920, height: 1080 });
    expect(computeRotatedDimensions(1920, 1080, 270)).toEqual({ width: 1080, height: 1920 });
  });

  it('computes center crop rectangles for 16:9, 1:1, and original aspect ratios', () => {
    expect(computeCropRect(1000, 500, 'original')).toEqual({ sx: 0, sy: 0, sw: 1000, sh: 500 });
    expect(computeCropRect(1000, 500, '1:1')).toEqual({ sx: 250, sy: 0, sw: 500, sh: 500 });
    const wideTo169 = computeCropRect(1600, 1200, '16:9');
    expect(wideTo169).toEqual({ sx: 0, sy: 150, sw: 1600, sh: 900 });
  });

  it('lays out multi-image albums cleanly with +N overflow indicator above 4 images', () => {
    expect(computeAlbumTileLayout(1)).toEqual({ visibleCount: 1, overflowCount: 0, columns: 1 });
    expect(computeAlbumTileLayout(3)).toEqual({ visibleCount: 3, overflowCount: 0, columns: 2 });
    expect(computeAlbumTileLayout(4)).toEqual({ visibleCount: 4, overflowCount: 0, columns: 2 });
    expect(computeAlbumTileLayout(7)).toEqual({ visibleCount: 4, overflowCount: 3, columns: 2 });
  });

  it('cycles inline video playback rates 1x -> 1.5x -> 2x -> 1x', () => {
    expect(nextVideoPlaybackRate(1)).toBe(1.5);
    expect(nextVideoPlaybackRate(1.5)).toBe(2);
    expect(nextVideoPlaybackRate(2)).toBe(1);
    expect(nextVideoPlaybackRate(1.25)).toBe(1);
  });

  it('evaluates mobile swipe-to-reply gestures and clamps drag feedback offsets', () => {
    const rightSwipe = evaluateMessageSwipeReply(20, 200, 100, 210);
    expect(rightSwipe.replyTriggered).toBe(true);
    expect(rightSwipe.direction).toBe('right');

    const leftSwipe = evaluateMessageSwipeReply(120, 200, 20, 205);
    expect(leftSwipe.replyTriggered).toBe(false);
    expect(leftSwipe.direction).toBe('left');

    const verticalScroll = evaluateMessageSwipeReply(40, 100, 60, 260);
    expect(verticalScroll.replyTriggered).toBe(false);

    expect(clampSwipeReplyOffset(5, 0)).toBe(0);
    expect(clampSwipeReplyOffset(60, 10)).toBe(39);
    expect(clampSwipeReplyOffset(200, 5)).toBe(56);
    expect(clampSwipeReplyOffset(40, 80)).toBe(0);
  });
});
