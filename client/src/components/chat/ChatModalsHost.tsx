import React, { Suspense, lazy } from 'react';
import {
  Bookmark,
  Copy,
  CornerUpLeft,
  Edit2,
  Forward,
  MessageSquare,
  Pin,
  Trash2,
  X,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { Channel, Message, MessageAttachment, Server, User } from '../../types';
import { t, type AppLanguage } from '../../utils/i18n';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { resolveMediaUrl } from '../../utils/authFetch';
import type { ClientConversationDigest } from '../../utils/clientSummarizer';
import { BottomSheet } from '../ui/BottomSheet';
import { ChannelSummaryCard } from './ChannelSummaryCard';
import { CreateLfgModal } from './CreateLfgModal';

const ChatLightbox = lazy(() => import('../ChatLightbox').then((m) => ({ default: m.ChatLightbox })));
const ImagePreSendModal = lazy(() => import('./ImagePreSendModal').then((m) => ({ default: m.ImagePreSendModal })));
const ReportContentModal = lazy(() => import('../ReportContentModal').then((m) => ({ default: m.ReportContentModal })));
const PollModal = lazy(() => import('../PollModal').then((m) => ({ default: m.PollModal })));
const PinnedMessagesModal = lazy(() => import('../PinnedMessagesModal').then((m) => ({ default: m.PinnedMessagesModal })));
const GifPickerModal = lazy(() => import('../GifPickerModal').then((m) => ({ default: m.GifPickerModal })));
const ChannelMediaModal = lazy(() => import('../ChannelMediaModal').then((m) => ({ default: m.ChannelMediaModal })));
const LeaderboardModal = lazy(() => import('../LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })));
const MiniGamesModal = lazy(() => import('../MiniGamesModal').then((m) => ({ default: m.MiniGamesModal })));
const AdvancedSearchModal = lazy(() => import('../AdvancedSearchModal').then((m) => ({ default: m.AdvancedSearchModal })));
const GlobalInboxModal = lazy(() => import('../GlobalInboxModal').then((m) => ({ default: m.GlobalInboxModal })));
const ServerEventsModal = lazy(() => import('../ServerEventsModal').then((m) => ({ default: m.ServerEventsModal })));
const E2eeSafetyModal = lazy(() => import('./E2eeSafetyModal').then((m) => ({ default: m.E2eeSafetyModal })));
const ForwardMessageModal = lazy(() => import('./ForwardMessageModal').then((m) => ({ default: m.ForwardMessageModal })));
const VideoNoteRecorderModal = lazy(() => import('./VideoNoteRecorderModal').then((m) => ({ default: m.VideoNoteRecorderModal })));
const CollaborativePadModal = lazy(() => import('./CollaborativePadModal').then((m) => ({ default: m.CollaborativePadModal })));

export interface ChatModalsHostProps {
  language: AppLanguage;
  socket: Socket | null;
  currentUser: User | null;
  currentServerHost: string;
  activeServer: Server | null;
  activeChannel: Channel;
  messages: Message[];
  filteredMessages: Message[];
  bookmarkedMessages: Message[];
  isDM: boolean;
  isDirectSpace: boolean;
  dmPartner: User | null | undefined;
  dmPeerPublicKey: string | null;
  detectedGame: string | null;
  isMobileViewport: boolean;
  isGifModalOpen: boolean;
  setIsGifModalOpen: (v: boolean) => void;
  handleSelectGif: (gifUrl: string, title: string) => void;
  isPollModalOpen: boolean;
  setIsPollModalOpen: (v: boolean) => void;
  createPoll: (
    question: string,
    options: string[],
    config?: { allowMultiple?: boolean; isAnonymous?: boolean; durationMinutes?: number }
  ) => void;
  isLfgModalOpen: boolean;
  setIsLfgModalOpen: (v: boolean) => void;
  createLfgPost: (payload: {
    game: string;
    title: string;
    rankOrNote?: string;
    maxSlots?: number;
    voiceChannelId?: string | null;
  }) => void;
  isPinModalOpen: boolean;
  setIsPinModalOpen: (v: boolean) => void;
  togglePinMessage: (messageId: string) => void;
  isCollabPadOpen: boolean;
  setIsCollabPadOpen: (v: boolean) => void;
  sendMessage: (
    content: string,
    attachments?: MessageAttachment[],
    replyTo?: { id: string; username: string; content: string }
  ) => void;
  summaryModal: { digest: ClientConversationDigest; isE2eeLocalOnly: boolean } | null;
  setSummaryModal: (v: { digest: ClientConversationDigest; isE2eeLocalOnly: boolean } | null) => void;
  isBookmarksModalOpen: boolean;
  setIsBookmarksModalOpen: (v: boolean) => void;
  toggleBookmarkMessage: (msg: Message) => void;
  lightboxImage: string | null;
  setLightboxImage: (url: string | null) => void;
  isMediaModalOpen: boolean;
  setIsMediaModalOpen: (v: boolean) => void;
  isLeaderboardOpen: boolean;
  setIsLeaderboardOpen: (v: boolean) => void;
  isChatMiniGamesOpen: boolean;
  setIsChatMiniGamesOpen: (v: boolean) => void;
  isSearchModalOpen: boolean;
  setIsSearchModalOpen: (v: boolean) => void;
  handleJumpToMessage: (messageId: string, targetChannelId?: string) => void;
  isSafetyModalOpen: boolean;
  setIsSafetyModalOpen: (v: boolean) => void;
  isEditingNotice: boolean;
  setIsEditingNotice: (v: boolean) => void;
  topicEditText: string;
  setTopicEditText: (v: string) => void;
  noticeEditText: string;
  setNoticeEditText: (v: string) => void;
  updateChannelNotice: (serverId: string, channelId: string, notice: string | null, topic?: string) => void;
  isGlobalInboxOpen: boolean;
  setIsGlobalInboxOpen: (v: boolean) => void;
  isEventsModalOpen: boolean;
  setIsEventsModalOpen: (v: boolean) => void;
  forwardingMessage: Message | null;
  setForwardingMessage: (m: Message | null) => void;
  isVideoNoteModalOpen: boolean;
  setIsVideoNoteModalOpen: (v: boolean) => void;
  pendingCropFile: File | null;
  setPendingCropFile: (f: File | null) => void;
  inputText: string;
  setInputText: (v: string) => void;
  uploadSingleFile: (file: File) => Promise<void>;
  reportTarget: {
    targetUsername: string;
    serverId?: string;
    channelId?: string;
    messageId?: string;
    messagePreview?: string;
  } | null;
  setReportTarget: (
    v: {
      targetUsername: string;
      serverId?: string;
      channelId?: string;
      messageId?: string;
      messagePreview?: string;
    } | null
  ) => void;
  openActionMsgId: string | null;
  setOpenActionMsgId: (id: string | null) => void;
  handleReactWithLru: (messageId: string, emoji: string) => void;
  setReplyingTo: (r: { id: string; username: string; content: string } | null) => void;
  setActiveThreadMsgId: (id: string | null) => void;
  handleCopyMessage: (messageId: string, content: string) => void;
  setEditingMsgId: (id: string | null) => void;
  setEditingText: (text: string) => void;
  deleteMessage: (messageId: string) => void;
}

export const ChatModalsHost: React.FC<ChatModalsHostProps> = ({
  language,
  socket,
  currentUser,
  currentServerHost,
  activeServer,
  activeChannel,
  messages,
  filteredMessages,
  bookmarkedMessages,
  isDM,
  isDirectSpace,
  dmPartner,
  dmPeerPublicKey,
  detectedGame,
  isMobileViewport,
  isGifModalOpen,
  setIsGifModalOpen,
  handleSelectGif,
  isPollModalOpen,
  setIsPollModalOpen,
  createPoll,
  isLfgModalOpen,
  setIsLfgModalOpen,
  createLfgPost,
  isPinModalOpen,
  setIsPinModalOpen,
  togglePinMessage,
  isCollabPadOpen,
  setIsCollabPadOpen,
  sendMessage,
  summaryModal,
  setSummaryModal,
  isBookmarksModalOpen,
  setIsBookmarksModalOpen,
  toggleBookmarkMessage,
  lightboxImage,
  setLightboxImage,
  isMediaModalOpen,
  setIsMediaModalOpen,
  isLeaderboardOpen,
  setIsLeaderboardOpen,
  isChatMiniGamesOpen,
  setIsChatMiniGamesOpen,
  isSearchModalOpen,
  setIsSearchModalOpen,
  handleJumpToMessage,
  isSafetyModalOpen,
  setIsSafetyModalOpen,
  isEditingNotice,
  setIsEditingNotice,
  topicEditText,
  setTopicEditText,
  noticeEditText,
  setNoticeEditText,
  updateChannelNotice,
  isGlobalInboxOpen,
  setIsGlobalInboxOpen,
  isEventsModalOpen,
  setIsEventsModalOpen,
  forwardingMessage,
  setForwardingMessage,
  isVideoNoteModalOpen,
  setIsVideoNoteModalOpen,
  pendingCropFile,
  setPendingCropFile,
  inputText,
  setInputText,
  uploadSingleFile,
  reportTarget,
  setReportTarget,
  openActionMsgId,
  setOpenActionMsgId,
  handleReactWithLru,
  setReplyingTo,
  setActiveThreadMsgId,
  handleCopyMessage,
  setEditingMsgId,
  setEditingText,
  deleteMessage,
}) => {
  return (
    <>
      <Suspense fallback={null}>
        <GifPickerModal isOpen={isGifModalOpen} onClose={() => setIsGifModalOpen(false)} onSelectGif={handleSelectGif} />
        <PollModal
          isOpen={isPollModalOpen}
          onClose={() => setIsPollModalOpen(false)}
          onCreatePoll={(question, options, config) => createPoll(question, options, config)}
        />
        <CreateLfgModal
          isOpen={isLfgModalOpen}
          onClose={() => setIsLfgModalOpen(false)}
          voiceChannels={(activeServer?.channels || []).filter((c) => c.type === 'voice' || c.type === 'stage')}
          defaultGame={detectedGame}
          onSubmit={(payload) => createLfgPost(payload)}
        />
        <PinnedMessagesModal
          isOpen={isPinModalOpen}
          onClose={() => setIsPinModalOpen(false)}
          channelName={activeChannel.name}
          pinnedMessages={messages.filter((m) => m.isPinned)}
          onUnpin={(mId) => togglePinMessage(mId)}
        />
        {isCollabPadOpen && (
          <CollaborativePadModal
            channelId={activeChannel.id}
            channelName={activeChannel.name}
            socket={socket}
            onShareToChat={(text) => sendMessage(text)}
            onClose={() => setIsCollabPadOpen(false)}
          />
        )}
      </Suspense>

      {summaryModal && (
        <ChannelSummaryCard
          digest={summaryModal.digest}
          isE2eeLocalOnly={summaryModal.isE2eeLocalOnly}
          onClose={() => setSummaryModal(null)}
        />
      )}

      {isBookmarksModalOpen && (
        <div
          onClick={() => setIsBookmarksModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#131620] border border-white/15 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">Kaydedilen Mesajlar ({bookmarkedMessages.length})</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBookmarksModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4 space-y-2.5">
              {bookmarkedMessages.length === 0 ? (
                <div className="py-10 text-center text-xs text-white/45">
                  Henüz yer imlerine eklenmiş mesaj yok. Mesajların üzerindeki yer imi simgesine tıklayarak kaydedebilirsiniz.
                </div>
              ) : (
                bookmarkedMessages.map((bm) => (
                  <div
                    key={bm.id}
                    className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-bold text-cyan-300">{bm.author?.username || 'Kullanıcı'}</span>
                        <span className="text-white/35">
                          {new Date(bm.timestamp).toLocaleString('tr-TR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            day: '2-digit',
                            month: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-white/85 break-words whitespace-pre-wrap">
                        {bm.content || '[Ekli Dosya]'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleBookmarkMessage(bm)}
                      className="p-1.5 rounded-lg hover:bg-red-500/20 text-white/40 hover:text-red-300 transition shrink-0"
                      title="Yer İminden Kaldır"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {lightboxImage &&
        (() => {
          const gallery = filteredMessages.flatMap((m) =>
            (m.attachments || [])
              .filter((att) => att.type.startsWith('image/'))
              .map((att) => ({ url: resolveMediaUrl(att.url, currentServerHost), name: att.name, author: m.author.username }))
          );
          const foundIdx = gallery.findIndex((g) => g.url === lightboxImage);
          const safeGallery = foundIdx === -1 ? [{ url: lightboxImage, name: 'Önizleme' }] : gallery;
          return (
            <Suspense fallback={null}>
              <ChatLightbox
                images={safeGallery}
                currentIndex={foundIdx === -1 ? 0 : foundIdx}
                onChangeIndex={(idx) => {
                  const target = safeGallery[idx];
                  if (target) setLightboxImage(target.url);
                }}
                onClose={() => setLightboxImage(null)}
              />
            </Suspense>
          );
        })()}

      <Suspense fallback={null}>
        {isMediaModalOpen && activeChannel && (
          <ChannelMediaModal channelName={activeChannel.name} messages={messages} onClose={() => setIsMediaModalOpen(false)} />
        )}
        {isLeaderboardOpen && activeServer && (
          <LeaderboardModal serverId={activeServer.id} serverName={activeServer.name} onClose={() => setIsLeaderboardOpen(false)} />
        )}
        {isChatMiniGamesOpen && activeChannel && (
          <MiniGamesModal channelId={activeChannel.id} onClose={() => setIsChatMiniGamesOpen(false)} />
        )}
        {isSearchModalOpen && activeChannel && (
          <AdvancedSearchModal
            channelName={activeChannel.name}
            messages={messages}
            onClose={() => setIsSearchModalOpen(false)}
            onJumpToMessage={handleJumpToMessage}
          />
        )}
        {isSafetyModalOpen && isDM && dmPartner && currentUser?.username && dmPeerPublicKey && (
          <E2eeSafetyModal
            myUsername={currentUser.username}
            peerUsername={dmPartner.username}
            peerPublicKeyJson={dmPeerPublicKey}
            onClose={() => setIsSafetyModalOpen(false)}
          />
        )}
      </Suspense>

      {isEditingNotice && activeServer && activeChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md rounded-3xl ios-glass p-6 border border-white/15 text-white space-y-4 animate-scale-up">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-bold tracking-tight">Kanal Konusu &amp; Sabit Duyuru</h3>
              <button
                onClick={() => setIsEditingNotice(false)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                  Kanal Konusu / Açıklama
                </label>
                <input
                  type="text"
                  value={topicEditText}
                  onChange={(e) => setTopicEditText(e.target.value)}
                  placeholder="Örn: Genel sohbet, duyurular ve kurallar"
                  className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-blue-500 transition"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider flex items-center gap-1.5">
                  <span>📌 Sabit Başlık &amp; Duyuru (Kanal Üstünde Sabitlenir)</span>
                </label>
                <textarea
                  value={noticeEditText}
                  onChange={(e) => setNoticeEditText(e.target.value)}
                  rows={3}
                  placeholder="Kanalın en üstünde herkesin göreceği sabit duyuru mesajı..."
                  className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-blue-500 resize-none transition"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsEditingNotice(false)}
                className="px-4 py-2 text-xs text-white/60 hover:text-white transition"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  updateChannelNotice(
                    activeServer.id,
                    activeChannel.id,
                    noticeEditText.trim() || null,
                    topicEditText.trim()
                  );
                  setIsEditingNotice(false);
                }}
                className="px-5 py-2 bg-blue-500 hover:bg-blue-600 text-xs font-bold rounded-xl shadow-lg shadow-blue-500/25 transition"
              >
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        <GlobalInboxModal isOpen={isGlobalInboxOpen} onClose={() => setIsGlobalInboxOpen(false)} />
        <ServerEventsModal isOpen={isEventsModalOpen} onClose={() => setIsEventsModalOpen(false)} />
        {forwardingMessage && activeChannel && (
          <ForwardMessageModal
            sourceChannelId={activeChannel.id}
            message={forwardingMessage}
            onClose={() => setForwardingMessage(null)}
          />
        )}
        {isVideoNoteModalOpen && (
          <VideoNoteRecorderModal
            currentServerHost={currentServerHost}
            onSendVideoNote={(att) => sendMessage('🎬 Video Notu', [att])}
            onClose={() => setIsVideoNoteModalOpen(false)}
          />
        )}
        {pendingCropFile && (
          <ImagePreSendModal
            file={pendingCropFile}
            initialCaption={inputText}
            onCancel={() => setPendingCropFile(null)}
            onConfirm={(processedFile, caption) => {
              setPendingCropFile(null);
              if (caption.trim()) {
                setInputText(caption);
              }
              void uploadSingleFile(processedFile);
            }}
          />
        )}
        {reportTarget && (
          <ReportContentModal
            isOpen={true}
            onClose={() => setReportTarget(null)}
            targetUsername={reportTarget.targetUsername}
            serverId={reportTarget.serverId}
            channelId={reportTarget.channelId}
            messageId={reportTarget.messageId}
            messagePreview={reportTarget.messagePreview}
          />
        )}
      </Suspense>

      {isMobileViewport &&
        openActionMsgId &&
        (() => {
          const sheetMsg = filteredMessages.find((m) => m.id === openActionMsgId);
          if (!sheetMsg) return null;
          const sheetIsMe = sheetMsg.author.id === currentUser?.id;
          return (
            <BottomSheet
              isOpen={true}
              onClose={() => setOpenActionMsgId(null)}
              title={`${sheetMsg.author.username} · Mesaj İşlemleri`}
            >
              <div className="space-y-1.5 text-xs text-white">
                <div className="flex items-center justify-around py-2 px-2 rounded-2xl bg-white/[0.04] border border-white/10">
                  {['👍', '❤️', '😂', '🎉', '🔥', '👀'].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        handleReactWithLru(sheetMsg.id, em);
                        setOpenActionMsgId(null);
                      }}
                      className="p-1.5 rounded-xl hover:bg-white/10 text-lg transition"
                      aria-label={`${em} tepkisi ver`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplyingTo({
                      id: sheetMsg.id,
                      username: sheetMsg.author.username,
                      content: sheetMsg.content || 'Ek / Medya',
                    });
                    setOpenActionMsgId(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left"
                >
                  <CornerUpLeft className="w-4 h-4 text-blue-400" />
                  <span>Yanıtla</span>
                </button>
                {!isDirectSpace && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveThreadMsgId(sheetMsg.id);
                      setOpenActionMsgId(null);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-cyan-300"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Alt Konu Aç</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setForwardingMessage(sheetMsg);
                    setOpenActionMsgId(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-indigo-300"
                >
                  <Forward className="w-4 h-4" />
                  <span>{t(language, 'forwardMessage')}</span>
                </button>
                {sheetMsg.content && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyMessage(sheetMsg.id, sheetMsg.content);
                      setOpenActionMsgId(null);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left"
                  >
                    <Copy className="w-4 h-4" />
                    <span>Mesajı Kopyala</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    togglePinMessage(sheetMsg.id);
                    setOpenActionMsgId(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left"
                >
                  <Pin className={`w-4 h-4 ${sheetMsg.isPinned ? 'text-amber-400' : ''}`} />
                  <span>{sheetMsg.isPinned ? 'Sabitlemeyi Kaldır' : 'Mesajı Sabitle'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleBookmarkMessage(sheetMsg);
                    setOpenActionMsgId(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left"
                >
                  <Bookmark className="w-4 h-4 text-cyan-400" />
                  <span>
                    {bookmarkedMessages.some((b) => b.id === sheetMsg.id)
                      ? 'Yer İminden Kaldır'
                      : 'Yer İmlerine Ekle'}
                  </span>
                </button>
                {sheetIsMe && sheetMsg.content && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMsgId(sheetMsg.id);
                      setEditingText(sheetMsg.content);
                      setOpenActionMsgId(null);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-amber-300"
                  >
                    <Edit2 className="w-4 h-4" />
                    <span>Düzenle</span>
                  </button>
                )}
                {(sheetIsMe || isUserServerOwner(currentUser, activeServer)) && (
                  <button
                    type="button"
                    onClick={() => {
                      deleteMessage(sheetMsg.id);
                      setOpenActionMsgId(null);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-rose-500/20 text-left text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Sil</span>
                  </button>
                )}
              </div>
            </BottomSheet>
          );
        })()}
    </>
  );
};
