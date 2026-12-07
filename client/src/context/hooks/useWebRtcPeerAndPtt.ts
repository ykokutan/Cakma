import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type { DirectCallState, User } from '../../types';
import { IceRecoveryController } from '../../utils/webrtcIceRecovery';
import { attachSenderE2eeTransform, attachReceiverE2eeTransform } from '../../utils/voiceMediaE2ee';
import type { UserAudioEq } from '../../hooks/useRemoteAudioEqNormalizer';
import { playTeamSpeakChime } from '../../utils/tsSoundEffects';

interface UseWebRtcPeerAndPttParams {
  socket: Socket | null;
  currentUserRef: MutableRefObject<User | null>;
  iceServersRef: MutableRefObject<RTCIceServer[]>;
  voiceE2eeKeyRef: MutableRefObject<CryptoKey | null>;
  localStreamRef: MutableRefObject<MediaStream | null>;
  screenStreamRef: MutableRefObject<MediaStream | null>;
  peerIceRecoveryRef: MutableRefObject<Map<string, IceRecoveryController>>;
  attachIncomingDataChannelHandlers: (peerId: string, dc: RTCDataChannel) => void;
  receivedRemoteVideoTracksRef: MutableRefObject<Map<string, { peerId: string; track: MediaStreamTrack; stream: MediaStream }>>;
  directMediaTrackKindsRef: MutableRefObject<Map<string, 'screen' | 'camera'>>;
  directCallRef: MutableRefObject<DirectCallState | null>;
  directCallStatus?: DirectCallState['status'];
  connectedVoiceChannelId: string | null;
  partnerDirectCameraOnRef: MutableRefObject<boolean>;
  partnerDirectScreenSharingRef: MutableRefObject<boolean>;
  setRemoteCameraStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  setRemoteScreenStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  screenAudioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  isDeafened: boolean;
  isMuted: boolean;
  outputVolume: number;
  selectedOutputDeviceId: string;
  lowLatencyAudio: boolean;
  userVolumes: Record<string, number>;
  userLocalMutes: Record<string, boolean>;
  userAudioEqRef: MutableRefObject<Record<string, UserAudioEq>>;
  globalLoudnessNormalizeRef: MutableRefObject<boolean>;
  spatialAudioEnabledRef: MutableRefObject<boolean>;
  applyRemoteAudioEq: (userId: string, eq: UserAudioEq) => void;
  inputMode: 'vad' | 'ptt';
  pttKey: string;
  pttReleaseDelayMs: number;
  isPttActive: boolean;
  setIsPttActive: Dispatch<SetStateAction<boolean>>;
  setIsSpeaking: Dispatch<SetStateAction<boolean>>;
  pttBeepRef: MutableRefObject<boolean>;
  tsSoundEffectsRef: MutableRefObject<boolean>;
}

export function useWebRtcPeerAndPtt({
  socket,
  currentUserRef,
  iceServersRef,
  voiceE2eeKeyRef,
  localStreamRef,
  screenStreamRef,
  peerIceRecoveryRef,
  attachIncomingDataChannelHandlers,
  receivedRemoteVideoTracksRef,
  directMediaTrackKindsRef,
  directCallRef,
  directCallStatus,
  connectedVoiceChannelId,
  partnerDirectCameraOnRef,
  partnerDirectScreenSharingRef,
  setRemoteCameraStreams,
  setRemoteScreenStreams,
  audioElementsRef,
  screenAudioElementsRef,
  isDeafened,
  isMuted,
  outputVolume,
  selectedOutputDeviceId,
  lowLatencyAudio,
  userVolumes,
  userLocalMutes,
  userAudioEqRef,
  globalLoudnessNormalizeRef,
  spatialAudioEnabledRef,
  applyRemoteAudioEq,
  inputMode,
  pttKey,
  pttReleaseDelayMs,
  isPttActive,
  setIsPttActive,
  setIsSpeaking,
  pttBeepRef,
  tsSoundEffectsRef,
}: UseWebRtcPeerAndPttParams) {
  const createPeerConnection = useCallback(
    (peerId: string, localStream: MediaStream, activeSocket: Socket): RTCPeerConnection => {
      const activeE2eeKey = voiceE2eeKeyRef.current;
      const senderProto =
        typeof window !== 'undefined'
          ? (window as unknown as { RTCRtpSender?: { prototype?: object } }).RTCRtpSender?.prototype
          : undefined;
      const canEncodedStreams = Boolean(activeE2eeKey && senderProto && 'createEncodedStreams' in senderProto);
      const pc = new RTCPeerConnection(
        canEncodedStreams
          ? ({ iceServers: iceServersRef.current, encodedInsertableStreams: true } as RTCConfiguration)
          : { iceServers: iceServersRef.current }
      );

      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((track) => pc.addTrack(track, screenStreamRef.current!));
      }
      if (canEncodedStreams && activeE2eeKey) {
        pc.getSenders().forEach((sender) => {
          attachSenderE2eeTransform(sender, activeE2eeKey);
        });
      }

      peerIceRecoveryRef.current.get(peerId)?.dispose();
      const recovery = new IceRecoveryController({
        localId: currentUserRef.current?.id || activeSocket.id || '',
        peerId,
        onRestart: async () => {
          if (pc.signalingState === 'closed') return;
          if (typeof pc.restartIce === 'function') pc.restartIce();
          const offer = await pc.createOffer({ iceRestart: true });
          await pc.setLocalDescription(offer);
          activeSocket.emit('webrtc_signal', {
            targetUserId: peerId,
            signal: offer,
            type: 'offer',
          });
        },
      });
      peerIceRecoveryRef.current.set(peerId, recovery);

      pc.oniceconnectionstatechange = () => {
        recovery.handleStateChange(pc.iceConnectionState);
      };

      pc.onconnectionstatechange = () => {
        recovery.handleStateChange(pc.connectionState);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          activeSocket.emit('webrtc_signal', {
            targetUserId: peerId,
            signal: event.candidate,
            type: 'candidate',
          });
        }
      };

      pc.ondatachannel = (event) => {
        attachIncomingDataChannelHandlers(peerId, event.channel);
      };

      pc.ontrack = (event) => {
        if (voiceE2eeKeyRef.current && event.receiver) {
          attachReceiverE2eeTransform(event.receiver, voiceE2eeKeyRef.current);
        }
        const remoteStream = event.streams && event.streams[0] ? event.streams[0] : new MediaStream([event.track]);
        if (event.track.kind === 'video') {
          receivedRemoteVideoTracksRef.current.set(event.track.id, {
            peerId,
            track: event.track,
            stream: remoteStream,
          });
          const trackKindHint = directMediaTrackKindsRef.current.get(event.track.id);
          const isDirectPeer = directCallRef.current?.partner.id === peerId;
          const treatAsCamera =
            trackKindHint === 'camera' ||
            (trackKindHint !== 'screen' &&
              isDirectPeer &&
              partnerDirectCameraOnRef.current &&
              !partnerDirectScreenSharingRef.current);

          if (treatAsCamera) {
            setRemoteCameraStreams((prev) => {
              const next = new Map(prev);
              next.set(peerId, new MediaStream([event.track]));
              return next;
            });
            event.track.onended = () => {
              receivedRemoteVideoTracksRef.current.delete(event.track.id);
              setRemoteCameraStreams((prev) => {
                if (!prev.has(peerId)) return prev;
                const next = new Map(prev);
                next.delete(peerId);
                return next;
              });
            };
          } else {
            setRemoteScreenStreams((prev) => {
              const next = new Map(prev);
              next.set(peerId, remoteStream);
              return next;
            });
            event.track.onended = () => {
              receivedRemoteVideoTracksRef.current.delete(event.track.id);
              setRemoteScreenStreams((prev) => {
                if (!prev.has(peerId)) return prev;
                const next = new Map(prev);
                next.delete(peerId);
                return next;
              });
            };
          }
        } else {
          const existingPrimary = audioElementsRef.current.get(peerId);
          const existingStreamId = existingPrimary?.dataset.streamId;
          const isSecondaryDirectAudio =
            Boolean(existingPrimary && existingStreamId && existingStreamId !== remoteStream.id) ||
            (Boolean(existingPrimary) && remoteStream.getVideoTracks().length > 0);

          if (isSecondaryDirectAudio) {
            let scrAudio = screenAudioElementsRef.current.get(peerId);
            if (!scrAudio) {
              scrAudio = new Audio();
              scrAudio.autoplay = true;
              screenAudioElementsRef.current.set(peerId, scrAudio);
            }
            scrAudio.srcObject = remoteStream;
            scrAudio.muted = isDeafened;
            scrAudio.volume = Math.min(1, Math.max(0, outputVolume / 100));
            if ('setSinkId' in scrAudio && selectedOutputDeviceId) {
              (scrAudio as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> }).setSinkId(selectedOutputDeviceId).catch(() => {});
            }
            scrAudio.play().catch(() => {});
            return;
          }

          if (event.receiver && 'playoutDelayHint' in event.receiver) {
            try {
              (event.receiver as RTCRtpReceiver & { playoutDelayHint?: number }).playoutDelayHint = lowLatencyAudio ? 0.02 : 0.08;
            } catch {}
          }
          let audio = existingPrimary;
          if (!audio) {
            audio = new Audio();
            audio.autoplay = true;
            audioElementsRef.current.set(peerId, audio);
          }
          audio.dataset.streamId = remoteStream.id;
          audio.srcObject = remoteStream;
          const userVol = userVolumes[peerId] ?? 100;
          const isLocallyMuted = userLocalMutes[peerId] ?? false;
          audio.muted = isDeafened || isLocallyMuted;
          audio.volume = Math.min(1, Math.max(0, (outputVolume / 100) * (userVol / 100)));
          if ('setSinkId' in audio && selectedOutputDeviceId) {
            (audio as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> }).setSinkId(selectedOutputDeviceId).catch(() => {});
          }
          audio.play().catch((err) => {
            console.warn('Remote audio playback blocked:', err);
          });
          const eq = userAudioEqRef.current[peerId];
          if (
            globalLoudnessNormalizeRef.current ||
            spatialAudioEnabledRef.current ||
            (eq && (eq.bass !== 0 || eq.treble !== 0 || eq.normalize))
          ) {
            applyRemoteAudioEq(peerId, eq || { bass: 0, treble: 0, normalize: false });
          }
        }
      };

      return pc;
    },
    [
      applyRemoteAudioEq,
      attachIncomingDataChannelHandlers,
      audioElementsRef,
      currentUserRef,
      directCallRef,
      directMediaTrackKindsRef,
      globalLoudnessNormalizeRef,
      iceServersRef,
      isDeafened,
      lowLatencyAudio,
      outputVolume,
      partnerDirectCameraOnRef,
      partnerDirectScreenSharingRef,
      peerIceRecoveryRef,
      receivedRemoteVideoTracksRef,
      screenAudioElementsRef,
      screenStreamRef,
      selectedOutputDeviceId,
      setRemoteCameraStreams,
      setRemoteScreenStreams,
      spatialAudioEnabledRef,
      userAudioEqRef,
      userLocalMutes,
      userVolumes,
      voiceE2eeKeyRef,
    ]
  );

  const isPttActiveRef = useRef(isPttActive);
  isPttActiveRef.current = isPttActive;

  useEffect(() => {
    const inAnyVoice = Boolean(connectedVoiceChannelId || directCallStatus === 'connected');
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');

    const applyPttState = (pressed: boolean) => {
      if (pressed === isPttActiveRef.current) return;
      isPttActiveRef.current = pressed;
      setIsPttActive(pressed);
      if (pttBeepRef.current && tsSoundEffectsRef.current) {
        playTeamSpeakChime(pressed ? 'ptt_on' : 'ptt_off');
      }
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = pressed ? !isMuted : false;
        });
      }
      socket?.emit('user_speaking', { isSpeaking: pressed });
      setIsSpeaking(pressed);
    };

    if (isTauri) {
      import('@tauri-apps/api/core')
        .then(({ invoke }) =>
          invoke('set_global_ptt', {
            enabled: inputMode === 'ptt' && inAnyVoice,
            key: pttKey,
            releaseDelayMs: pttReleaseDelayMs,
          })
        )
        .catch(() => {});
    }

    if (inputMode !== 'ptt' || !inAnyVoice) return;

    let releaseTimer: number | null = null;
    const cancelReleaseTimer = () => {
      if (releaseTimer !== null) {
        window.clearTimeout(releaseTimer);
        releaseTimer = null;
      }
    };
    const triggerPress = () => {
      cancelReleaseTimer();
      applyPttState(true);
    };
    const triggerRelease = () => {
      if (pttReleaseDelayMs > 0) {
        cancelReleaseTimer();
        releaseTimer = window.setTimeout(() => {
          releaseTimer = null;
          applyPttState(false);
        }, pttReleaseDelayMs);
      } else {
        applyPttState(false);
      }
    };

    const mouseButtonMap: Record<string, number> = {
      MouseMiddle: 1,
      MiddleMouse: 1,
      Mouse3: 1,
      Mouse4: 3,
      XButton1: 3,
      Mouse5: 4,
      XButton2: 4,
    };
    const targetMouseButton = mouseButtonMap[pttKey] ?? null;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === pttKey) triggerPress();
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === pttKey) triggerRelease();
    };
    const handleMouseDown = (e: MouseEvent) => {
      if (targetMouseButton !== null && e.button === targetMouseButton) {
        e.preventDefault();
        triggerPress();
      }
    };
    const handleMouseUp = (e: MouseEvent) => {
      if (targetMouseButton !== null && e.button === targetMouseButton) {
        e.preventDefault();
        triggerRelease();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    if (targetMouseButton !== null) {
      window.addEventListener('mousedown', handleMouseDown);
      window.addEventListener('mouseup', handleMouseUp);
    }

    let unlistenGlobalPtt: (() => void) | null = null;
    if (isTauri) {
      import('@tauri-apps/api/event')
        .then(({ listen }) =>
          listen<boolean>('global-ptt-state', (ev) => {
            applyPttState(Boolean(ev.payload));
          })
        )
        .then((fn) => {
          unlistenGlobalPtt = fn;
        })
        .catch(() => {});
    }

    return () => {
      cancelReleaseTimer();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if (targetMouseButton !== null) {
        window.removeEventListener('mousedown', handleMouseDown);
        window.removeEventListener('mouseup', handleMouseUp);
      }
      if (unlistenGlobalPtt) unlistenGlobalPtt();
      if (isTauri) {
        import('@tauri-apps/api/core')
          .then(({ invoke }) =>
            invoke('set_global_ptt', { enabled: false, key: pttKey, releaseDelayMs: pttReleaseDelayMs })
          )
          .catch(() => {});
      }
    };
  }, [
    connectedVoiceChannelId,
    directCallStatus,
    inputMode,
    isMuted,
    localStreamRef,
    pttBeepRef,
    pttKey,
    pttReleaseDelayMs,
    setIsPttActive,
    setIsSpeaking,
    socket,
    tsSoundEffectsRef,
  ]);

  return { createPeerConnection };
}
