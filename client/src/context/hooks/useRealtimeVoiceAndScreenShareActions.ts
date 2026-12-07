import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  GroupDmRoom,
  ScreenShareSettings,
  ScreenShareStats,
  Server,
  User,
  UserActivity,
  ViewerStreamQuality,
} from '../../types';
import type { RadioBotState } from '../types/common';
import { getOrCreateE2eeKeyPair } from '../../utils/e2ee';
import { triggerMobileHaptic } from '../../utils/mobileVoiceBridge';
import { playTeamSpeakChime } from '../../utils/tsSoundEffects';
import { playServerOrSynthSound } from '../../utils/voiceSoundAndBitrate';
import { isWindowsTauriApp, startNativeDesktopStream } from '../../utils/nativeDesktopCapture';
import { pickDesktopCaptureSource } from '../../components/DesktopSourcePickerModal';
import { captureVideoStreamThumbnailDataUrl } from '../../utils/streamThumbnailCapture';
import { loadCustomGameRules } from '../../utils/gameDetectionRules';
import { appToast } from '../../utils/appDialogs';
import type { LiveKitRoomHandle } from './useSocketCoreState';

interface UseRealtimeVoiceAndScreenShareActionsParams {
  socket: Socket | null;
  isAuthenticated: boolean;
  currentUser: User | null;
  currentUserRef: MutableRefObject<User | null>;
  setCurrentUser: Dispatch<SetStateAction<User | null>>;
  serversRef: MutableRefObject<Server[]>;
  currentServerHostRef: MutableRefObject<string>;
  connectedVoiceChannelId: string | null;
  setConnectedVoiceChannelId: Dispatch<SetStateAction<string | null>>;
  lastVoiceChannelIdRef: MutableRefObject<string | null>;
  isMuted: boolean;
  setIsMuted: Dispatch<SetStateAction<boolean>>;
  isDeafened: boolean;
  setIsDeafened: Dispatch<SetStateAction<boolean>>;
  isScreenSharing: boolean;
  setIsScreenSharing: Dispatch<SetStateAction<boolean>>;
  screenStream: MediaStream | null;
  setScreenStream: Dispatch<SetStateAction<MediaStream | null>>;
  screenStreamRef: MutableRefObject<MediaStream | null>;
  localStreamRef: MutableRefObject<MediaStream | null>;
  audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  livekitRoomRef: MutableRefObject<LiveKitRoomHandle | null>;
  livekitScreenTracksRef: MutableRefObject<Array<{ track?: MediaStreamTrack }>>;
  livekitRemoteVideoPubsRef: MutableRefObject<Map<string, { setVideoQuality?: (q: number) => void }>>;
  screenShareStatsPrevRef: MutableRefObject<{ bytes: number; ts: number } | null>;
  tsSoundEffectsRef: MutableRefObject<boolean>;
  setVoicePasswordError: Dispatch<SetStateAction<string | null>>;
  setUnlockedChannelIds: Dispatch<SetStateAction<string[]>>;
  setVoicePullInvite: Dispatch<
    SetStateAction<{
      requestId: string;
      fromUserId: string;
      fromUsername: string;
      fromAvatar?: string;
      targetChannelId: string;
      channelName: string;
      serverName: string;
    } | null>
  >;
  setVoicePullNotice: Dispatch<SetStateAction<{ status: 'sent' | 'accepted' | 'rejected'; message: string } | null>>;
  setRadioBotState: Dispatch<SetStateAction<RadioBotState>>;
  cleanupWebRTC: () => void;
}

export function useRealtimeVoiceAndScreenShareActions({
  socket,
  isAuthenticated,
  currentUser,
  currentUserRef,
  setCurrentUser,
  serversRef,
  currentServerHostRef,
  connectedVoiceChannelId,
  setConnectedVoiceChannelId,
  lastVoiceChannelIdRef,
  isMuted,
  setIsMuted,
  isDeafened,
  setIsDeafened,
  isScreenSharing,
  setIsScreenSharing,
  screenStream,
  setScreenStream,
  screenStreamRef,
  localStreamRef,
  audioElementsRef,
  peerConnectionsRef,
  livekitRoomRef,
  livekitScreenTracksRef,
  livekitRemoteVideoPubsRef,
  screenShareStatsPrevRef,
  tsSoundEffectsRef,
  setVoicePasswordError,
  setUnlockedChannelIds,
  setVoicePullInvite,
  setVoicePullNotice,
  setRadioBotState,
  cleanupWebRTC,
}: UseRealtimeVoiceAndScreenShareActionsParams) {
  const [overlayEnabled, setOverlayEnabledState] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem('dc_overlay_enabled') === 'true';
    } catch {
      return false;
    }
  });
  const [detectedGame, setDetectedGame] = useState<string | null>(null);
  const detectedGameStartedAtRef = useRef<{ name: string; startedAt: number } | null>(null);
  const screenShareAudioCtxRef = useRef<AudioContext | null>(null);

  const toggleRaiseHand = useCallback(() => {
    socket?.emit('toggle_raise_hand');
  }, [socket]);

  const setOverlayEnabled = useCallback(async (enabled: boolean) => {
    setOverlayEnabledState(enabled);
    try {
      localStorage.setItem('dc_overlay_enabled', String(enabled));
    } catch {}
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (!isTauri) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke<boolean>('set_overlay_window', { enabled });
      if (enabled) {
        const corner = localStorage.getItem('dc_overlay_corner') || 'top-left';
        await invoke('position_overlay_window', { corner }).catch(() => {});
      }
    } catch (err) {
      console.warn('Overlay set failed:', err);
    }
  }, []);

  const toggleOverlayWindow = useCallback(async () => {
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (!isTauri) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const opened = await invoke<boolean>('toggle_overlay_window');
      setOverlayEnabledState(opened);
      try {
        localStorage.setItem('dc_overlay_enabled', String(opened));
      } catch {}
    } catch (err) {
      console.warn('Overlay toggle failed:', err);
    }
  }, []);

  const refreshDetectedGame = useCallback(async (): Promise<string | null> => {
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (!isTauri) return null;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const customRules = loadCustomGameRules();
      const game = await invoke<string | null>('detect_running_game_with_rules', { customRules });
      setDetectedGame(game || null);
      if (game) {
        if (detectedGameStartedAtRef.current?.name !== game) {
          detectedGameStartedAtRef.current = { name: game, startedAt: Date.now() };
        }
        if (socket && isAuthenticated) {
          socket.emit('user_update_activity', {
            activity: {
              type: 'playing',
              name: game,
              startedAt: detectedGameStartedAtRef.current.startedAt,
            },
          });
        }
      } else {
        detectedGameStartedAtRef.current = null;
        if (socket && isAuthenticated && currentUserRef.current?.activity?.type !== 'custom') {
          socket.emit('user_update_activity', { activity: null });
        }
      }
      return game || null;
    } catch {
      return null;
    }
  }, [socket, isAuthenticated, currentUserRef]);

  const playSoundboard = useCallback(
    (soundId: string) => {
      if (!socket || !connectedVoiceChannelId) {
        playServerOrSynthSound(soundId, serversRef.current, currentServerHostRef.current);
        return;
      }
      playServerOrSynthSound(soundId, serversRef.current, currentServerHostRef.current);
      socket.emit('voice_soundboard_play', { channelId: connectedVoiceChannelId, soundId });
    },
    [socket, connectedVoiceChannelId, serversRef, currentServerHostRef]
  );

  const syncRadioState = useCallback(
    (state: Partial<RadioBotState>) => {
      setRadioBotState((prev) => ({ ...prev, ...state }));
      if (!socket || !connectedVoiceChannelId) return;
      socket.emit('voice_radio_state', { channelId: connectedVoiceChannelId, ...state });
    },
    [socket, connectedVoiceChannelId, setRadioBotState]
  );

  const updateUserActivity = useCallback(
    (activity: UserActivity | null) => {
      if (!socket) return;
      socket.emit('user_update_activity', { activity });
      if (currentUser) {
        setCurrentUser((prev) => (prev ? { ...prev, activity: activity || undefined } : null));
      }
    },
    [socket, currentUser, setCurrentUser]
  );

  useEffect(() => {
    if (!socket || !isAuthenticated || !currentUser?.username) return;
    let cancelled = false;
    getOrCreateE2eeKeyPair(currentUser.username).then((pair) => {
      if (cancelled || !pair) return;
      const pubJson = JSON.stringify(pair.publicKeyJwk);
      if (currentUser.e2eePublicKey !== pubJson) {
        socket.emit('e2ee_publish_key', { publicKey: pubJson });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [socket, isAuthenticated, currentUser?.username, currentUser?.e2eePublicKey]);

  useEffect(() => {
    const expiresAt = currentUser?.activity?.expiresAt;
    if (!expiresAt) return;
    const remainingMs = expiresAt - Date.now();
    if (remainingMs <= 0) {
      updateUserActivity(null);
      return;
    }
    const timer = window.setTimeout(() => {
      updateUserActivity(null);
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [currentUser?.activity?.expiresAt, updateUserActivity]);

  const joinVoiceChannel = async (channelId: string, password?: string) => {
    if (!socket || connectedVoiceChannelId === channelId) return;
    lastVoiceChannelIdRef.current = channelId;
    setVoicePasswordError(null);
    cleanupWebRTC();
    setConnectedVoiceChannelId(channelId);
    socket.emit('join_voice', { channelId, password });
  };

  const joinGroupDmVoice = useCallback(
    (group: GroupDmRoom) => {
      if (!socket || !group?.voiceChannelId || connectedVoiceChannelId === group.voiceChannelId) return;
      lastVoiceChannelIdRef.current = group.voiceChannelId;
      setVoicePasswordError(null);
      cleanupWebRTC();
      setConnectedVoiceChannelId(group.voiceChannelId);
      socket.emit('join_voice', { channelId: group.voiceChannelId });
    },
    [socket, connectedVoiceChannelId, lastVoiceChannelIdRef, setVoicePasswordError, cleanupWebRTC, setConnectedVoiceChannelId]
  );

  const moveVoiceUser = (targetUserId: string, targetChannelId: string) => {
    if (!socket) return;
    if (targetUserId === currentUser?.id) {
      void joinVoiceChannel(targetChannelId);
      return;
    }
    socket.emit('move_voice_user', { targetUserId, targetChannelId });
  };

  const respondVoicePullInvite = (requestId: string, accepted: boolean) => {
    if (!socket) return;
    socket.emit('respond_voice_pull_invite', { requestId, accepted });
    setVoicePullInvite(null);
  };

  const dismissVoicePullNotice = () => setVoicePullNotice(null);

  const leaveVoiceChannel = () => {
    lastVoiceChannelIdRef.current = null;
    if (!socket || !connectedVoiceChannelId) return;
    triggerMobileHaptic('heavy');
    cleanupWebRTC();
    socket.emit('leave_voice');
    setConnectedVoiceChannelId(null);
  };

  const toggleMute = () => {
    if (currentUserRef.current?.isServerMuted && isMuted) {
      appToast('Moderatör tarafından sunucudan susturuldunuz.', 'warning');
      return;
    }
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    triggerMobileHaptic('light');

    if (tsSoundEffectsRef.current) {
      playTeamSpeakChime(nextMuted ? 'mute' : 'unmute');
    }
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    socket?.emit('update_user_state', { isMuted: nextMuted });
  };

  const toggleDeafen = () => {
    if (currentUserRef.current?.isServerDeafened && isDeafened) {
      appToast('Moderatör tarafından sunucudan sağırlaştırıldınız.', 'warning');
      return;
    }
    const nextDeafened = !isDeafened;
    setIsDeafened(nextDeafened);
    triggerMobileHaptic('light');

    if (tsSoundEffectsRef.current) {
      playTeamSpeakChime(nextDeafened ? 'mute' : 'unmute');
    }
    audioElementsRef.current.forEach((audio) => {
      audio.muted = nextDeafened;
    });
    if (nextDeafened && !isMuted) {
      toggleMute();
    }
    socket?.emit('update_user_state', { isDeafened: nextDeafened });
  };

  const serverMuteUser = useCallback(
    (targetUserId: string, muted?: boolean, deafened?: boolean) => {
      if (!socket || !targetUserId) return;
      socket.emit('admin_server_mute_user', { targetUserId, muted, deafened });
    },
    [socket]
  );

  const muteAllVoiceChannel = useCallback(
    (channelId: string, muted: boolean) => {
      if (!socket || !channelId) return;
      socket.emit('admin_mute_all_voice', { channelId, muted });
    },
    [socket]
  );

  const clearVoicePasswordError = useCallback(() => setVoicePasswordError(null), [setVoicePasswordError]);

  const unlockChannel = useCallback(
    (channelId: string) => {
      setUnlockedChannelIds((prev) => (prev.includes(channelId) ? prev : [...prev, channelId]));
    },
    [setUnlockedChannelIds]
  );

  const stopScreenShare = () => {
    if (livekitRoomRef.current && livekitScreenTracksRef.current.length > 0) {
      for (const pub of livekitScreenTracksRef.current) {
        try {
          if (pub?.track) livekitRoomRef.current.localParticipant.unpublishTrack(pub.track);
        } catch {}
      }
      livekitScreenTracksRef.current = [];
    }
    if (screenShareAudioCtxRef.current) {
      screenShareAudioCtxRef.current.close().catch(() => {});
      screenShareAudioCtxRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setScreenStream(null);
    setIsScreenSharing(false);
    socket?.emit('screen_share_status', { isSharing: false });
    socket?.emit('clear_stream_thumbnail');
  };

  const startScreenShare = async (settings?: ScreenShareSettings, preCapturedStream?: MediaStream | null) => {
    const isWinTauri = isWindowsTauriApp();
    if (!preCapturedStream && !isWinTauri && (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia)) {
      appToast('Ekran paylaşımı için güvenli bağlantı (HTTPS veya localhost) gereklidir.', 'error');
      return;
    }
    try {
      const resMap: Record<string, { width: number; height: number }> = {
        '360': { width: 640, height: 360 },
        '480': { width: 854, height: 480 },
        '720': { width: 1280, height: 720 },
        '1080': { width: 1920, height: 1080 },
        '1440': { width: 2560, height: 1440 },
      };

      const fps = settings?.fps ?? 30;
      const resolvedDims =
        settings?.resolution && settings.resolution !== 'source' && resMap[settings.resolution]
          ? resMap[settings.resolution]
          : null;
      const videoConstraint: MediaTrackConstraints & { cursor?: string } = {
        cursor: 'always',
        frameRate: { ideal: fps, max: fps },
      };
      if (resolvedDims) {
        videoConstraint.width = { ideal: resolvedDims.width, max: resolvedDims.width };
        videoConstraint.height = { ideal: resolvedDims.height, max: resolvedDims.height };
      }

      let rawStream: MediaStream;
      if (preCapturedStream) {
        rawStream = preCapturedStream;
      } else if (isWinTauri) {
        const picked = await pickDesktopCaptureSource({
          title: 'Ekran veya Pencere Paylaş',
          subtitle: 'Paylaşmak istediğiniz açık pencereyi ya da ekranı seçin.',
          confirmLabel: 'Yayını Başlat',
          allowAudio: true,
          defaultAudioEnabled: settings?.audioEnabled ?? true,
          defaultAppAudioOnly: settings?.appAudioOnly ?? true,
        });
        if (!picked) return;
        rawStream = await startNativeDesktopStream(picked.source, {
          maxWidth: resolvedDims?.width,
          maxHeight: resolvedDims?.height,
          fps,
          audioEnabled: picked.audioEnabled,
          appAudioOnly: picked.appAudioOnly,
        });
      } else {
        rawStream = await navigator.mediaDevices.getDisplayMedia({
          video: videoConstraint,
          audio: settings?.audioEnabled
            ? ({ echoCancellation: false, noiseSuppression: false, autoGainControl: false } as MediaTrackConstraints)
            : false,
          ...(settings?.audioEnabled
            ? {
                systemAudio: settings.appAudioOnly ? 'exclude' : 'include',
                windowAudio: settings.appAudioOnly ? 'window' : 'system',
                selfBrowserSurface: 'exclude',
              }
            : {}),
        } as DisplayMediaStreamOptions);
      }

      const videoTrack = rawStream.getVideoTracks()[0];
      if (videoTrack) {
        if (preCapturedStream) {
          await videoTrack.applyConstraints(videoConstraint).catch(() => {});
        }
        if (settings?.hdrEnabled) {
          try {
            videoTrack.contentHint = 'detail';
          } catch {}
        }
      }

      const broadcastStream = new MediaStream();
      if (videoTrack) broadcastStream.addTrack(videoTrack);

      const rawAudioTracks = rawStream.getAudioTracks();
      if (settings?.audioEnabled && rawAudioTracks.length > 0) {
        try {
          const audioCtx = new AudioContext();
          screenShareAudioCtxRef.current = audioCtx;
          const src = audioCtx.createMediaStreamSource(new MediaStream([rawAudioTracks[0]]));
          const gainNode = audioCtx.createGain();
          gainNode.gain.value = Math.max(0, Math.min(1, (settings.masterVolume ?? 100) / 100));
          const dest = audioCtx.createMediaStreamDestination();
          src.connect(gainNode);
          gainNode.connect(dest);
          const processedTrack = dest.stream.getAudioTracks()[0];
          if (processedTrack) broadcastStream.addTrack(processedTrack);
        } catch {
          broadcastStream.addTrack(rawAudioTracks[0]);
        }
      } else {
        rawAudioTracks.forEach((t) => t.stop());
      }

      screenStreamRef.current = broadcastStream;
      setScreenStream(broadcastStream);
      setIsScreenSharing(true);
      socket?.emit('screen_share_status', { isSharing: true, settings });

      const videoBitrateBps = (settings?.bitrateKbps ?? 10000) * 1000;
      const audioBitrateBps = (settings?.audioBitrateKbps ?? 320) * 1000;

      if (livekitRoomRef.current) {
        try {
          const { Track } = await import('livekit-client');
          for (const pub of livekitScreenTracksRef.current) {
            try {
              if (pub?.track) livekitRoomRef.current.localParticipant.unpublishTrack(pub.track);
            } catch {}
          }
          livekitScreenTracksRef.current = [];
          for (const track of broadcastStream.getTracks()) {
            const pub = await livekitRoomRef.current.localParticipant.publishTrack(track, {
              source: track.kind === 'video' ? Track.Source.ScreenShare : Track.Source.ScreenShareAudio,
              simulcast: track.kind === 'video',
              videoEncoding: track.kind === 'video' ? { maxBitrate: videoBitrateBps, maxFramerate: fps } : undefined,
            });
            livekitScreenTracksRef.current.push(pub as { track?: MediaStreamTrack });
          }
        } catch (err) {
          console.warn('[SFU] Ekran paylaşımı LiveKit üzerinden yayınlanamadı:', err);
        }
      }

      for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
        for (const track of broadcastStream.getTracks()) {
          const sender = pc.addTrack(track, broadcastStream);
          if (track.kind === 'video' && settings?.hdrEnabled) {
            try {
              const transceiver = pc.getTransceivers().find((t) => t.sender === sender);
              const caps = RTCRtpSender.getCapabilities?.('video');
              if (transceiver?.setCodecPreferences && caps?.codecs?.length) {
                const hdrPriority = caps.codecs.filter((c) => {
                  const mime = c.mimeType.toLowerCase();
                  return mime === 'video/av1' || mime === 'video/vp9';
                });
                const fallbackCodecs = caps.codecs.filter((c) => {
                  const mime = c.mimeType.toLowerCase();
                  return mime !== 'video/av1' && mime !== 'video/vp9';
                });
                if (hdrPriority.length > 0) {
                  transceiver.setCodecPreferences([...hdrPriority, ...fallbackCodecs]);
                }
              }
            } catch {}
          }
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
            params.encodings[0].maxBitrate = track.kind === 'video' ? videoBitrateBps : audioBitrateBps;
            if (track.kind === 'video' && settings?.hdrEnabled) {
              params.degradationPreference = 'maintain-resolution';
            }
            await sender.setParameters(params);
          } catch {}
        }
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket?.emit('webrtc_signal', {
          targetUserId: peerId,
          signal: offer,
          type: 'offer',
        });
      }

      if (videoTrack) {
        videoTrack.onended = () => {
          rawStream.getTracks().forEach((t) => t.stop());
          stopScreenShare();
        };
      }
    } catch (err) {
      console.warn('Ekran paylaşımı iptal edildi veya izin verilmedi:', err);
    }
  };

  useEffect(() => {
    if (!socket || !socket.connected || !isScreenSharing || !screenStream || !connectedVoiceChannelId) {
      return;
    }
    let cancelled = false;
    const captureAndPublish = async () => {
      if (cancelled || !socket.connected) return;
      const dataUrl = await captureVideoStreamThumbnailDataUrl(screenStream, 320, 0.52);
      if (!cancelled && dataUrl && socket.connected) {
        socket.emit('publish_stream_thumbnail', {
          channelId: connectedVoiceChannelId,
          dataUrl,
        });
      }
    };
    const initTimer = window.setTimeout(() => void captureAndPublish(), 1200);
    const intervalId = window.setInterval(() => void captureAndPublish(), 5000);
    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      window.clearInterval(intervalId);
      if (socket.connected) socket.emit('clear_stream_thumbnail');
    };
  }, [socket, isScreenSharing, screenStream, connectedVoiceChannelId]);

  const requestScreenShareQuality = useCallback(
    (presenterUserId: string, quality: ViewerStreamQuality) => {
      const lkPub = livekitRemoteVideoPubsRef.current.get(presenterUserId);
      if (lkPub && typeof lkPub.setVideoQuality === 'function') {
        void import('livekit-client')
          .then(({ VideoQuality }) => {
            const mapped =
              quality === '360' || quality === '480'
                ? VideoQuality.LOW
                : quality === '720'
                  ? VideoQuality.MEDIUM
                  : VideoQuality.HIGH;
            lkPub.setVideoQuality?.(mapped);
          })
          .catch(() => {});
      }
      if (!socket || !presenterUserId) return;
      socket.emit('screen_share_quality_request', { targetUserId: presenterUserId, quality });
    },
    [socket, livekitRemoteVideoPubsRef]
  );

  const sendScreenShareLaser = useCallback(
    (presenterId: string, x: number, y: number) => {
      if (!socket || !connectedVoiceChannelId || !presenterId) return;
      socket.emit('screen_share_laser', {
        channelId: connectedVoiceChannelId,
        presenterId,
        x,
        y,
        color: '#f43f5e',
      });
    },
    [socket, connectedVoiceChannelId]
  );

  const updateLiveScreenShareSettings = useCallback(
    async (patch: { fps?: 5 | 30 | 60; bitrateKbps?: number }) => {
      const localVideo = screenStreamRef.current?.getVideoTracks()[0];
      if (localVideo && patch.fps) {
        await localVideo.applyConstraints({ frameRate: { ideal: patch.fps, max: patch.fps } }).catch(() => {});
      }
      if (patch.bitrateKbps) {
        const targetBps = patch.bitrateKbps * 1000;
        for (const pc of peerConnectionsRef.current.values()) {
          const sender = pc.getSenders().find((s) => s.track === localVideo);
          if (!sender) continue;
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
            params.encodings[0].maxBitrate = targetBps;
            await sender.setParameters(params);
          } catch {}
        }
      }
    },
    [screenStreamRef, peerConnectionsRef]
  );

  const getScreenShareStats = useCallback(
    async (presenterUserId?: string): Promise<ScreenShareStats | null> => {
      const candidates = presenterUserId
        ? ([peerConnectionsRef.current.get(presenterUserId)].filter(Boolean) as RTCPeerConnection[])
        : Array.from(peerConnectionsRef.current.values());

      const targetType = presenterUserId ? 'inbound-rtp' : 'outbound-rtp';
      for (const targetPc of candidates) {
        try {
          const report = await targetPc.getStats();
          const codecMap = new Map<string, string>();
          interface RtcVideoStat {
            id: string;
            type: string;
            mimeType?: string;
            kind?: string;
            mediaType?: string;
            frameWidth?: number;
            frameHeight?: number;
            framesPerSecond?: number;
            bytesReceived?: number;
            bytesSent?: number;
            packetsLost?: number;
            codecId?: string;
          }
          let bestVideo: RtcVideoStat | null = null;

          report.forEach((rawStat: unknown) => {
            const stat = rawStat as RtcVideoStat;
            if (stat.type === 'codec' && stat.mimeType?.startsWith('video/')) {
              codecMap.set(stat.id, stat.mimeType.replace('video/', '').toUpperCase());
            }
          });

          report.forEach((rawStat: unknown) => {
            const stat = rawStat as RtcVideoStat;
            if (stat.type === targetType && (stat.kind === 'video' || stat.mediaType === 'video')) {
              if (!bestVideo || (stat.frameWidth || 0) >= (bestVideo.frameWidth || 0)) {
                bestVideo = stat;
              }
            }
          });

          const selectedVideo = bestVideo as RtcVideoStat | null;
          if (selectedVideo) {
            const bytes = Number(presenterUserId ? selectedVideo.bytesReceived : selectedVideo.bytesSent) || 0;
            const now = Date.now();
            let bitrateKbps = 0;
            if (screenShareStatsPrevRef.current && now > screenShareStatsPrevRef.current.ts) {
              const dtSec = (now - screenShareStatsPrevRef.current.ts) / 1000;
              const deltaBytes = Math.max(0, bytes - screenShareStatsPrevRef.current.bytes);
              bitrateKbps = Math.round((deltaBytes * 8) / dtSec / 1000);
            }
            screenShareStatsPrevRef.current = { bytes, ts: now };

            return {
              codec: (selectedVideo.codecId && codecMap.get(selectedVideo.codecId)) || 'VP8/VP9',
              width: Number(selectedVideo.frameWidth) || 0,
              height: Number(selectedVideo.frameHeight) || 0,
              fps: Math.round(Number(selectedVideo.framesPerSecond) || 0),
              bitrateKbps,
              packetsLost: Number(selectedVideo.packetsLost) || 0,
            };
          }
        } catch {}
      }

      if (!presenterUserId) {
        const localTrack = screenStreamRef.current?.getVideoTracks()[0];
        const s = localTrack?.getSettings?.();
        if (s && (s.width || s.height || s.frameRate)) {
          return {
            codec: 'Yerel Önizleme (İzleyici yok)',
            width: Number(s.width) || 0,
            height: Number(s.height) || 0,
            fps: Math.round(Number(s.frameRate) || 0),
            bitrateKbps: 0,
            packetsLost: 0,
          };
        }
      }
      return null;
    },
    [peerConnectionsRef, screenShareStatsPrevRef, screenStreamRef]
  );

  return {
    overlayEnabled,
    setOverlayEnabled,
    toggleOverlayWindow,
    detectedGame,
    setDetectedGame,
    detectedGameStartedAtRef,
    refreshDetectedGame,
    toggleRaiseHand,
    playSoundboard,
    syncRadioState,
    updateUserActivity,
    joinVoiceChannel,
    joinGroupDmVoice,
    moveVoiceUser,
    respondVoicePullInvite,
    dismissVoicePullNotice,
    leaveVoiceChannel,
    toggleMute,
    toggleDeafen,
    serverMuteUser,
    muteAllVoiceChannel,
    clearVoicePasswordError,
    unlockChannel,
    startScreenShare,
    stopScreenShare,
    requestScreenShareQuality,
    sendScreenShareLaser,
    updateLiveScreenShareSettings,
    getScreenShareStats,
  };
}
