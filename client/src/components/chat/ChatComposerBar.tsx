import React from 'react';
import {
  ArrowUp,
  BarChart2,
  Camera,
  Clock,
  Code2,
  Eye,
  Gamepad2,
  Image as ImageIcon,
  Lock,
  Megaphone,
  Mic,
  Plus,
  ShieldCheck,
  Smile,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { Channel, GroupDmRoom, MessageAttachment, User } from '../../types';
import { t } from '../../utils/i18n';
import { appToast } from '../../utils/appDialogs';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { isE2eeCiphertext } from '../../utils/e2ee';
import { setDraft } from '../../utils/channelDrafts';
import type { MarkdownFormatAction } from '../../utils/chatUiHelpers';
import { detectPastedCodeLanguage } from '../../utils/proUxHelpers';
import { InlineMarkdown } from './MessageTextRenderer';
import { MemberScreeningGateBar } from './MemberScreeningGateBar';
import { FloatingMarkdownToolbar } from './FloatingMarkdownToolbar';
import { DisappearingTimerMenu } from './DisappearingTimerMenu';
import { ChatComposerPopovers, type EmojiGroup } from './ChatComposerPopovers';
import { ChatComposerStatusBars } from './ChatComposerStatusBars';
import type { ActiveUploadItem } from '../../hooks/useChatAreaMediaAndTranslate';

export interface ChatComposerBarProps {
  activeGroupDm: GroupDmRoom | null | undefined;
  dmPartner: User | null | undefined;
  dmPeerPublicKey: string | undefined;
  isDM: boolean;
  isGroupDM: boolean;
  isDirectSpace: boolean;
  canManageChannels: boolean;
  isAnnouncementReadOnly: boolean;
  isMobileViewport: boolean;
  activeDraftKey: string | null;
  lastMyMessageId: string | null;
  bulkSelectMode: boolean;
  setBulkSelectMode: (v: boolean) => void;
  selectedBulkIds: Set<string>;
  setSelectedBulkIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  activeUploads: ActiveUploadItem[];
  pendingAttachments: MessageAttachment[];
  setPendingAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
  draggingPendingIdx: number | null;
  setDraggingPendingIdx: React.Dispatch<React.SetStateAction<number | null>>;
  removePendingAttachment: (id: string) => void;
  formatFileSize: (bytes: number) => string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  handleFileInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isVoiceRecording: boolean;
  voiceRecordSeconds: number;
  startVoiceRecording: () => void;
  cancelVoiceRecording: () => void;
  finishVoiceRecording: () => void;
  showScrollBottom: boolean;
  pendingNewBelow: number;
  setPendingNewBelow: (n: number) => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  replyingTo: { id: string; username: string; content: string } | null;
  setReplyingTo: (r: { id: string; username: string; content: string } | null) => void;
  isEmojiPickerOpen: boolean;
  setIsEmojiPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  emojiGroups: EmojiGroup[];
  mentionCandidates: { id: string; username: string; avatar: string; status: string }[];
  mentionIndex: number;
  setMentionIndex: React.Dispatch<React.SetStateAction<number>>;
  applyMention: (username: string) => void;
  channelCandidates: Channel[];
  channelIndex: number;
  setChannelIndex: React.Dispatch<React.SetStateAction<number>>;
  applyChannel: (channelName: string) => void;
  inputText: string;
  setInputText: React.Dispatch<React.SetStateAction<string>>;
  composerSelection: { start: number; end: number } | null;
  setComposerSelection: (v: { start: number; end: number } | null) => void;
  syncComposerSelection: () => void;
  handleApplyMarkdownFormat: (action: MarkdownFormatAction) => void;
  pastedCodeSuggestion: { language: string; snippet: string } | null;
  setPastedCodeSuggestion: (v: { language: string; snippet: string } | null) => void;
  showMarkdownPreview: boolean;
  setShowMarkdownPreview: React.Dispatch<React.SetStateAction<boolean>>;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  composerPlusRef: React.RefObject<HTMLDivElement | null>;
  isComposerPlusOpen: boolean;
  setIsComposerPlusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCapturingScreenshot: boolean;
  handleQuickScreenshot: () => void;
  onOpenGifModal: () => void;
  onOpenVideoNoteModal: () => void;
  onOpenPollModal: () => void;
  onOpenLfgModal: () => void;
  dmE2eeEnabled: boolean;
  setDmE2eeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenSafetyModal: () => void;
  slowmodeRemaining: number;
  submitCurrentMessage: () => Promise<void>;
  setEditingMsgId: (id: string | null) => void;
  setEditingText: (text: string) => void;
  isTypingRef: React.MutableRefObject<boolean>;
  typingTimeoutRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  currentChannelTtl: number;
  setChannelTtlMap: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}

export const ChatComposerBar: React.FC<ChatComposerBarProps> = ({
  activeGroupDm,
  dmPartner,
  dmPeerPublicKey,
  isDM,
  isGroupDM,
  isDirectSpace,
  canManageChannels,
  isAnnouncementReadOnly,
  isMobileViewport,
  activeDraftKey,
  lastMyMessageId,
  bulkSelectMode,
  setBulkSelectMode,
  selectedBulkIds,
  setSelectedBulkIds,
  activeUploads,
  pendingAttachments,
  setPendingAttachments,
  draggingPendingIdx,
  setDraggingPendingIdx,
  removePendingAttachment,
  formatFileSize,
  fileInputRef,
  handleFileInputChange,
  isVoiceRecording,
  voiceRecordSeconds,
  startVoiceRecording,
  cancelVoiceRecording,
  finishVoiceRecording,
  showScrollBottom,
  pendingNewBelow,
  setPendingNewBelow,
  messagesEndRef,
  replyingTo,
  setReplyingTo,
  isEmojiPickerOpen,
  setIsEmojiPickerOpen,
  emojiGroups,
  mentionCandidates,
  mentionIndex,
  setMentionIndex,
  applyMention,
  channelCandidates,
  channelIndex,
  setChannelIndex,
  applyChannel,
  inputText,
  setInputText,
  composerSelection,
  setComposerSelection,
  syncComposerSelection,
  handleApplyMarkdownFormat,
  pastedCodeSuggestion,
  setPastedCodeSuggestion,
  showMarkdownPreview,
  setShowMarkdownPreview,
  composerRef,
  composerPlusRef,
  isComposerPlusOpen,
  setIsComposerPlusOpen,
  isCapturingScreenshot,
  handleQuickScreenshot,
  onOpenGifModal,
  onOpenVideoNoteModal,
  onOpenPollModal,
  onOpenLfgModal,
  dmE2eeEnabled,
  setDmE2eeEnabled,
  onOpenSafetyModal,
  slowmodeRemaining,
  submitCurrentMessage,
  setEditingMsgId,
  setEditingText,
  isTypingRef,
  typingTimeoutRef,
  currentChannelTtl,
  setChannelTtlMap,
}) => {
  const { currentUser, language } = useAuth();
  const { activeServer, activeChannel, messages, sendTyping } = useChat();
  const { acceptServerOnboarding } = useWorkspace();

  if (!activeServer || !activeChannel) return null;

  const myGateMember =
    !isDirectSpace && activeServer?.members
      ? activeServer.members.find(
          (m) =>
            (currentUser?.accountId && m.userId === currentUser.accountId) ||
            (currentUser?.id && m.userId === currentUser.id) ||
            (currentUser?.username && m.username.toLowerCase() === currentUser.username.toLowerCase())
        )
      : undefined;
  const isRulesGateBlocked = Boolean(
    !isDirectSpace &&
      activeServer?.onboarding?.enabled &&
      activeServer?.onboarding?.requireRulesAccept &&
      currentUser?.role !== 'admin' &&
      !isUserServerOwner(currentUser, activeServer) &&
      myGateMember &&
      !myGateMember.isOwner &&
      !myGateMember.rulesAcceptedAt
  );

  return (
    <>
      <ChatComposerStatusBars
        bulkSelectMode={bulkSelectMode}
        setBulkSelectMode={setBulkSelectMode}
        selectedBulkIds={selectedBulkIds}
        setSelectedBulkIds={setSelectedBulkIds}
        activeUploads={activeUploads}
        pendingAttachments={pendingAttachments}
        setPendingAttachments={setPendingAttachments}
        draggingPendingIdx={draggingPendingIdx}
        setDraggingPendingIdx={setDraggingPendingIdx}
        removePendingAttachment={removePendingAttachment}
        formatFileSize={formatFileSize}
      />

      <div className="relative z-20 px-3 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-6 pt-2 shrink-0 select-none">
        <input type="file" ref={fileInputRef} multiple onChange={handleFileInputChange} className="hidden" />

        {isAnnouncementReadOnly ? (
          <div className="ios-glass-card rounded-2xl px-4 py-3 flex items-center justify-center gap-2.5 border border-amber-500/25 bg-amber-500/[0.06] text-xs text-amber-200/90">
            <Megaphone className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{t(language, 'announcementReadOnlyHint')}</span>
          </div>
        ) : isVoiceRecording ? (
          <div className="ios-glass-card rounded-full px-5 py-2.5 flex items-center justify-between shadow-2xl border border-red-500/30 bg-red-950/30 animate-pulse">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-red-500 animate-ping" />
              <span className="text-xs font-bold text-red-400 font-mono">
                {Math.floor(voiceRecordSeconds / 60).toString().padStart(2, '0')}:
                {(voiceRecordSeconds % 60).toString().padStart(2, '0')}
              </span>
              <span className="text-xs text-white/80 font-medium hidden sm:inline">Sesli mesaj kaydediliyor...</span>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={cancelVoiceRecording} className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white text-xs font-semibold transition">
                İptal
              </button>
              <button type="button" onClick={finishVoiceRecording} className="px-4 py-1.5 rounded-full bg-red-500 hover:bg-red-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg transition">
                <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Gönder</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative">
            <ChatComposerPopovers
              canManageChannels={canManageChannels}
              isMobileViewport={isMobileViewport}
              showScrollBottom={showScrollBottom}
              pendingNewBelow={pendingNewBelow}
              setPendingNewBelow={setPendingNewBelow}
              messagesEndRef={messagesEndRef}
              replyingTo={replyingTo}
              setReplyingTo={setReplyingTo}
              isEmojiPickerOpen={isEmojiPickerOpen}
              setIsEmojiPickerOpen={setIsEmojiPickerOpen}
              emojiGroups={emojiGroups}
              mentionCandidates={mentionCandidates}
              mentionIndex={mentionIndex}
              setMentionIndex={setMentionIndex}
              applyMention={applyMention}
              channelCandidates={channelCandidates}
              channelIndex={channelIndex}
              setChannelIndex={setChannelIndex}
              applyChannel={applyChannel}
              inputText={inputText}
              setInputText={setInputText}
              setPendingAttachments={setPendingAttachments}
            />

            {isRulesGateBlocked ? (
              <MemberScreeningGateBar
                serverName={activeServer.name}
                welcomePrompt={activeServer.onboarding?.welcomePrompt}
                onAcceptRules={() => acceptServerOnboarding(activeServer.id, myGateMember?.roleIds || [])}
              />
            ) : (
              <div className="relative">
                {composerSelection && composerSelection.end > composerSelection.start && (
                  <FloatingMarkdownToolbar onFormat={handleApplyMarkdownFormat} />
                )}
                {pastedCodeSuggestion && (
                  <div className="mb-2 px-3 py-1.5 rounded-xl bg-cyan-500/12 border border-cyan-400/30 flex items-center justify-between gap-2 text-xs text-cyan-100 animate-fade-in">
                    <div className="flex items-center gap-2 min-w-0">
                      <Code2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">
                        Çok satırlı <strong className="text-cyan-200">{pastedCodeSuggestion.language}</strong> kodu algılandı
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const { language: lang, snippet } = pastedCodeSuggestion;
                          const fenced = `\`\`\`${lang}\n${snippet}\n\`\`\``;
                          const next = inputText.includes(snippet) ? inputText.replace(snippet, fenced) : fenced;
                          setInputText(next);
                          if (activeDraftKey) setDraft(activeDraftKey, next);
                          setPastedCodeSuggestion(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/40 text-[11px] font-semibold text-cyan-100 transition"
                      >
                        Kod bloğu olarak sar ({pastedCodeSuggestion.language})
                      </button>
                      <button type="button" onClick={() => setPastedCodeSuggestion(null)} className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition" aria-label="Kod önerisini kapat">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
                {showMarkdownPreview && inputText.trim().length > 0 && (
                  <div data-testid="composer-markdown-preview" className="mb-2 px-3.5 py-2.5 rounded-2xl bg-[#131620]/95 border border-white/15 backdrop-blur-xl shadow-xl space-y-1 animate-fade-in">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300/80 flex items-center gap-1.5">
                      <Eye className="w-3 h-3" />
                      <span>Canlı Markdown Önizleme</span>
                    </div>
                    <div className="text-sm text-white/90 break-words leading-relaxed">
                      <InlineMarkdown text={inputText} customEmojis={activeServer?.customEmojis} />
                    </div>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitCurrentMessage();
                  }}
                  className="spatial-capsule rounded-[26px] px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-end gap-1.5 sm:gap-2 shadow-2xl ui-focus-accent transition-all"
                >
                  <div ref={composerPlusRef} className="relative shrink-0">
                    {isComposerPlusOpen && (
                      <div className="absolute bottom-12 left-0 z-40 w-[268px] sm:w-[296px] p-2 rounded-2xl spatial-popover shadow-2xl grid grid-cols-2 gap-1.5 animate-capsule-pop">
                        <button type="button" onClick={() => { setIsComposerPlusOpen(false); fileInputRef.current?.click(); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-medium transition text-left">
                          <ImageIcon className="w-4 h-4 text-white/75 shrink-0" />
                          <span className="truncate">{t(language, 'composerFileMedia')}</span>
                        </button>
                        <button type="button" onClick={() => { setIsComposerPlusOpen(false); handleQuickScreenshot(); }} disabled={isCapturingScreenshot} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-medium transition text-left disabled:opacity-50">
                          <Camera className="w-4 h-4 text-white/75 shrink-0" />
                          <span className="truncate">{t(language, 'composerScreenshot')}</span>
                        </button>
                        <button type="button" onClick={() => { setIsComposerPlusOpen(false); onOpenGifModal(); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-medium transition text-left">
                          <span className="w-4 h-4 rounded bg-white/10 text-[8px] font-bold flex items-center justify-center shrink-0">GIF</span>
                          <span className="truncate">{t(language, 'composerGifSearch')}</span>
                        </button>
                        <button type="button" onClick={() => { setIsComposerPlusOpen(false); onOpenVideoNoteModal(); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-medium transition text-left">
                          <Video className="w-4 h-4 text-white/75 shrink-0" />
                          <span className="truncate">{t(language, 'recordVideoNote')}</span>
                        </button>
                        {!isDirectSpace && (
                          <>
                            <button type="button" onClick={() => { setIsComposerPlusOpen(false); onOpenPollModal(); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-medium transition text-left">
                              <BarChart2 className="w-4 h-4 text-white/75 shrink-0" />
                              <span className="truncate">{t(language, 'composerStartPoll')}</span>
                            </button>
                            <button type="button" onClick={() => { setIsComposerPlusOpen(false); onOpenLfgModal(); }} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-white/90 text-xs font-medium transition text-left">
                              <Gamepad2 className="w-4 h-4 text-white/75 shrink-0" />
                              <span className="truncate">{t(language, 'composerFindTeam')}</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsComposerPlusOpen((prev) => !prev)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-all shrink-0 border ${isComposerPlusOpen ? 'ui-accent-soft rotate-45' : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/10 text-white/75 hover:text-white'}`}
                      title={t(language, 'composerPlusLabel')}
                      aria-label={t(language, 'composerPlusLabel')}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {isDM && (
                    <div className="flex items-center gap-1 shrink-0 h-8">
                      <button
                        type="button"
                        onClick={() => {
                          if (!dmPeerPublicKey) {
                            appToast(`${dmPartner?.username || 'Kullanıcı'} henüz bir E2EE anahtarı oluşturmadı; uygulamaya giriş yaptığında otomatik aktif olur.`, 'info');
                            return;
                          }
                          setDmE2eeEnabled((v) => !v);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider transition border flex items-center gap-1 ${!dmPeerPublicKey ? 'bg-white/5 border-white/10 text-white/40 opacity-55 hover:opacity-85' : dmE2eeEnabled ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 shadow-sm shadow-emerald-500/20' : 'bg-white/10 hover:bg-white/20 border-white/10 text-white/70 hover:text-white'}`}
                        title={!dmPeerPublicKey ? 'Karşı tarafın E2EE anahtarı henüz yok (giriş yaptığında otomatik oluşur)' : dmE2eeEnabled ? 'Uçtan Uca Şifreleme (E2EE) Aktif' : 'Uçtan Uca Şifreli Sohbeti Aç (E2EE)'}
                        aria-label="Uçtan Uca Şifreleme (E2EE)"
                      >
                        <Lock className="w-3 h-3" />
                        <span>E2EE</span>
                      </button>
                      {dmPeerPublicKey && (
                        <button type="button" onClick={onOpenSafetyModal} className="w-7 h-7 rounded-full bg-white/10 hover:bg-emerald-500/20 border border-white/10 text-emerald-300 flex items-center justify-center transition" title="E2EE Güvenlik Numarasını Doğrula" aria-label="E2EE Güvenlik Numarasını Doğrula">
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {slowmodeRemaining > 0 ? (
                    <div className="flex-1 flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 px-3 py-1.5 rounded-full border border-amber-500/20">
                      <Clock className="w-3.5 h-3.5 animate-spin" />
                      <span>Yavaş Mod aktif: Lütfen {slowmodeRemaining} saniye bekleyin...</span>
                    </div>
                  ) : (
                    <textarea
                      ref={composerRef}
                      rows={1}
                      value={inputText}
                      onSelect={syncComposerSelection}
                      onMouseUp={syncComposerSelection}
                      onKeyUp={syncComposerSelection}
                      onBlur={() => setComposerSelection(null)}
                      onPaste={(e) => {
                        const pasted = e.clipboardData?.getData('text/plain') || '';
                        if (!pasted || pasted.includes('```')) return;
                        const detected = detectPastedCodeLanguage(pasted);
                        if (detected) setPastedCodeSuggestion({ language: detected, snippet: pasted.trim() });
                      }}
                      onKeyDown={(e) => {
                        if (mentionCandidates.length > 0) {
                          if (e.key === 'ArrowDown') { e.preventDefault(); setMentionIndex((prev) => (prev + 1) % mentionCandidates.length); return; }
                          if (e.key === 'ArrowUp') { e.preventDefault(); setMentionIndex((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length); return; }
                          if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); applyMention(mentionCandidates[mentionIndex]?.username || mentionCandidates[0].username); return; }
                          if (e.key === 'Escape') { e.preventDefault(); setMentionIndex(0); return; }
                        }
                        if (channelCandidates.length > 0) {
                          if (e.key === 'ArrowDown') { e.preventDefault(); setChannelIndex((prev) => (prev + 1) % channelCandidates.length); return; }
                          if (e.key === 'ArrowUp') { e.preventDefault(); setChannelIndex((prev) => (prev - 1 + channelCandidates.length) % channelCandidates.length); return; }
                          if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); applyChannel(channelCandidates[channelIndex]?.name || channelCandidates[0].name); return; }
                          if (e.key === 'Escape') { e.preventDefault(); setChannelIndex(0); return; }
                        }
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void submitCurrentMessage();
                          return;
                        }
                        if (e.key === 'ArrowUp' && !inputText.trim() && lastMyMessageId) {
                          const target = messages.find((m) => m.id === lastMyMessageId);
                          if (target && !isE2eeCiphertext(target.content)) {
                            e.preventDefault();
                            setEditingMsgId(target.id);
                            setEditingText(target.content);
                          }
                        }
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInputText(val);
                        if (activeDraftKey) setDraft(activeDraftKey, val);
                        setMentionIndex(0);
                        setChannelIndex(0);
                        if (val.trim().length > 0) {
                          if (!isTypingRef.current) { isTypingRef.current = true; sendTyping(true); }
                          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                          typingTimeoutRef.current = setTimeout(() => { isTypingRef.current = false; sendTyping(false); }, 2500);
                        } else if (isTypingRef.current) {
                          isTypingRef.current = false;
                          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                          sendTyping(false);
                        }
                      }}
                      placeholder={
                        isGroupDM && activeGroupDm
                          ? `${activeGroupDm.name} — ${t(language, 'messagePlaceholder')}`
                          : isDM
                          ? `@${dmPartner?.username || 'Sohbet'} — ${t(language, 'messagePlaceholder')}`
                          : `#${activeChannel.name} — ${t(language, 'messagePlaceholder')}`
                      }
                      aria-label="Mesaj yaz"
                      className="flex-1 min-w-0 bg-transparent text-white placeholder-white/30 text-base sm:text-sm outline-none px-1 sm:px-2 py-1 resize-none max-h-[140px] leading-5 overflow-y-auto"
                    />
                  )}

                  <DisappearingTimerMenu
                    ttlSeconds={currentChannelTtl}
                    onChangeTtl={(sec) => { if (activeDraftKey) setChannelTtlMap((prev) => ({ ...prev, [activeDraftKey]: sec })); }}
                  />

                  <button
                    type="button"
                    onClick={() => setShowMarkdownPreview((prev) => !prev)}
                    aria-pressed={showMarkdownPreview}
                    aria-label="Mesaj önizlemesini aç/kapat"
                    title="Canlı Markdown Önizleme"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition shrink-0 ${showMarkdownPreview ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40' : 'hover:bg-white/10 text-white/60 hover:text-cyan-300'}`}
                  >
                    <Eye className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition shrink-0 ${isEmojiPickerOpen ? 'bg-yellow-400/20 text-yellow-300' : 'hover:bg-white/10 text-white/60 hover:text-yellow-400'}`}
                    title="Emoji Seç"
                    aria-label="Emoji Seç"
                    onClick={() => setIsEmojiPickerOpen((prev) => !prev)}
                  >
                    <Smile className="w-5 h-5" />
                  </button>

                  {!inputText.trim() && pendingAttachments.length === 0 ? (
                    <button type="button" onClick={startVoiceRecording} className="w-8 h-8 rounded-full bg-emerald-500/20 hover:bg-emerald-500 border border-emerald-400/30 text-emerald-300 hover:text-white flex items-center justify-center transition shadow shrink-0" title="Sesli Mesaj Kaydet" aria-label="Sesli Mesaj Kaydet">
                      <Mic className="w-4 h-4" />
                    </button>
                  ) : (
                    <button type="submit" disabled={(!inputText.trim() && pendingAttachments.length === 0) || slowmodeRemaining > 0} className="w-8 h-8 rounded-full ui-accent-bg flex items-center justify-center transition disabled:opacity-20 shrink-0 shadow-md" title="Gönder" aria-label="Mesajı Gönder">
                      <ArrowUp className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  )}
                </form>
                <div className="hidden sm:flex justify-end pr-3 pt-1 text-[10px] text-white/30 select-none">
                  {t(language, 'composerHint')}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};
