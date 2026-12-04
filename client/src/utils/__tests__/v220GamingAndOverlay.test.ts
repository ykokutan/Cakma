import { describe, expect, it } from 'vitest';
import { toTauriAccelerator } from '../../hooks/useDesktopTrayAndShortcuts';
import { trimRollingClipChunks } from '../streamClipRecorder';

describe('v2.2.0 Gaming & Overlay v2 Helpers', () => {
  it('normalizes Alt+F10 global clip shortcut to valid Tauri accelerator', () => {
    expect(toTauriAccelerator('Alt+F10')).toBe('Alt+F10');
    expect(toTauriAccelerator('alt+f10')).toBe('Alt+F10');
    expect(toTauriAccelerator('Ctrl+Shift+K')).toBe('CommandOrControl+Shift+K');
  });

  it('keeps up to 60 rolling seconds plus EBML init chunk cleanly', () => {
    const init = { byteLength: 100 };
    const chunks = Array.from({ length: 75 }, (_, i) => ({ byteLength: i + 1 }));
    const trimmed60 = trimRollingClipChunks(init, chunks, 60);
    expect(trimmed60).toHaveLength(60);
    expect(trimmed60[0]).toBe(init);
    expect(trimmed60[trimmed60.length - 1]).toBe(chunks[74]);

    const trimmed30 = trimRollingClipChunks(init, chunks, 30);
    expect(trimmed30).toHaveLength(30);
    expect(trimmed30[0]).toBe(init);
  });
});
