import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeNoiseDspProfile, type NoiseDspProfile } from '../../utils/noiseDspProfiles';
import { normalizeVoiceFxPreset, type VoiceFxGraphHandle, type VoiceFxPreset } from '../../utils/voiceFxChain';
import type { AudioWorkletTelemetry } from '../VoiceContext';

export function useAudioDspPipeline() {
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputDeviceId, setSelectedInputDeviceIdState] = useState<string>(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('dsp_inputDeviceId')) || '';
  });
  const [selectedOutputDeviceId, setSelectedOutputDeviceIdState] = useState<string>(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('dsp_outputDeviceId')) || '';
  });
  const [noiseSuppression, setNoiseSuppressionState] = useState<boolean>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_noiseSuppression') : null;
    return val !== null ? val === 'true' : true;
  });
  const [echoCancellation, setEchoCancellationState] = useState<boolean>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_echoCancellation') : null;
    return val !== null ? val === 'true' : true;
  });
  const [autoGainControl, setAutoGainControlState] = useState<boolean>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_autoGainControl') : null;
    return val !== null ? val === 'true' : true;
  });
  const [studioAudioDsp, setStudioAudioDspState] = useState<boolean>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_studioAudioDsp') : null;
    return val !== null ? val === 'true' : true;
  });

  const [voiceGateDb, setVoiceGateDbState] = useState<number>(() => {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('dc_voice_gate_db') : null;
    const num = raw !== null ? Number(raw) : -52;
    return Number.isFinite(num) ? Math.max(-80, Math.min(-20, num)) : -52;
  });
  const [noiseAggressiveness, setNoiseAggressivenessState] = useState<number>(() => {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('dc_noise_agg') : null;
    const num = raw !== null ? Number(raw) : 0.85;
    return Number.isFinite(num) ? Math.max(0.2, Math.min(1.0, num)) : 0.85;
  });
  const [noiseProfile, setNoiseProfileState] = useState<NoiseDspProfile>(() => {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('dc_noise_profile') : null;
    return normalizeNoiseDspProfile(raw);
  });
  const noiseProfileRef = useRef<NoiseDspProfile>(noiseProfile);
  noiseProfileRef.current = noiseProfile;

  const [voiceFxPreset, setVoiceFxPresetState] = useState<VoiceFxPreset>(() => {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('cakma_voice_fx_preset') : null;
    return normalizeVoiceFxPreset(raw);
  });
  const voiceFxPresetRef = useRef<VoiceFxPreset>(voiceFxPreset);
  voiceFxPresetRef.current = voiceFxPreset;
  const voiceFxGraphRef = useRef<VoiceFxGraphHandle | null>(null);

  const [liveAudioTelemetry, setLiveAudioTelemetry] = useState<AudioWorkletTelemetry>({
    db: -90,
    noiseFloorDb: -60,
    gateOpen: false,
    gainReductionDb: 0,
  });

  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const micTestAudioRef = useRef<HTMLAudioElement | null>(null);

  const refreshAudioDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      console.warn(
        'Ses aygıtları: navigator.mediaDevices bu ortamda (güvensiz HTTP bağlamı veya desteklenmeyen tarayıcı) mevcut değil.'
      );
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === 'audioinput');
      const outputs = devices.filter((d) => d.kind === 'audiooutput');

      setAudioInputDevices(inputs);
      setAudioOutputDevices(outputs);

      if (!selectedInputDeviceId && inputs.length > 0) {
        setSelectedInputDeviceIdState(inputs[0].deviceId);
      }
      if (!selectedOutputDeviceId && outputs.length > 0) {
        setSelectedOutputDeviceIdState(outputs[0].deviceId);
      }
    } catch (err) {
      console.warn('Ses aygıtları listelenemedi:', err);
    }
  }, [selectedInputDeviceId, selectedOutputDeviceId]);

  useEffect(() => {
    refreshAudioDevices();
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', refreshAudioDevices);
      return () => {
        navigator.mediaDevices?.removeEventListener?.('devicechange', refreshAudioDevices);
      };
    }
  }, [refreshAudioDevices]);

  return {
    audioInputDevices,
    audioOutputDevices,
    selectedInputDeviceId,
    setSelectedInputDeviceIdState,
    selectedOutputDeviceId,
    setSelectedOutputDeviceIdState,
    noiseSuppression,
    setNoiseSuppressionState,
    echoCancellation,
    setEchoCancellationState,
    autoGainControl,
    setAutoGainControlState,
    studioAudioDsp,
    setStudioAudioDspState,
    voiceGateDb,
    setVoiceGateDbState,
    noiseAggressiveness,
    setNoiseAggressivenessState,
    noiseProfile,
    setNoiseProfileState,
    noiseProfileRef,
    voiceFxPreset,
    setVoiceFxPresetState,
    voiceFxPresetRef,
    voiceFxGraphRef,
    liveAudioTelemetry,
    setLiveAudioTelemetry,
    audioElementsRef,
    audioContextRef,
    analyserRef,
    gainNodeRef,
    animationFrameRef,
    micTestAudioRef,
    refreshAudioDevices,
  };
}
