import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  computeAutoStereoPositions,
  computeSpatialPanAndGain,
} from '../spatialAudioEngine';
import {
  isAutoPipEnabled,
  setAutoPipEnabled,
  syncAndroidStreamWatchState,
} from '../mobileVoiceBridge';

describe('v1.7.0 client features', () => {
  let memStorage: Record<string, string>;

  beforeEach(() => {
    memStorage = {};
    const mockStorage = {
      getItem: (k: string) => (k in memStorage ? memStorage[k] : null),
      setItem: (k: string, v: string) => {
        memStorage[k] = String(v);
      },
      removeItem: (k: string) => {
        delete memStorage[k];
      },
      clear: () => {
        memStorage = {};
      },
    };
    vi.stubGlobal('window', {} as Window);
    vi.stubGlobal('localStorage', mockStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('computes symmetric semicircular spatial coordinates and pan/distance gain', () => {
    expect(computeAutoStereoPositions([])).toEqual({});

    const single = computeAutoStereoPositions(['u1']);
    expect(single.u1.x).toBe(0);
    expect(single.u1.y).toBeGreaterThan(0);

    const three = computeAutoStereoPositions(['u1', 'u2', 'u3']);
    expect(three.u1.x).toBeLessThan(0);
    expect(three.u2.x).toBe(0);
    expect(three.u3.x).toBeGreaterThan(0);
    expect(three.u1.x).toBeCloseTo(-three.u3.x, 3);

    const center = computeSpatialPanAndGain({ x: 0, y: 0 });
    expect(center.pan).toBe(0);
    expect(center.distanceGain).toBe(1);

    const farRight = computeSpatialPanAndGain({ x: 5, y: 5 });
    expect(farRight.pan).toBe(1);
    expect(farRight.distanceGain).toBe(0.55);
  });

  it('tracks multi-source Android stream watch state without clobbering sibling views', () => {
    const setStreamWatchState = vi.fn();
    const win = window as Window & { CakmaAndroidBridge?: { setStreamWatchState: typeof setStreamWatchState } };
    win.CakmaAndroidBridge = { setStreamWatchState };

    expect(isAutoPipEnabled()).toBe(true);
    setAutoPipEnabled(false);
    expect(isAutoPipEnabled()).toBe(false);
    expect(setStreamWatchState).toHaveBeenLastCalledWith(false, false);

    setAutoPipEnabled(true);
    syncAndroidStreamWatchState(true, 'voice-room');
    expect(setStreamWatchState).toHaveBeenLastCalledWith(true, true);

    // Idle direct-call reporting false must NOT clear active voice-room watching
    syncAndroidStreamWatchState(false, 'direct-call');
    expect(setStreamWatchState).toHaveBeenLastCalledWith(true, true);

    syncAndroidStreamWatchState(false, 'voice-room');
    expect(setStreamWatchState).toHaveBeenLastCalledWith(false, true);

    delete win.CakmaAndroidBridge;
  });
});
