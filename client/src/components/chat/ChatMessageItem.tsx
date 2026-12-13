import React from 'react';
import {
  Check,
  CornerUpLeft,
  Languages,
  Lock,
  MessageSquare,
  Phone,
  Pin,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { useSocial } from '../../context/SocialContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { GroupDmRoom, Message, User } from '../../types';
import { t } from '../../utils/i18n';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { isE2eeCiphertext } from '../../utils/e2ee';
import { isGroupE2eeCiphertext } from '../../utils/groupE2ee';
import { extractMessageEpochMs, formatDateDividerLabel, getLocalDayKey } from '../../utils/chatDateHelpers';
import { shouldGroupConsecutiveMessages } from '../../utils/proUxHelpers';
import { findMatchedKeywords } from '../../utils/keywordAlerts';
import { AvatarView } from '../AvatarView';
import { CodeBlock } from '../CodeBlock';
import { InlineMarkdown } from './MessageTextRenderer';
import { LinkPreviewCard } from './LinkPreviewCard';
import { MediaEmbedCard } from './MediaEmbedCard';
import { parseMediaEmbedFromText } from '../../utils/mediaEmbedParser';
import { PollMessageCard } from './PollMessageCard';
import { GiveawayMessageCard } from './GiveawayMessageCard';
import { LfgCardView } from './LfgCardView';
import { ChatInteractiveButtons } from './ChatInteractiveButtons';
import { EditHistoryPopover } from './EditHistoryPopover';
import { ChatMessageAttachments } from './ChatMessageAttachments';
import { ChatMessageActionToolbar } from './ChatMessageActionToolbar';
import type { TranslationEntry } from '../../hooks/useChatAreaMediaAndTranslate';

export interface ChatMessageItemProps {
  msg: Message;
  prevMsg: Message | undefined;
  index: number;
  displayedCount: number;
  initialUnreadDividerCount: number;
  nowMs: number;
  isDM: boolean;
  isGroupDM: boolean;
  isDirectSpace: boolean;
  dmPartner: User | null | undefined;
  activeGroupDm: GroupDmRoom | null | undefined;
  dmPeerPublicKey: string | undefined;
  lastMyMessageId: string | null;
  useClassicLayout: boolean;
  isCompact: boolean;
  quickReactions: string[];
  decryptedDmMap: Record<string, string>;
  translationsByMsgId: Record<string, TranslationEntry>;
  setTranslationsByMsgId: React.Dispatch<React.SetStateAction<Record<string, TranslationEntry>>>;
  translateTargetLang: 'tr' | 'en' | 'de' | 'ru';
  setTranslateTargetLang: (lang: 'tr' | 'en' | 'de' | 'ru') => void;
  openActionMsgId: string | null;
  setOpenActionMsgId: React.Dispatch<React.SetStateAction<string | null>>;
  isMobileViewport: boolean;
  copiedMsgId: string | null;
  editingMsgId: string | null;
  setEditingMsgId: (id: string | null) => void;
  editingText: string;
  setEditingText: (text: string) => void;
  highlightedMessageId: string | null;
  bulkSelectMode: boolean;
  selectedBulkIds: Set<string>;
  setSelectedBulkIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  swipeDragState: { msgId: string; offsetX: number } | null;
  bindMeasuredRow: (msgId: string, el: HTMLDivElement | null) => void;
  onMsgTouchStart: (msgId: string, e: React.TouchEvent) => void;
  onMsgTouchMove: (msgId: string, e: React.TouchEvent) => void;
  onMsgTouchEnd: (msg: Message, e: React.TouchEvent) => void;
  onReactWithLru: (msgId: string, emoji: string) => void;
  onSetReplyingTo: (r: { id: string; username: string; content: string } | null) => void;
  onSetActiveThreadMsgId: (id: string | null) => void;
  onSetForwardingMessage: (m: Message | null) => void;
  onCopyMessage: (msgId: string, content: string) => void;
  onTranslateMessage: (msgId: string, rawText: string, overrideLang?: 'tr' | 'en' | 'de' | 'ru') => Promise<void>;
  onJumpToMessage: (messageId: string, targetChannelId?: string) => void;
  onSetLightboxImage: (url: string | null) => void;
  onSetReportTarget: (
    v: {
      targetUsername: string;
      serverId?: string;
      channelId?: string;
      messageId?: string;
      messagePreview?: string;
    } | null
  ) => void;
  onAuthorClick: (authorId: string, authorUsername: string, authorAvatar: string) => void;
  getAuthorRoleAndNick: (authorUsername: string) => { color: string; icon?: string; nickname?: string };
  formatFileSize: (bytes: number) => string;
}

export const ChatMessageItem: React.FC<ChatMessageItemProps> = ({
  msg,
  prevMsg,
  index,
  displayedCount,
  initialUnreadDividerCount,
  nowMs,
  isDM,
  isGroupDM,
  isDirectSpace,
  dmPartner,
  activeGroupDm,
  dmPeerPublicKey,
  lastMyMessageId,
  useClassicLayout,
  isCompact,
  quickReactions,
  decryptedDmMap,
  translationsByMsgId,
  setTranslationsByMsgId,
  translateTargetLang,
  setTranslateTargetLang,
  openActionMsgId,
  setOpenActionMsgId,
  isMobileViewport,
  copiedMsgId,
  editingMsgId,
  setEditingMsgId,
  editingText,
  setEditingText,
  highlightedMessageId,
  bulkSelectMode,
  selectedBulkIds,
  setSelectedBulkIds,
  swipeDragState,
  bindMeasuredRow,
  onMsgTouchStart,
  onMsgTouchMove,
  onMsgTouchEnd,
  onReactWithLru,
  onSetReplyingTo,
  onSetActiveThreadMsgId,
  onSetForwardingMessage,
  onCopyMessage,
  onTranslateMessage,
  onJumpToMessage,
  onSetLightboxImage,
  onSetReportTarget,
  onAuthorClick,
  getAuthorRoleAndNick,
  formatFileSize,
}) => {
  const { currentUser, currentServerHost, language } = useAuth();
  const {
    activeServer,
    activeChannel,
    selectChannel,
    activeDMUser,
    onlineUsers,
    addReaction,
    editMessage,
    dmReadReceipts,
    gdmReadReceipts,
    groupE2eeVersion,
  } = useChat();
  const { joinVoiceChannel } = useVoice();
  const { startDirectCall, directCall } = useSocial();
  const { votePoll, toggleGiveawayEntry, rerollGiveaway, toggleLfgSlot, closeLfgPost, keywordAlerts, showLinkPreviews, chatFontSize } = useWorkspace();

  const activeChannelId = activeChannel?.id || '';

  const renderMessageContent = (content: string) => {
    if (!content) return null;
    if (content.includes('```')) {
      const parts = content.split(/(```[\s\S]*?```)/g);
      return parts.map((part, idx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const raw = part.slice(3, -3);
          const firstLineBreak = raw.indexOf('\n');
          let lang = 'code';
          let codeText = raw;
          if (firstLineBreak !== -1) {
            const possibleLang = raw.slice(0, firstLineBreak).trim();
            if (
              possibleLang &&
              (!possibleLang.includes(' ') || /^[a-zA-Z0-9_+-]+\s*\{[0-9,\s-]+\}$/.test(possibleLang))
            ) {
              lang = possibleLang;
              codeText = raw.slice(firstLineBreak + 1);
            }
          }
          return <CodeBlock key={idx} code={codeText} language={lang} />;
        }
        return (
          <InlineMarkdown
            key={idx}
            text={part}
            customEmojis={activeServer?.customEmojis}
            channels={activeServer?.channels}
            onSelectChannel={selectChannel}
          />
        );
      });
    }
    return (
      <InlineMarkdown
        text={content}
        customEmojis={activeServer?.customEmojis}
        channels={activeServer?.channels}
        onSelectChannel={selectChannel}
      />
    );
  };

  const isMe = msg.author.id === currentUser?.id;
  const epochMs = extractMessageEpochMs(msg);
  const prevEpochMs = prevMsg ? extractMessageEpochMs(prevMsg) : null;
  const showDateDivider =
    epochMs !== null &&
    (prevEpochMs === null || getLocalDayKey(epochMs) !== getLocalDayKey(prevEpochMs));
  const isSameAuthorAsPrev = Boolean(
    prevMsg && !showDateDivider && shouldGroupConsecutiveMessages(prevMsg, msg, 5 * 60 * 1000)
  );

  const isNewMessagesStart =
    initialUnreadDividerCount > 0 &&
    index === Math.max(0, displayedCount - initialUnreadDividerCount);

  const dateDividerNode = showDateDivider && epochMs !== null && (
    <div
      data-date-label={formatDateDividerLabel(epochMs, language, nowMs)}
      className="flex items-center gap-3 my-3.5 select-none"
    >
      <div className="flex-1 h-px bg-white/10" />
      <span className="px-3 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-semibold text-white/60 tracking-wide">
        {formatDateDividerLabel(epochMs, language, nowMs)}
      </span>
      <div className="flex-1 h-px bg-white/10" />
    </div>
  );

  if (msg.author.id === 'system-call') {
    return (
      <React.Fragment key={msg.id}>
        {dateDividerNode}
        <div className="flex justify-center my-2.5">
          <div className="px-4 py-2 rounded-2xl border border-white/10 bg-white/[0.04] flex flex-wrap items-center gap-3 text-xs text-white/80 shadow-sm">
            <span className="text-base">{msg.author.avatar || '📞'}</span>
            <span className="font-medium select-text">{msg.content}</span>
            <span className="text-[10px] font-mono text-white/40">{msg.timestamp}</span>
            {isDM && dmPartner && !directCall && (
              <button
                type="button"
                onClick={() => startDirectCall(dmPartner)}
                className="px-2.5 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-300 text-[11px] font-bold flex items-center gap-1 transition"
              >
                <Phone className="w-3 h-3" />
                <span>Geri Ara</span>
              </button>
            )}
          </div>
        </div>
      </React.Fragment>
    );
  }

  const isActionOpen = openActionMsgId === msg.id;
  const actionToolbarNode = (
    <ChatMessageActionToolbar
      msg={msg}
      isMe={isMe}
      isDirectSpace={isDirectSpace}
      activeChannelId={activeChannelId}
      quickReactions={quickReactions}
      isActionOpen={isActionOpen}
      isMobileViewport={isMobileViewport}
      copiedMsgId={copiedMsgId}
      translateTargetLang={translateTargetLang}
      setOpenActionMsgId={setOpenActionMsgId}
      onReactWithLru={onReactWithLru}
      onSetReplyingTo={onSetReplyingTo}
      onSetActiveThreadMsgId={onSetActiveThreadMsgId}
      onSetForwardingMessage={onSetForwardingMessage}
      onCopyMessage={onCopyMessage}
      onTranslateMessage={onTranslateMessage}
      onSetEditingMsgId={setEditingMsgId}
      onSetEditingText={setEditingText}
      onSetReportTarget={onSetReportTarget}
    />
  );

  const matchedKeywords = !isMe ? findMatchedKeywords(msg.content, keywordAlerts) : [];

  const bodyInnerNode = (
    <div className={matchedKeywords.length > 0 ? 'rounded-xl ring-1 ring-amber-400/50 bg-amber-500/[0.06] px-2 py-1 -mx-2 -my-1' : undefined}>
      {matchedKeywords.length > 0 && (
        <div className="mb-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-200 select-none">
          <span>🔔 Anahtar Kelime: {matchedKeywords.join(', ')}</span>
        </div>
      )}
      {msg.forwardedFrom && (
        <div className="mb-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-400/25 text-[10px] font-semibold text-indigo-200 select-none">
          <span>
            {t(language, 'forwardedFrom')} · @{msg.forwardedFrom.authorUsername}
            {msg.forwardedFrom.channelName ? ` (#${msg.forwardedFrom.channelName})` : ''}
          </span>
        </div>
      )}
      {editingMsgId === msg.id ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = editingText.trim();
            if (trimmed && trimmed !== msg.content) editMessage(msg.id, trimmed);
            setEditingMsgId(null);
          }}
          className="flex items-center gap-1.5 min-w-[220px]"
        >
          <input
            type="text"
            value={editingText}
            onChange={(e) => setEditingText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingMsgId(null);
            }}
            autoFocus
            className="flex-1 bg-black/30 border border-white/20 rounded-lg px-2.5 py-1 text-xs text-white outline-none focus:border-white/50"
          />
          <button type="submit" title="Kaydet" aria-label="Düzenlemeyi kaydet" className="p-1 rounded-md bg-emerald-500/30 hover:bg-emerald-500/50 text-emerald-200 transition">
            <Check className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => setEditingMsgId(null)} title="İptal" aria-label="Düzenlemeyi iptal et" className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white/70 transition">
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      ) : (
        <>
          {msg.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage(msg.replyTo!.id)}
              className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 border-l-2 border-blue-400 text-[11px] text-white/75 text-left w-full flex items-center gap-1.5 transition cursor-pointer"
              title="Yanıtlanan mesaja atla"
            >
              <CornerUpLeft className="w-3 h-3 text-blue-300 shrink-0" />
              <span className="font-semibold text-blue-300 shrink-0">@{msg.replyTo.username}:</span>
              <span className="truncate">{msg.replyTo.content}</span>
            </button>
          )}
          {msg.content && (
            <div className="select-text">
              {isE2eeCiphertext(msg.content) || isGroupE2eeCiphertext(msg.content) ? (
                <div className="inline-flex items-start gap-1.5">
                  <span className="mt-0.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-bold text-emerald-300 shrink-0" title="Uçtan Uca Şifreli Mesaj (E2EE)">
                    <Lock className="w-2.5 h-2.5" /> E2EE
                  </span>
                  <span>
                    {decryptedDmMap[msg.id] ? renderMessageContent(decryptedDmMap[msg.id]) : '🔒 Şifreli mesaj (anahtar bekleniyor...)'}
                  </span>
                </div>
              ) : (
                renderMessageContent(msg.content)
              )}
              {isSameAuthorAsPrev && msg.isEdited && (
                <EditHistoryPopover
                  editHistory={msg.editHistory}
                  currentUsername={currentUser?.username}
                  dmPeerPublicKey={dmPeerPublicKey}
                  groupDmId={isGroupDM ? activeGroupDm?.id : undefined}
                  groupDmEpoch={activeGroupDm?.e2eeEpoch || 1}
                  triggerClassName="ml-1.5 text-[10px] italic opacity-60"
                />
              )}
              {showLinkPreviews &&
                !isE2eeCiphertext(msg.content) &&
                !isGroupE2eeCiphertext(msg.content) &&
                (!msg.attachments || msg.attachments.length === 0) &&
                (parseMediaEmbedFromText(msg.content) ? (
                  <MediaEmbedCard text={msg.content} language={language} />
                ) : (
                  <LinkPreviewCard text={msg.content} host={currentServerHost} enabled={showLinkPreviews} />
                ))}
              {translationsByMsgId[msg.id] &&
                !isE2eeCiphertext(msg.content) &&
                !isGroupE2eeCiphertext(msg.content) && (
                  <div className="mt-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-xs text-white/90 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-sky-300">
                        <Languages className="w-3 h-3" />
                        Satır İçi Çeviri ({(translationsByMsgId[msg.id].detectedSourceLang || 'auto').toUpperCase()} {' → '} {translationsByMsgId[msg.id].targetLang.toUpperCase()})
                      </span>
                      <div className="flex items-center gap-1">
                        {(['tr', 'en', 'de', 'ru'] as const).map((lng) => (
                          <button
                            key={lng}
                            type="button"
                            onClick={() => {
                              setTranslateTargetLang(lng);
                              void onTranslateMessage(msg.id, msg.content, lng);
                            }}
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold transition ${
                              translationsByMsgId[msg.id].targetLang === lng ? 'bg-sky-500 text-white' : 'bg-white/10 text-white/65 hover:text-white'
                            }`}
                          >
                            {lng.toUpperCase()}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setTranslationsByMsgId((prev) => {
                              const next = { ...prev };
                              delete next[msg.id];
                              return next;
                            })
                          }
                          className="ml-1 p-0.5 rounded text-white/50 hover:text-white"
                          title="Çeviriyi Kapat"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    {translationsByMsgId[msg.id].loading ? (
                      <p className="text-[11px] text-sky-200/80 animate-pulse">Çevriliyor...</p>
                    ) : translationsByMsgId[msg.id].error ? (
                      <p className="text-[11px] text-rose-300">{translationsByMsgId[msg.id].error}</p>
                    ) : (
                      <p className="text-xs leading-relaxed text-white/95 whitespace-pre-wrap">{translationsByMsgId[msg.id].text}</p>
                    )}
                  </div>
                )}
            </div>
          )}
        </>
      )}

      {msg.poll && <PollMessageCard messageId={msg.id} poll={msg.poll} currentUsername={currentUser?.username} onVote={votePoll} />}
      {msg.giveaway && (
        <GiveawayMessageCard
          giveaway={msg.giveaway}
          currentUsername={currentUser?.username}
          isAdmin={currentUser?.role === 'admin'}
          onToggleEntry={toggleGiveawayEntry}
          onReroll={rerollGiveaway}
        />
      )}
      {msg.lfg && (
        <LfgCardView
          lfg={msg.lfg}
          currentUsername={currentUser?.username || ''}
          authorUsername={msg.author.username}
          isAdmin={currentUser?.role === 'admin' || isUserServerOwner(currentUser, activeServer)}
          onToggleSlot={() => toggleLfgSlot(msg.id)}
          onClose={() => closeLfgPost(msg.id)}
          onJoinVoice={(chId) => joinVoiceChannel(chId)}
        />
      )}
      {msg.components && msg.components.length > 0 && (
        <ChatInteractiveButtons channelId={msg.channelId} messageId={msg.id} components={msg.components} />
      )}
      {msg.attachments && msg.attachments.length > 0 && (
        <ChatMessageAttachments
          msg={msg}
          attachments={msg.attachments}
          activeChannelId={activeChannelId}
          currentServerHost={currentServerHost}
          currentUsername={currentUser?.username || ''}
          dmPeerPublicKey={dmPeerPublicKey}
          activeGroupDmId={activeGroupDm?.id}
          groupE2eeVersion={groupE2eeVersion}
          language={language}
          formatFileSize={formatFileSize}
          onOpenLightbox={(url) => onSetLightboxImage(url)}
        />
      )}
    </div>
  );

  const reactionsAndThreadsNode = (
    <>
      {msg.reactions && Object.keys(msg.reactions).length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5 px-0.5 select-none">
          {Object.entries(msg.reactions).map(([emoji, usernames]) => {
            const hasMyVote = currentUser && usernames.includes(currentUser.username);
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => addReaction(msg.id, emoji)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-all ${
                  hasMyVote ? 'ui-accent-soft' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
                title={`Tepki verenler: ${usernames.join(', ')}`}
              >
                <span>{emoji}</span>
                <span className="font-bold text-[10px]">{usernames.length}</span>
              </button>
            );
          })}
        </div>
      )}
      {!isDirectSpace && msg.threadMessages && msg.threadMessages.length > 0 && (
        <button
          type="button"
          onClick={() => onSetActiveThreadMsgId(msg.id)}
          className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/25 text-[11px] font-semibold text-cyan-300 transition"
        >
          <MessageSquare className="w-3 h-3" />
          <span>{msg.threadMessages.length} alt konu yanıtı</span>
        </button>
      )}
    </>
  );

  const readReceiptNode =
    currentUser?.readReceiptsEnabled !== false &&
    isMe &&
    msg.id === lastMyMessageId &&
    (() => {
      const msgTs = extractMessageEpochMs(msg);
      if ((useClassicLayout ? isDM : activeServer?.id === 'direct-messages') && !isGroupDM && activeDMUser?.username) {
        const partnerRec = onlineUsers.find((u) => u.username.toLowerCase() === activeDMUser.username.toLowerCase());
        if (partnerRec?.readReceiptsEnabled === false || activeDMUser.readReceiptsEnabled === false) return null;
        const receiptTs = dmReadReceipts[activeDMUser.username];
        if (receiptTs && (!msgTs || receiptTs >= msgTs)) {
          return <span className="ml-1.5 text-emerald-400 font-semibold" title="Okundu">✓✓ Görüldü</span>;
        }
      }
      if (isGroupDM && activeChannelId) {
        const channelReceipts = gdmReadReceipts[activeChannelId] || {};
        const readers = Object.entries(channelReceipts)
          .filter(([reader, ts]) => {
            if (reader.toLowerCase() === currentUser?.username?.toLowerCase()) return false;
            const uRec = onlineUsers.find((u) => u.username.toLowerCase() === reader.toLowerCase());
            if (uRec?.readReceiptsEnabled === false) return false;
            return ts > 0 && (!msgTs || ts >= msgTs);
          })
          .map(([reader]) => reader);
        if (readers.length > 0) {
          return <span className="ml-1.5 text-emerald-400 font-semibold" title={`Okuyanlar: ${readers.join(', ')}`}>✓✓ {readers.length}</span>;
        }
      }
      return null;
    })();

  const authorInfo = getAuthorRoleAndNick(msg.author.username);
  const authorDisplayName = authorInfo.nickname || msg.author.username;
  const toggleBulkSelect = () => {
    setSelectedBulkIds((prev) => {
      const next = new Set(prev);
      if (next.has(msg.id)) next.delete(msg.id);
      else next.add(msg.id);
      return next;
    });
  };
  const isBulkChecked = selectedBulkIds.has(msg.id);
  const fontCls = chatFontSize === 'sm' ? 'text-xs' : chatFontSize === 'lg' ? 'text-base' : 'text-sm';

  const headerMetaNode = !isSameAuthorAsPrev && (
    <div className={`flex items-center gap-1.5 ${useClassicLayout ? 'mb-0.5 flex-wrap' : 'mb-1 px-1'}`}>
      {authorInfo.icon && <span className={useClassicLayout ? 'text-xs select-none' : 'text-[11px] select-none'} title="Rol İkonu">{authorInfo.icon}</span>}
      <button
        type="button"
        onClick={() => onAuthorClick(msg.author.id, msg.author.username, msg.author.avatar)}
        style={{ color: authorInfo.color }}
        title={authorInfo.nickname ? `@${msg.author.username}` : undefined}
        className={`${useClassicLayout ? 'text-xs' : 'text-[11px]'} font-bold hover:underline cursor-pointer transition`}
      >
        {isMe ? (useClassicLayout ? `${authorDisplayName} (Sen)` : 'Sen') : authorDisplayName}
      </button>
      {msg.author.username === 'AI Asistan' && (
        <span className="flex items-center gap-1 text-[9px] font-bold text-indigo-300 bg-indigo-500/20 px-1.5 py-0.5 rounded-full border border-indigo-500/30">
          <Sparkles className="w-2.5 h-2.5 text-indigo-400" /> AI BOT
        </span>
      )}
      <span className={`text-[10px] ${useClassicLayout ? 'text-white/35' : 'text-white/30'} select-none`}>
        {msg.timestamp}
        {msg.expiresAt && <span className="ml-1 text-amber-300/85" title="Süreli Mesaj">⏳</span>}
        {msg.isEdited && (
          <EditHistoryPopover
            editHistory={msg.editHistory}
            currentUsername={currentUser?.username}
            dmPeerPublicKey={dmPeerPublicKey}
            groupDmId={isGroupDM ? activeGroupDm?.id : undefined}
            groupDmEpoch={activeGroupDm?.e2eeEpoch || 1}
            triggerClassName="ml-1 italic text-white/40"
          />
        )}
        {readReceiptNode}
      </span>
      {msg.isPinned && (
        <span className="flex items-center gap-0.5 text-[9px] font-semibold text-amber-300 bg-amber-500/20 px-1.5 py-0.2 rounded-full border border-amber-500/30">
          <Pin className="w-2.5 h-2.5" /> Sabitlendi
        </span>
      )}
    </div>
  );

  return (
    <React.Fragment key={msg.id}>
      {dateDividerNode}
      {isNewMessagesStart && (
        <div data-testid="unread-messages-divider" className="flex items-center gap-3 my-3 select-none">
          <div className="flex-1 h-px bg-rose-500/40" />
          <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300 uppercase tracking-wider">
            {t(language, 'newMessagesDivider')}
          </span>
          <div className="flex-1 h-px bg-rose-500/40" />
        </div>
      )}

      <div
        ref={(el) => bindMeasuredRow(msg.id, el)}
        id={`message-${msg.id}`}
        onTouchStart={(e) => onMsgTouchStart(msg.id, e)}
        onTouchMove={(e) => onMsgTouchMove(msg.id, e)}
        onTouchEnd={(e) => onMsgTouchEnd(msg, e)}
        style={swipeDragState?.msgId === msg.id ? { transform: `translateX(${swipeDragState.offsetX}px)` } : undefined}
        className={
          useClassicLayout
            ? `relative group/msg chat-msg-row flex items-start ${isActionOpen ? 'z-30' : 'hover:z-20 focus-within:z-20'} ${isCompact ? 'gap-2.5 py-0.5' : 'gap-3 py-1'} px-2.5 rounded-xl hover:bg-white/[0.03] transition-colors ${isSameAuthorAsPrev ? 'mt-0.5' : 'mt-3'} ${highlightedMessageId === msg.id ? 'ring-2 ring-amber-400 bg-amber-500/15' : isBulkChecked ? 'bg-rose-500/15 ring-1 ring-rose-400/40' : ''}`
            : `relative flex gap-3 items-end group chat-msg-row ${isActionOpen ? 'z-30' : 'hover:z-20 focus-within:z-20'} ${isMe ? 'justify-end' : 'justify-start'} ${isSameAuthorAsPrev ? 'mt-1' : 'mt-4'} ${highlightedMessageId === msg.id ? 'ring-2 ring-amber-400 bg-amber-500/15 p-2 rounded-2xl shadow-xl shadow-amber-500/20 transition-all duration-300' : isBulkChecked ? 'bg-rose-500/15 ring-1 ring-rose-400/40 p-1.5 rounded-2xl' : 'transition-all duration-200'}`
        }
      >
        {bulkSelectMode && (
          <input
            type="checkbox"
            checked={isBulkChecked}
            onChange={toggleBulkSelect}
            aria-label="Mesajı toplu silme için seç"
            className={`${useClassicLayout ? 'mt-2' : 'self-center'} shrink-0 accent-rose-500 cursor-pointer`}
          />
        )}
        {useClassicLayout ? (
          <>
            {actionToolbarNode}
            <div className={`shrink-0 flex justify-center ${isCompact ? 'w-7' : 'w-9'}`}>
              {!isSameAuthorAsPrev ? (
                <button
                  type="button"
                  onClick={() => onAuthorClick(msg.author.id, msg.author.username, msg.author.avatar)}
                  className={`${isCompact ? 'w-7 h-7' : 'w-9 h-9'} chat-msg-avatar rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-sm shadow select-none cursor-pointer transition hover:scale-105 overflow-hidden`}
                  title={`${msg.author.username} profilini görüntüle`}
                  aria-label={`${msg.author.username} profilini görüntüle`}
                >
                  <AvatarView avatar={msg.author.avatar} alt={msg.author.username} />
                </button>
              ) : (
                <span className="text-[9px] text-white/25 opacity-0 group-hover/msg:opacity-100 transition pt-1 font-mono select-none">{msg.timestamp}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              {headerMetaNode}
              <div className={`space-y-1.5 ${fontCls} leading-relaxed break-words text-white/90`}>{bodyInnerNode}</div>
              {reactionsAndThreadsNode}
            </div>
          </>
        ) : (
          <>
            {!isMe && (
              <button
                type="button"
                onClick={() => onAuthorClick(msg.author.id, msg.author.username, msg.author.avatar)}
                className="w-8 h-8 chat-msg-avatar rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-sm shrink-0 shadow select-none cursor-pointer transition hover:scale-105 overflow-hidden"
                title={`${msg.author.username} profilini görüntüle`}
                aria-label={`${msg.author.username} profilini görüntüle`}
              >
                <AvatarView avatar={msg.author.avatar} alt={msg.author.username} />
              </button>
            )}
            <div className={`relative group/msg flex flex-col max-w-[75%] sm:max-w-[70%] ${isMe ? 'items-end' : 'items-start'}`}>
              {actionToolbarNode}
              {headerMetaNode}
              <div className={`space-y-2 chat-msg-bubble ${isCompact ? 'px-3 py-1.5' : 'px-4 py-2.5'} ${fontCls} leading-relaxed break-words shadow-md backdrop-blur-md transition-all ${isMe ? 'ui-accent-bg rounded-[22px] rounded-br-md shadow-lg' : 'chat-bubble-incoming rounded-[22px] rounded-bl-md'}`}>
                {bodyInnerNode}
              </div>
              {reactionsAndThreadsNode}
            </div>
          </>
        )}
      </div>
    </React.Fragment>
  );
};
