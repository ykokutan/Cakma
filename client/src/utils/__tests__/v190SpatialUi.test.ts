import { describe, it, expect } from 'vitest';
import {
  deriveServerAmbientRgb,
  shouldDimStageControls,
  shouldEnableSmartGpuSaver,
} from '../spatialGlass';

describe('v1.9.0 Spatial Glass UI helpers', () => {
  it('returns null ambient palette for Direct Messages or missing servers', () => {
    expect(deriveServerAmbientRgb(null)).toBeNull();
    expect(deriveServerAmbientRgb(undefined)).toBeNull();
    expect(deriveServerAmbientRgb({ id: 'direct-messages', name: 'DM' })).toBeNull();
  });

  it('derives matching ambient RGB palettes from bannerGradient keywords or deterministic hash', () => {
    expect(
      deriveServerAmbientRgb({ id: 's1', name: 'Orman', bannerGradient: 'from-emerald-600 to-teal-500' })
    ).toEqual({
      primaryRgb: '16, 185, 129',
      secondaryRgb: '20, 184, 166',
    });

    expect(
      deriveServerAmbientRgb({ id: 's2', name: 'Gün Batımı', bannerGradient: 'from-rose-500 to-orange-500' })
    ).toEqual({
      primaryRgb: '244, 63, 94',
      secondaryRgb: '249, 115, 22',
    });

    const hashedA = deriveServerAmbientRgb({ id: 's3', name: 'Genel Sunucu' });
    const hashedB = deriveServerAmbientRgb({ id: 's3', name: 'Genel Sunucu' });
    expect(hashedA).not.toBeNull();
    expect(hashedA).toEqual(hashedB);
  });

  it('activates Smart GPU Saver when hidden, gaming, or reduceMotion is enabled', () => {
    expect(
      shouldEnableSmartGpuSaver({ documentHidden: false, hasActiveGame: false, reduceMotion: false })
    ).toBe(false);
    expect(
      shouldEnableSmartGpuSaver({ documentHidden: true, hasActiveGame: false, reduceMotion: false })
    ).toBe(true);
    expect(
      shouldEnableSmartGpuSaver({ documentHidden: false, hasActiveGame: true, reduceMotion: false })
    ).toBe(true);
    expect(
      shouldEnableSmartGpuSaver({ documentHidden: false, hasActiveGame: false, reduceMotion: true })
    ).toBe(true);
  });

  it('dims stage controls only when screen stream is active, pointer is idle, and no menu is open', () => {
    expect(
      shouldDimStageControls({ hasActiveStream: false, pointerIdle: true, menuOpen: false })
    ).toBe(false);
    expect(
      shouldDimStageControls({ hasActiveStream: true, pointerIdle: false, menuOpen: false })
    ).toBe(false);
    expect(
      shouldDimStageControls({ hasActiveStream: true, pointerIdle: true, menuOpen: true })
    ).toBe(false);
    expect(
      shouldDimStageControls({ hasActiveStream: true, pointerIdle: true, menuOpen: false })
    ).toBe(true);
  });
});
