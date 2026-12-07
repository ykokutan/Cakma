import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { Socket } from 'socket.io-client';
import type { MemberLevelData, MiniGameState, Server, WatchTogetherState } from '../../types';
import {
  createBlurredWebcamStream,
  loadSavedCustomBgImage,
  normalizeVirtualBgMode,
  BlurredWebcamController,
  type VirtualBgMode,
} from '../../utils/cameraBlur';
import { requestDesktopNotificationPermission, type SoundPackType } from '../../utils/tsSoundEffects';
import { appToast } from '../../utils/appDialogs';

interface UseVoiceRecordingWebcamAndEqParams {
  socket: Socket | null;
  audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  isDeafened: boolean;
  outputVolume: number;
  localStreamRef: MutableRefObject<MediaStream | null>;
  activeServerRef: MutableRefObject<Server | null>;
  screenStreamRef: MutableRefObject<MediaStream | null>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
}

export function useVoiceRecordingWebcamAndEq({
  socket,
  audioElementsRef,
  isDeafened,
  outputVolume,
  localStreamRef,
  activeServerRef,
  screenStreamRef,
  peerConnectionsRef,
}: UseVoiceRecordingWebcamAndEqParams) {
  const [userVolumes, setUserVolumes] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem('dc_user_volumes');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [userLocalMutes, setUserLocalMutes] = useState<Record<string, boolean>>({});
  const userVolumesRef = useRef<Record<string, number>>(userVolumes);
  userVolumesRef.current = userVolumes;
  const userLocalMutesRef = useRef<Record<string, boolean>>(userLocalMutes);
  userLocalMutesRef.current = userLocalMutes;
  const isDeafenedRef = useRef<boolean>(isDeafened);
  isDeafenedRef.current = isDeafened;
  const outputVolumeRef = useRef<number>(outputVolume);
  outputVolumeRef.current = outputVolume;

  const setUserVolume = useCallback(
    (userId: string, volume: number) => {
      setUserVolumes((prev) => {
        const next = { ...prev, [userId]: volume };
        try {
          localStorage.setItem('dc_user_volumes', JSON.stringify(next));
        } catch {}
        return next;
      });

      const audio = audioElementsRef.current.get(userId);
      if (audio) {
        const isLocallyMuted = userLocalMutes[userId] ?? false;
        audio.muted = isDeafened || isLocallyMuted;
        audio.volume = Math.min(1, Math.max(0, (outputVolume / 100) * (volume / 100)));
      }
    },
    [audioElementsRef, isDeafened, outputVolume, userLocalMutes]
  );

  const toggleUserLocalMute = useCallback(
    (userId: string) => {
      setUserLocalMutes((prev) => {
        const nextMuted = !prev[userId];
        const next = { ...prev, [userId]: nextMuted };
        const audio = audioElementsRef.current.get(userId);
        if (audio) {
          audio.muted = isDeafened || nextMuted;
        }
        return next;
      });
    },
    [audioElementsRef, isDeafened]
  );

  const [isVoiceRecording, setIsVoiceRecording] = useState<boolean>(false);
  const [voiceRecordingSeconds, setVoiceRecordingSeconds] = useState<number>(0);
  const voiceMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceRecordingChunksRef = useRef<Blob[]>([]);
  const voiceRecordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startVoiceRecording = useCallback(async () => {
    try {
      const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!;
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();

      if (localStreamRef.current && localStreamRef.current.getAudioTracks().length > 0) {
        try {
          const localSource = ctx.createMediaStreamSource(localStreamRef.current);
          localSource.connect(dest);
        } catch {}
      }

      audioElementsRef.current.forEach((audioEl) => {
        if (audioEl.srcObject && (audioEl.srcObject as MediaStream).getAudioTracks().length > 0) {
          try {
            const remoteSource = ctx.createMediaStreamSource(audioEl.srcObject as MediaStream);
            remoteSource.connect(dest);
          } catch {}
        }
      });

      const mimeType =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm';

      const recorder = new MediaRecorder(dest.stream, { mimeType });
      voiceRecordingChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          voiceRecordingChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(voiceRecordingChunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        const channelName = activeServerRef.current?.name || 'ses-odasi';
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        a.download = `Oda-Kaydi-${channelName}-${timestamp}.webm`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
        }, 100);
      };

      recorder.start(1000);
      voiceMediaRecorderRef.current = recorder;
      setIsVoiceRecording(true);
      setVoiceRecordingSeconds(0);

      voiceRecordingTimerRef.current = setInterval(() => {
        setVoiceRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: unknown) {
      appToast('Ses kaydı başlatılamadı: ' + (err instanceof Error ? err.message : String(err)), 'error');
    }
  }, [activeServerRef, audioElementsRef, localStreamRef]);

  const stopVoiceRecording = useCallback(() => {
    if (voiceMediaRecorderRef.current && voiceMediaRecorderRef.current.state !== 'inactive') {
      voiceMediaRecorderRef.current.stop();
    }
    if (voiceRecordingTimerRef.current) {
      clearInterval(voiceRecordingTimerRef.current);
      voiceRecordingTimerRef.current = null;
    }
    setIsVoiceRecording(false);
  }, []);

  const [isWebcamActive, setIsWebcamActive] = useState<boolean>(false);
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const rawWebcamStreamRef = useRef<MediaStream | null>(null);
  const webcamBlurCtrlRef = useRef<BlurredWebcamController | null>(null);
  const [webcamBgMode, setWebcamBgModeState] = useState<VirtualBgMode>(() => {
    try {
      const savedMode = localStorage.getItem('cakma_webcam_vbg_mode');
      if (savedMode) return normalizeVirtualBgMode(savedMode);
      return localStorage.getItem('cakma_webcam_blur') === 'true' ? 'blur-soft' : 'none';
    } catch {
      return 'none';
    }
  });
  const webcamBgModeRef = useRef<VirtualBgMode>(webcamBgMode);
  webcamBgModeRef.current = webcamBgMode;
  const webcamBlurEnabled = webcamBgMode !== 'none';
  const webcamBlurEnabledRef = useRef<boolean>(webcamBlurEnabled);
  webcamBlurEnabledRef.current = webcamBlurEnabled;
  const [remoteWebcamUserIds, setRemoteWebcamUserIds] = useState<string[]>([]);

  const replaceOutboundWebcamTrack = useCallback(
    (nextTrack: MediaStreamTrack | null, nextStream: MediaStream) => {
      const screenVideoTrack = screenStreamRef.current?.getVideoTracks?.()[0];
      for (const pc of peerConnectionsRef.current.values()) {
        const senders = pc.getSenders();
        const camSender = senders.find((s) => s.track && s.track.kind === 'video' && s.track !== screenVideoTrack);
        if (camSender && nextTrack) {
          camSender.replaceTrack(nextTrack).catch(() => {});
        } else if (!camSender && nextTrack) {
          pc.addTrack(nextTrack, nextStream);
        }
      }
    },
    [peerConnectionsRef, screenStreamRef]
  );

  const setWebcamBgMode = useCallback(
    (nextMode: VirtualBgMode) => {
      setWebcamBgModeState(nextMode);
      try {
        localStorage.setItem('cakma_webcam_vbg_mode', nextMode);
        localStorage.setItem('cakma_webcam_blur', nextMode === 'none' ? 'false' : 'true');
      } catch {}
      const rawStream = rawWebcamStreamRef.current;
      if (!rawStream) return;
      if (nextMode === 'none') {
        if (webcamBlurCtrlRef.current) {
          webcamBlurCtrlRef.current.stop();
          webcamBlurCtrlRef.current = null;
        }
        webcamStreamRef.current = rawStream;
        setWebcamStream(rawStream);
        replaceOutboundWebcamTrack(rawStream.getVideoTracks()[0] || null, rawStream);
      } else {
        let ctrl = webcamBlurCtrlRef.current;
        if (!ctrl) {
          ctrl = createBlurredWebcamStream(rawStream, nextMode, loadSavedCustomBgImage());
          webcamBlurCtrlRef.current = ctrl;
        } else {
          ctrl.setBackgroundImage(loadSavedCustomBgImage());
          ctrl.setMode(nextMode);
        }
        webcamStreamRef.current = ctrl.stream;
        setWebcamStream(ctrl.stream);
        replaceOutboundWebcamTrack(ctrl.stream.getVideoTracks()[0] || null, ctrl.stream);
      }
    },
    [replaceOutboundWebcamTrack]
  );

  const toggleWebcam = useCallback(async () => {
    if (isWebcamActive) {
      if (webcamBlurCtrlRef.current) {
        webcamBlurCtrlRef.current.stop();
        webcamBlurCtrlRef.current = null;
      }
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach((t) => t.stop());
        webcamStreamRef.current = null;
      }
      if (rawWebcamStreamRef.current) {
        rawWebcamStreamRef.current.getTracks().forEach((t) => t.stop());
        rawWebcamStreamRef.current = null;
      }
      setWebcamStream(null);
      setIsWebcamActive(false);
      socket?.emit('webcam_state_update', { active: false });

      const screenVideoTrack = screenStreamRef.current?.getVideoTracks?.()[0];
      for (const pc of peerConnectionsRef.current.values()) {
        const senders = pc.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === 'video' && s.track !== screenVideoTrack);
        if (videoSender) {
          pc.removeTrack(videoSender);
        }
      }
    } else {
      try {
        const rawStream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, frameRate: 24 },
        });
        rawWebcamStreamRef.current = rawStream;
        let outStream = rawStream;
        if (webcamBgModeRef.current !== 'none') {
          const ctrl = createBlurredWebcamStream(rawStream, webcamBgModeRef.current);
          webcamBlurCtrlRef.current = ctrl;
          outStream = ctrl.stream;
        }
        webcamStreamRef.current = outStream;
        setWebcamStream(outStream);
        setIsWebcamActive(true);
        socket?.emit('webcam_state_update', { active: true });

        const videoTrack = outStream.getVideoTracks()[0];
        if (videoTrack) {
          replaceOutboundWebcamTrack(videoTrack, outStream);
        }
      } catch {
        appToast('Kamera açılamadı. Lütfen kamera erişim izinlerinizi kontrol edin.', 'error');
      }
    }
  }, [isWebcamActive, peerConnectionsRef, replaceOutboundWebcamTrack, screenStreamRef, socket]);

  const toggleWebcamBlur = useCallback(() => {
    setWebcamBgMode(webcamBgModeRef.current === 'none' ? 'blur-soft' : 'none');
  }, [setWebcamBgMode]);

  const [isPrioritySpeakerActive, setIsPrioritySpeakerActive] = useState<boolean>(false);
  const [prioritySpeakerUsername, setPrioritySpeakerUsername] = useState<string | null>(null);
  const togglePrioritySpeaker = useCallback(() => {
    setIsPrioritySpeakerActive((prev) => {
      const next = !prev;
      socket?.emit('priority_speaker_toggle', { active: next });
      return next;
    });
  }, [socket]);

  const [userPans, setUserPans] = useState<Record<string, number>>({});
  const setUserPan = useCallback((userId: string, pan: number) => {
    setUserPans((prev) => ({ ...prev, [userId]: pan }));
  }, []);

  const [watchTogetherState, setWatchTogetherState] = useState<WatchTogetherState | null>(null);
  const startWatchTogether = useCallback((channelId: string, videoId: string, title: string) => {
    socket?.emit('watch_together_start', { channelId, videoId, title });
  }, [socket]);
  const sendWatchTogetherAction = useCallback((channelId: string, action: 'play' | 'pause' | 'seek', currentTime: number) => {
    socket?.emit('watch_together_action', { channelId, action, currentTime });
  }, [socket]);
  const stopWatchTogether = useCallback((channelId: string) => {
    socket?.emit('watch_together_stop', { channelId });
  }, [socket]);
  const enqueueWatchTogether = useCallback((channelId: string, videoId: string, title?: string) => {
    socket?.emit('watch_together_enqueue', { channelId, videoId, title });
  }, [socket]);
  const voteSkipWatchTogether = useCallback((channelId: string) => {
    socket?.emit('watch_together_skip_vote', { channelId });
  }, [socket]);
  const nextWatchTogether = useCallback((channelId: string) => {
    socket?.emit('watch_together_next', { channelId });
  }, [socket]);

  const [miniGameState, setMiniGameState] = useState<MiniGameState | null>(null);
  const startMiniGame = useCallback((channelId: string, game: 'xox' | 'typeracer') => {
    socket?.emit('minigame_start', { channelId, game });
  }, [socket]);
  const joinMiniGame = useCallback((channelId: string) => {
    socket?.emit('minigame_join', { channelId });
  }, [socket]);
  const sendMiniGameMove = useCallback((channelId: string, index: number) => {
    socket?.emit('minigame_move', { channelId, index });
  }, [socket]);
  const resetMiniGame = useCallback((channelId: string) => {
    socket?.emit('minigame_reset', { channelId });
  }, [socket]);
  const stopMiniGame = useCallback((channelId: string) => {
    socket?.emit('minigame_stop', { channelId });
  }, [socket]);

  const [tsSoundEffectsEnabled, setTsSoundEffectsEnabledState] = useState<boolean>(() => {
    const saved = localStorage.getItem('dc_ts_sound_effects');
    return saved !== null ? saved === 'true' : true;
  });
  const setTsSoundEffectsEnabled = useCallback((val: boolean) => {
    setTsSoundEffectsEnabledState(val);
    localStorage.setItem('dc_ts_sound_effects', String(val));
  }, []);

  const [soundPack, setSoundPackState] = useState<SoundPackType>(() => {
    const saved = localStorage.getItem('dsp_soundPack');
    if (saved === 'modern' || saved === 'classic-ts' || saved === 'minimal' || saved === 'silent') return saved;
    return 'modern';
  });
  const setSoundPack = useCallback((pack: SoundPackType) => {
    setSoundPackState(pack);
    localStorage.setItem('dsp_soundPack', pack);
  }, []);

  const [pttBeepEnabled, setPttBeepEnabledState] = useState<boolean>(() => {
    const saved = localStorage.getItem('dsp_pttBeep');
    return saved !== null ? saved === 'true' : true;
  });
  const setPttBeepEnabled = useCallback((val: boolean) => {
    setPttBeepEnabledState(val);
    localStorage.setItem('dsp_pttBeep', String(val));
  }, []);
  const pttBeepRef = useRef<boolean>(pttBeepEnabled);
  useEffect(() => {
    pttBeepRef.current = pttBeepEnabled;
  }, [pttBeepEnabled]);

  const [desktopNotificationsEnabled, setDesktopNotificationsEnabledState] = useState<boolean>(() => {
    const saved = localStorage.getItem('dc_desktop_notifications');
    return saved !== null ? saved === 'true' : true;
  });
  const setDesktopNotificationsEnabled = useCallback(async (val: boolean) => {
    if (val) {
      const granted = await requestDesktopNotificationPermission();
      if (!granted) {
        appToast('Tarayıcı bildirim izni verilmedi. Lütfen tarayıcı ayarlarından bildirimlere izin verin.', 'warning');
        return;
      }
    }
    setDesktopNotificationsEnabledState(val);
    localStorage.setItem('dc_desktop_notifications', String(val));
  }, []);

  const tsSoundEffectsRef = useRef<boolean>(tsSoundEffectsEnabled);
  useEffect(() => {
    tsSoundEffectsRef.current = tsSoundEffectsEnabled;
  }, [tsSoundEffectsEnabled]);

  const desktopNotificationsRef = useRef<boolean>(desktopNotificationsEnabled);
  useEffect(() => {
    desktopNotificationsRef.current = desktopNotificationsEnabled;
  }, [desktopNotificationsEnabled]);

  const [activeWhisperFrom, setActiveWhisperFrom] = useState<string | null>(null);
  const sendWhisper = useCallback((targetUserId: string, active: boolean) => {
    socket?.emit('whisper_send', { targetUserId, active });
  }, [socket]);

  const [leaderboardData, setLeaderboardData] = useState<Record<string, MemberLevelData[]>>({});
  const fetchLeaderboard = useCallback((serverId: string) => {
    socket?.emit('get_server_leaderboard', { serverId });
  }, [socket]);

  return {
    userVolumes,
    setUserVolumes,
    userVolumesRef,
    userLocalMutes,
    userLocalMutesRef,
    isDeafenedRef,
    outputVolumeRef,
    setUserVolume,
    toggleUserLocalMute,
    isVoiceRecording,
    voiceRecordingSeconds,
    startVoiceRecording,
    stopVoiceRecording,
    isWebcamActive,
    setIsWebcamActive,
    webcamStream,
    setWebcamStream,
    webcamStreamRef,
    rawWebcamStreamRef,
    webcamBlurCtrlRef,
    webcamBgMode,
    webcamBgModeRef,
    webcamBlurEnabled,
    webcamBlurEnabledRef,
    remoteWebcamUserIds,
    setRemoteWebcamUserIds,
    setWebcamBgMode,
    toggleWebcam,
    toggleWebcamBlur,
    isPrioritySpeakerActive,
    setIsPrioritySpeakerActive,
    prioritySpeakerUsername,
    setPrioritySpeakerUsername,
    togglePrioritySpeaker,
    userPans,
    setUserPan,
    watchTogetherState,
    setWatchTogetherState,
    startWatchTogether,
    sendWatchTogetherAction,
    stopWatchTogether,
    enqueueWatchTogether,
    voteSkipWatchTogether,
    nextWatchTogether,
    miniGameState,
    setMiniGameState,
    startMiniGame,
    joinMiniGame,
    sendMiniGameMove,
    resetMiniGame,
    stopMiniGame,
    tsSoundEffectsEnabled,
    tsSoundEffectsRef,
    setTsSoundEffectsEnabled,
    soundPack,
    setSoundPack,
    pttBeepEnabled,
    pttBeepRef,
    setPttBeepEnabled,
    desktopNotificationsEnabled,
    desktopNotificationsRef,
    setDesktopNotificationsEnabled,
    activeWhisperFrom,
    setActiveWhisperFrom,
    sendWhisper,
    leaderboardData,
    setLeaderboardData,
    fetchLeaderboard,
  };
}
