import React, { Suspense, lazy } from 'react';
import { Radio, Sparkles, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useVoiceRoomAreaState } from '../hooks/useVoiceRoomAreaState';
import { isUserServerOwner } from '../utils/serverIdentity';
import { shouldDimStageControls } from '../utils/spatialGlass';
import { VoiceRoomStageHeader } from './voice/VoiceRoomStageHeader';
import { VoiceRoomScreenStage } from './voice/VoiceRoomScreenStage';
import { VoiceRoomParticipantGrid } from './voice/VoiceRoomParticipantGrid';
import { VoiceRoomControlDock } from './voice/VoiceRoomControlDock';

const VoiceRoomChatRail = lazy(() => import('./voice/VoiceRoomChatRailAndModals').then((m) => ({ default: m.VoiceRoomChatRail })));

const VoiceRadioWidget = lazy(() => import('./VoiceRadioWidget').then((m) => ({ default: m.VoiceRadioWidget })));
const StageChannelView = lazy(() => import('./voice/StageChannelView').then((m) => ({ default: m.StageChannelView })));
const SpatialAudioRadarPanel = lazy(() => import('./voice/SpatialAudioRadarPanel').then((m) => ({ default: m.SpatialAudioRadarPanel })));
const VoiceRoomModalsHost = lazy(() => import('./voice/VoiceRoomChatRailAndModals').then((m) => ({ default: m.VoiceRoomModalsHost })));

interface VoiceRoomAreaProps {
  onOpenMobileNav?: () => void;
}

export const VoiceRoomArea: React.FC<VoiceRoomAreaProps> = ({ onOpenMobileNav }) => {
  const { currentUser, currentServerHost } = useAuth();
  const { activeChannel, activeServer, onlineUsers, messagesMap, sendMessage } = useChat();
  const {
    connectedVoiceChannelId,
    joinVoiceChannel,
    isScreenSharing,
    screenStream,
    remoteScreenStreams,
    isWebcamActive,
    webcamStream,
    spatialAudioEnabled,
    setSpatialAudioEnabled,
    spatialPositions,
    setPeerSpatialPosition,
    autoArrangeSpatialPositions,
    activeMeetingNotesBanner,
    prioritySpeakerUsername,
  } = useVoice();
  const {
    socket,
    activeSoundboardEffect,
    radioBotState,
    syncRadioState,
    activeWhisperFrom,
  } = useWorkspace();

  const s = useVoiceRoomAreaState({
    socket,
    activeChannelId: activeChannel?.id,
    activeChannelType: activeChannel?.type,
    connectedVoiceChannelId,
    currentServerHost,
    messagesMap,
    isScreenSharing,
    screenStream,
    remoteScreenStreams,
    sendMessage,
  });

  if (!activeChannel || (activeChannel.type !== 'voice' && activeChannel.type !== 'stage')) {
    return null;
  }

  const isConnected = connectedVoiceChannelId === activeChannel.id;
  const usersInRoom = onlineUsers.filter((u) => u.currentVoiceChannelId === activeChannel.id);

  const remoteEntries = Array.from(remoteScreenStreams.entries());
  const localCamActive = Boolean(isWebcamActive && webcamStream);
  const totalActiveStreams =
    (isScreenSharing && screenStream ? 1 : 0) +
    (localCamActive ? 1 : 0) +
    remoteEntries.length;
  const activeRemoteStreamEntry =
    (s.selectedScreenPresenterId && remoteEntries.find(([uid]) => uid === s.selectedScreenPresenterId)) ||
    remoteEntries[0];
  const activePresenter = activeRemoteStreamEntry
    ? onlineUsers.find((u) => u.id === activeRemoteStreamEntry[0])
    : null;

  const hasAnyScreenShare = (isScreenSharing && !!screenStream) || !!activeRemoteStreamEntry;
  const dimControls = shouldDimStageControls({
    hasActiveStream: hasAnyScreenShare,
    pointerIdle: s.isStagePointerIdle,
    menuOpen: s.isActivitiesMenuOpen || s.isVoiceFxOpen || s.isGoLiveOpen,
  });

  const bumpStagePointerActivity = () => {
    s.setIsStagePointerIdle(false);
    if (s.stageIdleTimerRef.current !== null) {
      window.clearTimeout(s.stageIdleTimerRef.current);
      s.stageIdleTimerRef.current = null;
    }
    if (!hasAnyScreenShare) return;
    s.stageIdleTimerRef.current = window.setTimeout(() => {
      s.setIsStagePointerIdle(true);
    }, 3200);
  };

  return (
    <div
      onMouseMove={bumpStagePointerActivity}
      onTouchStart={bumpStagePointerActivity}
      className="flex-1 min-w-0 bg-transparent flex flex-col h-full overflow-hidden relative"
    >
      <VoiceRoomStageHeader
        onOpenMobileNav={onOpenMobileNav}
        usersInRoom={usersInRoom}
        isConnected={isConnected}
        hasAnyScreenShare={hasAnyScreenShare}
        stageMode={s.stageMode}
        onChangeStageMode={s.handleChangeStageMode}
        showRadioBot={s.showRadioBot}
        setShowRadioBot={s.setShowRadioBot}
        audioDuckingEnabled={s.audioDuckingEnabled}
        setAudioDuckingEnabled={s.setAudioDuckingEnabled}
        liveCaptionsEnabled={s.liveCaptionsEnabled}
        setLiveCaptionsEnabled={s.setLiveCaptionsEnabled}
        showE2eePopover={s.showE2eePopover}
        setShowE2eePopover={s.setShowE2eePopover}
        e2eePassInput={s.e2eePassInput}
        setE2eePassInput={s.setE2eePassInput}
        e2eeCopied={s.e2eeCopied}
        setE2eeCopied={s.setE2eeCopied}
        showVoiceChat={s.showVoiceChat}
        setShowVoiceChat={s.setShowVoiceChat}
        unreadVoiceChatCount={s.unreadVoiceChatCount}
        isSpatialRadarOpen={s.isSpatialRadarOpen}
        setIsSpatialRadarOpen={s.setIsSpatialRadarOpen}
        isVoiceFxOpen={s.isVoiceFxOpen}
        setIsVoiceFxOpen={s.setIsVoiceFxOpen}
        onOpenMeetingNotes={() => s.setIsMeetingNotesOpen(true)}
        isTempRoomEditOpen={s.isTempRoomEditOpen}
        setIsTempRoomEditOpen={s.setIsTempRoomEditOpen}
        tempRoomNameInput={s.tempRoomNameInput}
        setTempRoomNameInput={s.setTempRoomNameInput}
        tempRoomLimitInput={s.tempRoomLimitInput}
        setTempRoomLimitInput={s.setTempRoomLimitInput}
        tempRoomPassInput={s.tempRoomPassInput}
        setTempRoomPassInput={s.setTempRoomPassInput}
      />

      {activeSoundboardEffect && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 bg-gradient-to-r from-pink-600 to-purple-600 text-white px-4 py-2 rounded-full shadow-2xl flex items-center gap-2 text-xs font-bold animate-bounce border border-white/20">
          <Sparkles className="w-4 h-4" />
          <span>{activeSoundboardEffect.username} ses tahtasından efekt çaldı!</span>
        </div>
      )}

      {prioritySpeakerUsername && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 bg-amber-500 text-black px-4 py-1.5 rounded-full shadow-2xl flex items-center gap-2 text-xs font-black animate-pulse border border-yellow-300">
          <Star className="w-4 h-4 fill-black" />
          <span>{prioritySpeakerUsername} konuşuyor (Öncelikli Konuşmacı)</span>
        </div>
      )}

      {activeWhisperFrom && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 bg-purple-600 text-white px-4 py-1.5 rounded-full shadow-2xl flex items-center gap-2 text-xs font-black animate-pulse border border-purple-300">
          <span>🤫 @{activeWhisperFrom} şu an sana fısıldıyor!</span>
        </div>
      )}

      {s.showRadioBot && (
        <div className="p-4 px-6 border-b border-white/10 bg-slate-950/60 animate-fade-in max-h-[65vh] overflow-y-auto shrink-0">
          <Suspense fallback={null}>
            <VoiceRadioWidget
              channelId={activeChannel.id}
              channelName={activeChannel.name}
              initialState={radioBotState}
              onSyncState={(state) => syncRadioState(state)}
              ducked={s.audioDuckingEnabled && usersInRoom.some((u) => u.isSpeaking)}
              duckFactor={s.duckingLevelPercent / 100}
              socket={socket}
              roomMemberCount={usersInRoom.length}
              currentUsername={currentUser?.username || ''}
              isAdminOrOwner={Boolean(currentUser?.role === 'admin' || isUserServerOwner(currentUser, activeServer))}
            />
          </Suspense>
        </div>
      )}

      {activeMeetingNotesBanner?.active && activeMeetingNotesBanner.channelId === activeChannel.id && (
        <div className="px-4 py-2 bg-rose-500/15 border-b border-rose-400/30 flex items-center justify-center gap-2 text-xs font-semibold text-rose-200 shrink-0">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
          <span>🔴 @{activeMeetingNotesBanner.startedBy} bu odada ortak toplantı notu kaydı başlattı.</span>
        </div>
      )}

      {s.isSpatialRadarOpen && (
        <div className="px-4 py-3 border-b border-white/10 bg-[#0b0e17]/80 flex justify-center shrink-0">
          <Suspense fallback={null}>
            <SpatialAudioRadarPanel
              participants={usersInRoom}
              currentUserId={currentUser?.id}
              spatialAudioEnabled={spatialAudioEnabled}
              onToggleSpatialAudio={setSpatialAudioEnabled}
              spatialPositions={spatialPositions}
              onChangePosition={setPeerSpatialPosition}
              onAutoArrange={autoArrangeSpatialPositions}
              onClose={() => s.setIsSpatialRadarOpen(false)}
            />
          </Suspense>
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-w-0 min-h-0 p-3 sm:p-5 overflow-y-auto flex flex-col items-center justify-center">
            {activeChannel.type === 'stage' && activeServer && !hasAnyScreenShare ? (
              <Suspense fallback={null}>
                <StageChannelView
                  server={activeServer}
                  channel={activeChannel}
                  usersInRoom={usersInRoom}
                  currentUser={currentUser}
                  isConnected={isConnected}
                  onJoin={() => joinVoiceChannel(activeChannel.id)}
                  onContextMenuUser={s.handleOpenUserContextMenu}
                />
              </Suspense>
            ) : usersInRoom.length === 0 ? (
              <div className="text-center max-w-sm space-y-5 p-8 rounded-3xl ios-glass-card border border-white/10 shadow-2xl">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-emerald-500/20 to-cyan-500/20 border border-white/10 flex items-center justify-center mx-auto text-4xl shadow-inner">
                  🎙️
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white tracking-tight">Oda Müsait</h3>
                  <p className="text-xs text-white/60 mt-1 leading-relaxed">
                    Ses odasında şu an kimse yok. Arkadaşlarınızla konuşmak veya ekranınızı yayınlamak için odaya katılın.
                  </p>
                </div>
                {!isConnected && (
                  <button
                    onClick={() => joinVoiceChannel(activeChannel.id)}
                    className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:opacity-95 text-white font-medium text-sm rounded-full shadow-lg shadow-emerald-500/25 transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center gap-2 mx-auto"
                  >
                    <Radio className="w-4 h-4" />
                    Odaya Bağlan
                  </button>
                )}
              </div>
            ) : hasAnyScreenShare ? (
              <VoiceRoomScreenStage
                usersInRoom={usersInRoom}
                activePresenter={activePresenter}
                activeRemoteStreamEntry={activeRemoteStreamEntry}
                remoteEntries={remoteEntries}
                localCamActive={localCamActive}
                totalActiveStreams={totalActiveStreams}
                activeClipStream={s.activeClipStream}
                isScreenFocused={s.isScreenFocused}
                setIsScreenFocused={s.setIsScreenFocused}
                isMultiStreamGrid={s.isMultiStreamGrid}
                setIsMultiStreamGrid={s.setIsMultiStreamGrid}
                selectedScreenPresenterId={s.selectedScreenPresenterId}
                setSelectedScreenPresenterId={s.setSelectedScreenPresenterId}
                clipBufferEnabled={s.clipBufferEnabled}
                setClipBufferEnabled={s.setClipBufferEnabled}
                clipBufferSeconds={s.clipBufferSeconds}
                setClipBufferSeconds={s.setClipBufferSeconds}
                clipBufferedSeconds={s.clipBufferedSeconds}
                isSharingClip={s.isSharingClip}
                clipRecorderRef={s.clipRecorderRef}
                onShareClipToRoom={s.handleShareClipToRoom}
                onOpenInstantReplay={s.handleOpenInstantReplay}
                liveFps={s.liveFps}
                setLiveFps={s.setLiveFps}
                liveBitrateKbps={s.liveBitrateKbps}
                setLiveBitrateKbps={s.setLiveBitrateKbps}
                viewerQualityByPresenter={s.viewerQualityByPresenter}
                setViewerQualityByPresenter={s.setViewerQualityByPresenter}
                onOpenUserContextMenu={s.handleOpenUserContextMenu}
              />
            ) : (
              <VoiceRoomParticipantGrid
                usersInRoom={usersInRoom}
                isConnected={isConnected}
                stageMode={s.stageMode}
                spotlightUserId={s.spotlightUserId}
                setSpotlightUserId={s.setSpotlightUserId}
                volumePopoverUserId={s.volumePopoverUserId}
                setVolumePopoverUserId={s.setVolumePopoverUserId}
                onOpenUserContextMenu={s.handleOpenUserContextMenu}
              />
            )}
          </div>

          <VoiceRoomControlDock
            isConnected={isConnected}
            dimControls={dimControls}
            floatingReactions={s.floatingReactions}
            onSendVoiceReaction={s.sendVoiceReaction}
            activitiesMenuRef={s.activitiesMenuRef}
            isActivitiesMenuOpen={s.isActivitiesMenuOpen}
            setIsActivitiesMenuOpen={s.setIsActivitiesMenuOpen}
            onOpenGoLive={() => s.setIsGoLiveOpen(true)}
            onOpenWatchTogether={() => s.setIsWatchTogetherOpen(true)}
            onOpenMiniGames={() => s.setIsMiniGamesOpen(true)}
            onOpenWhiteboard={() => s.setIsWhiteboardOpen(true)}
            onOpenSpatialAudio={() => s.setIsSpatialAudioOpen(true)}
            onOpenSoundboard={() => s.setIsSoundboardOpen(true)}
            onOpenWhisperLists={() => s.setIsWhisperListsOpen(true)}
            onOpenTeamSplitter={() => s.setIsTeamSplitterOpen(true)}
            onOpenCollabPad={() => s.setIsCollabPadOpen(true)}
          />
        </div>

        <Suspense fallback={null}>
          <VoiceRoomChatRail
            showVoiceChat={s.showVoiceChat}
            setShowVoiceChat={s.setShowVoiceChat}
            voiceChatInput={s.voiceChatInput}
            setVoiceChatInput={s.setVoiceChatInput}
            voiceChatUploading={s.voiceChatUploading}
            setVoiceChatUploading={s.setVoiceChatUploading}
            voiceChatFileRef={s.voiceChatFileRef}
            voiceChatEndRef={s.voiceChatEndRef}
          />
        </Suspense>
      </div>

      <Suspense fallback={null}>
        <VoiceRoomModalsHost
          usersInRoom={usersInRoom}
          activeClipStream={s.activeClipStream}
          hasAnyScreenShare={hasAnyScreenShare}
          activePresenter={activePresenter}
          isSoundboardOpen={s.isSoundboardOpen}
          setIsSoundboardOpen={s.setIsSoundboardOpen}
          isWhiteboardOpen={s.isWhiteboardOpen}
          setIsWhiteboardOpen={s.setIsWhiteboardOpen}
          isWatchTogetherOpen={s.isWatchTogetherOpen}
          setIsWatchTogetherOpen={s.setIsWatchTogetherOpen}
          isSpatialAudioOpen={s.isSpatialAudioOpen}
          setIsSpatialAudioOpen={s.setIsSpatialAudioOpen}
          isMiniGamesOpen={s.isMiniGamesOpen}
          setIsMiniGamesOpen={s.setIsMiniGamesOpen}
          isGoLiveOpen={s.isGoLiveOpen}
          setIsGoLiveOpen={s.setIsGoLiveOpen}
          isWhisperListsOpen={s.isWhisperListsOpen}
          setIsWhisperListsOpen={s.setIsWhisperListsOpen}
          isMeetingNotesOpen={s.isMeetingNotesOpen}
          setIsMeetingNotesOpen={s.setIsMeetingNotesOpen}
          userContextMenu={s.userContextMenu}
          setUserContextMenu={s.setUserContextMenu}
          liveCaptionsEnabled={s.liveCaptionsEnabled}
          setLiveCaptionsEnabled={s.setLiveCaptionsEnabled}
          pendingClipTrimBlob={s.pendingClipTrimBlob}
          setPendingClipTrimBlob={s.setPendingClipTrimBlob}
          onShareTrimmedClip={s.handleUploadAndShareTrimmedClip}
          instantReplayState={s.instantReplayState}
          setInstantReplayState={s.setInstantReplayState}
          onOpenInstantReplay={s.handleOpenInstantReplay}
          isTeamSplitterOpen={s.isTeamSplitterOpen}
          setIsTeamSplitterOpen={s.setIsTeamSplitterOpen}
          isCollabPadOpen={s.isCollabPadOpen}
          setIsCollabPadOpen={s.setIsCollabPadOpen}
        />
      </Suspense>
    </div>
  );
};
