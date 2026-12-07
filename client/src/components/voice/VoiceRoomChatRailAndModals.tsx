import React, { Suspense, lazy } from 'react';
import { MessageSquare, Paperclip, Send, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { t } from '../../utils/i18n';
import { resolveMediaUrl } from '../../utils/authFetch';
import { uploadAttachmentFile } from '../../utils/uploadAttachment';
import { appToast } from '../../utils/appDialogs';
import type { User } from '../../types';
import { InlineMarkdown } from '../chat/MessageTextRenderer';
import { SoundboardModal } from '../SoundboardModal';
import { WhiteboardModal } from '../WhiteboardModal';
import { WatchTogetherModal } from '../WatchTogetherModal';
import { SpatialAudioModal } from '../SpatialAudioModal';
import { MiniGamesModal } from '../MiniGamesModal';
import { WhisperListsModal } from '../WhisperListsModal';
import { VoiceUserContextMenu } from '../VoiceUserContextMenu';
import { LiveCaptionsOverlay } from './LiveCaptionsOverlay';
import { ClipTrimModal } from './ClipTrimModal';
import { MeetingNotesModal } from './MeetingNotesModal';

const GoLiveModal = lazy(() => import('../GoLiveModal').then((m) => ({ default: m.GoLiveModal })));
const InstantReplayModal = lazy(() => import('./InstantReplayModal').then((m) => ({ default: m.InstantReplayModal })));
const TeamSplitterModal = lazy(() => import('./TeamSplitterModal').then((m) => ({ default: m.TeamSplitterModal })));
const CollaborativePadModal = lazy(() => import('../chat/CollaborativePadModal').then((m) => ({ default: m.CollaborativePadModal })));

export interface VoiceRoomChatRailProps {
  showVoiceChat: boolean;
  setShowVoiceChat: (v: boolean) => void;
  voiceChatInput: string;
  setVoiceChatInput: (v: string) => void;
  voiceChatUploading: boolean;
  setVoiceChatUploading: (v: boolean) => void;
  voiceChatFileRef: React.RefObject<HTMLInputElement | null>;
  voiceChatEndRef: React.RefObject<HTMLDivElement | null>;
}

export const VoiceRoomChatRail: React.FC<VoiceRoomChatRailProps> = ({
  showVoiceChat,
  setShowVoiceChat,
  voiceChatInput,
  setVoiceChatInput,
  voiceChatUploading,
  setVoiceChatUploading,
  voiceChatFileRef,
  voiceChatEndRef,
}) => {
  const { currentUser, currentServerHost, language } = useAuth();
  const { activeChannel, messagesMap, sendMessage, addReaction } = useChat();
  if (!showVoiceChat || !activeChannel) return null;

  return (
    <aside className="fixed top-14 right-0 bottom-0 w-80 max-w-[90vw] xl:static xl:w-80 xl:z-auto z-40 bg-[#14151c]/95 xl:bg-black/20 backdrop-blur-2xl border-l border-white/10 flex flex-col shrink-0 shadow-2xl xl:shadow-none animate-fade-in">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-xs font-bold text-white truncate">#{activeChannel.name} Sohbeti</span>
        </div>
        <button type="button" onClick={() => setShowVoiceChat(false)} className="w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {(messagesMap[activeChannel.id] || []).length === 0 ? (
          <div className="text-center text-[11px] text-white/40 py-8">Bu ses odasında henüz yazılı mesaj yok.</div>
        ) : (
          (messagesMap[activeChannel.id] || []).map((msg) => (
            <div key={msg.id} className="group bg-white/[0.04] border border-white/[0.06] rounded-xl p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-white truncate">{msg.author.username}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => addReaction(msg.id, '👍')} className="opacity-0 group-hover:opacity-100 px-1 py-0.2 rounded bg-white/10 hover:bg-white/20 text-[10px] transition" title="Beğen">👍</button>
                  <button type="button" onClick={() => addReaction(msg.id, '🔥')} className="opacity-0 group-hover:opacity-100 px-1 py-0.2 rounded bg-white/10 hover:bg-white/20 text-[10px] transition" title="Ateş">🔥</button>
                  <span className="text-[9px] text-white/35 ml-0.5">{msg.timestamp}</span>
                </div>
              </div>
              {msg.content && (
                <div className="text-xs text-white/85 break-words">
                  <InlineMarkdown text={msg.content} />
                </div>
              )}
              {msg.attachments && msg.attachments.length > 0 && (
                <div className="space-y-1.5 pt-0.5">
                  {msg.attachments.map((att) => {
                    const resolved = resolveMediaUrl(att.url, currentServerHost);
                    if (att.type?.startsWith('image/')) {
                      return (
                        <a key={att.id} href={resolved} target="_blank" rel="noreferrer" className="block">
                          <img src={resolved} alt={att.name} className="max-h-36 rounded-lg border border-white/10 object-cover" />
                        </a>
                      );
                    }
                    return (
                      <a key={att.id} href={resolved} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-cyan-300">
                        <Paperclip className="w-3 h-3" />
                        <span className="truncate max-w-[180px]">{att.name}</span>
                      </a>
                    );
                  })}
                </div>
              )}
              {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {Object.entries(msg.reactions).map(([emoji, users]) => {
                    const hasMine = Boolean(currentUser && users.includes(currentUser.username));
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => addReaction(msg.id, emoji)}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] border transition ${hasMine ? 'bg-blue-500/20 border-blue-400/50 text-blue-200 font-semibold' : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'}`}
                      >
                        <span>{emoji}</span>
                        <span>{users.length}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={voiceChatEndRef} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!voiceChatInput.trim()) return;
          sendMessage(voiceChatInput.trim());
          setVoiceChatInput('');
        }}
        className="p-3 border-t border-white/10 flex items-center gap-2"
      >
        <input
          ref={voiceChatFileRef}
          type="file"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            setVoiceChatUploading(true);
            try {
              const uploaded = await uploadAttachmentFile(currentServerHost, file, 10);
              sendMessage('', [uploaded]);
            } catch (err: unknown) {
              appToast(err instanceof Error ? err.message : 'Dosya yüklenemedi.', 'error');
            } finally {
              setVoiceChatUploading(false);
            }
          }}
        />
        <button type="button" disabled={voiceChatUploading} onClick={() => voiceChatFileRef.current?.click()} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white disabled:opacity-40 transition" title="Dosya veya Görsel Gönder">
          <Paperclip className="w-3.5 h-3.5" />
        </button>
        <input type="text" value={voiceChatInput} onChange={(e) => setVoiceChatInput(e.target.value)} placeholder={t(language, 'typeMessage')} className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-white/35 outline-none focus:ring-2 focus:ring-blue-500" />
        <button type="submit" disabled={!voiceChatInput.trim()} className="p-2 rounded-xl bg-blue-500 hover:bg-blue-600 text-white disabled:opacity-40 transition">
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
};

export interface VoiceRoomModalsHostProps {
  usersInRoom: User[];
  activeClipStream: MediaStream | null;
  hasAnyScreenShare: boolean;
  activePresenter: User | null | undefined;
  isSoundboardOpen: boolean;
  setIsSoundboardOpen: (v: boolean) => void;
  isWhiteboardOpen: boolean;
  setIsWhiteboardOpen: (v: boolean) => void;
  isWatchTogetherOpen: boolean;
  setIsWatchTogetherOpen: (v: boolean) => void;
  isSpatialAudioOpen: boolean;
  setIsSpatialAudioOpen: (v: boolean) => void;
  isMiniGamesOpen: boolean;
  setIsMiniGamesOpen: (v: boolean) => void;
  isGoLiveOpen: boolean;
  setIsGoLiveOpen: (v: boolean) => void;
  isWhisperListsOpen: boolean;
  setIsWhisperListsOpen: (v: boolean) => void;
  isMeetingNotesOpen: boolean;
  setIsMeetingNotesOpen: (v: boolean) => void;
  userContextMenu: { user: User; x: number; y: number } | null;
  setUserContextMenu: (v: { user: User; x: number; y: number } | null) => void;
  liveCaptionsEnabled: boolean;
  setLiveCaptionsEnabled: (v: boolean) => void;
  pendingClipTrimBlob: Blob | null;
  setPendingClipTrimBlob: (b: Blob | null) => void;
  onShareTrimmedClip: (blob: Blob, caption: string) => Promise<void>;
  instantReplayState: { blob: Blob; seconds: 15 | 30 } | null;
  setInstantReplayState: (s: { blob: Blob; seconds: 15 | 30 } | null) => void;
  onOpenInstantReplay: (sec: 15 | 30) => void;
  isTeamSplitterOpen: boolean;
  setIsTeamSplitterOpen: (v: boolean) => void;
  isCollabPadOpen: boolean;
  setIsCollabPadOpen: (v: boolean) => void;
}

export const VoiceRoomModalsHost: React.FC<VoiceRoomModalsHostProps> = (props) => {
  const { currentUser } = useAuth();
  const { activeChannel, sendMessage } = useChat();
  const { startScreenShare, isScreenSharing } = useVoice();
  const { socket, playSoundboard } = useWorkspace();
  if (!activeChannel) return null;

  return (
    <>
      <SoundboardModal isOpen={props.isSoundboardOpen} onClose={() => props.setIsSoundboardOpen(false)} onPlaySound={(soundId) => playSoundboard(soundId)} connectedVoiceChannelName={activeChannel.name} />
      <WhiteboardModal isOpen={props.isWhiteboardOpen} onClose={() => props.setIsWhiteboardOpen(false)} channelName={activeChannel.name} />
      {props.isWatchTogetherOpen && <WatchTogetherModal channelId={activeChannel.id} onClose={() => props.setIsWatchTogetherOpen(false)} />}
      {props.isSpatialAudioOpen && <SpatialAudioModal participants={props.usersInRoom} onClose={() => props.setIsSpatialAudioOpen(false)} />}
      {props.isMiniGamesOpen && <MiniGamesModal channelId={activeChannel.id} onClose={() => props.setIsMiniGamesOpen(false)} />}
      {props.isGoLiveOpen && (
        <Suspense fallback={null}>
          <GoLiveModal isOpen={props.isGoLiveOpen} onClose={() => props.setIsGoLiveOpen(false)} onGoLive={startScreenShare} />
        </Suspense>
      )}
      {props.isWhisperListsOpen && <WhisperListsModal onClose={() => props.setIsWhisperListsOpen(false)} />}
      <MeetingNotesModal isOpen={props.isMeetingNotesOpen} onClose={() => props.setIsMeetingNotesOpen(false)} channelId={activeChannel.id} channelName={activeChannel.name} participants={props.usersInRoom} />
      <VoiceUserContextMenu menu={props.userContextMenu} onClose={() => props.setUserContextMenu(null)} onOpenSpatialAudio={() => props.setIsSpatialAudioOpen(true)} />
      <LiveCaptionsOverlay
        enabled={props.liveCaptionsEnabled}
        channelId={activeChannel.id}
        channelName={activeChannel.name}
        activeStream={props.activeClipStream}
        hasActiveStream={props.hasAnyScreenShare}
        streamLabel={isScreenSharing ? currentUser?.activity?.name || currentUser?.username || 'Yayın' : props.activePresenter?.activity?.name || props.activePresenter?.username || 'Yayın'}
        onPostMeetingSummary={(md) => sendMessage(md)}
        onClose={() => props.setLiveCaptionsEnabled(false)}
      />
      {props.pendingClipTrimBlob && (
        <ClipTrimModal blob={props.pendingClipTrimBlob} onClose={() => props.setPendingClipTrimBlob(null)} onShareToRoom={props.onShareTrimmedClip} />
      )}
      {props.instantReplayState && (
        <Suspense fallback={null}>
          <InstantReplayModal
            blob={props.instantReplayState.blob}
            windowSeconds={props.instantReplayState.seconds}
            onChangeWindow={(sec) => props.onOpenInstantReplay(sec)}
            onOpenTrim={(blob) => { props.setInstantReplayState(null); props.setPendingClipTrimBlob(blob); }}
            onClose={() => props.setInstantReplayState(null)}
          />
        </Suspense>
      )}
      {props.isTeamSplitterOpen && (
        <Suspense fallback={null}>
          <TeamSplitterModal participantNames={props.usersInRoom.map((u) => u.username)} onSendToChat={(md) => sendMessage(md)} onClose={() => props.setIsTeamSplitterOpen(false)} />
        </Suspense>
      )}
      {props.isCollabPadOpen && (
        <Suspense fallback={null}>
          <CollaborativePadModal channelId={activeChannel.id} channelName={activeChannel.name} socket={socket} onShareToChat={(text) => sendMessage(text)} onClose={() => props.setIsCollabPadOpen(false)} />
        </Suspense>
      )}
    </>
  );
};
