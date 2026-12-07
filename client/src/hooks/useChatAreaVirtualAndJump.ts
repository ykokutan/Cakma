import { useCallback, useEffect, useRef, useState } from 'react';
import type { Message } from '../types';
import { getDraft } from '../utils/channelDrafts';
import { evaluateMessageSwipeReply, clampSwipeReplyOffset } from '../utils/touchGestures';
import { triggerMobileHaptic } from '../utils/mobileVoiceBridge';

interface UseChatAreaVirtualAndJumpParams {
  activeChannelId: string | undefined;
  activeDraftKey: string | null;
  currentUserId: string | undefined;
  messages: Message[];
  pendingJumpTarget: { channelId: string; messageId: string } | null;
  clearPendingJumpTarget: () => void;
  jumpToMessage: (channelId: string, messageId: string) => Promise<unknown> | void;
  setInputText: (text: string) => void;
  setEditingMsgId: (id: string | null) => void;
  setIsAddGroupMemberOpen: (v: boolean) => void;
  setBulkSelectMode: (v: boolean) => void;
  setSelectedBulkIds: (v: Set<string>) => void;
  setReplyingTo: (r: { id: string; username: string; content: string } | null) => void;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
}

export function useChatAreaVirtualAndJump({
  activeChannelId,
  activeDraftKey,
  currentUserId,
  messages,
  pendingJumpTarget,
  clearPendingJumpTarget,
  jumpToMessage,
  setInputText,
  setEditingMsgId,
  setIsAddGroupMemberOpen,
  setBulkSelectMode,
  setSelectedBulkIds,
  setReplyingTo,
  composerRef,
}: UseChatAreaVirtualAndJumpParams) {
  const [visibleMsgCount, setVisibleMsgCount] = useState(80);
  const [scrollMetrics, setScrollMetrics] = useState<{ top: number; height: number }>({ top: 0, height: 600 });
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [pendingNewBelow, setPendingNewBelow] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const measuredHeightsRef = useRef<Map<string, number>>(new Map());
  const rowElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const observedNodesRef = useRef<WeakMap<Element, string>>(new WeakMap());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const heightBumpRafRef = useRef<number | null>(null);
  const [, setHeightVersion] = useState(0);

  const msgSwipeRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const [swipeDragState, setSwipeDragState] = useState<{ msgId: string; offsetX: number } | null>(null);
  const showScrollBottomRef = useRef(false);
  showScrollBottomRef.current = showScrollBottom;

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        const msgId = observedNodesRef.current.get(entry.target);
        if (!msgId) continue;
        const measured = Math.round(
          entry.borderBoxSize?.[0]?.blockSize ?? (entry.target as HTMLElement).offsetHeight
        );
        if (measured > 0 && Math.abs((measuredHeightsRef.current.get(msgId) ?? 0) - measured) >= 2) {
          measuredHeightsRef.current.set(msgId, measured);
          changed = true;
        }
      }
      if (changed && heightBumpRafRef.current === null) {
        heightBumpRafRef.current = window.requestAnimationFrame(() => {
          heightBumpRafRef.current = null;
          setHeightVersion((v) => v + 1);
        });
      }
    });
    resizeObserverRef.current = ro;
    rowElsRef.current.forEach((el, id) => {
      observedNodesRef.current.set(el, id);
      ro.observe(el);
    });
    return () => {
      ro.disconnect();
      resizeObserverRef.current = null;
      if (heightBumpRafRef.current !== null) {
        window.cancelAnimationFrame(heightBumpRafRef.current);
        heightBumpRafRef.current = null;
      }
    };
  }, []);

  const bindMeasuredRow = useCallback((msgId: string, el: HTMLDivElement | null) => {
    const prev = rowElsRef.current.get(msgId);
    if (prev === el) return;
    if (prev && resizeObserverRef.current) {
      try {
        resizeObserverRef.current.unobserve(prev);
      } catch {}
    }
    if (!el) {
      rowElsRef.current.delete(msgId);
      return;
    }
    rowElsRef.current.set(msgId, el);
    observedNodesRef.current.set(el, msgId);
    resizeObserverRef.current?.observe(el);
  }, []);

  useEffect(() => {
    setVisibleMsgCount(80);
    setInputText(getDraft(activeDraftKey));
    setEditingMsgId(null);
    setIsAddGroupMemberOpen(false);
    setBulkSelectMode(false);
    setSelectedBulkIds(new Set());
    measuredHeightsRef.current.clear();
  }, [activeDraftKey, setInputText, setEditingMsgId, setIsAddGroupMemberOpen, setBulkSelectMode, setSelectedBulkIds]);

  const handleMsgTouchStart = (msgId: string, e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    msgSwipeRef.current = { id: msgId, x: touch.clientX, y: touch.clientY };
  };

  const handleMsgTouchMove = (msgId: string, e: React.TouchEvent) => {
    const start = msgSwipeRef.current;
    if (!start || start.id !== msgId) return;
    const touch = e.touches[0];
    if (!touch) return;
    const offsetX = clampSwipeReplyOffset(touch.clientX - start.x, touch.clientY - start.y);
    if (offsetX > 0) setSwipeDragState({ msgId, offsetX });
    else if (swipeDragState?.msgId === msgId) setSwipeDragState(null);
  };

  const handleMsgTouchEnd = (msg: Message, e: React.TouchEvent) => {
    const start = msgSwipeRef.current;
    msgSwipeRef.current = null;
    setSwipeDragState((prev) => (prev?.msgId === msg.id ? null : prev));
    if (!start || start.id !== msg.id) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const swipe = evaluateMessageSwipeReply(start.x, start.y, touch.clientX, touch.clientY, 64, 0.6);
    if (swipe.replyTriggered) {
      triggerMobileHaptic('light');
      setReplyingTo({
        id: msg.id,
        username: msg.author.username,
        content: msg.content || 'Ek / Medya',
      });
      composerRef.current?.focus();
    }
  };

  const handleMessagesScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distFromBottom > 220);
    if (distFromBottom <= 80) setPendingNewBelow(0);
    setScrollMetrics({ top: el.scrollTop, height: el.clientHeight || 600 });
  };

  const focusAndHighlightMessage = useCallback(
    (messageId: string) => {
      const idx = messages.findIndex((m) => m.id === messageId);
      if (idx !== -1) {
        const hiddenDistance = messages.length - idx;
        if (hiddenDistance > visibleMsgCount) setVisibleMsgCount(hiddenDistance + 25);
        const elContainer = scrollContainerRef.current;
        if (elContainer && hiddenDistance > 0) {
          const displayIdx = Math.max(
            0,
            idx - Math.max(0, messages.length - Math.max(visibleMsgCount, hiddenDistance + 25))
          );
          const estTop = Math.max(0, displayIdx * 78 - 180);
          elContainer.scrollTop = estTop;
          setScrollMetrics({ top: estTop, height: elContainer.clientHeight || 600 });
        }
      }
      setHighlightedMessageId(messageId);
      window.setTimeout(() => {
        document.getElementById(`message-${messageId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 110);
      window.setTimeout(() => setHighlightedMessageId(null), 3000);
    },
    [messages, visibleMsgCount]
  );

  useEffect(() => {
    if (!pendingJumpTarget || !activeChannelId) return;
    if (pendingJumpTarget.channelId !== activeChannelId) return;
    if (!messages.some((m) => m.id === pendingJumpTarget.messageId)) return;
    focusAndHighlightMessage(pendingJumpTarget.messageId);
    clearPendingJumpTarget();
  }, [pendingJumpTarget, activeChannelId, messages, focusAndHighlightMessage, clearPendingJumpTarget]);

  const handleJumpToMessage = (messageId: string, targetChannelId?: string) => {
    const chId = targetChannelId || activeChannelId || '';
    if (chId && (chId !== activeChannelId || !messages.some((m) => m.id === messageId))) {
      void jumpToMessage(chId, messageId);
      return;
    }
    focusAndHighlightMessage(messageId);
  };

  const prevMsgCountRef = useRef(messages.length);
  const prevScrollChannelIdRef = useRef<string | undefined>(activeChannelId);
  useEffect(() => {
    if (activeChannelId !== prevScrollChannelIdRef.current) {
      prevScrollChannelIdRef.current = activeChannelId;
      prevMsgCountRef.current = messages.length;
      setPendingNewBelow(0);
      setShowScrollBottom(false);
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      return;
    }
    if (messages.length > prevMsgCountRef.current) {
      const added = messages.length - prevMsgCountRef.current;
      const newest = messages[messages.length - 1];
      const isMine = Boolean(currentUserId && newest?.author?.id === currentUserId);
      if (!showScrollBottomRef.current || isMine) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        setPendingNewBelow(0);
      } else {
        setPendingNewBelow((prev) => prev + added);
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, activeChannelId, currentUserId]);

  return {
    visibleMsgCount,
    setVisibleMsgCount,
    scrollMetrics,
    highlightedMessageId,
    showScrollBottom,
    pendingNewBelow,
    setPendingNewBelow,
    scrollContainerRef,
    messagesEndRef,
    measuredHeightsRef,
    bindMeasuredRow,
    swipeDragState,
    handleMsgTouchStart,
    handleMsgTouchMove,
    handleMsgTouchEnd,
    handleMessagesScroll,
    handleJumpToMessage,
  };
}
