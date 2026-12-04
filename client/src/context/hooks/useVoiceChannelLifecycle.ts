import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Manages client-side voice channel connection identity, audio/screen toggles,
 * and remote/local direct media stream maps cleanly outside SocketContext.
 */
export function useVoiceChannelLifecycle() {
  const [connectedVoiceChannelId, setConnectedVoiceChannelId] = useState<string | null>(null);
  const connectedVoiceChannelIdRef = useRef<string | null>(null);
  useEffect(() => {
    connectedVoiceChannelIdRef.current = connectedVoiceChannelId;
  }, [connectedVoiceChannelId]);

  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isDeafened, setIsDeafened] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isScreenSharing, setIsScreenSharing] = useState<boolean>(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Map<string, MediaStream>>(new Map());
  const [remoteCameraStreams, setRemoteCameraStreams] = useState<Map<string, MediaStream>>(new Map());
  const [localDirectCameraStream, setLocalDirectCameraStream] = useState<MediaStream | null>(null);

  const resetVoiceMediaState = useCallback(() => {
    setIsSpeaking(false);
    setIsScreenSharing(false);
    setScreenStream(null);
    setRemoteScreenStreams(new Map());
    setRemoteCameraStreams(new Map());
  }, []);

  return {
    connectedVoiceChannelId,
    setConnectedVoiceChannelId,
    connectedVoiceChannelIdRef,
    isMuted,
    setIsMuted,
    isDeafened,
    setIsDeafened,
    isSpeaking,
    setIsSpeaking,
    isScreenSharing,
    setIsScreenSharing,
    screenStream,
    setScreenStream,
    remoteScreenStreams,
    setRemoteScreenStreams,
    remoteCameraStreams,
    setRemoteCameraStreams,
    localDirectCameraStream,
    setLocalDirectCameraStream,
    resetVoiceMediaState,
  };
}
