import { useSyncExternalStore } from 'react';

const DRAFTS_STORAGE_KEY = 'cakma_channel_drafts_v1';

type DraftsMap = Record<string, string>;

let draftsSnapshot: DraftsMap = loadInitialDrafts();
const listeners = new Set<() => void>();

function loadInitialDrafts(): DraftsMap {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const clean: DraftsMap = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim().length > 0) {
          clean[k] = v;
        }
      }
      return clean;
    }
  } catch {}
  return {};
}

function persistDrafts(map: DraftsMap) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(DRAFTS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {}
}

function emitChange() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDraft(targetKey: string | null | undefined): string {
  if (!targetKey) return '';
  return draftsSnapshot[targetKey] || '';
}

export function setDraft(targetKey: string | null | undefined, text: string, suppressEvent = false): void {
  if (!targetKey) return;
  const trimmedEmpty = !text || text.trim().length === 0;
  if (trimmedEmpty) {
    clearDraft(targetKey, suppressEvent);
    return;
  }
  const capped = text.slice(0, 4000);
  if (draftsSnapshot[targetKey] === capped) return;
  draftsSnapshot = { ...draftsSnapshot, [targetKey]: capped };
  persistDrafts(draftsSnapshot);
  emitChange();
  if (!suppressEvent) {
    try {
      window.dispatchEvent(new CustomEvent('cakma-draft-changed', { detail: { channelId: targetKey, text: capped } }));
    } catch {}
  }
}

export function clearDraft(targetKey: string | null | undefined, suppressEvent = false): void {
  if (!targetKey || !(targetKey in draftsSnapshot)) return;
  const next = { ...draftsSnapshot };
  delete next[targetKey];
  draftsSnapshot = next;
  persistDrafts(draftsSnapshot);
  emitChange();
  if (!suppressEvent) {
    try {
      window.dispatchEvent(new CustomEvent('cakma-draft-changed', { detail: { channelId: targetKey, text: '' } }));
    } catch {}
  }
}

export function resetAllDrafts(): void {
  draftsSnapshot = {};
  persistDrafts(draftsSnapshot);
  emitChange();
}

export function getDraftsSnapshot(): DraftsMap {
  return { ...draftsSnapshot };
}

export function mergeSyncedDrafts(remoteDrafts: Record<string, unknown> | null | undefined): number {
  if (!remoteDrafts || typeof remoteDrafts !== 'object') return 0;
  let mergedCount = 0;
  const next = { ...draftsSnapshot };
  for (const [k, v] of Object.entries(remoteDrafts)) {
    if (!k || typeof v !== 'string' || !v.trim()) continue;
    // Preserve non-empty active local draft; hydrate missing channels from remote
    if (!next[k]) {
      next[k] = v.slice(0, 2000);
      mergedCount += 1;
    }
  }
  if (mergedCount > 0) {
    // Cap to 30 channels
    const entries = Object.entries(next).slice(-30);
    draftsSnapshot = Object.fromEntries(entries);
    persistDrafts(draftsSnapshot);
    emitChange();
  }
  return mergedCount;
}

export function useChannelDrafts(): DraftsMap {
  return useSyncExternalStore(subscribe, () => draftsSnapshot);
}
