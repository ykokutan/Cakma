import { describe, expect, it } from 'vitest';
import { normalizeVirtualBgMode, VIRTUAL_BG_MODES } from '../cameraBlur';
import { createLiveKitE2eeConfig, supportsLiveKitE2ee } from '../livekitE2ee';

describe('v4.0.2 Media Helpers (LiveKit SFU E2EE & Custom Virtual Backgrounds)', () => {
  it('supports all custom virtual background modes including office-gradient, cyber-grid, and custom-image', () => {
    expect(VIRTUAL_BG_MODES).toContain('office-gradient');
    expect(VIRTUAL_BG_MODES).toContain('cyber-grid');
    expect(VIRTUAL_BG_MODES).toContain('custom-image');
    expect(normalizeVirtualBgMode('cyber-grid')).toBe('cyber-grid');
    expect(normalizeVirtualBgMode('unknown-mode')).toBe('none');
  });

  it('handles LiveKit SFU E2EE feature detection and graceful fallback in non-worker test environments', async () => {
    const supported = supportsLiveKitE2ee();
    expect(typeof supported).toBe('boolean');
    const cfg = await createLiveKitE2eeConfig('test-passphrase-402');
    // jsdom lacks WebRTC encoded streams & module worker runtime, so it safely returns null
    expect(cfg).toBeNull();
  });
});
