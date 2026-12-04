import { describe, expect, it } from 'vitest';
import {
  parseNativeVideoPacket,
  supportsWebCodecsTrackGenerator,
} from '../nativeDesktopCapture';
import {
  CHUNKED_UPLOAD_PART_BYTES,
  CHUNKED_UPLOAD_THRESHOLD_BYTES,
} from '../uploadAttachment';

describe('v2.1.0 WebCodecs raw pipeline & chunked upload constants', () => {
  it('parses RAW1 RGBA binary video packet without JPEG overhead', () => {
    const w = 2;
    const h = 2;
    const rgba = new Uint8Array([
      255, 0, 0, 255,
      0, 255, 0, 255,
      0, 0, 255, 255,
      255, 255, 255, 255,
    ]);
    const buf = new Uint8Array(12 + rgba.length);
    buf.set([0x52, 0x41, 0x57, 0x31], 0); // RAW1
    const dv = new DataView(buf.buffer);
    dv.setUint32(4, 77, true);
    dv.setUint16(8, w, true);
    dv.setUint16(10, h, true);
    buf.set(rgba, 12);

    const parsed = parseNativeVideoPacket(buf);
    expect(parsed).not.toBeNull();
    expect(parsed?.pixelFormat).toBe('rgba');
    expect(parsed?.seq).toBe(77);
    expect(parsed?.width).toBe(2);
    expect(parsed?.height).toBe(2);
    expect(parsed?.rgbaBytes).toEqual(rgba);
  });

  it('continues parsing legacy 8-byte JPEG binary video packets', () => {
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const buf = new Uint8Array(8 + jpg.length);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, 12, true);
    dv.setUint16(4, 1280, true);
    dv.setUint16(6, 720, true);
    buf.set(jpg, 8);

    const parsed = parseNativeVideoPacket(buf);
    expect(parsed?.pixelFormat).toBe('jpeg');
    expect(parsed?.seq).toBe(12);
    expect(parsed?.width).toBe(1280);
    expect(parsed?.height).toBe(720);
    expect(parsed?.jpegBytes).toEqual(jpg);
  });

  it('exposes WebCodecs feature detection & chunked upload thresholds', () => {
    expect(typeof supportsWebCodecsTrackGenerator()).toBe('boolean');
    expect(CHUNKED_UPLOAD_THRESHOLD_BYTES).toBe(4 * 1024 * 1024);
    expect(CHUNKED_UPLOAD_PART_BYTES).toBe(1024 * 1024);
  });
});
