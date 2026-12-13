import { useSyncExternalStore } from 'react';
import { authFetch } from './authFetch';

export interface SavedGifItem {
  id: string;
  title: string;
  url: string;
  previewUrl?: string;
  addedAt: string;
}

const FAV_KEY = 'cakma_favorite_gifs_v1';
const RECENT_KEY = 'cakma_recent_gifs_v1';
export const MAX_FAVORITE_GIFS = 60;
export const MAX_RECENT_GIFS = 30;

interface GifPrefsState {
  favorites: SavedGifItem[];
  recent: SavedGifItem[];
}

function isSafeGifUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/uploads/')
  );
}

export function sanitizeGifItemList(raw: unknown, maxCount: number): SavedGifItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedGifItem[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (!isSafeGifUrl(obj.url)) continue;
    const cleanUrl = obj.url.trim();
    if (seen.has(cleanUrl)) continue;
    seen.add(cleanUrl);
    const titleRaw = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'GIF';
    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : `gif-${seen.size}`,
      title: titleRaw.slice(0, 80),
      url: cleanUrl,
      previewUrl: isSafeGifUrl(obj.previewUrl) ? obj.previewUrl.trim() : undefined,
      addedAt: typeof obj.addedAt === 'string' ? obj.addedAt : new Date().toISOString(),
    });
    if (out.length >= maxCount) break;
  }
  return out;
}

function readFromStorage(key: string, maxCount: number): SavedGifItem[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    return sanitizeGifItemList(JSON.parse(raw), maxCount);
  } catch {
    return [];
  }
}

function writeToStorage(key: string, list: SavedGifItem[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(list));
  } catch {}
}

let state: GifPrefsState = {
  favorites: readFromStorage(FAV_KEY, MAX_FAVORITE_GIFS),
  recent: readFromStorage(RECENT_KEY, MAX_RECENT_GIFS),
};

const listeners = new Set<() => void>();
let cloudSyncConfig: { host: string; username: string } | null = null;
let cloudSaveTimer: number | null = null;

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function scheduleCloudPush() {
  const cfg = cloudSyncConfig;
  if (!cfg || !cfg.username || typeof window === 'undefined') return;
  if (cloudSaveTimer !== null) window.clearTimeout(cloudSaveTimer);
  cloudSaveTimer = window.setTimeout(() => {
    cloudSaveTimer = null;
    void authFetch(cfg.host, `/api/user-prefs/${encodeURIComponent(cfg.username)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        favoriteGifs: state.favorites,
        recentGifs: state.recent,
      }),
    }).catch(() => {});
  }, 500);
}

export function configureGifCloudSync(host: string, username: string | null | undefined): void {
  const cleanUser = (username || '').trim();
  if (!cleanUser) {
    cloudSyncConfig = null;
    return;
  }
  cloudSyncConfig = { host, username: cleanUser };
}

export function hydrateGifPrefsFromCloud(prefs: {
  favoriteGifs?: unknown;
  recentGifs?: unknown;
} | null | undefined): void {
  if (!prefs) return;
  const cloudFavs = sanitizeGifItemList(prefs.favoriteGifs, MAX_FAVORITE_GIFS);
  const cloudRecent = sanitizeGifItemList(prefs.recentGifs, MAX_RECENT_GIFS);
  if (cloudFavs.length === 0 && cloudRecent.length === 0) return;

  const mergedFavs = sanitizeGifItemList([...state.favorites, ...cloudFavs], MAX_FAVORITE_GIFS);
  const mergedRecent = sanitizeGifItemList([...state.recent, ...cloudRecent], MAX_RECENT_GIFS);
  state = { favorites: mergedFavs, recent: mergedRecent };
  writeToStorage(FAV_KEY, state.favorites);
  writeToStorage(RECENT_KEY, state.recent);
  notify();
}

export function isGifFavorited(url: string): boolean {
  const clean = url.trim();
  return state.favorites.some((item) => item.url === clean);
}

export function toggleFavoriteGif(item: {
  id?: string;
  title?: string;
  url: string;
  previewUrl?: string;
}): boolean {
  if (!isSafeGifUrl(item.url)) return false;
  const cleanUrl = item.url.trim();
  const exists = state.favorites.some((f) => f.url === cleanUrl);
  let nextFavorites: SavedGifItem[];
  let added = false;

  if (exists) {
    nextFavorites = state.favorites.filter((f) => f.url !== cleanUrl);
  } else {
    added = true;
    const newEntry: SavedGifItem = {
      id: (item.id || `fav-${Date.now()}`).slice(0, 80),
      title: (item.title || 'GIF').trim().slice(0, 80) || 'GIF',
      url: cleanUrl,
      previewUrl: isSafeGifUrl(item.previewUrl) ? item.previewUrl.trim() : undefined,
      addedAt: new Date().toISOString(),
    };
    nextFavorites = [newEntry, ...state.favorites].slice(0, MAX_FAVORITE_GIFS);
  }

  state = { ...state, favorites: nextFavorites };
  writeToStorage(FAV_KEY, nextFavorites);
  notify();
  scheduleCloudPush();
  return added;
}

export function recordRecentGif(item: {
  id?: string;
  title?: string;
  url: string;
  previewUrl?: string;
}): void {
  if (!isSafeGifUrl(item.url)) return;
  const cleanUrl = item.url.trim();
  const entry: SavedGifItem = {
    id: (item.id || `rec-${Date.now()}`).slice(0, 80),
    title: (item.title || 'GIF').trim().slice(0, 80) || 'GIF',
    url: cleanUrl,
    previewUrl: isSafeGifUrl(item.previewUrl) ? item.previewUrl.trim() : undefined,
    addedAt: new Date().toISOString(),
  };
  const nextRecent = [entry, ...state.recent.filter((r) => r.url !== cleanUrl)].slice(0, MAX_RECENT_GIFS);
  state = { ...state, recent: nextRecent };
  writeToStorage(RECENT_KEY, nextRecent);
  notify();
  scheduleCloudPush();
}

export function resetGifFavoritesStoreForTests(): void {
  state = { favorites: [], recent: [] };
  writeToStorage(FAV_KEY, []);
  writeToStorage(RECENT_KEY, []);
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFavoriteGifs(): SavedGifItem[] {
  return useSyncExternalStore(subscribe, () => state.favorites, () => state.favorites);
}

export function useRecentGifs(): SavedGifItem[] {
  return useSyncExternalStore(subscribe, () => state.recent, () => state.recent);
}
