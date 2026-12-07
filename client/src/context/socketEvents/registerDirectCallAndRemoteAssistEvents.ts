import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  DirectCallState,
  RemoteAssistAnnotationStroke,
  RemoteAssistPermissions,
  RemoteAssistState,
  RemoteMonitorInfo,
  User,
} from '../../types';
import type { MissedCallRecord } from '../hooks/useBookmarkAndSyncState';
import { isTauriDesktopEnv } from '../hooks/useDirectCallAndRemoteAssistBridge';
import { sendDesktopNotification } from '../../utils/tsSoundEffects';
import { showNativeIncomingCallNotification } from '../../utils/mobileVoiceBridge';

export interface RegisterDirectCallAndRemoteAssistEventsParams {
  newSocket: Socket;
  currentUserRef: MutableRefObject<User | null>;
  directCallRef: MutableRefObject<DirectCallState | null>;
  remoteAssistRef: MutableRefObject<RemoteAssistState>;
  DEFAULT_REMOTE_ASSIST_STATE: RemoteAssistState;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  directMediaTrackKindsRef: MutableRefObject<Map<string, 'screen' | 'camera'>>;
  receivedRemoteVideoTracksRef: MutableRefObject<
    Map<string, { peerId: string; track: MediaStreamTrack; stream: MediaStream }>
  >;
  handleIncomingMissedCallEventRef: MutableRefObject<
    (payload: { call?: MissedCallRecord; unreadCount?: number }) => void
  >;
  setDirectCall: Dispatch<SetStateAction<DirectCallState | null>>;
  setPartnerDirectScreenSharing: Dispatch<SetStateAction<boolean>>;
  setPartnerDirectCameraOn: Dispatch<SetStateAction<boolean>>;
  setRemoteScreenStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  setRemoteCameraStreams: Dispatch<SetStateAction<Map<string, MediaStream>>>;
  setRemoteAssist: Dispatch<SetStateAction<RemoteAssistState>>;
  setLastClipboardNotice: Dispatch<SetStateAction<string | null>>;
  setRemoteLaser: Dispatch<SetStateAction<{ x: number; y: number; active: boolean } | null>>;
  setRemoteAnnotations: Dispatch<SetStateAction<RemoteAssistAnnotationStroke[]>>;
  pushDirectCallToast: (msg: string, variant?: 'info' | 'warning' | 'error' | 'success') => void;
  getTauriInvoke: () => Promise<(cmd: string, args?: Record<string, unknown>) => Promise<unknown>>;
  getLocalAudioStream: (forceNew?: boolean) => Promise<MediaStream | null>;
  createPeerConnection: (targetUserId: string, stream: MediaStream, sock: Socket) => RTCPeerConnection;
  setupDirectDataChannelsOnPeer: (peerId: string, pc: RTCPeerConnection) => void;
  cleanupDirectCallMedia: (partnerId?: string) => void;
  forwardOverlayEventToTauri: (evt: Record<string, unknown>) => Promise<void>;
  syncTauriRemoteAssistHost: (opts: {
    active: boolean;
    controllerName?: string;
    paused?: boolean;
    monitor?: RemoteMonitorInfo | null;
  }) => Promise<void>;
  dispatchIncomingRemoteInput: (payload: {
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
  }) => Promise<void>;
}

export function registerDirectCallAndRemoteAssistEvents({
  newSocket,
  currentUserRef,
  directCallRef,
  remoteAssistRef,
  DEFAULT_REMOTE_ASSIST_STATE,
  peerConnectionsRef,
  audioElementsRef,
  directMediaTrackKindsRef,
  receivedRemoteVideoTracksRef,
  handleIncomingMissedCallEventRef,
  setDirectCall,
  setPartnerDirectScreenSharing,
  setPartnerDirectCameraOn,
  setRemoteScreenStreams,
  setRemoteCameraStreams,
  setRemoteAssist,
  setLastClipboardNotice,
  setRemoteLaser,
  setRemoteAnnotations,
  pushDirectCallToast,
  getTauriInvoke,
  getLocalAudioStream,
  createPeerConnection,
  setupDirectDataChannelsOnPeer,
  cleanupDirectCallMedia,
  forwardOverlayEventToTauri,
  syncTauriRemoteAssistHost,
  dispatchIncomingRemoteInput,
}: RegisterDirectCallAndRemoteAssistEventsParams) {
  newSocket.on('direct_call_incoming', ({ callerUser }: { callerUser: User }) => {
    setDirectCall({
      partner: callerUser,
      status: 'incoming',
      isMuted: false,
      isDeafened: false,
      durationSeconds: 0,
    });
    if (currentUserRef.current?.status !== 'dnd') {
      sendDesktopNotification('Gelen 1-e-1 Arama', `${callerUser.username} seni arıyor...`);
      showNativeIncomingCallNotification(callerUser.username, callerUser.id);
    }
    if (isTauriDesktopEnv()) {
      getTauriInvoke()
        .then((invoke) => invoke('request_window_attention'))
        .catch(() => {});
    }
  });

  newSocket.on('direct_call_accepted', async ({ targetUser }: { targetUser: User }) => {
    setDirectCall((prev) =>
      prev
        ? { ...prev, status: 'connected', partner: targetUser }
        : {
            partner: targetUser,
            status: 'connected',
            isMuted: false,
            isDeafened: false,
            durationSeconds: 0,
          }
    );

    const localStream = await getLocalAudioStream();
    if (localStream) {
      const pc = createPeerConnection(targetUser.id, localStream, newSocket);
      peerConnectionsRef.current.set(targetUser.id, pc);
      setupDirectDataChannelsOnPeer(targetUser.id, pc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      newSocket.emit('webrtc_signal', {
        targetUserId: targetUser.id,
        signal: offer,
        type: 'offer',
      });
    }
  });

  newSocket.on('direct_call_declined', ({ reason }: { reason?: string }) => {
    pushDirectCallToast(reason || 'Arama reddedildi.', 'warning');
    const partnerId = directCallRef.current?.partner.id;
    setDirectCall(null);
    cleanupDirectCallMedia(partnerId);
  });

  newSocket.on('direct_call_handled', () => {
    const partnerId = directCallRef.current?.partner.id;
    setDirectCall(null);
    cleanupDirectCallMedia(partnerId);
  });

  newSocket.on('missed_call_recorded', (payload: { call?: MissedCallRecord; unreadCount?: number }) => {
    handleIncomingMissedCallEventRef.current(payload);
  });

  newSocket.on('direct_call_ended', () => {
    if (directCallRef.current) {
      const partnerId = directCallRef.current.partner.id;
      if (peerConnectionsRef.current.has(partnerId)) {
        peerConnectionsRef.current.get(partnerId)?.close();
        peerConnectionsRef.current.delete(partnerId);
      }
      if (audioElementsRef.current.has(partnerId)) {
        audioElementsRef.current.get(partnerId)?.remove();
        audioElementsRef.current.delete(partnerId);
      }
      setDirectCall(null);
      cleanupDirectCallMedia(partnerId);
    } else {
      setDirectCall(null);
      cleanupDirectCallMedia();
    }
  });

  newSocket.on('direct_screen_share_state', ({ userId, isSharing }: { userId: string; isSharing: boolean }) => {
    setPartnerDirectScreenSharing(Boolean(isSharing));
    if (!isSharing) {
      setRemoteScreenStreams((prev) => {
        if (!prev.has(userId)) return prev;
        const next = new Map(prev);
        next.delete(userId);
        return next;
      });
      setRemoteAssist((prev) =>
        prev.status === 'controlling' || prev.status === 'requesting' ? DEFAULT_REMOTE_ASSIST_STATE : prev
      );
    }
  });

  newSocket.on('direct_camera_state', ({ userId, isCameraOn }: { userId: string; isCameraOn: boolean }) => {
    setPartnerDirectCameraOn(Boolean(isCameraOn));
    if (!isCameraOn) {
      setRemoteCameraStreams((prev) => {
        if (!prev.has(userId)) return prev;
        const next = new Map(prev);
        next.delete(userId);
        return next;
      });
    }
  });

  newSocket.on(
    'direct_media_meta',
    ({ userId, trackId, kind, active }: { userId: string; trackId: string; kind: 'screen' | 'camera'; active: boolean }) => {
      if (active) {
        directMediaTrackKindsRef.current.set(trackId, kind);
        const rec = receivedRemoteVideoTracksRef.current.get(trackId);
        if (rec) {
          if (kind === 'camera') {
            setRemoteCameraStreams((prev) => {
              const next = new Map(prev);
              next.set(rec.peerId, new MediaStream([rec.track]));
              return next;
            });
            setRemoteScreenStreams((prev) => {
              if (!prev.has(rec.peerId)) return prev;
              const current = prev.get(rec.peerId);
              if (current?.getVideoTracks().some((t) => t.id === trackId)) {
                const next = new Map(prev);
                next.delete(rec.peerId);
                return next;
              }
              return prev;
            });
          } else {
            setRemoteScreenStreams((prev) => {
              const next = new Map(prev);
              next.set(rec.peerId, rec.stream);
              return next;
            });
            setRemoteCameraStreams((prev) => {
              if (!prev.has(rec.peerId)) return prev;
              const current = prev.get(rec.peerId);
              if (current?.getVideoTracks().some((t) => t.id === trackId)) {
                const next = new Map(prev);
                next.delete(rec.peerId);
                return next;
              }
              return prev;
            });
          }
        }
      } else {
        directMediaTrackKindsRef.current.delete(trackId);
        receivedRemoteVideoTracksRef.current.delete(trackId);
        if (kind === 'camera') {
          setRemoteCameraStreams((prev) => {
            if (!prev.has(userId)) return prev;
            const next = new Map(prev);
            next.delete(userId);
            return next;
          });
        } else {
          setRemoteScreenStreams((prev) => {
            if (!prev.has(userId)) return prev;
            const next = new Map(prev);
            next.delete(userId);
            return next;
          });
        }
      }
    }
  );

  newSocket.on('remote_assist_clipboard', async ({ fromUsername, text }: { fromUsername: string; text: string }) => {
    try {
      await navigator.clipboard.writeText(text);
      setLastClipboardNotice(`${fromUsername} panosu kopyalandı`);
      pushDirectCallToast(`${fromUsername} panosu yerel panonuza kopyalandı.`, 'success');
      setTimeout(() => setLastClipboardNotice(null), 3500);
    } catch {
      pushDirectCallToast(`${fromUsername} pano metni gönderdi ancak tarayıcı pano erişimi kapalı.`, 'warning');
    }
  });

  newSocket.on('remote_assist_clipboard_pull_request', async ({ fromUsername }: { fromUsername: string }) => {
    if (
      remoteAssistRef.current.status === 'being_controlled' &&
      !remoteAssistRef.current.permissions.clipboard
    ) {
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        newSocket.emit('remote_assist_clipboard', { text });
        setLastClipboardNotice(`Pano ${fromUsername} ile paylaşıldı`);
        setTimeout(() => setLastClipboardNotice(null), 3000);
      }
    } catch {}
  });

  newSocket.on('remote_assist_laser', (payload: { x: number; y: number; active: boolean }) => {
    if (
      remoteAssistRef.current.status === 'being_controlled' &&
      !remoteAssistRef.current.permissions.annotate
    ) {
      return;
    }
    setRemoteLaser(payload.active ? payload : null);
    void forwardOverlayEventToTauri({ type: 'laser', ...payload });
  });

  newSocket.on(
    'remote_assist_annotation',
    (payload: { action: 'stroke' | 'clear'; stroke?: RemoteAssistAnnotationStroke }) => {
      if (
        remoteAssistRef.current.status === 'being_controlled' &&
        !remoteAssistRef.current.permissions.annotate
      ) {
        return;
      }
      if (payload.action === 'clear') {
        setRemoteAnnotations([]);
        void forwardOverlayEventToTauri({ type: 'clear' });
      } else if (payload.action === 'stroke' && payload.stroke) {
        const stamped: RemoteAssistAnnotationStroke = { ...payload.stroke, createdAt: Date.now() };
        setRemoteAnnotations((prev) => [...prev.slice(-49), stamped]);
        void forwardOverlayEventToTauri({ type: 'stroke', stroke: stamped });
      }
    }
  );

  newSocket.on(
    'remote_assist_incoming_request',
    ({ fromUsername, permissions }: { fromUsername: string; permissions?: RemoteAssistPermissions }) => {
      setRemoteAssist((prev) => ({
        ...prev,
        status: 'incoming_request',
        requesterName: fromUsername,
        requestedPermissions: permissions || { control: true, clipboard: true, annotate: true },
      }));
    }
  );

  newSocket.on(
    'remote_assist_response',
    ({
      accepted,
      hostDesktopCapable,
      permissions,
      monitors,
    }: {
      accepted: boolean;
      hostDesktopCapable: boolean;
      permissions?: RemoteAssistPermissions;
      monitors?: RemoteMonitorInfo[];
    }) => {
      if (accepted) {
        const safeMonitors = Array.isArray(monitors) ? monitors : [];
        const primary = safeMonitors.find((m) => m.is_primary) || safeMonitors[0];
        setRemoteAssist((prev) => ({
          ...prev,
          status: 'controlling',
          hostDesktopCapable: Boolean(hostDesktopCapable),
          remoteCursor: null,
          permissions: permissions || { control: true, clipboard: true, annotate: true },
          paused: false,
          hostMonitors: safeMonitors,
          selectedMonitorIndex: primary ? primary.index : null,
        }));
      } else {
        setRemoteAssist(DEFAULT_REMOTE_ASSIST_STATE);
        pushDirectCallToast('Karşı taraf uzaktan kontrol isteğini reddetti.', 'warning');
      }
    }
  );

  newSocket.on('remote_assist_pause_state', ({ paused, byUsername }: { paused: boolean; byUsername: string }) => {
    setRemoteAssist((prev) => ({ ...prev, paused: Boolean(paused) }));
    pushDirectCallToast(
      paused
        ? `Uzaktan kontrol ${byUsername} tarafından duraklatıldı.`
        : `Uzaktan kontrol ${byUsername} tarafından devam ettirildi.`,
      'info'
    );
    if (remoteAssistRef.current.status === 'being_controlled') {
      const cur = remoteAssistRef.current;
      const mon =
        cur.hostMonitors.find((m) => m.index === cur.selectedMonitorIndex) ||
        cur.hostMonitors.find((m) => m.is_primary) ||
        cur.hostMonitors[0] ||
        null;
      void syncTauriRemoteAssistHost({
        active: true,
        controllerName: cur.requesterName || directCallRef.current?.partner.username,
        paused: Boolean(paused),
        monitor: mon,
      });
    }
  });

  newSocket.on('remote_assist_permissions_updated', ({ permissions }: { permissions: RemoteAssistPermissions }) => {
    setRemoteAssist((prev) => ({ ...prev, permissions }));
    pushDirectCallToast('Host uzaktan kontrol izinlerini güncelledi.', 'info');
  });

  newSocket.on('remote_assist_monitor_selected', ({ monitorIndex }: { monitorIndex: number | null }) => {
    setRemoteAssist((prev) => {
      const nextMon =
        prev.hostMonitors.find((m) => m.index === monitorIndex) ||
        prev.hostMonitors.find((m) => m.is_primary) ||
        prev.hostMonitors[0] ||
        null;
      if (prev.status === 'being_controlled') {
        void syncTauriRemoteAssistHost({
          active: true,
          controllerName: prev.requesterName || directCallRef.current?.partner.username,
          paused: prev.paused,
          monitor: nextMon,
        });
      }
      return { ...prev, selectedMonitorIndex: monitorIndex };
    });
  });

  newSocket.on('remote_assist_stopped', ({ stoppedBy }: { stoppedBy?: string } = {}) => {
    setRemoteAssist(DEFAULT_REMOTE_ASSIST_STATE);
    void syncTauriRemoteAssistHost({ active: false });
    if (stoppedBy) {
      pushDirectCallToast(`Uzaktan yardım sonlandırıldı (${stoppedBy}).`, 'info');
    }
  });

  newSocket.on(
    'remote_assist_input',
    (payload: {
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
      void dispatchIncomingRemoteInput(payload);
    }
  );
}
