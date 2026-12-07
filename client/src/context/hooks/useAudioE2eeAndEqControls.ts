import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { User } from '../../types';
import type { AudioWorkletTelemetry } from '../VoiceContext';
import {
  DEFAULT_INTERACTIVE_OVERLAY_HOTKEY,
  INTERACTIVE_OVERLAY_HOTKEY_KEY,
} from '../../utils/gameDetectionRules';
import { resetVoiceMetrics } from '../VoiceMetricsContext';
import type { IceRecoveryController } from '../../utils/webrtcIceRecovery';
import { useRemoteAudioEqNormalizer } from '../../hooks/useRemoteAudioEqNormalizer';
import {
  computeVoiceE2eeFingerprint,
  deriveVoiceE2eeKey,
} from '../../utils/voiceMediaE2ee';

type AudioElementWithSink = HTMLAudioElement & { setSinkId?: (deviceId: string) => Promise<void> };
type ReceiverWithPlayoutDelay = RTCRtpReceiver & { playoutDelayHint?: number };

export interface UseAudioE2eeAndEqControlsParams {
  currentUser: User | null;
  onlineUsers: User[];
  connectedVoiceChannelId: string | null;
  connectedVoiceChannelIdRef: MutableRefObject<string | null>;
  isDeafened: boolean;
  outputVolume: number;
  setOutputVolumeState: Dispatch<SetStateAction<number>>;
  setInputVolumeState: Dispatch<SetStateAction<number>>;
  selectedOutputDeviceId: string;
  isMicTesting: boolean;
  setIsMicTesting: Dispatch<SetStateAction<boolean>>;
  setIsSpeaking: Dispatch<SetStateAction<boolean>>;
  setVoiceTransportMode: Dispatch<SetStateAction<'p2p' | 'sfu'>>;
  setActiveMeetingNotesBanner: Dispatch<
    SetStateAction<{ channelId: string; active: boolean; startedBy: string; startedAt: string } | null>
  >;
  resetVoiceMediaState: () => void;
  setLocalDirectCameraStream: Dispatch<SetStateAction<MediaStream | null>>;
  getLocalAudioStream: (forceNew?: boolean) => Promise<MediaStream | null>;
  userVolumes: Record<string, number>;
  userLocalMutes: Record<string, boolean>;
  localStreamRef: MutableRefObject<MediaStream | null>;
  screenStreamRef: MutableRefObject<MediaStream | null>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  peerIceRecoveryRef: MutableRefObject<Map<string, IceRecoveryController>>;
  livekitRoomRef: MutableRefObject<{
    localParticipant: { unpublishTrack: (track: MediaStreamTrack) => void };
    disconnect: () => void;
  } | null>;
  livekitScreenTracksRef: MutableRefObject<Array<{ track?: MediaStreamTrack }>>;
  noiseWorkletNodeRef: MutableRefObject<AudioWorkletNode | null>;
  audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  screenAudioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  remoteDataChannelsRef: MutableRefObject<Map<string, { control?: RTCDataChannel; move?: RTCDataChannel }>>;
  micTestAudioRef: MutableRefObject<HTMLAudioElement | null>;
  gainNodeRef: MutableRefObject<GainNode | null>;
  animationFrameRef: MutableRefObject<number | null>;
  voiceFxGraphRef: MutableRefObject<{ input: AudioNode; output: AudioNode; dispose: () => void } | null>;
  audioContextRef: MutableRefObject<AudioContext | null>;
  setLiveAudioTelemetry?: Dispatch<SetStateAction<AudioWorkletTelemetry>>;
}

export function useAudioE2eeAndEqControls({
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
}: UseAudioE2eeAndEqControlsParams) {
  const [voiceE2eeEnabled, setVoiceE2eeEnabled] = useState(false);
  const [sfuE2eeActive, setSfuE2eeActive] = useState(false);
  const [voiceE2eePassphrase, setVoiceE2eePassphrase] = useState('');
  const voiceE2eeEnabledRef = useRef(false);
  voiceE2eeEnabledRef.current = voiceE2eeEnabled;
  const voiceE2eePassphraseRef = useRef('');
  voiceE2eePassphraseRef.current = voiceE2eePassphrase;
  const [voiceE2eeFingerprint, setVoiceE2eeFingerprint] = useState<string | null>(null);
  const voiceE2eeKeyRef = useRef<CryptoKey | null>(null);

  const [globalMuteShortcut, setGlobalMuteShortcutState] = useState<string>(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('dc_global_mute_shortcut')) || 'Ctrl+Shift+M';
  });
  const [globalDeafenShortcut, setGlobalDeafenShortcutState] = useState<string>(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('dc_global_deafen_shortcut')) || 'Ctrl+Shift+D';
  });
  const [soundboardShortcut, setSoundboardShortcutState] = useState<string>(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('dc_soundboard_shortcut')) || 'Ctrl+Shift+B';
  });
  const [interactiveOverlayShortcut, setInteractiveOverlayShortcutState] = useState<string>(() => {
    return (
      (typeof window !== 'undefined' && localStorage.getItem(INTERACTIVE_OVERLAY_HOTKEY_KEY)) ||
      DEFAULT_INTERACTIVE_OVERLAY_HOTKEY
    );
  });
  const [lowLatencyAudio, setLowLatencyAudioState] = useState<boolean>(() => {
    const val = typeof window !== 'undefined' ? localStorage.getItem('dsp_lowLatencyAudio') : null;
    return val !== null ? val === 'true' : true;
  });

  const setVoiceE2eeConfig = useCallback(
    async (enabled: boolean, passphrase: string) => {
      const cleanPass = String(passphrase || '').trim();
      if (!enabled || !cleanPass) {
        voiceE2eeKeyRef.current = null;
        setVoiceE2eeEnabled(false);
        setVoiceE2eePassphrase('');
        setVoiceE2eeFingerprint(null);
        return;
      }
      const scope = connectedVoiceChannelIdRef.current || 'global-voice';
      try {
        const [key, fp] = await Promise.all([
          deriveVoiceE2eeKey(cleanPass, scope),
          computeVoiceE2eeFingerprint(cleanPass, scope),
        ]);
        voiceE2eeKeyRef.current = key;
        setVoiceE2eeEnabled(true);
        setVoiceE2eePassphrase(cleanPass);
        setVoiceE2eeFingerprint(fp);
      } catch {
        voiceE2eeKeyRef.current = null;
        setVoiceE2eeEnabled(false);
      }
    },
    [connectedVoiceChannelIdRef]
  );

  useEffect(() => {
    if (!voiceE2eeEnabled || !voiceE2eePassphrase) {
      voiceE2eeKeyRef.current = null;
      setVoiceE2eeFingerprint(null);
      return;
    }
    const scope = connectedVoiceChannelId || 'global-voice';
    let cancelled = false;
    Promise.all([
      deriveVoiceE2eeKey(voiceE2eePassphrase, scope),
      computeVoiceE2eeFingerprint(voiceE2eePassphrase, scope),
    ])
      .then(([key, fp]) => {
        if (cancelled) return;
        voiceE2eeKeyRef.current = key;
        setVoiceE2eeFingerprint(fp);
      })
      .catch(() => {
        if (!cancelled) voiceE2eeKeyRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [voiceE2eeEnabled, voiceE2eePassphrase, connectedVoiceChannelId]);

  const setGlobalMuteShortcut = useCallback((key: string) => {
    setGlobalMuteShortcutState(key);
    try {
      localStorage.setItem('dc_global_mute_shortcut', key);
    } catch {}
  }, []);

  const setGlobalDeafenShortcut = useCallback((key: string) => {
    setGlobalDeafenShortcutState(key);
    try {
      localStorage.setItem('dc_global_deafen_shortcut', key);
    } catch {}
  }, []);

  const setSoundboardShortcut = useCallback((key: string) => {
    setSoundboardShortcutState(key);
    try {
      localStorage.setItem('dc_soundboard_shortcut', key);
    } catch {}
  }, []);

  const setInteractiveOverlayShortcut = useCallback((key: string) => {
    setInteractiveOverlayShortcutState(key);
    try {
      localStorage.setItem(INTERACTIVE_OVERLAY_HOTKEY_KEY, key);
    } catch {}
  }, []);

  const setLowLatencyAudio = (val: boolean) => {
    setLowLatencyAudioState(val);
    try {
      localStorage.setItem('dsp_lowLatencyAudio', String(val));
    } catch {}
    for (const pc of peerConnectionsRef.current.values()) {
      for (const receiver of pc.getReceivers()) {
        const delayReceiver = receiver as ReceiverWithPlayoutDelay;
        if (receiver.track?.kind === 'audio' && 'playoutDelayHint' in delayReceiver) {
          try {
            delayReceiver.playoutDelayHint = val ? 0.02 : 0.08;
          } catch {}
        }
      }
    }
  };

  const {
    userAudioEq,
    userAudioEqRef,
    setUserAudioEqState,
    setUserAudioEq,
    globalLoudnessNormalize,
    globalLoudnessNormalizeRef,
    setGlobalLoudnessNormalize,
    spatialAudioEnabled,
    spatialPositions,
    setSpatialAudioEnabled,
    setPeerSpatialPosition,
    autoArrangeSpatialPositions,
    applyRemoteAudioEq,
    disposeRemoteAudioEqChain,
    disposeAllRemoteAudioEqChains,
  } = useRemoteAudioEqNormalizer({
    audioElementsRef,
    outputVolume,
    isDeafened,
    userVolumes,
    userLocalMutes,
  });

  const spatialAudioEnabledRef = useRef(spatialAudioEnabled);
  spatialAudioEnabledRef.current = spatialAudioEnabled;
  const spatialPositionsRef = useRef(spatialPositions);
  spatialPositionsRef.current = spatialPositions;

  useEffect(() => {
    if (!spatialAudioEnabled || !connectedVoiceChannelId) return;
    const myId = currentUser?.id;
    const roomPeers = onlineUsers
      .filter((u) => u.currentVoiceChannelId === connectedVoiceChannelId && u.id !== myId)
      .map((u) => u.id);
    if (roomPeers.length === 0) return;
    const hasMissing = roomPeers.some((id) => !spatialPositionsRef.current[id]);
    if (hasMissing) {
      autoArrangeSpatialPositions(roomPeers);
    }
  }, [spatialAudioEnabled, connectedVoiceChannelId, onlineUsers, currentUser?.id, autoArrangeSpatialPositions]);

  const setInputVolume = (val: number) => {
    setInputVolumeState(val);
    try {
      localStorage.setItem('dsp_inputVolume', String(val));
    } catch {}
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = val / 100;
    }
  };

  const setOutputVolume = (val: number) => {
    setOutputVolumeState(val);
    try {
      localStorage.setItem('dsp_outputVolume', String(val));
    } catch {}
    audioElementsRef.current.forEach((audio) => {
      audio.volume = Math.min(1, Math.max(0, val / 100));
    });
  };

  const toggleMicTest = async () => {
    if (isMicTesting) {
      if (micTestAudioRef.current) {
        micTestAudioRef.current.pause();
        micTestAudioRef.current.srcObject = null;
        micTestAudioRef.current.remove();
        micTestAudioRef.current = null;
      }
      setIsMicTesting(false);
    } else {
      const stream = await getLocalAudioStream();
      if (!stream) return;

      const audio = new Audio() as AudioElementWithSink;
      if (typeof audio.setSinkId === 'function' && selectedOutputDeviceId) {
        try {
          await audio.setSinkId(selectedOutputDeviceId);
        } catch {}
      }
      audio.srcObject = stream;
      audio.volume = Math.min(1, outputVolume / 100);
      audio.play().catch((e) => console.warn(e));
      micTestAudioRef.current = audio;
      setIsMicTesting(true);
    }
  };

  const cleanupWebRTC = useCallback(() => {
    peerIceRecoveryRef.current.forEach((ctrl) => ctrl.dispose());
    peerIceRecoveryRef.current.clear();
    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();

    if (livekitRoomRef.current) {
      for (const pub of livekitScreenTracksRef.current) {
        try {
          if (pub?.track) livekitRoomRef.current.localParticipant.unpublishTrack(pub.track);
        } catch {}
      }
      livekitScreenTracksRef.current = [];
      try {
        livekitRoomRef.current.disconnect();
      } catch {}
      livekitRoomRef.current = null;
    }
    noiseWorkletNodeRef.current = null;
    resetVoiceMetrics();
    setVoiceTransportMode('p2p');

    audioElementsRef.current.forEach((audio) => {
      audio.srcObject = null;
      audio.remove();
    });
    audioElementsRef.current.clear();
    screenAudioElementsRef.current.forEach((audio) => {
      audio.srcObject = null;
      audio.remove();
    });
    screenAudioElementsRef.current.clear();
    remoteDataChannelsRef.current.forEach((chs) => {
      try {
        chs.control?.close();
      } catch {}
      try {
        chs.move?.close();
      } catch {}
    });
    remoteDataChannelsRef.current.clear();
    disposeAllRemoteAudioEqChains();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }
    resetVoiceMediaState();
    setLocalDirectCameraStream(null);

    if (micTestAudioRef.current) {
      micTestAudioRef.current.pause();
      micTestAudioRef.current.srcObject = null;
      micTestAudioRef.current.remove();
      micTestAudioRef.current = null;
      setIsMicTesting(false);
    }

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (voiceFxGraphRef.current) {
      voiceFxGraphRef.current.dispose();
      voiceFxGraphRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setActiveMeetingNotesBanner(null);
    setIsSpeaking(false);
  }, []);

  return {
    voiceE2eeEnabled,
    voiceE2eeEnabledRef,
    sfuE2eeActive,
    setSfuE2eeActive,
    voiceE2eePassphraseRef,
    voiceE2eeFingerprint,
    voiceE2eeKeyRef,
    setVoiceE2eeConfig,
    globalMuteShortcut,
    setGlobalMuteShortcut,
    globalDeafenShortcut,
    setGlobalDeafenShortcut,
    soundboardShortcut,
    setSoundboardShortcut,
    interactiveOverlayShortcut,
    setInteractiveOverlayShortcut,
    lowLatencyAudio,
    setLowLatencyAudio,
    userAudioEq,
    userAudioEqRef,
    setUserAudioEqState,
    setUserAudioEq,
    globalLoudnessNormalize,
    globalLoudnessNormalizeRef,
    setGlobalLoudnessNormalize,
    spatialAudioEnabled,
    spatialAudioEnabledRef,
    spatialPositions,
    spatialPositionsRef,
    setSpatialAudioEnabled,
    setPeerSpatialPosition,
    autoArrangeSpatialPositions,
    applyRemoteAudioEq,
    disposeRemoteAudioEqChain,
    setInputVolume,
    setOutputVolume,
    toggleMicTest,
    cleanupWebRTC,
  };
}
