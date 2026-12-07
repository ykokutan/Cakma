import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  AvatarFrameId,
  DirectCallState,
  DirectScreenShareOptions,
  NameGradientId,
  RemoteAssistAnnotationStroke,
  RemoteAssistPermissions,
  RemoteAssistState,
  RemoteMonitorInfo,
  Server,
  User,
} from '../../types';
import { buildPersistentDmChannelId } from '../../utils/dmChannel';
import { getDirectScreenShareConstraints } from '../../utils/remoteAssistHelpers';
import { isWindowsTauriApp, startNativeDesktopStream } from '../../utils/nativeDesktopCapture';
import { pickDesktopCaptureSource } from '../../components/DesktopSourcePickerModal';
import { uploadAttachmentFile, uploadDataUrlAttachment } from '../../utils/uploadAttachment';
import { isTauriDesktopEnv } from './useDirectCallAndRemoteAssistBridge';

interface UseRealtimeDirectCallAndAssistActionsParams {
  socket: Socket | null;
  currentUser: User | null;
  currentUserRef: MutableRefObject<User | null>;
  servers: Server[];
  currentServerHostRef: MutableRefObject<string>;
  connectedVoiceChannelIdRef: MutableRefObject<string | null>;
  leaveVoiceChannelRef: MutableRefObject<() => void>;
  setActiveDMUser: Dispatch<SetStateAction<User | null>>;
  setActiveGroupDmId: Dispatch<SetStateAction<string | null>>;
  setActiveServerId: Dispatch<SetStateAction<string>>;
  setActiveChannelId: Dispatch<SetStateAction<string>>;
  setUnreadDMByUser: Dispatch<SetStateAction<Record<string, number>>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  directCall: DirectCallState | null;
  setDirectCall: Dispatch<SetStateAction<DirectCallState | null>>;
  directCallRef: MutableRefObject<DirectCallState | null>;
  pushDirectCallToast: (message: string, variant?: 'info' | 'warning' | 'error' | 'success') => void;
  getLocalAudioStream: (forceNew?: boolean) => Promise<MediaStream | null>;
  cleanupDirectCallMedia: (partnerId?: string) => void;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  audioElementsRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  directScreenStreamRef: MutableRefObject<MediaStream | null>;
  directCameraStreamRef: MutableRefObject<MediaStream | null>;
  renegotiateDirectPeerConnection: (peerId: string, pc: RTCPeerConnection, activeSocket: Socket | null) => Promise<void>;
  setIsDirectScreenSharing: Dispatch<SetStateAction<boolean>>;
  isDirectCameraOn: boolean;
  setIsDirectCameraOn: Dispatch<SetStateAction<boolean>>;
  setLocalDirectCameraStream: Dispatch<SetStateAction<MediaStream | null>>;
  remoteAssistRef: MutableRefObject<RemoteAssistState>;
  setRemoteAssist: Dispatch<SetStateAction<RemoteAssistState>>;
  DEFAULT_REMOTE_ASSIST_STATE: RemoteAssistState;
  getTauriInvoke: () => Promise<(cmd: string, args?: Record<string, unknown>) => Promise<unknown>>;
  syncTauriRemoteAssistHost: (opts: {
    active: boolean;
    controllerName?: string;
    paused?: boolean;
    monitor?: RemoteMonitorInfo | null;
  }) => Promise<void>;
  remoteDataChannelsRef: MutableRefObject<Map<string, { control?: RTCDataChannel; move?: RTCDataChannel }>>;
  setRemoteAnnotations: Dispatch<SetStateAction<RemoteAssistAnnotationStroke[]>>;
}

export function useRealtimeDirectCallAndAssistActions({
  socket,
  currentUser,
  currentUserRef,
  servers,
  currentServerHostRef,
  connectedVoiceChannelIdRef,
  leaveVoiceChannelRef,
  setActiveDMUser,
  setActiveGroupDmId,
  setActiveServerId,
  setActiveChannelId,
  setUnreadDMByUser,
  setUnreadCounts,
  directCall,
  setDirectCall,
  directCallRef,
  pushDirectCallToast,
  getLocalAudioStream,
  cleanupDirectCallMedia,
  peerConnectionsRef,
  audioElementsRef,
  directScreenStreamRef,
  directCameraStreamRef,
  renegotiateDirectPeerConnection,
  setIsDirectScreenSharing,
  isDirectCameraOn,
  setIsDirectCameraOn,
  setLocalDirectCameraStream,
  remoteAssistRef,
  setRemoteAssist,
  DEFAULT_REMOTE_ASSIST_STATE,
  getTauriInvoke,
  syncTauriRemoteAssistHost,
  remoteDataChannelsRef,
  setRemoteAnnotations,
}: UseRealtimeDirectCallAndAssistActionsParams) {
  const openDirectMessage = useCallback(
    (user: User) => {
      setActiveGroupDmId(null);
      setActiveDMUser(user);
      setActiveServerId('direct-messages');
      setUnreadDMByUser((prev) => {
        const key = user.username.toLowerCase();
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      if (currentUser) {
        const dmId = buildPersistentDmChannelId(currentUser.username, user.username);
        setActiveChannelId(dmId);
        setUnreadCounts((prev) => {
          if (!prev[dmId]) return prev;
          const next = { ...prev };
          delete next[dmId];
          return next;
        });
      }
    },
    [currentUser, setActiveChannelId, setActiveDMUser, setActiveGroupDmId, setActiveServerId, setUnreadCounts, setUnreadDMByUser]
  );

  const closeDirectMessage = useCallback(() => {
    setActiveDMUser(null);
    setActiveGroupDmId(null);
    if (servers[0]) {
      setActiveServerId(servers[0].id);
      const firstTextChannel = servers[0].channels.find((c) => c.type !== 'voice');
      if (firstTextChannel) {
        setActiveChannelId(firstTextChannel.id);
      }
    }
  }, [servers, setActiveChannelId, setActiveDMUser, setActiveGroupDmId, setActiveServerId]);

  const openGroupDm = useCallback(
    (groupId: string) => {
      setActiveDMUser(null);
      setActiveGroupDmId(groupId);
      setActiveServerId('direct-messages');
      setActiveChannelId(groupId);
      setUnreadCounts((prev) => {
        if (!prev[groupId]) return prev;
        const next = { ...prev };
        delete next[groupId];
        return next;
      });
    },
    [setActiveChannelId, setActiveDMUser, setActiveGroupDmId, setActiveServerId, setUnreadCounts]
  );

  const createGroupDm = useCallback((name: string, memberUsernames: string[], icon?: string) => {
    socket?.emit('group_dm_create', { name, memberUsernames, icon });
  }, [socket]);
  const addGroupDmMember = useCallback((groupId: string, username: string) => {
    socket?.emit('group_dm_add_member', { groupId, username });
  }, [socket]);
  const removeGroupDmMember = useCallback((groupId: string, username: string) => {
    socket?.emit('group_dm_remove_member', { groupId, username });
  }, [socket]);
  const leaveGroupDm = useCallback((groupId: string) => {
    socket?.emit('group_dm_leave', { groupId });
  }, [socket]);
  const renameGroupDm = useCallback((groupId: string, name: string, icon?: string) => {
    socket?.emit('group_dm_rename', { groupId, name, icon });
  }, [socket]);

  const startDirectCall = useCallback(
    async (targetUser: User) => {
      if (!socket || !currentUser) return;
      if (connectedVoiceChannelIdRef.current) {
        leaveVoiceChannelRef.current();
      }
      setDirectCall({
        partner: targetUser,
        status: 'calling',
        isMuted: false,
        isDeafened: false,
        durationSeconds: 0,
      });
      socket.emit('direct_call_start', { targetUserId: targetUser.id, targetUsername: targetUser.username });
    },
    [socket, currentUser, connectedVoiceChannelIdRef, leaveVoiceChannelRef, setDirectCall]
  );

  const acceptDirectCall = useCallback(async () => {
    if (!socket || !directCall || !currentUser) return;
    if (connectedVoiceChannelIdRef.current) {
      leaveVoiceChannelRef.current();
    }
    const partner = directCall.partner;
    socket.emit('direct_call_accept', { callerUserId: partner.id, callerUsername: partner.username });
    setDirectCall((prev) => (prev ? { ...prev, status: 'connected' } : null));
    await getLocalAudioStream();
  }, [socket, directCall, currentUser, connectedVoiceChannelIdRef, leaveVoiceChannelRef, setDirectCall, getLocalAudioStream]);

  const declineDirectCall = useCallback(
    (replyMessage?: string) => {
      if (!socket || !directCall) return;
      const partnerId = directCall.partner.id;
      socket.emit('direct_call_decline', {
        callerUserId: partnerId,
        callerUsername: directCall.partner.username,
        replyMessage: typeof replyMessage === 'string' && replyMessage.trim() ? replyMessage.trim() : undefined,
      });
      setDirectCall(null);
      cleanupDirectCallMedia(partnerId);
    },
    [socket, directCall, setDirectCall, cleanupDirectCallMedia]
  );

  const endDirectCall = useCallback(() => {
    if (!socket || !directCall) return;
    const partnerId = directCall.partner.id;
    socket.emit('direct_call_end', { targetUserId: partnerId, targetUsername: directCall.partner.username });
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
  }, [socket, directCall, peerConnectionsRef, audioElementsRef, setDirectCall, cleanupDirectCallMedia]);

  const stopDirectScreenShare = useCallback(() => {
    const partnerId = directCallRef.current?.partner.id;
    const pc = partnerId ? peerConnectionsRef.current.get(partnerId) : undefined;
    let removedAny = false;
    if (directScreenStreamRef.current) {
      directScreenStreamRef.current.getTracks().forEach((track) => {
        if (track.kind === 'video') {
          socket?.emit('direct_media_meta', { trackId: track.id, kind: 'screen', active: false });
        }
        if (pc) {
          const sender = pc.getSenders().find((s) => s.track === track);
          if (sender) {
            try {
              pc.removeTrack(sender);
              removedAny = true;
            } catch {}
          }
        }
        track.stop();
      });
      directScreenStreamRef.current = null;
    }
    if (removedAny && partnerId && pc) {
      void renegotiateDirectPeerConnection(partnerId, pc, socket);
    }
    setIsDirectScreenSharing(false);
    socket?.emit('direct_screen_share_state', { isSharing: false });
    if (remoteAssistRef.current.status === 'being_controlled') {
      setRemoteAssist(DEFAULT_REMOTE_ASSIST_STATE);
      void syncTauriRemoteAssistHost({ active: false });
      socket?.emit('remote_assist_stop');
    }
  }, [
    socket,
    directCallRef,
    peerConnectionsRef,
    directScreenStreamRef,
    renegotiateDirectPeerConnection,
    setIsDirectScreenSharing,
    remoteAssistRef,
    setRemoteAssist,
    DEFAULT_REMOTE_ASSIST_STATE,
    syncTauriRemoteAssistHost,
  ]);

  const startDirectScreenShare = useCallback(
    async (options?: Partial<DirectScreenShareOptions>) => {
      if (!socket || !directCallRef.current) return;
      const isWinTauri = isWindowsTauriApp();
      if (!isWinTauri && (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia)) {
        pushDirectCallToast('Ekran paylaşımı için güvenli bağlantı (HTTPS veya masaüstü uygulaması) gereklidir.', 'error');
        return;
      }
      try {
        const cfg = getDirectScreenShareConstraints(options);
        let stream: MediaStream;
        if (isWinTauri) {
          const picked = await pickDesktopCaptureSource({
            title: 'Aramada Ekran veya Pencere Paylaş',
            subtitle: 'Uygulama içerisinden paylaşılacak ekranı ya da pencereyi seçin.',
            confirmLabel: 'Paylaşımı Başlat',
            allowAudio: true,
            defaultAudioEnabled: Boolean(options?.shareAudio),
          });
          if (!picked) return;
          const maxDims =
            options?.preset === 'smooth-60'
              ? { width: 1920, height: 1080, fps: 60 }
              : options?.preset === 'sharp-text'
              ? { width: 1920, height: 1080, fps: 15 }
              : { width: 1280, height: 720, fps: 30 };
          stream = await startNativeDesktopStream(picked.source, {
            maxWidth: maxDims.width,
            maxHeight: maxDims.height,
            fps: maxDims.fps,
            audioEnabled: picked.audioEnabled,
            appAudioOnly: picked.appAudioOnly,
          });
        } else {
          stream = await navigator.mediaDevices.getDisplayMedia(cfg.displayMediaOptions);
        }
        directScreenStreamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        const audioTrack = stream.getAudioTracks()[0];
        const partnerId = directCallRef.current.partner.id;
        const pc = peerConnectionsRef.current.get(partnerId);

        if (videoTrack) {
          try {
            if ('contentHint' in videoTrack) {
              videoTrack.contentHint = cfg.contentHint;
            }
          } catch {}
          socket.emit('direct_media_meta', { trackId: videoTrack.id, kind: 'screen', active: true });
        }

        if (pc && videoTrack) {
          const sender = pc.addTrack(videoTrack, stream);
          try {
            const params = sender.getParameters();
            params.encodings = params.encodings && params.encodings.length > 0 ? params.encodings : [{}];
            params.encodings[0].maxBitrate = cfg.maxBitrateBps;
            await sender.setParameters(params);
          } catch {}
          if (audioTrack) {
            pc.addTrack(audioTrack, stream);
          }
          await renegotiateDirectPeerConnection(partnerId, pc, socket);
        }
        if (videoTrack) {
          videoTrack.onended = () => {
            stopDirectScreenShare();
          };
        }
        setIsDirectScreenSharing(true);
        socket.emit('direct_screen_share_state', { isSharing: true });
      } catch {}
    },
    [
      socket,
      directCallRef,
      pushDirectCallToast,
      directScreenStreamRef,
      peerConnectionsRef,
      renegotiateDirectPeerConnection,
      stopDirectScreenShare,
      setIsDirectScreenSharing,
    ]
  );

  const requestRemoteAssist = useCallback(
    (permissions?: RemoteAssistPermissions) => {
      if (!socket || !directCallRef.current) return;
      const requested = permissions || { control: true, clipboard: true, annotate: true };
      setRemoteAssist((prev) => ({
        ...prev,
        status: 'requesting',
        requestedPermissions: requested,
      }));
      socket.emit('remote_assist_request', { permissions: requested });
    },
    [socket, directCallRef, setRemoteAssist]
  );

  const respondRemoteAssist = useCallback(
    async (accepted: boolean, permissions?: RemoteAssistPermissions) => {
      if (!socket) return;
      const isTauri = isTauriDesktopEnv();
      if (!accepted) {
        socket.emit('remote_assist_response', { accepted: false, hostDesktopCapable: isTauri });
        setRemoteAssist(DEFAULT_REMOTE_ASSIST_STATE);
        void syncTauriRemoteAssistHost({ active: false });
        return;
      }

      let monitors: RemoteMonitorInfo[] = [];
      if (isTauri) {
        try {
          const invoke = await getTauriInvoke();
          const res = await invoke('get_display_monitors');
          if (Array.isArray(res)) {
            monitors = res as RemoteMonitorInfo[];
          }
        } catch {}
      }

      const perms =
        permissions ||
        remoteAssistRef.current.requestedPermissions || { control: true, clipboard: true, annotate: true };
      const primaryMon = monitors.find((m) => m.is_primary) || monitors[0] || null;
      const controllerName =
        remoteAssistRef.current.requesterName || directCallRef.current?.partner.username || 'Kullanıcı';

      socket.emit('remote_assist_response', {
        accepted: true,
        hostDesktopCapable: isTauri,
        permissions: perms,
        monitors,
      });

      setRemoteAssist({
        status: 'being_controlled',
        hostDesktopCapable: isTauri,
        requesterName: controllerName,
        remoteCursor: null,
        permissions: perms,
        paused: false,
        hostMonitors: monitors,
        selectedMonitorIndex: primaryMon ? primaryMon.index : null,
        inputTransport: remoteAssistRef.current.inputTransport,
      });

      await syncTauriRemoteAssistHost({
        active: true,
        controllerName,
        paused: false,
        monitor: primaryMon,
      });
    },
    [socket, setRemoteAssist, DEFAULT_REMOTE_ASSIST_STATE, syncTauriRemoteAssistHost, getTauriInvoke, remoteAssistRef, directCallRef]
  );

  const stopRemoteAssist = useCallback(() => {
    setRemoteAssist(DEFAULT_REMOTE_ASSIST_STATE);
    void syncTauriRemoteAssistHost({ active: false });
    socket?.emit('remote_assist_stop');
  }, [socket, setRemoteAssist, DEFAULT_REMOTE_ASSIST_STATE, syncTauriRemoteAssistHost]);

  const pauseRemoteAssist = useCallback(
    (paused: boolean) => {
      setRemoteAssist((prev) => {
        const next = { ...prev, paused };
        if (prev.status === 'being_controlled') {
          const mon =
            prev.hostMonitors.find((m) => m.index === prev.selectedMonitorIndex) ||
            prev.hostMonitors.find((m) => m.is_primary) ||
            prev.hostMonitors[0] ||
            null;
          void syncTauriRemoteAssistHost({
            active: true,
            controllerName: prev.requesterName || directCallRef.current?.partner.username,
            paused,
            monitor: mon,
          });
        }
        return next;
      });
      socket?.emit('remote_assist_pause', { paused });
    },
    [socket, setRemoteAssist, syncTauriRemoteAssistHost, directCallRef]
  );

  const updateRemoteAssistPermissions = useCallback(
    (permissions: Partial<RemoteAssistPermissions>) => {
      setRemoteAssist((prev) => ({
        ...prev,
        permissions: { ...prev.permissions, ...permissions },
      }));
      socket?.emit('remote_assist_update_permissions', { permissions });
    },
    [socket, setRemoteAssist]
  );

  const selectRemoteMonitor = useCallback(
    (monitorIndex: number | null) => {
      setRemoteAssist((prev) => ({ ...prev, selectedMonitorIndex: monitorIndex }));
      socket?.emit('remote_assist_select_monitor', { monitorIndex });
    },
    [socket, setRemoteAssist]
  );

  const sendRemoteInput = useCallback(
    (payload: {
      kind: 'move' | 'mousedown' | 'mouseup' | 'wheel' | 'keydown' | 'keyup' | 'text';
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
      const partnerId = directCallRef.current?.partner.id;
      const chs = partnerId ? remoteDataChannelsRef.current.get(partnerId) : undefined;
      const dc = payload.kind === 'move' ? chs?.move || chs?.control : chs?.control;
      if (dc && dc.readyState === 'open') {
        try {
          dc.send(JSON.stringify({ type: 'input', payload }));
          return;
        } catch {}
      }
      socket?.emit('remote_assist_input', payload);
    },
    [socket, directCallRef, remoteDataChannelsRef]
  );

  const sendRemoteClipboard = useCallback(
    (text: string) => {
      if (!socket || !text.trim()) return;
      socket.emit('remote_assist_clipboard', { text });
    },
    [socket]
  );

  const pullRemoteClipboard = useCallback(() => {
    socket?.emit('remote_assist_clipboard_pull');
  }, [socket]);

  const sendRemoteLaser = useCallback(
    (x: number, y: number, active: boolean) => {
      const partnerId = directCallRef.current?.partner.id;
      const chs = partnerId ? remoteDataChannelsRef.current.get(partnerId) : undefined;
      const dc = chs?.move || chs?.control;
      if (dc && dc.readyState === 'open') {
        try {
          dc.send(JSON.stringify({ type: 'laser', payload: { x, y, active } }));
          return;
        } catch {}
      }
      socket?.emit('remote_assist_laser', { x, y, active });
    },
    [socket, directCallRef, remoteDataChannelsRef]
  );

  const sendRemoteAnnotation = useCallback(
    (stroke: RemoteAssistAnnotationStroke) => {
      const stamped = { ...stroke, createdAt: Date.now() };
      setRemoteAnnotations((prev) => [...prev.slice(-49), stamped]);
      const partnerId = directCallRef.current?.partner.id;
      const chs = partnerId ? remoteDataChannelsRef.current.get(partnerId) : undefined;
      if (chs?.control && chs.control.readyState === 'open') {
        try {
          chs.control.send(JSON.stringify({ type: 'annotation', payload: { action: 'stroke', stroke: stamped } }));
          return;
        } catch {}
      }
      socket?.emit('remote_assist_annotation', { action: 'stroke', stroke: stamped });
    },
    [socket, directCallRef, remoteDataChannelsRef, setRemoteAnnotations]
  );

  const clearRemoteAnnotations = useCallback(() => {
    setRemoteAnnotations([]);
    const partnerId = directCallRef.current?.partner.id;
    const chs = partnerId ? remoteDataChannelsRef.current.get(partnerId) : undefined;
    if (chs?.control && chs.control.readyState === 'open') {
      try {
        chs.control.send(JSON.stringify({ type: 'annotation', payload: { action: 'clear' } }));
        return;
      } catch {}
    }
    socket?.emit('remote_assist_annotation', { action: 'clear' });
  }, [socket, directCallRef, remoteDataChannelsRef, setRemoteAnnotations]);

  const sendFileToDirectPartner = useCallback(
    async (file: File) => {
      const me = currentUserRef.current;
      const partner = directCallRef.current?.partner;
      if (!socket || !me || !partner) return;
      try {
        const attachment = await uploadAttachmentFile(currentServerHostRef.current, file);
        const dmChannelId = buildPersistentDmChannelId(me.username, partner.username);
        socket.emit('send_message', {
          serverId: 'direct-messages',
          channelId: dmChannelId,
          content: `📎 Uzaktan yardım dosya transferi: ${attachment.name}`,
          attachments: [attachment],
        });
        pushDirectCallToast(`"${attachment.name}" DM üzerinden gönderildi.`, 'success');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        pushDirectCallToast(msg || `"${file.name}" okunamadı.`, 'error');
      }
    },
    [socket, currentUserRef, directCallRef, currentServerHostRef, pushDirectCallToast]
  );

  const sendScreenshotToDirectPartner = useCallback(
    async (dataUrl: string) => {
      const me = currentUserRef.current;
      const partner = directCallRef.current?.partner;
      if (!socket || !me || !partner || !dataUrl) return;
      try {
        const name = `uzaktan-yardim-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.png`;
        const attachment = await uploadDataUrlAttachment(currentServerHostRef.current, {
          name,
          type: 'image/png',
          dataUrl,
        });
        const dmChannelId = buildPersistentDmChannelId(me.username, partner.username);
        socket.emit('send_message', {
          serverId: 'direct-messages',
          channelId: dmChannelId,
          content: '📸 Uzaktan yardım anlık ekran görüntüsü',
          attachments: [attachment],
        });
        pushDirectCallToast('Ekran görüntüsü DM sohbetine gönderildi.', 'success');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        pushDirectCallToast(msg || 'Ekran görüntüsü gönderilemedi.', 'error');
      }
    },
    [socket, currentUserRef, directCallRef, currentServerHostRef, pushDirectCallToast]
  );

  const toggleDirectCamera = useCallback(async () => {
    if (!socket || !directCallRef.current) return;
    const partnerId = directCallRef.current.partner.id;
    const pc = peerConnectionsRef.current.get(partnerId);

    if (isDirectCameraOn) {
      let removedAny = false;
      if (directCameraStreamRef.current) {
        const tracks = directCameraStreamRef.current.getTracks();
        tracks.forEach((t) => {
          if (t.kind === 'video') {
            socket.emit('direct_media_meta', { trackId: t.id, kind: 'camera', active: false });
          }
          if (pc) {
            const sender = pc.getSenders().find((s) => s.track === t);
            if (sender) {
              try {
                pc.removeTrack(sender);
                removedAny = true;
              } catch {}
            }
          }
          t.stop();
        });
        directCameraStreamRef.current = null;
      }
      if (removedAny && pc) {
        void renegotiateDirectPeerConnection(partnerId, pc, socket);
      }
      setLocalDirectCameraStream(null);
      setIsDirectCameraOn(false);
      socket.emit('direct_camera_state', { isCameraOn: false });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      directCameraStreamRef.current = stream;
      setLocalDirectCameraStream(stream);
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        socket.emit('direct_media_meta', { trackId: videoTrack.id, kind: 'camera', active: true });
      }
      if (pc && videoTrack) {
        pc.addTrack(videoTrack, stream);
        await renegotiateDirectPeerConnection(partnerId, pc, socket);
      }
      if (videoTrack) {
        videoTrack.onended = () => {
          setLocalDirectCameraStream(null);
          setIsDirectCameraOn(false);
          socket.emit('direct_media_meta', { trackId: videoTrack.id, kind: 'camera', active: false });
          socket.emit('direct_camera_state', { isCameraOn: false });
        };
      }
      setIsDirectCameraOn(true);
      socket.emit('direct_camera_state', { isCameraOn: true });
    } catch {
      pushDirectCallToast('Kamera erişimi reddedildi veya kamera bulunamadı.', 'error');
    }
  }, [
    socket,
    directCallRef,
    peerConnectionsRef,
    isDirectCameraOn,
    directCameraStreamRef,
    renegotiateDirectPeerConnection,
    setLocalDirectCameraStream,
    setIsDirectCameraOn,
    pushDirectCallToast,
  ]);

  const updateProfileDetails = useCallback(
    (details: {
      statusMessage?: string;
      bio?: string;
      bannerColor?: string;
      bannerImage?: string;
      bannerPosition?: 'top' | 'center' | 'bottom';
      avatarFrame?: AvatarFrameId;
      nameGradient?: NameGradientId;
      pinnedBadgeId?: string;
      socialLinks?: { steam?: string; github?: string; website?: string };
      avatar?: string;
      status?: 'online' | 'idle' | 'dnd' | 'offline';
      readReceiptsEnabled?: boolean;
    }) => {
      socket?.emit('update_profile', details);
    },
    [socket]
  );

  const transferWalletBalance = useCallback(
    (
      targetUsername: string,
      amount: number
    ): Promise<{ success: boolean; message?: string; error?: string; newBalance?: number }> => {
      return new Promise((resolve) => {
        if (!socket) return resolve({ success: false, error: 'Sunucuya bağlı değil.' });
        let answered = false;
        const timer = setTimeout(() => {
          if (!answered) {
            answered = true;
            resolve({ success: false, error: 'İşlem zaman aşımına uğradı.' });
          }
        }, 5000);
        socket.emit('transfer_wallet_balance', { targetUsername, amount });
        socket.once(
          'wallet_transfer_result',
          (res: { success: boolean; message?: string; error?: string; newBalance?: number }) => {
            if (answered) return;
            answered = true;
            clearTimeout(timer);
            resolve(res);
          }
        );
      });
    },
    [socket]
  );

  return {
    openDirectMessage,
    closeDirectMessage,
    openGroupDm,
    createGroupDm,
    addGroupDmMember,
    removeGroupDmMember,
    leaveGroupDm,
    renameGroupDm,
    startDirectCall,
    acceptDirectCall,
    declineDirectCall,
    endDirectCall,
    stopDirectScreenShare,
    startDirectScreenShare,
    requestRemoteAssist,
    respondRemoteAssist,
    stopRemoteAssist,
    pauseRemoteAssist,
    updateRemoteAssistPermissions,
    selectRemoteMonitor,
    sendRemoteInput,
    sendRemoteClipboard,
    pullRemoteClipboard,
    sendRemoteLaser,
    sendRemoteAnnotation,
    clearRemoteAnnotations,
    sendFileToDirectPartner,
    sendScreenshotToDirectPartner,
    toggleDirectCamera,
    updateProfileDetails,
    transferWalletBalance,
  };
}
