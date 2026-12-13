import { useCallback, useEffect, useRef, useState } from 'react';
import type { DirectScreenShareOptions, Message, MessageAttachment, RemoteAssistPermissions } from '../types';
import { getDraft, setDraft } from '../utils/channelDrafts';
import { applyMarkdownFormat, type MarkdownFormatAction } from '../utils/chatUiHelpers';
import type { ClientConversationDigest } from '../utils/clientSummarizer';
import { loadQuickReactions, recordQuickReaction } from '../utils/uiLayoutPrefs';

interface UseChatAreaUiStateParams {
  activeDraftKey: string | null;
  activeChannelId: string | undefined;
  unreadCounts: Record<string, number>;
  remoteAssistStatus: string;
  remoteAssistRequestedPerms: RemoteAssistPermissions | undefined;
  addReaction: (messageId: string, emoji: string) => void;
}

export function useChatAreaUiState({
  activeDraftKey,
  activeChannelId,
  unreadCounts,
  remoteAssistStatus,
  remoteAssistRequestedPerms,
  addReaction,
}: UseChatAreaUiStateParams) {
  const [activeThreadMsgId, setActiveThreadMsgId] = useState<string | null>(null);
  const [channelTtlMap, setChannelTtlMap] = useState<Record<string, number>>({});
  const [isCallStageCollapsed, setIsCallStageCollapsed] = useState(false);
  const [isDMRemoteAssistOpen, setIsDMRemoteAssistOpen] = useState(false);
  const [showDmShareOptions, setShowDmShareOptions] = useState(false);
  const [dmShareOptions, setDmShareOptions] = useState<DirectScreenShareOptions>({ preset: 'balanced', shareAudio: false });
  const [dmConsentPerms, setDmConsentPerms] = useState<RemoteAssistPermissions>({ control: true, clipboard: true, annotate: true });
  const [dmE2eeEnabled, setDmE2eeEnabled] = useState(false);
  const [isSafetyModalOpen, setIsSafetyModalOpen] = useState(false);
  const [showSmartFilters, setShowSmartFilters] = useState(false);
  const [isVideoNoteModalOpen, setIsVideoNoteModalOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [quickReactions, setQuickReactions] = useState<string[]>(() => loadQuickReactions());
  const [composerSelection, setComposerSelection] = useState<{ start: number; end: number } | null>(null);
  const [draggingPendingIdx, setDraggingPendingIdx] = useState<number | null>(null);
  const [isCollabPadOpen, setIsCollabPadOpen] = useState(false);
  const [isComposerPlusOpen, setIsComposerPlusOpen] = useState(false);
  const composerPlusRef = useRef<HTMLDivElement | null>(null);
  const exportMdRef = useRef<() => void>(() => {});
  const dmScreenVideoRef = useRef<HTMLVideoElement | null>(null);
  const localCamVideoRef = useRef<HTMLVideoElement | null>(null);
  const partnerCamVideoRef = useRef<HTMLVideoElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [initialUnreadDividerCount, setInitialUnreadDividerCount] = useState(0);
  const unreadCountsRef = useRef(unreadCounts);
  unreadCountsRef.current = unreadCounts;
  const [summaryModal, setSummaryModal] = useState<{ digest: ClientConversationDigest; isE2eeLocalOnly: boolean } | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);

  const [inputText, setInputText] = useState(() => getDraft(activeDraftKey));
  const [forwardingMessage, setForwardingMessage] = useState<Message | null>(null);
  const [isAddGroupMemberOpen, setIsAddGroupMemberOpen] = useState(false);
  const [newGroupMemberName, setNewGroupMemberName] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const [pendingAttachments, setPendingAttachments] = useState<MessageAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [isPollModalOpen, setIsPollModalOpen] = useState(false);
  const [isLfgModalOpen, setIsLfgModalOpen] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [isBookmarksModalOpen, setIsBookmarksModalOpen] = useState(false);
  const [isGlobalInboxOpen, setIsGlobalInboxOpen] = useState(false);
  const [isEventsModalOpen, setIsEventsModalOpen] = useState(false);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [tofuAckTick, setTofuAckTick] = useState(0);
  const [reportTarget, setReportTarget] = useState<{ targetUsername: string; serverId?: string; channelId?: string; messageId?: string; messagePreview?: string } | null>(null);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedBulkIds, setSelectedBulkIds] = useState<Set<string>>(new Set());
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(false);
  const [pastedCodeSuggestion, setPastedCodeSuggestion] = useState<{ language: string; snippet: string } | null>(null);
  const [slowmodeRemaining, setSlowmodeRemaining] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isGifModalOpen, setIsGifModalOpen] = useState(false);
  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isChatMiniGamesOpen, setIsChatMiniGamesOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isEditingNotice, setIsEditingNotice] = useState(false);
  const [noticeEditText, setNoticeEditText] = useState('');
  const [topicEditText, setTopicEditText] = useState('');
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<{ id: string; username: string; content: string } | null>(null);
  const [isNotifMenuOpen, setIsNotifMenuOpen] = useState(false);
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const [openActionMsgId, setOpenActionMsgId] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [channelIndex, setChannelIndex] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleReactWithLru = useCallback(
    (msgId: string, emoji: string) => {
      addReaction(msgId, emoji);
      setQuickReactions(recordQuickReaction(emoji));
    },
    [addReaction]
  );

  const syncComposerSelection = useCallback(() => {
    const el = composerRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end > start) setComposerSelection({ start, end });
    else setComposerSelection(null);
  }, []);

  useEffect(() => {
    if (!isComposerPlusOpen) return;
    const onDown = (e: MouseEvent) => {
      if (composerPlusRef.current && !composerPlusRef.current.contains(e.target as Node)) setIsComposerPlusOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsComposerPlusOpen(false); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [isComposerPlusOpen]);

  useEffect(() => {
    const handler = () => exportMdRef.current();
    window.addEventListener('cakma-export-transcript-md', handler);
    return () => window.removeEventListener('cakma-export-transcript-md', handler);
  }, []);

  useEffect(() => {
    setInitialUnreadDividerCount(activeChannelId ? unreadCountsRef.current[activeChannelId] || 0 : 0);
  }, [activeChannelId]);

  useEffect(() => {
    if (remoteAssistStatus === 'incoming_request' && remoteAssistRequestedPerms) setDmConsentPerms(remoteAssistRequestedPerms);
  }, [remoteAssistStatus, remoteAssistRequestedPerms]);

  useEffect(() => {
    if (remoteAssistStatus === 'controlling') setIsDMRemoteAssistOpen(true);
  }, [remoteAssistStatus]);

  const handleApplyMarkdownFormat = useCallback(
    (action: MarkdownFormatAction) => {
      const el = composerRef.current;
      const start = composerSelection?.start ?? el?.selectionStart ?? inputText.length;
      const end = composerSelection?.end ?? el?.selectionEnd ?? inputText.length;
      const result = applyMarkdownFormat(inputText, start, end, action);
      setInputText(result.nextText);
      if (activeDraftKey) setDraft(activeDraftKey, result.nextText);
      setComposerSelection(null);
      window.requestAnimationFrame(() => {
        if (composerRef.current) {
          composerRef.current.focus();
          composerRef.current.setSelectionRange(result.nextSelectionStart, result.nextSelectionEnd);
        }
      });
    },
    [composerSelection, inputText, activeDraftKey]
  );

  useEffect(() => { if (!inputText.trim()) setPastedCodeSuggestion(null); }, [inputText]);

  useEffect(() => {
    if (!isNotifMenuOpen && !isToolsMenuOpen && !openActionMsgId && !isAddGroupMemberOpen) return;
    const handleClose = () => { setIsNotifMenuOpen(false); setIsToolsMenuOpen(false); setOpenActionMsgId(null); setIsAddGroupMemberOpen(false); };
    const handleEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('click', handleClose);
    window.addEventListener('keydown', handleEsc);
    return () => { window.removeEventListener('click', handleClose); window.removeEventListener('keydown', handleEsc); };
  }, [isNotifMenuOpen, isToolsMenuOpen, openActionMsgId, isAddGroupMemberOpen]);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [inputText]);

  useEffect(() => {
    if (slowmodeRemaining > 0) {
      const timer = setTimeout(() => setSlowmodeRemaining((prev) => Math.max(0, prev - 1)), 1000);
      return () => clearTimeout(timer);
    }
  }, [slowmodeRemaining]);

  return {
    activeThreadMsgId, setActiveThreadMsgId,
    channelTtlMap, setChannelTtlMap,
    isCallStageCollapsed, setIsCallStageCollapsed,
    isDMRemoteAssistOpen, setIsDMRemoteAssistOpen,
    showDmShareOptions, setShowDmShareOptions,
    dmShareOptions, setDmShareOptions,
    dmConsentPerms, setDmConsentPerms,
    dmE2eeEnabled, setDmE2eeEnabled,
    isSafetyModalOpen, setIsSafetyModalOpen,
    showSmartFilters, setShowSmartFilters,
    isVideoNoteModalOpen, setIsVideoNoteModalOpen,
    isMobileViewport,
    quickReactions,
    composerSelection, setComposerSelection, syncComposerSelection, handleApplyMarkdownFormat,
    draggingPendingIdx, setDraggingPendingIdx,
    isCollabPadOpen, setIsCollabPadOpen,
    isComposerPlusOpen, setIsComposerPlusOpen, composerPlusRef,
    exportMdRef, dmScreenVideoRef, localCamVideoRef, partnerCamVideoRef, composerRef, fileInputRef,
    initialUnreadDividerCount,
    summaryModal, setSummaryModal,
    isSummarizing, setIsSummarizing,
    inputText, setInputText,
    forwardingMessage, setForwardingMessage,
    isAddGroupMemberOpen, setIsAddGroupMemberOpen,
    newGroupMemberName, setNewGroupMemberName,
    editingMsgId, setEditingMsgId,
    editingText, setEditingText,
    typingTimeoutRef, isTypingRef,
    pendingAttachments, setPendingAttachments,
    isDragging, setIsDragging,
    lightboxImage, setLightboxImage,
    isPollModalOpen, setIsPollModalOpen,
    isLfgModalOpen, setIsLfgModalOpen,
    isPinModalOpen, setIsPinModalOpen,
    isBookmarksModalOpen, setIsBookmarksModalOpen,
    isGlobalInboxOpen, setIsGlobalInboxOpen,
    isEventsModalOpen, setIsEventsModalOpen,
    pendingCropFile, setPendingCropFile,
    tofuAckTick, setTofuAckTick,
    reportTarget, setReportTarget,
    bulkSelectMode, setBulkSelectMode,
    selectedBulkIds, setSelectedBulkIds,
    showMarkdownPreview, setShowMarkdownPreview,
    pastedCodeSuggestion, setPastedCodeSuggestion,
    slowmodeRemaining, setSlowmodeRemaining,
    searchQuery, setSearchQuery,
    isGifModalOpen, setIsGifModalOpen,
    isMediaModalOpen, setIsMediaModalOpen,
    isLeaderboardOpen, setIsLeaderboardOpen,
    isChatMiniGamesOpen, setIsChatMiniGamesOpen,
    isSearchModalOpen, setIsSearchModalOpen,
    isEditingNotice, setIsEditingNotice,
    noticeEditText, setNoticeEditText,
    topicEditText, setTopicEditText,
    isEmojiPickerOpen, setIsEmojiPickerOpen,
    copiedMsgId, setCopiedMsgId,
    replyingTo, setReplyingTo,
    isNotifMenuOpen, setIsNotifMenuOpen,
    isToolsMenuOpen, setIsToolsMenuOpen,
    openActionMsgId, setOpenActionMsgId,
    mentionIndex, setMentionIndex,
    channelIndex, setChannelIndex,
    handleReactWithLru,
  };
}
