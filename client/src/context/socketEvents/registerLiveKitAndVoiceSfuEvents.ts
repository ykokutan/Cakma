import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type { Channel, ScreenShareLaserPoint, Server, User, ViewerStreamQuality } from '../../types';
import type { RadioBotState } from '../types/common';
import type { UserAudioEq } from '../../hooks/useRemoteAudioEqNormalizer';
import type { IceRecoveryController } from '../../utils/webrtcIceRecovery';
import { createLiveKitE2eeConfig } from '../../utils/livekitE2ee';
import { playTeamSpeakChime, sendDesktopNotification } from '../../utils/tsSoundEffects';
import { applyAudioBitrate, playServerOrSynthSound, setOpusBitrateInSdp } from '../../utils/voiceSoundAndBitrate';
import { appToast } from '../../utils/appDialogs';

type AudioElementWithSink = HTMLAudioElement & { setSinkId?: (deviceId: string) => Promise<void> };

export interface RegisterLiveKitAndVoiceSfuEventsParams {
  newSocket: Socket;
  backendUrl: string;
  currentUserRef: MutableRefObject<User | null>;
  onlineUsersRef: MutableRefObject<User[]>;
  serversRef: MutableRefObject<Server[]>;
  currentServerHostRef: MutableRefObject<string>;
  activeChannelRef: MutableRefObject<Channel | null>;
  activeServerRef: MutableRefObject<Server | null>;
  livekitRoomRef: MutableRefObject<{
    localParticipant: {
      publishTrack: (track: MediaStreamTrack, opts?: Record<string, unknown>) => Promise<unknown>;
      unpublishTrack: (track: MediaStreamTrack) => void;
    };
    disconnect: () => void;
    on: (event: string, listener: (...args: unknown[]) => void) => void;
    connect: (url: string, token: string) => Promise<void>;
    setE2EEEnabled: (enabled: boolean) => Promise<void>;
  } | null>;
  livekitScreenTracksRef: MutableRefObject<Array<{ track?: MediaStreamTrack }>>;
  livekitRemoteVideoPubsRef: MutableRefObject<Map<string, { setVideoQuality?: (q: number) => void }>>;
  voiceE2eeEnabledRef: MutableRefObject<boolean>;
  voiceE2eePassphraseRef: MutableRefObject<string>;
  userVolumesRef: MutableRefObject<Record<string, number>>;
  userLocalMutesRef: MutableRefObject<Record<string, boolean>>;
  isDeafenedRef: MutableRefObject<boolean>;
  outputVolumeRef: MutableRefObject<number>;
  selectedOutputDeviceIdRef: MutableRefObject<string>;
  globalLoudnessNormalizeRef: MutableRefObject<boolean>;
  spatialAudioEnabledRef: MutableRefObject<boolean>;
  userAudioEqRef: MutableRefObject<Record<string, UserAudioEq>>;
  audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  localStreamRef: MutableRefObject<MediaStream | null>;
  screenStreamRef: MutableRefObject<MediaStream | null>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  peerIceRecoveryRef: MutableRefObject<Map<string, IceRecoveryController>>;
  pendingIceCandidatesRef: MutableRefObject<Map<string, RTCIceCandidateInit[]>>;
  iceServersRef: MutableRefObject<RTCIceServer[]>;
  lastVoiceChannelIdRef: MutableRefObject<string | null>;
  tsSoundEffectsRef: MutableRefObject<boolean>;
  isMuted: boolean;
  setSfuE2eeActive: Dispatch<SetStateAction<boolean>>;
  setVoiceTransportMode: Dispatch<SetStateAction<'p2p' | 'sfu'>>;
  setOnlineUsers: Dispatch<SetStateAction<User[]>>;
  setRemoteScreenStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  setActiveMeetingNotesBanner: Dispatch<
    SetStateAction<{ channelId: string; active: boolean; startedBy: string; startedAt: string } | null>
  >;
  setActiveSoundboardEffect: Dispatch<SetStateAction<{ soundId: string; username: string } | null>>;
  setRadioBotState: Dispatch<SetStateAction<RadioBotState>>;
  setPrioritySpeakerUsername: Dispatch<SetStateAction<string | null>>;
  setRemoteWebcamUserIds: Dispatch<SetStateAction<string[]>>;
  setConnectedVoiceChannelId: Dispatch<SetStateAction<string | null>>;
  setIsMuted: Dispatch<SetStateAction<boolean>>;
  setIsDeafened: Dispatch<SetStateAction<boolean>>;
  setLaserPoints: Dispatch<SetStateAction<ScreenShareLaserPoint[]>>;
  setVoicePasswordError: Dispatch<SetStateAction<string | null>>;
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
  setVoicePullNotice: Dispatch<
    SetStateAction<{ status: 'sent' | 'accepted' | 'rejected'; message: string } | null>
  >;
  setActiveWhisperFrom: Dispatch<SetStateAction<string | null>>;
  applyRemoteAudioEq: (userId: string, eq: UserAudioEq) => void;
  disposeRemoteAudioEqChain: (userId: string) => void;
  getLocalAudioStream: (forceNew?: boolean) => Promise<MediaStream | null>;
  createPeerConnection: (targetUserId: string, stream: MediaStream, sock: Socket) => RTCPeerConnection;
  cleanupWebRTC: () => void;
}

export function registerLiveKitAndVoiceSfuEvents({
  newSocket,
  backendUrl,
  currentUserRef,
  onlineUsersRef,
  serversRef,
  currentServerHostRef,
  activeChannelRef,
  activeServerRef,
  livekitRoomRef,
  livekitScreenTracksRef,
  livekitRemoteVideoPubsRef,
  voiceE2eeEnabledRef,
  voiceE2eePassphraseRef,
  userVolumesRef,
  userLocalMutesRef,
  isDeafenedRef,
  outputVolumeRef,
  selectedOutputDeviceIdRef,
  globalLoudnessNormalizeRef,
  spatialAudioEnabledRef,
  userAudioEqRef,
  audioElementsRef,
  localStreamRef,
  screenStreamRef,
  peerConnectionsRef,
  peerIceRecoveryRef,
  pendingIceCandidatesRef,
  iceServersRef,
  lastVoiceChannelIdRef,
  tsSoundEffectsRef,
  isMuted,
  setSfuE2eeActive,
  setVoiceTransportMode,
  setOnlineUsers,
  setRemoteScreenStreams,
  setActiveMeetingNotesBanner,
  setActiveSoundboardEffect,
  setRadioBotState,
  setPrioritySpeakerUsername,
  setRemoteWebcamUserIds,
  setConnectedVoiceChannelId,
  setIsMuted,
  setIsDeafened,
  setLaserPoints,
  setVoicePasswordError,
  setVoicePullInvite,
  setVoicePullNotice,
  setActiveWhisperFrom,
  applyRemoteAudioEq,
  disposeRemoteAudioEqChain,
  getLocalAudioStream,
  createPeerConnection,
  cleanupWebRTC,
}: RegisterLiveKitAndVoiceSfuEventsParams) {
  newSocket.on('voice_sfu_token', async ({ token, path }: { token: string; roomName: string; path?: string }) => {
    if (!token) return;
    const resolveSfuPeerId = (identity: string): string => {
      const lower = (identity || '').toLowerCase();
      const found = onlineUsersRef.current.find((u) => u.username.toLowerCase() === lower);
      return found?.id || `sfu-${identity}`;
    };
    try {
      const { Room, RoomEvent, Track } = await import('livekit-client');
      if (livekitRoomRef.current) {
        for (const pub of livekitScreenTracksRef.current) {
          try {
            if (pub?.track) livekitRoomRef.current.localParticipant.unpublishTrack(pub.track);
          } catch {}
        }
        livekitScreenTracksRef.current = [];
        livekitRemoteVideoPubsRef.current.clear();
        try {
          livekitRoomRef.current.disconnect();
        } catch {}
        livekitRoomRef.current = null;
      }
      const lkWsUrl = `${backendUrl.replace(/^http/i, 'ws')}${path || '/livekit'}`;
      const e2eeHandle =
        voiceE2eeEnabledRef.current && voiceE2eePassphraseRef.current
          ? await createLiveKitE2eeConfig(voiceE2eePassphraseRef.current)
          : null;
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        publishDefaults: {
          simulcast: true,
        },
        ...(e2eeHandle ? { e2ee: e2eeHandle.e2eeOptions } : {}),
      });
      if (e2eeHandle) {
        try {
          await room.setE2EEEnabled(true);
          setSfuE2eeActive(true);
        } catch {
          setSfuE2eeActive(false);
        }
      } else {
        setSfuE2eeActive(false);
      }

      room.on(RoomEvent.TrackSubscribed, (track, pub, participant) => {
        const peerIdentity = participant?.identity || participant?.sid || 'sfu-peer';
        const peerId = resolveSfuPeerId(peerIdentity);
        if (track.kind === Track.Kind.Audio) {
          const el = track.attach() as AudioElementWithSink;
          const userVol = userVolumesRef.current[peerId] ?? 100;
          const localMute = userLocalMutesRef.current[peerId] ?? false;
          el.muted = isDeafenedRef.current || localMute;
          el.volume = Math.min(1, Math.max(0, (outputVolumeRef.current / 100) * (userVol / 100)));
          const outDev = selectedOutputDeviceIdRef.current;
          if (outDev && typeof el.setSinkId === 'function') {
            try {
              void el.setSinkId(outDev);
            } catch {}
          }
          audioElementsRef.current.set(peerId, el);
          const savedEq = userAudioEqRef.current[peerId];
          if (
            globalLoudnessNormalizeRef.current ||
            spatialAudioEnabledRef.current ||
            (savedEq && (savedEq.bass !== 0 || savedEq.treble !== 0 || savedEq.normalize))
          ) {
            setTimeout(() => applyRemoteAudioEq(peerId, savedEq || { bass: 0, treble: 0, normalize: false }), 50);
          }
        } else if (track.kind === Track.Kind.Video && track.mediaStreamTrack) {
          const qualityCapable = pub as unknown as { setVideoQuality?: (q: number) => void };
          if (qualityCapable && typeof qualityCapable.setVideoQuality === 'function') {
            livekitRemoteVideoPubsRef.current.set(peerId, qualityCapable);
          }
          const ms = new MediaStream([track.mediaStreamTrack]);
          setRemoteScreenStreams((prev) => {
            const next = new Map(prev);
            next.set(peerId, ms);
            return next;
          });
        }
      });

      room.on(RoomEvent.TrackUnsubscribed, (track, _pub, participant) => {
        const peerIdentity = participant?.identity || participant?.sid || 'sfu-peer';
        const peerId = resolveSfuPeerId(peerIdentity);
        if (track.kind === Track.Kind.Audio) {
          track.detach();
          audioElementsRef.current.get(peerId)?.remove();
          audioElementsRef.current.delete(peerId);
          disposeRemoteAudioEqChain(peerId);
        } else if (track.kind === Track.Kind.Video) {
          livekitRemoteVideoPubsRef.current.delete(peerId);
          setRemoteScreenStreams((prev) => {
            const next = new Map(prev);
            next.delete(peerId);
            return next;
          });
        }
      });

      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        const activeSet = new Set(
          (speakers || []).map((s) => (s?.identity || '').toLowerCase()).filter(Boolean)
        );
        setOnlineUsers((prev) =>
          prev.map((u) => {
            if (!u.currentVoiceChannelId) return u;
            const nextSpeaking = activeSet.has(u.username.toLowerCase());
            return u.isSpeaking === nextSpeaking ? u : { ...u, isSpeaking: nextSpeaking };
          })
        );
      });

      await room.connect(lkWsUrl, token);
      livekitRoomRef.current = room as unknown as NonNullable<typeof livekitRoomRef.current>;
      setVoiceTransportMode('sfu');

      const localStream = await getLocalAudioStream();
      const audioTrack = localStream?.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !isMuted;
        await room.localParticipant.publishTrack(audioTrack, {
          source: Track.Source.Microphone,
        });
      }

      if (screenStreamRef.current) {
        for (const st of screenStreamRef.current.getTracks()) {
          try {
            const pub = await room.localParticipant.publishTrack(st, {
              source: st.kind === 'video' ? Track.Source.ScreenShare : Track.Source.ScreenShareAudio,
              simulcast: st.kind === 'video',
            });
            livekitScreenTracksRef.current.push(pub as unknown as { track?: MediaStreamTrack });
          } catch {}
        }
      }

      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
    } catch (err) {
      console.warn('[SFU] LiveKit bağlantısı kurulamadı, P2P Mesh ile devam ediliyor:', err);
      setSfuE2eeActive(false);
      setVoiceTransportMode('p2p');
    }
  });

  newSocket.on('voice_sfu_unavailable', ({ reason, url }: { reason?: string; url?: string }) => {
    console.warn(
      `[SFU] LiveKit SFU kullanılamıyor (${url || 'varsayılan'}): ${reason || 'Bilinmeyen neden'}. P2P Mesh ile devam ediliyor.`
    );
    setSfuE2eeActive(false);
    setVoiceTransportMode('p2p');
  });

  newSocket.on(
    'voice_meeting_notes_banner',
    (payload: { channelId: string; active: boolean; startedBy: string; startedAt: string }) => {
      if (!payload?.channelId) return;
      setActiveMeetingNotesBanner(payload.active ? payload : null);
    }
  );

  newSocket.on('voice_soundboard_played', ({ soundId, username }: { soundId: string; username: string }) => {
    playServerOrSynthSound(soundId, serversRef.current, currentServerHostRef.current);
    setActiveSoundboardEffect({ soundId, username });
    setTimeout(() => {
      setActiveSoundboardEffect(null);
    }, 2500);
  });

  newSocket.on('voice_radio_synced', (state: Partial<RadioBotState>) => {
    setRadioBotState((prev) => ({ ...prev, ...state }));
  });

  newSocket.on('priority_speaker_active', ({ userId, username, active }: { userId: string; username: string; active: boolean }) => {
    setPrioritySpeakerUsername(active ? username : null);
    audioElementsRef.current.forEach((audio, pId) => {
      const baseVol = Math.min(1, Math.max(0, ((userVolumesRef.current[pId] ?? 100) / 100) * (outputVolumeRef.current / 100)));
      audio.volume = active ? (pId !== userId ? Math.max(0.05, baseVol * 0.25) : baseVol) : baseVol;
    });
  });

  newSocket.on('user_webcam_update', ({ userId, active }: { userId: string; active: boolean }) => {
    setRemoteWebcamUserIds((prev) => (active ? [...new Set([...prev, userId])] : prev.filter((id) => id !== userId)));
  });

  newSocket.on(
    'voice_state_update',
    ({
      userId,
      channelId,
      isMuted: nextMuted,
      isDeafened: nextDeafened,
    }: {
      userId: string;
      channelId?: string | null;
      isMuted?: boolean;
      isDeafened?: boolean;
    }) => {
      setOnlineUsers((prev) =>
        prev.map((u) => {
          if (u.id === userId) {
            return {
              ...u,
              currentVoiceChannelId: channelId || undefined,
              isMuted: nextMuted ?? u.isMuted,
              isDeafened: nextDeafened ?? u.isDeafened,
            };
          }
          return u;
        })
      );
    }
  );

  newSocket.on('afk_moved', ({ channelId, channelName }: { channelId: string; channelName: string }) => {
    setConnectedVoiceChannelId(channelId);
    setIsMuted(true);
    appToast(`Hareketsiz kaldığınız için "${channelName}" AFK odasına taşındınız.`, 'info');
    if (currentUserRef.current?.status !== 'dnd') {
      sendDesktopNotification('AFK Taşıma', `Hareketsiz kaldığınız için "${channelName}" odasına taşındınız.`);
    }
  });

  newSocket.on(
    'screen_share_quality_request',
    async ({ fromUserId, quality }: { fromUserId: string; quality: ViewerStreamQuality }) => {
      const pc = peerConnectionsRef.current.get(fromUserId);
      const localScreenTrack = screenStreamRef.current?.getVideoTracks()[0];
      if (!pc || !localScreenTrack) return;

      const sender = pc.getSenders().find((s) => s.track === localScreenTrack);
      if (!sender) return;

      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        const sourceHeight = localScreenTrack.getSettings?.().height || 1080;
        const targetHeightMap: Record<string, number> = {
          '360': 360,
          '480': 480,
          '720': 720,
          '1080': 1080,
        };
        const bitrateMap: Record<string, number> = {
          '360': 1_200_000,
          '480': 2_200_000,
          '720': 4_500_000,
          '1080': 8_000_000,
          source: 15_000_000,
          auto: 10_000_000,
        };

        if (quality === 'auto' || quality === 'source') {
          params.encodings[0].scaleResolutionDownBy = 1;
          delete params.encodings[0].maxFramerate;
        } else {
          const targetH = targetHeightMap[quality] || 1080;
          params.encodings[0].scaleResolutionDownBy = Math.max(1, sourceHeight / targetH);
          if (quality === '360') {
            params.encodings[0].maxFramerate = 24;
          } else if (quality === '480') {
            params.encodings[0].maxFramerate = 30;
          } else {
            delete params.encodings[0].maxFramerate;
          }
        }
        params.encodings[0].maxBitrate = bitrateMap[quality] ?? 10_000_000;
        await sender.setParameters(params);
      } catch {}
    }
  );

  newSocket.on(
    'server_moderation_voice',
    ({ isServerMuted, isServerDeafened }: { isServerMuted: boolean; isServerDeafened: boolean }) => {
      if (isServerMuted) {
        setIsMuted(true);
        if (localStreamRef.current) {
          localStreamRef.current.getAudioTracks().forEach((t) => {
            t.enabled = false;
          });
        }
      }
      if (isServerDeafened) {
        setIsDeafened(true);
        audioElementsRef.current.forEach((audio) => {
          audio.muted = true;
        });
      }
    }
  );

  newSocket.on('screen_share_laser', (point: ScreenShareLaserPoint) => {
    if (!point?.id) return;
    setLaserPoints((prev) => [...prev.slice(-30), point]);
    window.setTimeout(() => {
      setLaserPoints((prev) => prev.filter((p) => p.id !== point.id));
    }, 2200);
  });

  newSocket.on('screen_share_change', ({ userId, isSharing }: { userId: string; isSharing: boolean }) => {
    setOnlineUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, isScreenSharing: isSharing } : u)));
    if (!isSharing) {
      setRemoteScreenStreams((prev) => {
        const next = new Map(prev);
        next.delete(userId);
        return next;
      });
    }
  });

  newSocket.on('moved_to_voice_channel', ({ channelId }: { channelId: string; channelName?: string; movedBy?: string; isSelf?: boolean }) => {
    cleanupWebRTC();
    setVoicePasswordError(null);
    setConnectedVoiceChannelId(channelId);
    if (tsSoundEffectsRef.current) {
      playTeamSpeakChime('join');
    }
  });

  newSocket.on(
    'voice_pull_invite',
    (invite: {
      requestId: string;
      fromUserId: string;
      fromUsername: string;
      fromAvatar?: string;
      targetChannelId: string;
      channelName: string;
      serverName: string;
    }) => {
      setVoicePullInvite(invite);
      if (currentUserRef.current?.status !== 'dnd') {
        playTeamSpeakChime('whisper');
        sendDesktopNotification(
          'Ses Odasına Davet',
          `${invite.fromUsername} sizi #${invite.channelName} ses odasına çekmek istiyor.`
        );
      }
    }
  );

  newSocket.on(
    'voice_pull_status',
    (statusPayload: { status: 'sent' | 'accepted' | 'rejected'; message: string }) => {
      setVoicePullNotice(statusPayload);
      if (statusPayload.status === 'rejected' && currentUserRef.current?.status !== 'dnd') {
        playTeamSpeakChime('whisper');
      }
      window.setTimeout(() => {
        setVoicePullNotice((prev) => (prev?.message === statusPayload.message ? null : prev));
      }, 5000);
    }
  );

  newSocket.on('voice_room_users', async ({ peers }: { peers: User[] }) => {
    const localStream = await getLocalAudioStream();
    if (!localStream) return;

    for (const peer of peers) {
      const pc = createPeerConnection(peer.id, localStream, newSocket);
      peerConnectionsRef.current.set(peer.id, pc);

      if (peer.isScreenSharing && !screenStreamRef.current) {
        try {
          pc.addTransceiver('video', { direction: 'recvonly' });
        } catch {}
      }

      const offer = await pc.createOffer();
      const targetKbps = activeChannelRef.current?.bitrateKbps || activeServerRef.current?.bitrateKbps || 128;
      const modifiedOffer = new RTCSessionDescription({
        type: offer.type,
        sdp: setOpusBitrateInSdp(offer.sdp || '', targetKbps),
      });
      await pc.setLocalDescription(modifiedOffer);
      applyAudioBitrate(pc, targetKbps);
      newSocket.emit('webrtc_signal', {
        targetUserId: peer.id,
        signal: modifiedOffer,
        type: 'offer',
      });
    }
  });

  newSocket.on('user_joined_voice', async ({ user }: { user: User }) => {
    if (tsSoundEffectsRef.current) {
      playTeamSpeakChime('join');
    }
    const localStream = await getLocalAudioStream();
    if (!localStream) return;
    const pc = createPeerConnection(user.id, localStream, newSocket);
    peerConnectionsRef.current.set(user.id, pc);
  });

  newSocket.on('user_left_voice', ({ userId }: { userId: string }) => {
    if (tsSoundEffectsRef.current) {
      playTeamSpeakChime('leave');
    }
    if (peerIceRecoveryRef.current.has(userId)) {
      peerIceRecoveryRef.current.get(userId)?.dispose();
      peerIceRecoveryRef.current.delete(userId);
    }
    if (peerConnectionsRef.current.has(userId)) {
      peerConnectionsRef.current.get(userId)?.close();
      peerConnectionsRef.current.delete(userId);
    }
    if (audioElementsRef.current.has(userId)) {
      audioElementsRef.current.get(userId)?.remove();
      audioElementsRef.current.delete(userId);
    }
    setRemoteScreenStreams((prev) => {
      if (!prev.has(userId)) return prev;
      const next = new Map(prev);
      next.delete(userId);
      return next;
    });
  });

  newSocket.on(
    'webrtc_signal',
    async ({
      senderUserId,
      signal,
      type,
    }: {
      senderUserId: string;
      signal: RTCSessionDescriptionInit | RTCIceCandidateInit;
      type: 'offer' | 'answer' | 'candidate';
    }) => {
      let pc = peerConnectionsRef.current.get(senderUserId);

      if (type === 'offer') {
        const localStream = await getLocalAudioStream();
        if (!localStream) return;

        if (!pc) {
          pc = createPeerConnection(senderUserId, localStream, newSocket);
          peerConnectionsRef.current.set(senderUserId, pc);
        }

        await pc.setRemoteDescription(new RTCSessionDescription(signal as RTCSessionDescriptionInit));
        const queued = pendingIceCandidatesRef.current.get(senderUserId) || [];
        pendingIceCandidatesRef.current.delete(senderUserId);
        for (const cand of queued) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch (e) {
            console.warn('Queued ICE candidate error:', e);
          }
        }
        const answer = await pc.createAnswer();
        const targetKbps = activeChannelRef.current?.bitrateKbps || activeServerRef.current?.bitrateKbps || 128;
        const modifiedAnswer = new RTCSessionDescription({
          type: answer.type,
          sdp: setOpusBitrateInSdp(answer.sdp || '', targetKbps),
        });
        await pc.setLocalDescription(modifiedAnswer);
        applyAudioBitrate(pc, targetKbps);

        newSocket.emit('webrtc_signal', {
          targetUserId: senderUserId,
          signal: modifiedAnswer,
          type: 'answer',
        });

        if (screenStreamRef.current) {
          const hasNegotiatedVideo = pc
            .getTransceivers()
            .some(
              (t) =>
                t.sender.track?.kind === 'video' &&
                (t.currentDirection === 'sendonly' || t.currentDirection === 'sendrecv')
            );
          if (!hasNegotiatedVideo) {
            try {
              const reOffer = await pc.createOffer();
              await pc.setLocalDescription(reOffer);
              newSocket.emit('webrtc_signal', {
                targetUserId: senderUserId,
                signal: reOffer,
                type: 'offer',
              });
            } catch {}
          }
        }
      } else if (type === 'answer') {
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal as RTCSessionDescriptionInit));
          const queued = pendingIceCandidatesRef.current.get(senderUserId) || [];
          pendingIceCandidatesRef.current.delete(senderUserId);
          for (const cand of queued) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch (e) {
              console.warn('Queued ICE candidate error:', e);
            }
          }
        }
      } else if (type === 'candidate') {
        if (signal) {
          const candidateInit = signal as RTCIceCandidateInit;
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
            } catch (e) {
              console.warn('ICE candidate addition error:', e);
            }
          } else {
            const existing = pendingIceCandidatesRef.current.get(senderUserId) || [];
            existing.push(candidateInit);
            pendingIceCandidatesRef.current.set(senderUserId, existing);
          }
        }
      }
    }
  );

  newSocket.on('ice_servers', (servers: RTCIceServer[]) => {
    if (Array.isArray(servers) && servers.length > 0) {
      iceServersRef.current = servers;
    }
  });

  newSocket.on('whisper_receive', ({ senderUsername, active }: { senderUsername: string; active: boolean }) => {
    if (active) {
      setActiveWhisperFrom(senderUsername);
      if (tsSoundEffectsRef.current) {
        playTeamSpeakChime('whisper');
      }
    } else {
      setActiveWhisperFrom(null);
    }
  });

  newSocket.on(
    'voice_password_error',
    ({ message }: { channelId: string; channelName: string; message: string }) => {
      lastVoiceChannelIdRef.current = null;
      setVoicePasswordError(message);
      setConnectedVoiceChannelId(null);
      cleanupWebRTC();
    }
  );
}
