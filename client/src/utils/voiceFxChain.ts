export type VoiceFxPreset = 'none' | 'radio' | 'studio' | 'deep' | 'room';

export interface VoiceFxPresetInfo {
  id: VoiceFxPreset;
  label: string;
  description: string;
}

export const VOICE_FX_PRESETS: VoiceFxPresetInfo[] = [
  { id: 'none', label: 'Doğal', description: 'Efektsiz temiz mikrofon sesi' },
  { id: 'radio', label: 'Radyo Telsizi', description: 'Telsiz band geçiren + hafif doyum' },
  { id: 'studio', label: 'Stüdyo Sıcaklığı', description: 'Podcast / yayın bas & varlık vurgusu' },
  { id: 'deep', label: 'Derin Ses', description: 'Kalın bas gövdesi + yumuşak tiz' },
  { id: 'room', label: 'Akustik Oda', description: 'Hafif doğal oda yansıması' },
];

export function normalizeVoiceFxPreset(raw?: string | null): VoiceFxPreset {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'radio' || clean === 'studio' || clean === 'deep' || clean === 'room') {
    return clean;
  }
  return 'none';
}

function makeSoftClipCurve(amount = 14): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export interface VoiceFxGraphHandle {
  input: AudioNode;
  output: AudioNode;
  dispose: () => void;
}

/**
 * Builds a WebAudio real-time microphone effects chain between DSP output and outbound gain node.
 */
export function buildVoiceFxGraph(ctx: AudioContext, rawPreset?: string | null): VoiceFxGraphHandle {
  const preset = normalizeVoiceFxPreset(rawPreset);
  const input = ctx.createGain();
  const output = ctx.createGain();
  const extraNodes: AudioNode[] = [];

  if (preset === 'radio') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 420;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2650;
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(12);
    shaper.oversample = '2x';
    output.gain.value = 1.12;
    input.connect(hp);
    hp.connect(lp);
    lp.connect(shaper);
    shaper.connect(output);
    extraNodes.push(hp, lp, shaper);
  } else if (preset === 'studio') {
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 140;
    low.gain.value = 3.5;
    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3200;
    presence.Q.value = 1.1;
    presence.gain.value = 2.5;
    input.connect(low);
    low.connect(presence);
    presence.connect(output);
    extraNodes.push(low, presence);
  } else if (preset === 'deep') {
    const bass = ctx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 115;
    bass.gain.value = 6.5;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 240;
    body.gain.value = 3.0;
    const treble = ctx.createBiquadFilter();
    treble.type = 'highshelf';
    treble.frequency.value = 3400;
    treble.gain.value = -3.5;
    input.connect(bass);
    bass.connect(body);
    body.connect(treble);
    treble.connect(output);
    extraNodes.push(bass, body, treble);
  } else if (preset === 'room') {
    const dry = ctx.createGain();
    dry.gain.value = 0.84;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    const d1 = ctx.createDelay(0.2);
    d1.delayTime.value = 0.028;
    const d2 = ctx.createDelay(0.2);
    d2.delayTime.value = 0.055;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2800;
    const fb = ctx.createGain();
    fb.gain.value = 0.22;

    input.connect(dry);
    dry.connect(output);
    input.connect(d1);
    d1.connect(damp);
    damp.connect(d2);
    d2.connect(fb);
    fb.connect(d1);
    damp.connect(wet);
    d2.connect(wet);
    wet.connect(output);
    extraNodes.push(dry, wet, d1, d2, damp, fb);
  } else {
    input.connect(output);
  }

  return {
    input,
    output,
    dispose: () => {
      try {
        input.disconnect();
        output.disconnect();
        extraNodes.forEach((n) => {
          try {
            n.disconnect();
          } catch {}
        });
      } catch {}
    },
  };
}
