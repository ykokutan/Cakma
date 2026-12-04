import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DirectCallState,
  DirectCallToast,
  GroupDmRoom,
  RemoteAssistAnnotationStroke,
  RemoteAssistState,
  User,
} from '../../types';

export const DEFAULT_REMOTE_ASSIST_STATE: RemoteAssistState = {
  status: 'idle',
  hostDesktopCapable: false,
  remoteCursor: null,
  permissions: { control: true, clipboard: true, annotate: true },
  paused: false,
  hostMonitors: [],
  selectedMonitorIndex: null,
  inputTransport: 'socket',
};

export function useDirectCallState(defaultIceServers: RTCIceServer[]) {
  const [activeDMUser, setActiveDMUser] = useState<User | null>(null);
  const [groupDms, setGroupDms] = useState<GroupDmRoom[]>([]);
  const [activeGroupDmId, setActiveGroupDmId] = useState<string | null>(null);
  const [directCall, setDirectCall] = useState<DirectCallState | null>(null);
  const directCallRef = useRef<DirectCallState | null>(null);
  const directCallTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [directCallToasts, setDirectCallToasts] = useState<DirectCallToast[]>([]);
  const [isDirectScreenSharing, setIsDirectScreenSharing] = useState(false);
  const [partnerDirectScreenSharing, setPartnerDirectScreenSharing] = useState(false);
  const partnerDirectScreenSharingRef = useRef(false);
  useEffect(() => {
    partnerDirectScreenSharingRef.current = partnerDirectScreenSharing;
  }, [partnerDirectScreenSharing]);

  const [isDirectCameraOn, setIsDirectCameraOn] = useState(false);
  const [partnerDirectCameraOn, setPartnerDirectCameraOn] = useState(false);
  const partnerDirectCameraOnRef = useRef(false);
  useEffect(() => {
    partnerDirectCameraOnRef.current = partnerDirectCameraOn;
  }, [partnerDirectCameraOn]);

  const [unreadDMByUser, setUnreadDMByUser] = useState<Record<string, number>>({});
  const [lastClipboardNotice, setLastClipboardNotice] = useState<string | null>(null);
  const [remoteLaser, setRemoteLaser] = useState<{ x: number; y: number; active: boolean } | null>(null);
  const [remoteAnnotations, setRemoteAnnotations] = useState<RemoteAssistAnnotationStroke[]>([]);
  const iceServersRef = useRef<RTCIceServer[]>(defaultIceServers);
  const directScreenStreamRef = useRef<MediaStream | null>(null);
  const directCameraStreamRef = useRef<MediaStream | null>(null);
  const directMediaTrackKindsRef = useRef<Map<string, 'screen' | 'camera'>>(new Map());
  const receivedRemoteVideoTracksRef = useRef<
    Map<string, { peerId: string; track: MediaStreamTrack; stream: MediaStream }>
  >(new Map());
  const screenAudioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const remoteDataChannelsRef = useRef<
    Map<string, { control?: RTCDataChannel; move?: RTCDataChannel }>
  >(new Map());
  const directStatsPrevRef = useRef<{ timestamp: number; bytes: number } | null>(null);

  const [remoteAssist, setRemoteAssist] = useState<RemoteAssistState>(DEFAULT_REMOTE_ASSIST_STATE);
  const remoteAssistRef = useRef(remoteAssist);
  useEffect(() => {
    remoteAssistRef.current = remoteAssist;
  }, [remoteAssist]);

  const [remoteAssistSafeMode, setRemoteAssistSafeModeState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cakma_remote_assist_safe_mode');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const remoteAssistSafeModeRef = useRef(remoteAssistSafeMode);
  useEffect(() => {
    remoteAssistSafeModeRef.current = remoteAssistSafeMode;
  }, [remoteAssistSafeMode]);

  const dismissDirectCallToast = useCallback((id: string) => {
    setDirectCallToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushDirectCallToast = useCallback(
    (message: string, variant: DirectCallToast['variant'] = 'info') => {
      const id = `dct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setDirectCallToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      window.setTimeout(() => {
        setDirectCallToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  useEffect(() => {
    directCallRef.current = directCall;
  }, [directCall]);

  useEffect(() => {
    if (directCall?.status === 'connected') {
      directCallTimerRef.current = setInterval(() => {
        setDirectCall((prev) => (prev ? { ...prev, durationSeconds: prev.durationSeconds + 1 } : null));
      }, 1000);
    } else if (directCallTimerRef.current) {
      clearInterval(directCallTimerRef.current);
      directCallTimerRef.current = null;
    }
    return () => {
      if (directCallTimerRef.current) {
        clearInterval(directCallTimerRef.current);
      }
    };
  }, [directCall?.status]);

  return {
    activeDMUser,
    setActiveDMUser,
    groupDms,
    setGroupDms,
    activeGroupDmId,
    setActiveGroupDmId,
    directCall,
    setDirectCall,
    directCallRef,
    directCallTimerRef,
    directCallToasts,
    dismissDirectCallToast,
    pushDirectCallToast,
    isDirectScreenSharing,
    setIsDirectScreenSharing,
    partnerDirectScreenSharing,
    setPartnerDirectScreenSharing,
    partnerDirectScreenSharingRef,
    isDirectCameraOn,
    setIsDirectCameraOn,
    partnerDirectCameraOn,
    setPartnerDirectCameraOn,
    partnerDirectCameraOnRef,
    unreadDMByUser,
    setUnreadDMByUser,
    lastClipboardNotice,
    setLastClipboardNotice,
    remoteLaser,
    setRemoteLaser,
    remoteAnnotations,
    setRemoteAnnotations,
    iceServersRef,
    directScreenStreamRef,
    directCameraStreamRef,
    directMediaTrackKindsRef,
    receivedRemoteVideoTracksRef,
    screenAudioElementsRef,
    remoteDataChannelsRef,
    directStatsPrevRef,
    DEFAULT_REMOTE_ASSIST_STATE,
    remoteAssist,
    setRemoteAssist,
    remoteAssistRef,
    remoteAssistSafeMode,
    setRemoteAssistSafeModeState,
    remoteAssistSafeModeRef,
  };
}
