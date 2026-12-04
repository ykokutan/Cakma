import { describe, it, expect } from 'vitest';
import { trimRollingClipChunks } from '../streamClipRecorder';
import { extractYouTubeId } from '../../components/VoiceRadioWidget';

describe('v2.3.0 Media Studio helpers', () => {
  it('slices rolling chunks accurately for 15s and 30s instant replay windows', () => {
    const init = 'init-header';
    const chunks = Array.from({ length: 45 }, (_, i) => `c${i + 1}`);

    const replay15 = trimRollingClipChunks(init, chunks, 15);
    expect(replay15.length).toBe(15);
    expect(replay15[0]).toBe('init-header');
    expect(replay15[replay15.length - 1]).toBe('c45');

    const replay30 = trimRollingClipChunks(init, chunks, 30);
    expect(replay30.length).toBe(30);
    expect(replay30[0]).toBe('init-header');
    expect(replay30[1]).toBe('c17');
  });

  it('extracts YouTube video IDs from URLs and raw 11-char IDs', () => {
    expect(extractYouTubeId('https://youtu.be/5yx6BWlEVcY?si=abc')).toBe('5yx6BWlEVcY');
    expect(extractYouTubeId('21X5lGlDOfg')).toBe('21X5lGlDOfg');
    expect(extractYouTubeId('not-a-valid-video')).toBeNull();
  });
});
