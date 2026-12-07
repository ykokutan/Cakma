import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { Message, User, ViewerStreamQuality } from '../types';
import { uploadAttachmentFile } from '../utils/uploadAttachment';
import { appToast } from '../utils/appDialogs';
import { createStreamClipRecorder, downloadClipBlob, type StreamClipRecorderHandle } from '../utils/streamClipRecorder';
import { syncAndroidStreamWatchState } from '../utils/mobileVoiceBridge';
import { isAllowedVoiceReactionEmoji } from '../utils/swipeToReply';
import { loadVoiceStageMode, saveVoiceStageMode, type VoiceStageMode } from '../utils/uiLayoutPrefs';

interface UseVoiceRoomAreaStateParams {
  socket: Socket | null;
  activeChannelId: string | undefined;
  activeChannelType: string | undefined;
  connectedVoiceChannelId: string | null;
  currentServerHost: string;
  messagesMap: Record<string, Message[]>;
  isScreenSharing: boolean;
  screenStream: MediaStream | null;
  remoteScreenStreams: Map<string, MediaStream>;
  sendMessage: (content: string, attachments?: Message['attachments']) => void;
}

export function useVoiceRoomAreaState({
  socket,
  activeChannelId,
  activeChannelType,
  connectedVoiceChannelId,
  currentServerHost,
  messagesMap,
  isScreenSharing,
  screenStream,
  remoteScreenStreams,
  sendMessage,
}: UseVoiceRoomAreaStateParams) {
  const [stageMode, setStageMode] = useState<VoiceStageMode>(() => loadVoiceStageMode());
  const [spotlightUserId, setSpotlightUserId] = useState<string | null>(null);
  const handleChangeStageMode = (next: VoiceStageMode) => { setStageMode(next); saveVoiceStageMode(next); };

  const [isSoundboardOpen, setIsSoundboardOpen] = useState(false);
  const [isWhisperListsOpen, setIsWhisperListsOpen] = useState(false);
  const [showRadioBot, setShowRadioBot] = useState(false);
  const [showVoiceChat, setShowVoiceChat] = useState(false);
  const [voiceChatInput, setVoiceChatInput] = useState('');
  const [lastReadVoiceChatCount, setLastReadVoiceChatCount] = useState(0);
  const [voiceChatUploading, setVoiceChatUploading] = useState(false);
  const voiceChatFileRef = useRef<HTMLInputElement>(null);
  const voiceChatEndRef = useRef<HTMLDivElement>(null);
  const [showE2eePopover, setShowE2eePopover] = useState(false);
  const [e2eePassInput, setE2eePassInput] = useState('');
  const [e2eeCopied, setE2eeCopied] = useState(false);
  const [audioDuckingEnabled, setAudioDuckingEnabled] = useState<boolean>(() => {
    try { const raw = localStorage.getItem('cakma_ducking_enabled'); return raw !== null ? raw === 'true' : true; } catch { return true; }
  });
  const duckingLevelPercent = (() => {
    try { const raw = Number(localStorage.getItem('cakma_ducking_level')); return Number.isFinite(raw) && raw >= 10 && raw <= 70 ? raw : 30; } catch { return 30; }
  })();
  const [volumePopoverUserId, setVolumePopoverUserId] = useState<string | null>(null);
  const [isWhiteboardOpen, setIsWhiteboardOpen] = useState(false);
  const [isWatchTogetherOpen, setIsWatchTogetherOpen] = useState(false);
  const [isSpatialAudioOpen, setIsSpatialAudioOpen] = useState(false);
  const [isSpatialRadarOpen, setIsSpatialRadarOpen] = useState(false);
  const [isMeetingNotesOpen, setIsMeetingNotesOpen] = useState(false);
  const [isTempRoomEditOpen, setIsTempRoomEditOpen] = useState(false);
  const [tempRoomNameInput, setTempRoomNameInput] = useState('');
  const [tempRoomLimitInput, setTempRoomLimitInput] = useState(0);
  const [tempRoomPassInput, setTempRoomPassInput] = useState('');
  const [isVoiceFxOpen, setIsVoiceFxOpen] = useState(false);
  const [isGoLiveOpen, setIsGoLiveOpen] = useState(false);
  const [isMiniGamesOpen, setIsMiniGamesOpen] = useState(false);
  const [isTeamSplitterOpen, setIsTeamSplitterOpen] = useState(false);
  const [isCollabPadOpen, setIsCollabPadOpen] = useState(false);
  const [isActivitiesMenuOpen, setIsActivitiesMenuOpen] = useState(false);
  const activitiesMenuRef = useRef<HTMLDivElement | null>(null);
  const [isScreenFocused, setIsScreenFocused] = useState(false);
  const [isMultiStreamGrid, setIsMultiStreamGrid] = useState(false);
  const [liveCaptionsEnabled, setLiveCaptionsEnabled] = useState(false);
  const [selectedScreenPresenterId, setSelectedScreenPresenterId] = useState<string | null>(null);
  const [isStagePointerIdle, setIsStagePointerIdle] = useState(false);
  const stageIdleTimerRef = useRef<number | null>(null);
  const [floatingReactions, setFloatingReactions] = useState<Array<{ id: string; emoji: string; username: string; leftPct: number }>>([]);
  const [viewerQualityByPresenter, setViewerQualityByPresenter] = useState<Record<string, ViewerStreamQuality>>({});
  const [liveFps, setLiveFps] = useState<5 | 30 | 60>(30);
  const [liveBitrateKbps, setLiveBitrateKbps] = useState<number>(10000);
  const [userContextMenu, setUserContextMenu] = useState<{ user: User; x: number; y: number } | null>(null);
  const [clipBufferEnabled, setClipBufferEnabled] = useState(false);
  const [clipBufferSeconds, setClipBufferSeconds] = useState<30 | 60>(() => {
    try { return localStorage.getItem('dc_clip_buffer_seconds') === '60' ? 60 : 30; } catch { return 30; }
  });
  const [clipBufferedSeconds, setClipBufferedSeconds] = useState(0);
  const [isSharingClip, setIsSharingClip] = useState(false);
  const clipRecorderRef = useRef<StreamClipRecorderHandle | null>(null);
  const [pendingClipTrimBlob, setPendingClipTrimBlob] = useState<Blob | null>(null);
  const [instantReplayState, setInstantReplayState] = useState<{ blob: Blob; seconds: 15 | 30 } | null>(null);

  const activeClipStream =
    isScreenSharing && screenStream
      ? screenStream
      : (selectedScreenPresenterId ? remoteScreenStreams.get(selectedScreenPresenterId) : undefined) || Array.from(remoteScreenStreams.values())[0] || null;

  useEffect(() => {
    const handler = () => setIsSoundboardOpen((prev) => !prev);
    window.addEventListener('cakma-open-soundboard', handler);
    return () => window.removeEventListener('cakma-open-soundboard', handler);
  }, []);

  useEffect(() => {
    if (!socket || !activeChannelId) return;
    const onBurst = (payload: { id?: string; channelId?: string; username?: string; emoji?: string }) => {
      if (payload?.channelId !== activeChannelId || !isAllowedVoiceReactionEmoji(payload.emoji)) return;
      const item = { id: payload.id || `vr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, emoji: payload.emoji, username: payload.username || '', leftPct: 18 + Math.floor(Math.random() * 64) };
      setFloatingReactions((prev) => [...prev.slice(-14), item]);
      window.setTimeout(() => setFloatingReactions((prev) => prev.filter((r) => r.id !== item.id)), 2400);
    };
    socket.on('voice_room_reaction_burst', onBurst);
    return () => { socket.off('voice_room_reaction_burst', onBurst); };
  }, [socket, activeChannelId]);

  useEffect(() => () => { if (stageIdleTimerRef.current !== null) window.clearTimeout(stageIdleTimerRef.current); }, []);

  useEffect(() => {
    const handler = () => setLiveCaptionsEnabled((prev) => !prev);
    window.addEventListener('cakma-toggle-live-captions', handler);
    return () => window.removeEventListener('cakma-toggle-live-captions', handler);
  }, []);

  useEffect(() => {
    if (!isActivitiesMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => { if (activitiesMenuRef.current && !activitiesMenuRef.current.contains(e.target as Node)) setIsActivitiesMenuOpen(false); };
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsActivitiesMenuOpen(false); };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('mousedown', onPointerDown); window.removeEventListener('keydown', onKeyDown); };
  }, [isActivitiesMenuOpen]);

  const activeVoiceId = activeChannelId || '';
  const currentVoiceMsgsCount = messagesMap[activeVoiceId]?.length || 0;
  const prevVoiceChRef = useRef<string>('');
  useEffect(() => {
    if (prevVoiceChRef.current !== activeVoiceId) { prevVoiceChRef.current = activeVoiceId; setLastReadVoiceChatCount(currentVoiceMsgsCount); }
    else if (showVoiceChat) setLastReadVoiceChatCount(currentVoiceMsgsCount);
    if (showVoiceChat) voiceChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeVoiceId, currentVoiceMsgsCount, showVoiceChat]);
  const unreadVoiceChatCount = showVoiceChat ? 0 : Math.max(0, currentVoiceMsgsCount - lastReadVoiceChatCount);

  const isWatchingVoiceRoomScreen = Boolean(
    activeChannelId && (activeChannelType === 'voice' || activeChannelType === 'stage') && connectedVoiceChannelId === activeChannelId && remoteScreenStreams.size > 0
  );
  useEffect(() => {
    syncAndroidStreamWatchState(isWatchingVoiceRoomScreen, 'voice-room');
    return () => syncAndroidStreamWatchState(false, 'voice-room');
  }, [isWatchingVoiceRoomScreen]);

  useEffect(() => {
    if (!clipBufferEnabled || !activeClipStream) {
      clipRecorderRef.current?.stop();
      clipRecorderRef.current = null;
      setClipBufferedSeconds(0);
      return;
    }
    const handle = createStreamClipRecorder(activeClipStream, clipBufferSeconds, setClipBufferedSeconds);
    if (!handle.start()) {
      setClipBufferEnabled(false);
      appToast('Tarayıcı/cihaz bu akış için klip tamponu kaydını desteklemiyor.', 'warning');
      return;
    }
    clipRecorderRef.current = handle;
    return () => { handle.stop(); if (clipRecorderRef.current === handle) clipRecorderRef.current = null; };
  }, [clipBufferEnabled, activeClipStream, clipBufferSeconds]);

  useEffect(() => {
    if (!clipBufferEnabled || clipBufferedSeconds <= 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        const blob = clipRecorderRef.current?.captureBlob();
        if (!blob) return;
        downloadClipBlob(blob, 'cakma-stream-clip');
        appToast(`Anlık Tekrar (${clipBufferSeconds}s) klibi indirildi!`, 'success');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clipBufferEnabled, clipBufferedSeconds]);

  useEffect(() => {
    const onGlobalCaptureClip = () => {
      if (!clipBufferEnabled) { appToast('Klip yakalamak için yayın klip tamponunu açık konuma getirin.', 'info'); return; }
      const blob = clipRecorderRef.current?.captureBlob();
      if (!blob) { appToast('Henüz kaydedilecek klip tamponu oluşmadı.', 'info'); return; }
      setPendingClipTrimBlob(blob);
      appToast('Anlık klip yakalandı! Kırpıp paylaşabilirsiniz.', 'success');
      import('@tauri-apps/api/event').then(({ emit }) => emit('overlay-clip-captured', { seconds: clipBufferedSeconds })).catch(() => {});
    };
    window.addEventListener('cakma-capture-clip', onGlobalCaptureClip);
    return () => window.removeEventListener('cakma-capture-clip', onGlobalCaptureClip);
  }, [clipBufferEnabled, clipBufferedSeconds]);

  const sendVoiceReaction = (emoji: string) => {
    if (!socket || !connectedVoiceChannelId) return;
    socket.emit('voice_room_reaction', { channelId: connectedVoiceChannelId, emoji });
  };

  const handleShareClipToRoom = () => {
    if (isSharingClip) return;
    const blob = clipRecorderRef.current?.captureBlob();
    if (!blob) { appToast('Henüz paylaşılacak klip tamponu oluşmadı.', 'info'); return; }
    setPendingClipTrimBlob(blob);
  };

  const handleOpenInstantReplay = (seconds: 15 | 30) => {
    const blob = clipRecorderRef.current?.captureRecentBlob(seconds);
    if (!blob) { appToast('Henüz anlık tekrar oynatılacak tampon oluşmadı.', 'info'); return; }
    setInstantReplayState({ blob, seconds });
  };

  const handleUploadAndShareTrimmedClip = async (finalBlob: Blob, caption: string) => {
    setIsSharingClip(true);
    try {
      const file = new File([finalBlob], `klip-${Date.now()}.webm`, { type: finalBlob.type || 'video/webm' });
      const attachment = await uploadAttachmentFile(currentServerHost, file);
      sendMessage(caption || '🎬 Anlık Tekrar Klibi', [attachment]);
      appToast('Klip oda sohbetine gönderildi!', 'success');
    } finally {
      setIsSharingClip(false);
    }
  };

  const handleOpenUserContextMenu = (e: React.MouseEvent, user: User) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 270);
    const y = Math.min(e.clientY, window.innerHeight - 340);
    setUserContextMenu({ user, x: Math.max(8, x), y: Math.max(8, y) });
  };

  return {
    stageMode, handleChangeStageMode,
    spotlightUserId, setSpotlightUserId,
    isSoundboardOpen, setIsSoundboardOpen,
    isWhisperListsOpen, setIsWhisperListsOpen,
    showRadioBot, setShowRadioBot,
    showVoiceChat, setShowVoiceChat,
    voiceChatInput, setVoiceChatInput,
    voiceChatUploading, setVoiceChatUploading,
    voiceChatFileRef, voiceChatEndRef, unreadVoiceChatCount,
    showE2eePopover, setShowE2eePopover,
    e2eePassInput, setE2eePassInput,
    e2eeCopied, setE2eeCopied,
    audioDuckingEnabled, setAudioDuckingEnabled, duckingLevelPercent,
    volumePopoverUserId, setVolumePopoverUserId,
    isWhiteboardOpen, setIsWhiteboardOpen,
    isWatchTogetherOpen, setIsWatchTogetherOpen,
    isSpatialAudioOpen, setIsSpatialAudioOpen,
    isSpatialRadarOpen, setIsSpatialRadarOpen,
    isMeetingNotesOpen, setIsMeetingNotesOpen,
    isTempRoomEditOpen, setIsTempRoomEditOpen,
    tempRoomNameInput, setTempRoomNameInput,
    tempRoomLimitInput, setTempRoomLimitInput,
    tempRoomPassInput, setTempRoomPassInput,
    isVoiceFxOpen, setIsVoiceFxOpen,
    isGoLiveOpen, setIsGoLiveOpen,
    isMiniGamesOpen, setIsMiniGamesOpen,
    isTeamSplitterOpen, setIsTeamSplitterOpen,
    isCollabPadOpen, setIsCollabPadOpen,
    isActivitiesMenuOpen, setIsActivitiesMenuOpen, activitiesMenuRef,
    isScreenFocused, setIsScreenFocused,
    isMultiStreamGrid, setIsMultiStreamGrid,
    liveCaptionsEnabled, setLiveCaptionsEnabled,
    selectedScreenPresenterId, setSelectedScreenPresenterId,
    isStagePointerIdle, setIsStagePointerIdle, stageIdleTimerRef,
    floatingReactions, viewerQualityByPresenter, setViewerQualityByPresenter,
    liveFps, setLiveFps, liveBitrateKbps, setLiveBitrateKbps,
    userContextMenu, setUserContextMenu,
    clipBufferEnabled, setClipBufferEnabled,
    clipBufferSeconds, setClipBufferSeconds,
    clipBufferedSeconds, isSharingClip, clipRecorderRef, activeClipStream,
    pendingClipTrimBlob, setPendingClipTrimBlob,
    instantReplayState, setInstantReplayState,
    sendVoiceReaction, handleShareClipToRoom, handleOpenInstantReplay, handleUploadAndShareTrimmedClip, handleOpenUserContextMenu,
  };
}
