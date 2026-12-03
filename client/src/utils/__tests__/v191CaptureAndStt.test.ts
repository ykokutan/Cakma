import { describe, it, expect } from 'vitest';
import { prepareSpeechPcm16k, resolveWhisperLanguageName } from '../liveCaptionHelpers';
import { parseNativeVideoPacket } from '../nativeDesktopCapture';

describe('v1.9.1 native desktop capture & Turkish STT helpers', () => {
  it('maps UI/STT language codes to Whisper full language names and keeps auto undefined', () => {
    expect(resolveWhisperLanguageName('tr')).toBe('turkish');
    expect(resolveWhisperLanguageName('TR')).toBe('turkish');
    expect(resolveWhisperLanguageName('en')).toBe('english');
    expect(resolveWhisperLanguageName('de')).toBe('german');
    expect(resolveWhisperLanguageName('ru')).toBe('russian');
    expect(resolveWhisperLanguageName('fr')).toBe('french');
    expect(resolveWhisperLanguageName('auto')).toBeUndefined();
    expect(resolveWhisperLanguageName('')).toBeUndefined();
  });

  it('downmixes stereo, trims dead silence, and normalizes quiet speech gain', () => {
    // 48kHz stereo input: 0.5s dead silence, 0.25s quiet tone (0.04 amp), 0.5s dead silence
    const sr = 48000;
    const total = sr * 1.25;
    const chL = new Float32Array(total);
    const chR = new Float32Array(total);
    for (let i = Math.floor(sr * 0.5); i < Math.floor(sr * 0.75); i++) {
      chL[i] = 0.06;
      chR[i] = 0.02; // stereo average = 0.04
    }

    const out = prepareSpeechPcm16k([chL, chR], sr);
    // 0.25s tone (4000 samples @16k) + 2*160ms padding (5120 samples) => shorter than full 20000
    expect(out.length).toBeGreaterThan(4000);
    expect(out.length).toBeLessThan(12000);

    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      if (Math.abs(out[i]) > peak) peak = Math.abs(out[i]);
    }
    // Original peak 0.04 boosted by max 10x => ~0.40 (above hallucination threshold)
    expect(peak).toBeGreaterThan(0.35);
    expect(peak).toBeLessThanOrEqual(0.86);
  });

  it('parses little-endian Rust video frame packet header and JPEG slice', () => {
    const raw = new Uint8Array(12);
    const view = new DataView(raw.buffer);
    view.setUint32(0, 77, true);
    view.setUint16(4, 1920, true);
    view.setUint16(6, 1080, true);
    raw.set([0xff, 0xd8, 0xff, 0xd9], 8);

    const parsed = parseNativeVideoPacket(raw.buffer);
    expect(parsed).not.toBeNull();
    expect(parsed?.seq).toBe(77);
    expect(parsed?.width).toBe(1920);
    expect(parsed?.height).toBe(1080);
    expect(Array.from(parsed?.jpegBytes || [])).toEqual([0xff, 0xd8, 0xff, 0xd9]);
    expect(parseNativeVideoPacket(new Uint8Array(8))).toBeNull();
  });
});
