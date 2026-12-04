import { describe, it, expect } from 'vitest';
import { NOISE_DSP_PROFILE_CONFIGS, normalizeNoiseDspProfile } from '../noiseDspProfiles';

describe('v2.0.0 Phase 1 Media & RNNoise helpers', () => {
  it('recognizes rnnoise_ai DSP profile and exposes valid neural config', () => {
    expect(normalizeNoiseDspProfile('rnnoise_ai')).toBe('rnnoise_ai');
    expect(normalizeNoiseDspProfile('unknown_profile')).toBe('balanced');
    const cfg = NOISE_DSP_PROFILE_CONFIGS.rnnoise_ai;
    expect(cfg.id).toBe('rnnoise_ai');
    expect(cfg.label).toContain('RNNoise');
    expect(cfg.minGainFloor).toBeGreaterThan(0);
    expect(cfg.aggressiveness).toBeGreaterThan(0.5);
  });
});
