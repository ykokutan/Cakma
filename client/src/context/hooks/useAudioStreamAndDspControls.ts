import { useCallback, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type { User } from '../../types';
import { setVoiceMicVolume } from '../VoiceMetricsContext';
import type { AudioWorkletTelemetry } from '../VoiceContext';
import {
  buildVoiceFxGraph,
  normalizeVoiceFxPreset,
  type VoiceFxPreset,
} from '../../utils/voiceFxChain';
import { appToast } from '../../utils/appDialogs';
import type { IceRecoveryController } from '../../utils/webrtcIceRecovery';
import { useAudioE2eeAndEqControls } from './useAudioE2eeAndEqControls';
import type { LiveKitRoomHandle } from './useSocketCoreState';
import {
  NOISE_DSP_PROFILE_CONFIGS,
  loadRnnoiseWasmBinary,
  normalizeNoiseDspProfile,
  type NoiseDspProfile,
} from '../../utils/noiseDspProfiles';

interface UseAudioStreamAndDspControlsParams {
  socket: Socket | null;
  currentUser: User | null;
  onlineUsers: User[];
  connectedVoiceChannelId: string | null;
  connectedVoiceChannelIdRef: MutableRefObject<string | null>;
  isMuted: boolean;
  isDeafened: boolean;
  outputVolume: number;
  setOutputVolumeState: Dispatch<SetStateAction<number>>;
  setIsSpeaking: Dispatch<SetStateAction<boolean>>;
  setVoiceTransportMode: Dispatch<SetStateAction<'p2p' | 'sfu'>>;
  resetVoiceMediaState: () => void;
  setLocalDirectCameraStream: Dispatch<SetStateAction<MediaStream | null>>;
  localStreamRef: MutableRefObject<MediaStream | null>;
  screenStreamRef: MutableRefObject<MediaStream | null>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  peerIceRecoveryRef: MutableRefObject<Map<string, IceRecoveryController>>;
  livekitRoomRef: MutableRefObject<LiveKitRoomHandle | null>;
  livekitScreenTracksRef: MutableRefObject<Array<{ track?: MediaStreamTrack }>>;
  screenAudioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  remoteDataChannelsRef: MutableRefObject<Map<string, { control?: RTCDataChannel; move?: RTCDataChannel }>>;
  userVolumes: Record<string, number>;
  userLocalMutes: Record<string, boolean>;
  audioPipeline: {
    selectedInputDeviceId: string;
    setSelectedInputDeviceIdState: Dispatch<SetStateAction<string>>;
    selectedOutputDeviceId: string;
    setSelectedOutputDeviceIdState: Dispatch<SetStateAction<string>>;
    noiseSuppression: boolean;
    setNoiseSuppressionState: Dispatch<SetStateAction<boolean>>;
    echoCancellation: boolean;
    setEchoCancellationState: Dispatch<SetStateAction<boolean>>;
    autoGainControl: boolean;
    setAutoGainControlState: Dispatch<SetStateAction<boolean>>;
    studioAudioDsp: boolean;
    setStudioAudioDspState: Dispatch<SetStateAction<boolean>>;
    voiceGateDb: number;
    setVoiceGateDbState: Dispatch<SetStateAction<number>>;
    noiseAggressiveness: number;
    setNoiseAggressivenessState: Dispatch<SetStateAction<number>>;
    noiseProfile: NoiseDspProfile;
    setNoiseProfileState: Dispatch<SetStateAction<NoiseDspProfile>>;
    voiceFxPreset: VoiceFxPreset;
    setVoiceFxPresetState: Dispatch<SetStateAction<VoiceFxPreset>>;
    voiceFxPresetRef: MutableRefObject<VoiceFxPreset>;
    voiceFxGraphRef: MutableRefObject<{ input: AudioNode; output: AudioNode; dispose: () => void } | null>;
    setLiveAudioTelemetry: Dispatch<SetStateAction<AudioWorkletTelemetry>>;
    audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
    audioContextRef: MutableRefObject<AudioContext | null>;
    analyserRef: MutableRefObject<AnalyserNode | null>;
    gainNodeRef: MutableRefObject<GainNode | null>;
    animationFrameRef: MutableRefObject<number | null>;
    micTestAudioRef: MutableRefObject<HTMLAudioElement | null>;
  };
}

export function useAudioStreamAndDspControls({
  socket,
  currentUser,
  onlineUsers,
  connectedVoiceChannelId,
  connectedVoiceChannelIdRef,
  isMuted,
  isDeafened,
  outputVolume,
  setOutputVolumeState,
  setIsSpeaking,
  setVoiceTransportMode,
  resetVoiceMediaState,
  setLocalDirectCameraStream,
  localStreamRef,
  screenStreamRef,
  peerConnectionsRef,
  peerIceRecoveryRef,
  livekitRoomRef,
  livekitScreenTracksRef,
  screenAudioElementsRef,
  remoteDataChannelsRef,
  userVolumes,
  userLocalMutes,
  audioPipeline,
}: UseAudioStreamAndDspControlsParams) {
  const {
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
    setVoiceFxPresetState,
    voiceFxPresetRef,
    voiceFxGraphRef,
    setLiveAudioTelemetry,
    audioElementsRef,
    audioContextRef,
    analyserRef,
    gainNodeRef,
    animationFrameRef,
    micTestAudioRef,
  } = audioPipeline;

  const [aiNoiseSuppression, setAiNoiseSuppressionState] = useState<boolean>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_aiNoiseSuppression') : null;
    return val !== null ? val === 'true' : true;
  });
  const [activeMeetingNotesBanner, setActiveMeetingNotesBanner] = useState<{
    channelId: string;
    active: boolean;
    startedBy: string;
    startedAt: string;
  } | null>(null);
  const noiseWorkletNodeRef = useRef<AudioWorkletNode | null>(null);
  const noiseWorkletLoadedCtxRef = useRef<WeakSet<AudioContext>>(new WeakSet());
  const rnnoiseWorkletLoadedCtxRef = useRef<WeakSet<AudioContext>>(new WeakSet());
  const activeNoiseProfileRef = useRef<NoiseDspProfile>(noiseProfile);
  const processedStreamRef = useRef<MediaStream | null>(null);
  const [inputSensitivity, setInputSensitivityState] = useState<number>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_inputSensitivity') : null;
    return val !== null ? Number(val) : 25;
  });
  const [inputVolume, setInputVolumeState] = useState<number>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_inputVolume') : null;
    return val !== null ? Number(val) : 100;
  });
  const [isMicTesting, setIsMicTesting] = useState<boolean>(false);
  const [micVolumeLevel] = useState<number>(0);

  const setInputSensitivity = (val: number) => {
    setInputSensitivityState(val);
    try {
      localStorage.setItem('dsp_inputSensitivity', String(val));
    } catch {}
  };

  const getLocalAudioStream = async (forceNew: boolean = false): Promise<MediaStream | null> => {
    if (localStreamRef.current && !forceNew) {
      return processedStreamRef.current || localStreamRef.current;
    }

    if (processedStreamRef.current) {
      processedStreamRef.current.getTracks().forEach((t) => t.stop());
      processedStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const isTauriDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
      appToast(
        isTauriDesktop
          ? 'Mikrofon erişimi alınamadı. macOS/sistem gizlilik ayarlarından Çakma uygulamasına Mikrofon izni verildiğini kontrol edin ve uygulamayı yeniden başlatın.'
          : 'Mikrofon erişimi için güvenli bağlantı (HTTPS veya localhost) gereklidir. Tarayıcınız HTTP üzerinden mikrofon iznine izin vermiyor.',
        'error'
      );
      return null;
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: {
          deviceId: selectedInputDeviceId ? { exact: selectedInputDeviceId } : undefined,
          echoCancellation,
          noiseSuppression,
          autoGainControl,
          sampleRate: { ideal: 48000 },
          channelCount: { ideal: 2 },
          latency: { ideal: 0.01 },
        } as MediaTrackConstraints,
        video: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localStreamRef.current = stream;
      let outboundStream: MediaStream = stream;

      try {
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!;
          audioContextRef.current = new AudioCtx({ sampleRate: 48000, latencyHint: 'interactive' });
        }

        const ctx = audioContextRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyserRef.current = analyser;

        const gainNode = ctx.createGain();
        gainNode.gain.value = inputVolume / 100;
        gainNodeRef.current = gainNode;

        const source = ctx.createMediaStreamSource(stream);
        voiceFxGraphRef.current?.dispose();
        voiceFxGraphRef.current = null;
        const activeFx = voiceFxPresetRef.current;

        if (studioAudioDsp || activeFx !== 'none') {
          let lastStage: AudioNode = source;
          if (studioAudioDsp) {
            const highPass = ctx.createBiquadFilter();
            highPass.type = 'highpass';
            highPass.frequency.value = 80;
            highPass.Q.value = 0.707;

            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -24;
            compressor.knee.value = 18;
            compressor.ratio.value = 4;
            compressor.attack.value = 0.003;
            compressor.release.value = 0.15;

            source.connect(highPass);
            lastStage = highPass;
            if (aiNoiseSuppression && ctx.audioWorklet) {
              let attachedRnnoise = false;
              const activeProfileNow = activeNoiseProfileRef.current;
              if (activeProfileNow === 'rnnoise_ai') {
                try {
                  if (!rnnoiseWorkletLoadedCtxRef.current.has(ctx)) {
                    await ctx.audioWorklet.addModule('/rnnoise-worklet.js');
                    rnnoiseWorkletLoadedCtxRef.current.add(ctx);
                  }
                  const wasmBytes = (await loadRnnoiseWasmBinary()).slice(0);
                  const rnNode = new AudioWorkletNode(ctx, 'rnnoise-noise-suppressor');
                  rnNode.port.postMessage({ type: 'wasm', wasmBinary: wasmBytes }, [wasmBytes]);
                  rnNode.port.onmessage = (ev) => {
                    const msg = ev?.data;
                    if (msg && msg.type === 'telemetry') {
                      setLiveAudioTelemetry({
                        db: Number(msg.outputDb) || -72,
                        noiseFloorDb: -60,
                        gateOpen: Boolean(msg.vadSpeech),
                        gainReductionDb: Number(msg.noiseReductionDb) || 0,
                      });
                    }
                  };
                  noiseWorkletNodeRef.current = rnNode;
                  lastStage.connect(rnNode);
                  lastStage = rnNode;
                  attachedRnnoise = true;
                } catch (rnErr) {
                  console.warn('RNNoise WASM Worklet yüklenemedi, spektral DSP yedeğine geçiliyor:', rnErr);
                }
              }

              if (!attachedRnnoise) {
                try {
                  if (!noiseWorkletLoadedCtxRef.current.has(ctx)) {
                    await ctx.audioWorklet.addModule('/noise-suppressor-worklet.js');
                    noiseWorkletLoadedCtxRef.current.add(ctx);
                  }
                  const workletNode = new AudioWorkletNode(ctx, 'spectral-noise-suppressor');
                  const fallbackProfile: NoiseDspProfile =
                    activeProfileNow === 'rnnoise_ai' ? 'voice_isolation' : activeProfileNow;
                  const profileCfg = NOISE_DSP_PROFILE_CONFIGS[fallbackProfile];
                  workletNode.port.postMessage({
                    enabled: true,
                    profile: fallbackProfile,
                    aggressiveness: noiseAggressiveness,
                    minGainFloor: profileCfg.minGainFloor,
                    speechBias: profileCfg.speechBias,
                    hangoverFrames: profileCfg.hangoverFrames,
                    highBandBoost: profileCfg.highBandBoost,
                    voiceGateDb,
                  });
                  workletNode.port.onmessage = (ev) => {
                    const msg = ev?.data;
                    if (msg && msg.type === 'level') {
                      const bands = msg.bandSuppression;
                      setLiveAudioTelemetry({
                        db: Number(msg.db) || -90,
                        noiseFloorDb: Number(msg.noiseFloorDb) || -60,
                        gateOpen: Boolean(msg.gateOpen),
                        gainReductionDb: Number(msg.gainReductionDb) || 0,
                        bandSuppression:
                          bands &&
                          typeof bands.low === 'number' &&
                          typeof bands.mid === 'number' &&
                          typeof bands.high === 'number'
                            ? {
                                low: Number(bands.low) || 0,
                                mid: Number(bands.mid) || 0,
                                high: Number(bands.high) || 0,
                              }
                            : undefined,
                      });
                    }
                  };
                  noiseWorkletNodeRef.current = workletNode;
                  lastStage.connect(workletNode);
                  lastStage = workletNode;
                } catch (workletErr) {
                  console.warn('Spectral Noise Suppressor Worklet yüklenemedi, standart DSP ile devam ediliyor:', workletErr);
                }
              }
            }
            lastStage.connect(compressor);
            lastStage = compressor;
          }

          if (activeFx !== 'none') {
            const fxGraph = buildVoiceFxGraph(ctx, activeFx);
            voiceFxGraphRef.current = fxGraph;
            lastStage.connect(fxGraph.input);
            lastStage = fxGraph.output;
          }

          const dest = ctx.createMediaStreamDestination();
          lastStage.connect(gainNode);
          gainNode.connect(analyser);
          gainNode.connect(dest);
          if (dest.stream.getAudioTracks().length > 0) {
            outboundStream = dest.stream;
            processedStreamRef.current = dest.stream;
          }
        } else {
          source.connect(gainNode);
          gainNode.connect(analyser);
        }

        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }

        const checkVolume = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const average = sum / dataArray.length;
          const normalizedLevel = Math.min(100, Math.round((average / 128) * 100));
          setVoiceMicVolume(normalizedLevel);

          const speakingThreshold = inputSensitivity * 0.7;
          const speakingNow = average > speakingThreshold && !isMuted;

          setIsSpeaking((prev) => {
            if (prev !== speakingNow) {
              socket?.emit('user_speaking', { isSpeaking: speakingNow });
            }
            return speakingNow;
          });

          animationFrameRef.current = requestAnimationFrame(checkVolume);
        };
        checkVolume();
      } catch (err) {
        console.warn('Audio analysis setup warning:', err);
      }

      const newAudioTrack = outboundStream.getAudioTracks()[0];
      for (const pc of peerConnectionsRef.current.values()) {
        const senders = pc.getSenders();
        const audioSender = senders.find((s) => s.track && s.track.kind === 'audio');
        if (audioSender && newAudioTrack) {
          audioSender.replaceTrack(newAudioTrack);
        }
      }

      return outboundStream;
    } catch (err) {
      console.error('Mikrofon erişim izni alınamadı:', err);
      return null;
    }
  };

  const setSelectedInputDeviceId = async (deviceId: string) => {
    setSelectedInputDeviceIdState(deviceId);
    try {
      localStorage.setItem('dsp_inputDeviceId', deviceId);
    } catch {}
    if (localStreamRef.current || connectedVoiceChannelId) {
      await getLocalAudioStream(true);
    }
  };

  const setSelectedOutputDeviceId = async (deviceId: string) => {
    setSelectedOutputDeviceIdState(deviceId);
    try {
      localStorage.setItem('dsp_outputDeviceId', deviceId);
    } catch {}
    audioElementsRef.current.forEach(async (audio) => {
      if ('setSinkId' in audio) {
        try {
          await (audio as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> }).setSinkId(deviceId);
        } catch (e) {
          console.warn('SinkId değiştirilemedi:', e);
        }
      }
    });
  };

  const setNoiseSuppression = async (val: boolean) => {
    setNoiseSuppressionState(val);
    try {
      localStorage.setItem('dsp_noiseSuppression', String(val));
    } catch {}
    if (localStreamRef.current) await getLocalAudioStream(true);
  };

  const setEchoCancellation = async (val: boolean) => {
    setEchoCancellationState(val);
    try {
      localStorage.setItem('dsp_echoCancellation', String(val));
    } catch {}
    if (localStreamRef.current) await getLocalAudioStream(true);
  };

  const setAutoGainControl = async (val: boolean) => {
    setAutoGainControlState(val);
    try {
      localStorage.setItem('dsp_autoGainControl', String(val));
    } catch {}
    if (localStreamRef.current) await getLocalAudioStream(true);
  };

  const setStudioAudioDsp = async (val: boolean) => {
    setStudioAudioDspState(val);
    try {
      localStorage.setItem('dsp_studioAudioDsp', String(val));
    } catch {}
    if (localStreamRef.current) await getLocalAudioStream(true);
  };

  const setAiNoiseSuppression = async (val: boolean) => {
    setAiNoiseSuppressionState(val);
    try {
      localStorage.setItem('dsp_aiNoiseSuppression', String(val));
    } catch {}
    if (noiseWorkletNodeRef.current) {
      try {
        const cfg = NOISE_DSP_PROFILE_CONFIGS[noiseProfile];
        noiseWorkletNodeRef.current.port.postMessage({
          enabled: val,
          profile: noiseProfile,
          aggressiveness: noiseAggressiveness,
          minGainFloor: cfg.minGainFloor,
          speechBias: cfg.speechBias,
          hangoverFrames: cfg.hangoverFrames,
          highBandBoost: cfg.highBandBoost,
          voiceGateDb,
        });
        return;
      } catch {}
    }
    if (localStreamRef.current) await getLocalAudioStream(true);
  };

  const setVoiceGateDb = useCallback(
    (db: number) => {
      const clamped = Math.max(-80, Math.min(-20, Math.round(db)));
      setVoiceGateDbState(clamped);
      try {
        localStorage.setItem('dc_voice_gate_db', String(clamped));
      } catch {}
      try {
        noiseWorkletNodeRef.current?.port.postMessage({ voiceGateDb: clamped });
      } catch {}
    },
    [setVoiceGateDbState]
  );

  const setVoiceFxPreset = useCallback(
    async (preset: VoiceFxPreset) => {
      const normalized = normalizeVoiceFxPreset(preset);
      voiceFxPresetRef.current = normalized;
      setVoiceFxPresetState(normalized);
      try {
        localStorage.setItem('cakma_voice_fx_preset', normalized);
      } catch {}
      if (localStreamRef.current || connectedVoiceChannelId) {
        await getLocalAudioStream(true);
      }
    },
    [connectedVoiceChannelId, setVoiceFxPresetState, voiceFxPresetRef]
  );

  const fetchChannelStreamThumbnails = useCallback(
    (channelId: string) => {
      return new Promise<Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }>>((resolve) => {
        if (!socket || !socket.connected || !channelId) {
          resolve([]);
          return;
        }
        let settled = false;
        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve([]);
        }, 2500);
        socket.emit(
          'get_channel_stream_thumbnails',
          { channelId },
          (res?: { channelId?: string; items?: Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }> }) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve(Array.isArray(res?.items) ? res.items : []);
          }
        );
      });
    },
    [socket]
  );

  const setMeetingNotesState = useCallback(
    (channelId: string, active: boolean) => {
      if (!socket || !socket.connected || !channelId) return;
      socket.emit('voice_meeting_notes_state', { channelId, active });
    },
    [socket]
  );

  const setNoiseAggressiveness = useCallback(
    (val: number) => {
      const clamped = Math.max(0.2, Math.min(1.0, Math.round(val * 100) / 100));
      setNoiseAggressivenessState(clamped);
      try {
        localStorage.setItem('dc_noise_agg', String(clamped));
      } catch {}
      try {
        noiseWorkletNodeRef.current?.port.postMessage({ aggressiveness: clamped });
      } catch {}
    },
    [setNoiseAggressivenessState]
  );

  const setNoiseProfile = useCallback(
    (nextProfile: NoiseDspProfile) => {
      const normalized = normalizeNoiseDspProfile(nextProfile);
      const wasRnnoise = activeNoiseProfileRef.current === 'rnnoise_ai';
      const isRnnoise = normalized === 'rnnoise_ai';
      activeNoiseProfileRef.current = normalized;

      const cfg = NOISE_DSP_PROFILE_CONFIGS[normalized];
      setNoiseProfileState(normalized);
      setNoiseAggressivenessState(cfg.aggressiveness);
      try {
        localStorage.setItem('dc_noise_profile', normalized);
        localStorage.setItem('dc_noise_agg', String(cfg.aggressiveness));
      } catch {}
      if (wasRnnoise !== isRnnoise && localStreamRef.current) {
        void getLocalAudioStream(true);
        return;
      }
      try {
        noiseWorkletNodeRef.current?.port.postMessage({
          profile: normalized,
          aggressiveness: cfg.aggressiveness,
          minGainFloor: cfg.minGainFloor,
          speechBias: cfg.speechBias,
          hangoverFrames: cfg.hangoverFrames,
          highBandBoost: cfg.highBandBoost,
        });
      } catch {}
    },
    [localStreamRef, setNoiseAggressivenessState, setNoiseProfileState]
  );

  const e2eeAndEq = useAudioE2eeAndEqControls({
    currentUser,
    onlineUsers,
    connectedVoiceChannelId,
    connectedVoiceChannelIdRef,
    isDeafened,
    outputVolume,
    setOutputVolumeState,
    setInputVolumeState,
    selectedOutputDeviceId,
    isMicTesting,
    setIsMicTesting,
    setIsSpeaking,
    setVoiceTransportMode,
    setActiveMeetingNotesBanner,
    resetVoiceMediaState,
    setLocalDirectCameraStream,
    getLocalAudioStream,
    userVolumes,
    userLocalMutes,
    localStreamRef,
    screenStreamRef,
    peerConnectionsRef,
    peerIceRecoveryRef,
    livekitRoomRef,
    livekitScreenTracksRef,
    noiseWorkletNodeRef,
    audioElementsRef,
    screenAudioElementsRef,
    remoteDataChannelsRef,
    micTestAudioRef,
    gainNodeRef,
    animationFrameRef,
    voiceFxGraphRef,
    audioContextRef,
  });

  return {
    aiNoiseSuppression,
    setAiNoiseSuppression,
    activeMeetingNotesBanner,
    setActiveMeetingNotesBanner,
    ...e2eeAndEq,
    activeNoiseProfileRef,
    inputSensitivity,
    setInputSensitivity,
    inputVolume,
    outputVolume,
    isMicTesting,
    micVolumeLevel,
    getLocalAudioStream,
    setSelectedInputDeviceId,
    setSelectedOutputDeviceId,
    setNoiseSuppression,
    setEchoCancellation,
    setAutoGainControl,
    setStudioAudioDsp,
    setVoiceGateDb,
    setVoiceFxPreset,
    fetchChannelStreamThumbnails,
    setMeetingNotesState,
    setNoiseAggressiveness,
    setNoiseProfile,
  };
}
