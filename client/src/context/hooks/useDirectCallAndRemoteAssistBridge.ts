import { useCallback, useEffect } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  DirectCallQualityStats,
  DirectCallState,
  RemoteAssistAnnotationStroke,
  RemoteAssistState,
  RemoteMonitorInfo,
} from '../../types';
import { pruneExpiredAnnotations } from '../../utils/remoteAssistHelpers';
import { setDirectCallQualitySnapshot } from '../PresenceStore';

interface UseDirectCallAndRemoteAssistBridgeParams {
  tauriInvokeRef: MutableRefObject<((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null>;
  remoteAssistRef: MutableRefObject<RemoteAssistState>;
  setRemoteAssist: Dispatch<SetStateAction<RemoteAssistState>>;
  remoteAssistSafeModeRef: MutableRefObject<boolean>;
  setRemoteAssistSafeModeState: Dispatch<SetStateAction<boolean>>;
  setIsDirectScreenSharing: Dispatch<SetStateAction<boolean>>;
  setPartnerDirectScreenSharing: Dispatch<SetStateAction<boolean>>;
  setIsDirectCameraOn: Dispatch<SetStateAction<boolean>>;
  setPartnerDirectCameraOn: Dispatch<SetStateAction<boolean>>;
  setLocalDirectCameraStream: Dispatch<SetStateAction<MediaStream | null>>;
  setRemoteLaser: Dispatch<SetStateAction<{ x: number; y: number; active: boolean } | null>>;
  setRemoteAnnotations: Dispatch<SetStateAction<RemoteAssistAnnotationStroke[]>>;
  remoteAnnotations: RemoteAssistAnnotationStroke[];
  directCall: DirectCallState | null;
  directCallRef: MutableRefObject<DirectCallState | null>;
  directScreenStreamRef: MutableRefObject<MediaStream | null>;
  directCameraStreamRef: MutableRefObject<MediaStream | null>;
  setRemoteScreenStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  setRemoteCameraStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  remoteDataChannelsRef: MutableRefObject<Map<string, { control?: RTCDataChannel; move?: RTCDataChannel }>>;
  screenAudioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  directMediaTrackKindsRef: MutableRefObject<Map<string, 'screen' | 'camera'>>;
  receivedRemoteVideoTracksRef: MutableRefObject<Map<string, { peerId: string; track: MediaStreamTrack; stream: MediaStream }>>;
  directStatsPrevRef: MutableRefObject<{ timestamp: number; bytes: number } | null>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  DEFAULT_REMOTE_ASSIST_STATE: RemoteAssistState;
}

export const isTauriDesktopEnv = () =>
  typeof window !== 'undefined' &&
  ('__TAURI_INTERNALS__' in window ||
    window.location.hostname === 'tauri.localhost' ||
    window.location.protocol === 'tauri:');

export function useDirectCallAndRemoteAssistBridge({
  tauriInvokeRef,
  remoteAssistRef,
  setRemoteAssist,
  remoteAssistSafeModeRef,
  setRemoteAssistSafeModeState,
  setIsDirectScreenSharing,
  setPartnerDirectScreenSharing,
  setIsDirectCameraOn,
  setPartnerDirectCameraOn,
  setLocalDirectCameraStream,
  setRemoteLaser,
  setRemoteAnnotations,
  remoteAnnotations,
  directCall,
  directCallRef,
  directScreenStreamRef,
  directCameraStreamRef,
  setRemoteScreenStreams,
  setRemoteCameraStreams,
  remoteDataChannelsRef,
  screenAudioElementsRef,
  directMediaTrackKindsRef,
  receivedRemoteVideoTracksRef,
  directStatsPrevRef,
  peerConnectionsRef,
  DEFAULT_REMOTE_ASSIST_STATE,
}: UseDirectCallAndRemoteAssistBridgeParams) {
  const getTauriInvoke = async () => {
    if (!tauriInvokeRef.current) {
      const mod = await import('@tauri-apps/api/core');
      tauriInvokeRef.current = mod.invoke as (
        cmd: string,
        args?: Record<string, unknown>
      ) => Promise<unknown>;
    }
    return tauriInvokeRef.current;
  };

  const setRemoteAssistSafeMode = useCallback(
    (enabled: boolean) => {
      setRemoteAssistSafeModeState(enabled);
      remoteAssistSafeModeRef.current = enabled;
      try {
        localStorage.setItem('cakma_remote_assist_safe_mode', String(enabled));
      } catch {}
      if (isTauriDesktopEnv()) {
        void getTauriInvoke()
          .then((invoke) => invoke('set_remote_assist_safe_mode', { enabled }))
          .catch(() => {});
      }
    },
    [remoteAssistSafeModeRef, setRemoteAssistSafeModeState]
  );

  const syncTauriRemoteAssistHost = async (opts: {
    active: boolean;
    controllerName?: string;
    paused?: boolean;
    monitor?: RemoteMonitorInfo | null;
  }) => {
    if (!isTauriDesktopEnv()) return;
    try {
      const invoke = await getTauriInvoke();
      await invoke('set_remote_assist_safe_mode', { enabled: remoteAssistSafeModeRef.current });
      await invoke('set_remote_assist_killswitch', { active: opts.active && !opts.paused });
      await invoke('set_remote_assist_host_hud', {
        active: opts.active,
        controllerName: opts.controllerName,
        paused: Boolean(opts.paused),
        monitorX: opts.monitor?.x,
        monitorY: opts.monitor?.y,
        monitorW: opts.monitor?.width,
        monitorH: opts.monitor?.height,
      });
    } catch {
      // Ignore Tauri HUD failures on unsupported targets
    }
  };

  const forwardOverlayEventToTauri = async (payload: Record<string, unknown>) => {
    if (!isTauriDesktopEnv()) return;
    try {
      const invoke = await getTauriInvoke();
      await invoke('push_remote_assist_overlay_event', { payload });
    } catch {}
  };

  const dispatchIncomingRemoteInput = async (payload: {
    kind: string;
    x?: number;
    y?: number;
    button?: number;
    delta_x?: number;
    delta_y?: number;
    key?: string;
    code?: string;
    text?: string;
    ctrl?: boolean;
    alt?: boolean;
    shift?: boolean;
    meta?: boolean;
    monitor_x?: number;
    monitor_y?: number;
    monitor_w?: number;
    monitor_h?: number;
  }) => {
    if (
      remoteAssistRef.current.status !== 'being_controlled' ||
      remoteAssistRef.current.paused ||
      !remoteAssistRef.current.permissions.control
    ) {
      return;
    }
    if (!isTauriDesktopEnv()) return;
    try {
      const invoke = await getTauriInvoke();
      await invoke('simulate_remote_input', { payload });
    } catch {
      // Ignore input simulation errors on unsupported platforms
    }
  };

  const cleanupDirectCallMedia = (partnerId?: string) => {
    setIsDirectScreenSharing(false);
    setPartnerDirectScreenSharing(false);
    setIsDirectCameraOn(false);
    setPartnerDirectCameraOn(false);
    setLocalDirectCameraStream(null);
    setDirectCallQualitySnapshot(null);
    setRemoteLaser(null);
    setRemoteAnnotations([]);
    setRemoteAssist(DEFAULT_REMOTE_ASSIST_STATE);

    if (directScreenStreamRef.current) {
      directScreenStreamRef.current.getTracks().forEach((t) => t.stop());
      directScreenStreamRef.current = null;
    }
    if (directCameraStreamRef.current) {
      directCameraStreamRef.current.getTracks().forEach((t) => t.stop());
      directCameraStreamRef.current = null;
    }

    if (partnerId) {
      setRemoteScreenStreams((prev) => {
        if (!prev.has(partnerId)) return prev;
        const next = new Map(prev);
        next.delete(partnerId);
        return next;
      });
      setRemoteCameraStreams((prev) => {
        if (!prev.has(partnerId)) return prev;
        const next = new Map(prev);
        next.delete(partnerId);
        return next;
      });
      const channels = remoteDataChannelsRef.current.get(partnerId);
      if (channels) {
        try {
          channels.control?.close();
        } catch {}
        try {
          channels.move?.close();
        } catch {}
        remoteDataChannelsRef.current.delete(partnerId);
      }
      const scrAudio = screenAudioElementsRef.current.get(partnerId);
      if (scrAudio) {
        scrAudio.srcObject = null;
        scrAudio.remove();
        screenAudioElementsRef.current.delete(partnerId);
      }
    } else {
      setRemoteScreenStreams(new Map());
      setRemoteCameraStreams(new Map());
      remoteDataChannelsRef.current.forEach((chs) => {
        try {
          chs.control?.close();
        } catch {}
        try {
          chs.move?.close();
        } catch {}
      });
      remoteDataChannelsRef.current.clear();
      screenAudioElementsRef.current.forEach((audio) => {
        audio.srcObject = null;
        audio.remove();
      });
      screenAudioElementsRef.current.clear();
    }

    directMediaTrackKindsRef.current.clear();
    receivedRemoteVideoTracksRef.current.clear();
    directStatsPrevRef.current = null;
    void syncTauriRemoteAssistHost({ active: false });
  };

  const attachIncomingDataChannelHandlers = (peerId: string, dc: RTCDataChannel) => {
    const existing = remoteDataChannelsRef.current.get(peerId) || {};
    if (dc.label === 'ra-move') {
      existing.move = dc;
    } else if (dc.label === 'ra-control') {
      existing.control = dc;
    } else {
      return;
    }
    remoteDataChannelsRef.current.set(peerId, existing);

    const updateTransport = () => {
      if (directCallRef.current?.partner.id !== peerId) return;
      const chs = remoteDataChannelsRef.current.get(peerId);
      const isOpen = chs?.control?.readyState === 'open' || chs?.move?.readyState === 'open';
      setRemoteAssist((prev) => ({
        ...prev,
        inputTransport: isOpen ? 'datachannel' : 'socket',
      }));
    };

    dc.onopen = updateTransport;
    dc.onclose = updateTransport;
    dc.onerror = updateTransport;
    dc.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      try {
        const msg = JSON.parse(ev.data);
        if (msg?.type === 'input' && msg.payload) {
          void dispatchIncomingRemoteInput(msg.payload);
        } else if (msg?.type === 'laser' && msg.payload) {
          if (
            remoteAssistRef.current.status === 'being_controlled' &&
            !remoteAssistRef.current.permissions.annotate
          ) {
            return;
          }
          const lp = {
            x: Math.min(1, Math.max(0, Number(msg.payload.x) || 0)),
            y: Math.min(1, Math.max(0, Number(msg.payload.y) || 0)),
            active: Boolean(msg.payload.active),
          };
          setRemoteLaser(lp.active ? lp : null);
          void forwardOverlayEventToTauri({ type: 'laser', ...lp });
        } else if (msg?.type === 'annotation' && msg.payload) {
          if (
            remoteAssistRef.current.status === 'being_controlled' &&
            !remoteAssistRef.current.permissions.annotate
          ) {
            return;
          }
          if (msg.payload.action === 'clear') {
            setRemoteAnnotations([]);
            void forwardOverlayEventToTauri({ type: 'clear' });
          } else if (msg.payload.action === 'stroke' && msg.payload.stroke) {
            const stamped = { ...msg.payload.stroke, createdAt: Date.now() };
            setRemoteAnnotations((prev) => [...prev.slice(-49), stamped]);
            void forwardOverlayEventToTauri({ type: 'stroke', stroke: stamped });
          }
        }
      } catch {}
    };
    updateTransport();
  };

  const setupDirectDataChannelsOnPeer = (peerId: string, pc: RTCPeerConnection) => {
    try {
      const controlDc = pc.createDataChannel('ra-control', { ordered: true });
      const moveDc = pc.createDataChannel('ra-move', {
        ordered: false,
        maxRetransmits: 0,
      });
      attachIncomingDataChannelHandlers(peerId, controlDc);
      attachIncomingDataChannelHandlers(peerId, moveDc);
    } catch {}
  };

  const renegotiateDirectPeerConnection = async (
    peerId: string,
    pc: RTCPeerConnection,
    activeSocket: Socket | null
  ) => {
    if (!activeSocket || pc.signalingState === 'closed') return;
    try {
      if (pc.signalingState !== 'stable') {
        await new Promise((res) => window.setTimeout(res, 120));
        if ((pc.signalingState as RTCSignalingState) !== 'stable') return;
      }
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      activeSocket.emit('webrtc_signal', {
        targetUserId: peerId,
        signal: offer,
        type: 'offer',
      });
    } catch {}
  };

  useEffect(() => {
    if (remoteAnnotations.length === 0) return;
    const timer = window.setInterval(() => {
      setRemoteAnnotations((prev) => pruneExpiredAnnotations(prev, Date.now(), 4500));
    }, 800);
    return () => window.clearInterval(timer);
  }, [remoteAnnotations.length, setRemoteAnnotations]);

  useEffect(() => {
    if (directCall?.status !== 'connected') {
      setDirectCallQualitySnapshot(null);
      directStatsPrevRef.current = null;
      return;
    }
    const partnerId = directCall.partner.id;
    const poll = async () => {
      const pc = peerConnectionsRef.current.get(partnerId);
      if (!pc || pc.connectionState === 'closed') return;
      try {
        const report = await pc.getStats();
        let rttMs = 0;
        let fps = 0;
        let width = 0;
        let height = 0;
        let totalBytes = 0;
        let packetsLost = 0;
        let packetsReceived = 0;
        let pathType: DirectCallQualityStats['pathType'] = 'unknown';

        const localCandidates = new Map<string, string>();
        const remoteCandidates = new Map<string, string>();
        let selectedPairId: string | null = null;

        interface CandidateStatItem {
          id: string;
          type: string;
          candidateType?: string;
          selectedCandidatePairId?: string;
          nominated?: boolean;
          state?: string;
          currentRoundTripTime?: number;
          localCandidateId?: string;
          remoteCandidateId?: string;
          kind?: string;
          bytesReceived?: number;
          framesPerSecond?: number;
          frameWidth?: number;
          frameHeight?: number;
          packetsLost?: number;
          packetsReceived?: number;
        }
        report.forEach((rawStat: unknown) => {
          const stat = rawStat as CandidateStatItem;
          if (stat.type === 'local-candidate') {
            localCandidates.set(stat.id, stat.candidateType || '');
          } else if (stat.type === 'remote-candidate') {
            remoteCandidates.set(stat.id, stat.candidateType || '');
          } else if (stat.type === 'transport' && stat.selectedCandidatePairId) {
            selectedPairId = stat.selectedCandidatePairId;
          }
        });

        report.forEach((rawStat: unknown) => {
          const stat = rawStat as CandidateStatItem;
          if (
            stat.type === 'candidate-pair' &&
            (stat.id === selectedPairId || (stat.nominated && stat.state === 'succeeded'))
          ) {
            if (typeof stat.currentRoundTripTime === 'number') {
              rttMs = Math.round(stat.currentRoundTripTime * 1000);
            }
            const lType = (stat.localCandidateId ? localCandidates.get(stat.localCandidateId) : '') || '';
            const rType = (stat.remoteCandidateId ? remoteCandidates.get(stat.remoteCandidateId) : '') || '';
            pathType = lType === 'relay' || rType === 'relay' ? 'relay' : 'p2p';
          } else if (stat.type === 'inbound-rtp') {
            if (typeof stat.bytesReceived === 'number') {
              totalBytes += stat.bytesReceived;
            }
            if (typeof stat.packetsLost === 'number') {
              packetsLost += Math.max(0, stat.packetsLost);
            }
            if (typeof stat.packetsReceived === 'number') {
              packetsReceived += Math.max(0, stat.packetsReceived);
            }
            if (stat.kind === 'video') {
              if (typeof stat.framesPerSecond === 'number' && stat.framesPerSecond > fps) {
                fps = Math.round(stat.framesPerSecond);
              }
              if (typeof stat.frameWidth === 'number' && stat.frameWidth > width) {
                width = stat.frameWidth;
              }
              if (typeof stat.frameHeight === 'number' && stat.frameHeight > height) {
                height = stat.frameHeight;
              }
            }
          }
        });

        const now = Date.now();
        let bitrateKbps = 0;
        const prev = directStatsPrevRef.current;
        if (prev && now > prev.timestamp && totalBytes >= prev.bytes) {
          const dtSec = (now - prev.timestamp) / 1000;
          bitrateKbps = Math.round(((totalBytes - prev.bytes) * 8) / 1000 / dtSec);
        }
        directStatsPrevRef.current = { timestamp: now, bytes: totalBytes };

        const totalPkts = packetsLost + packetsReceived;
        const packetLossPct = totalPkts > 0 ? Math.round((packetsLost / totalPkts) * 1000) / 10 : 0;

        const chs = remoteDataChannelsRef.current.get(partnerId);
        const dcOpen = chs?.control?.readyState === 'open' || chs?.move?.readyState === 'open';

        setDirectCallQualitySnapshot({
          rttMs,
          fps,
          width,
          height,
          bitrateKbps,
          packetLossPct,
          pathType,
          inputTransport: dcOpen ? 'datachannel' : 'socket',
        });
      } catch {}
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2000);
    return () => window.clearInterval(timer);
  }, [directCall?.status, directCall?.partner.id, peerConnectionsRef, remoteDataChannelsRef, directStatsPrevRef]);

  return {
    getTauriInvoke,
    setRemoteAssistSafeMode,
    syncTauriRemoteAssistHost,
    forwardOverlayEventToTauri,
    dispatchIncomingRemoteInput,
    cleanupDirectCallMedia,
    attachIncomingDataChannelHandlers,
    setupDirectDataChannelsOnPeer,
    renegotiateDirectPeerConnection,
  };
}
