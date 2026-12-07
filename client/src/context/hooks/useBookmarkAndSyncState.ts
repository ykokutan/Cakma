import { useCallback, useEffect, useRef, useState } from 'react';
import type { Message } from '../../types';
import { authFetch } from '../../utils/authFetch';

export const MAX_BOOKMARKS_LOCAL = 200;

export interface SyncedBookmarkEntry {
  message: Message;
  note?: string;
  tag?: string;
  savedAt?: string;
}

export interface MissedCallRecord {
  id: string;
  callerUsername: string;
  callerAvatar?: string;
  targetUsername: string;
  reason: 'missed' | 'timeout';
  createdAt: string;
  acked: boolean;
}

export function mergeBookmarkLists(
  serverEntries: SyncedBookmarkEntry[],
  localMessages: Message[],
  localMeta: Record<string, { note?: string; tag?: string }>
): {
  messages: Message[];
  meta: Record<string, { note?: string; tag?: string }>;
  localOnlyToPush: SyncedBookmarkEntry[];
} {
  const byId = new Map<string, SyncedBookmarkEntry>();
  const serverIds = new Set<string>();

  for (const entry of serverEntries) {
    if (entry?.message?.id) {
      byId.set(entry.message.id, entry);
      serverIds.add(entry.message.id);
    }
  }

  const localOnlyToPush: SyncedBookmarkEntry[] = [];
  for (const msg of localMessages) {
    if (!msg?.id) continue;
    if (!byId.has(msg.id)) {
      const m = localMeta[msg.id];
      const item: SyncedBookmarkEntry = {
        message: msg,
        note: m?.note,
        tag: m?.tag,
      };
      byId.set(msg.id, item);
      localOnlyToPush.push(item);
    }
  }

  const mergedEntries = Array.from(byId.values()).slice(0, MAX_BOOKMARKS_LOCAL);
  const messages = mergedEntries.map((e) => e.message);
  const meta: Record<string, { note?: string; tag?: string }> = { ...localMeta };
  for (const e of mergedEntries) {
    if (e.note || e.tag) {
      meta[e.message.id] = { note: e.note || '', tag: e.tag || '' };
    }
  }
  return { messages, meta, localOnlyToPush };
}

export function useBookmarkAndSyncState(params: {
  isAuthenticated: boolean;
  currentServerHost: string;
  username?: string;
}) {
  const { isAuthenticated, currentServerHost, username } = params;

  const [bookmarkedMessages, setBookmarkedMessagesState] = useState<Message[]>(() => {
    try {
      const raw = localStorage.getItem('dc_bookmarked_messages');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [bookmarkMeta, setBookmarkMetaState] = useState<Record<string, { note?: string; tag?: string }>>(() => {
    try {
      const raw = localStorage.getItem('dc_bookmark_meta');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  const [missedCalls, setMissedCalls] = useState<MissedCallRecord[]>([]);
  const [unreadMissedCallCount, setUnreadMissedCallCount] = useState<number>(0);

  const bookmarkedRef = useRef<Message[]>(bookmarkedMessages);
  bookmarkedRef.current = bookmarkedMessages;
  const bookmarkMetaRef = useRef<Record<string, { note?: string; tag?: string }>>(bookmarkMeta);
  bookmarkMetaRef.current = bookmarkMeta;

  const setBookmarkedMessages = useCallback((next: Message[]) => {
    const clean = Array.isArray(next) ? next.slice(0, MAX_BOOKMARKS_LOCAL) : [];
    setBookmarkedMessagesState(clean);
    try {
      localStorage.setItem('dc_bookmarked_messages', JSON.stringify(clean));
    } catch {}
  }, []);

  const syncBookmarkUpsert = useCallback(
    (msg: Message, meta?: { note?: string; tag?: string }) => {
      if (!isAuthenticated) return;
      void authFetch(currentServerHost, '/api/bookmarks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          note: meta?.note,
          tag: meta?.tag,
        }),
      }).catch(() => {});
    },
    [currentServerHost, isAuthenticated]
  );

  const syncBookmarkRemove = useCallback(
    (messageId: string) => {
      if (!isAuthenticated || !messageId) return;
      void authFetch(currentServerHost, `/api/bookmarks/${encodeURIComponent(messageId)}`, {
        method: 'DELETE',
      }).catch(() => {});
    },
    [currentServerHost, isAuthenticated]
  );

  const toggleBookmarkMessage = useCallback(
    (msg: Message) => {
      const exists = bookmarkedRef.current.some((m) => m.id === msg.id);
      const next = exists
        ? bookmarkedRef.current.filter((m) => m.id !== msg.id)
        : [msg, ...bookmarkedRef.current].slice(0, MAX_BOOKMARKS_LOCAL);
      setBookmarkedMessagesState(next);
      try {
        localStorage.setItem('dc_bookmarked_messages', JSON.stringify(next));
      } catch {}

      if (exists) {
        syncBookmarkRemove(msg.id);
      } else {
        syncBookmarkUpsert(msg, bookmarkMetaRef.current[msg.id]);
      }
    },
    [syncBookmarkRemove, syncBookmarkUpsert]
  );

  const setBookmarkMeta = useCallback(
    (messageId: string, meta: { note?: string; tag?: string }) => {
      if (!messageId) return;
      const cleanNote = String(meta.note || '').slice(0, 240);
      const cleanTag = String(meta.tag || '').slice(0, 32);
      setBookmarkMetaState((prev) => {
        const next = {
          ...prev,
          [messageId]: { note: cleanNote, tag: cleanTag },
        };
        if (!cleanNote && !cleanTag) {
          delete next[messageId];
        }
        try {
          localStorage.setItem('dc_bookmark_meta', JSON.stringify(next));
        } catch {}
        return next;
      });
      const existingMsg = bookmarkedRef.current.find((m) => m.id === messageId);
      if (existingMsg) {
        syncBookmarkUpsert(existingMsg, { note: cleanNote, tag: cleanTag });
      }
    },
    [syncBookmarkUpsert]
  );

  const refreshMissedCalls = useCallback(async () => {
    if (!isAuthenticated) {
      setMissedCalls([]);
      setUnreadMissedCallCount(0);
      return;
    }
    try {
      const res = await authFetch(currentServerHost, '/api/calls/missed');
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        calls?: MissedCallRecord[];
        unreadCount?: number;
      };
      if (json.ok && Array.isArray(json.calls)) {
        setMissedCalls(json.calls);
        setUnreadMissedCallCount(
          typeof json.unreadCount === 'number'
            ? json.unreadCount
            : json.calls.filter((c) => !c.acked).length
        );
      }
    } catch {
      // ignore transient errors
    }
  }, [currentServerHost, isAuthenticated]);

  const ackMissedCalls = useCallback(
    async (ids?: string[]) => {
      const idSet = Array.isArray(ids) && ids.length > 0 ? new Set(ids) : null;
      setMissedCalls((prev) => {
        const next = prev.map((c) => (!idSet || idSet.has(c.id) ? { ...c, acked: true } : c));
        setUnreadMissedCallCount(next.filter((c) => !c.acked).length);
        return next;
      });
      if (!isAuthenticated) return;
      try {
        const res = await authFetch(currentServerHost, '/api/calls/missed/ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          ok?: boolean;
          calls?: MissedCallRecord[];
          unreadCount?: number;
        };
        if (json.ok && Array.isArray(json.calls)) {
          setMissedCalls(json.calls);
          setUnreadMissedCallCount(
            typeof json.unreadCount === 'number'
              ? json.unreadCount
              : json.calls.filter((c) => !c.acked).length
          );
        }
      } catch {
        // keep optimistic state
      }
    },
    [currentServerHost, isAuthenticated]
  );

  const handleIncomingMissedCallEvent = useCallback(
    (payload: { call?: MissedCallRecord; unreadCount?: number }) => {
      if (!payload?.call) return;
      setMissedCalls((prev) => {
        const deduped = [payload.call!, ...prev.filter((c) => c.id !== payload.call!.id)].slice(0, 50);
        setUnreadMissedCallCount(
          typeof payload.unreadCount === 'number'
            ? payload.unreadCount
            : deduped.filter((c) => !c.acked).length
        );
        return deduped;
      });
    },
    []
  );

  useEffect(() => {
    if (!isAuthenticated || !username) {
      setMissedCalls([]);
      setUnreadMissedCallCount(0);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await authFetch(currentServerHost, '/api/bookmarks');
        if (res.ok && !cancelled) {
          const json = (await res.json()) as { ok?: boolean; bookmarks?: SyncedBookmarkEntry[] };
          if (json.ok && Array.isArray(json.bookmarks)) {
            const merged = mergeBookmarkLists(
              json.bookmarks,
              bookmarkedRef.current,
              bookmarkMetaRef.current
            );
            setBookmarkedMessagesState(merged.messages);
            setBookmarkMetaState(merged.meta);
            try {
              localStorage.setItem('dc_bookmarked_messages', JSON.stringify(merged.messages));
              localStorage.setItem('dc_bookmark_meta', JSON.stringify(merged.meta));
            } catch {}
            if (merged.localOnlyToPush.length > 0) {
              void authFetch(currentServerHost, '/api/bookmarks', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ bookmarks: merged.localOnlyToPush }),
              }).catch(() => {});
            }
          }
        }
      } catch {
        // keep local bookmarks
      }

      if (!cancelled) {
        await refreshMissedCalls();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentServerHost, isAuthenticated, username, refreshMissedCalls]);

  return {
    bookmarkedMessages,
    setBookmarkedMessages,
    toggleBookmarkMessage,
    bookmarkMeta,
    setBookmarkMeta,
    setBookmarkMetaState,
    missedCalls,
    unreadMissedCallCount,
    ackMissedCalls,
    refreshMissedCalls,
    handleIncomingMissedCallEvent,
  };
}
