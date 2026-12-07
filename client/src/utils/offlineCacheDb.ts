import type { OfflineQueuedMessage } from '../sharedContracts';
import type { Message } from '../types';

const DB_NAME = 'cakma_offline_cache_v1';
const DB_VERSION = 2;
const STORE_NAME = 'channel_messages';
const OUTBOX_STORE_NAME = 'offline_outbox';
export const MAX_CACHED_MESSAGES_PER_CHANNEL = 100;
export const MAX_CACHED_CHANNELS = 30;

interface CachedChannelRecord {
  channelId: string;
  updatedAt: number;
  messages: Message[];
}

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

export function capMessagesForOfflineCache(messages: Message[]): Message[] {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  if (messages.length <= MAX_CACHED_MESSAGES_PER_CHANNEL) return [...messages];
  return messages.slice(-MAX_CACHED_MESSAGES_PER_CHANNEL);
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'channelId' });
        }
        if (!db.objectStoreNames.contains(OUTBOX_STORE_NAME)) {
          db.createObjectStore(OUTBOX_STORE_NAME, { keyPath: 'localId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function cacheChannelMessages(
  channelId: string,
  messages: Message[]
): Promise<void> {
  if (!channelId || !Array.isArray(messages) || messages.length === 0) return;
  const db = await openCacheDb();
  if (!db) return;

  try {
    const capped = capMessagesForOfflineCache(messages);
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: CachedChannelRecord = {
      channelId,
      updatedAt: Date.now(),
      messages: capped,
    };
    store.put(record);

    const allReq = store.getAll();
    allReq.onsuccess = () => {
      const all = (allReq.result || []) as CachedChannelRecord[];
      if (all.length > MAX_CACHED_CHANNELS) {
        all.sort((a, b) => a.updatedAt - b.updatedAt);
        const overflow = all.length - MAX_CACHED_CHANNELS;
        for (let i = 0; i < overflow; i++) {
          if (all[i]?.channelId && all[i].channelId !== channelId) {
            store.delete(all[i].channelId);
          }
        }
      }
    };
  } catch {
    // ignore storage quota errors
  }
}

export async function loadCachedChannelMessages(channelId: string): Promise<Message[]> {
  if (!channelId) return [];
  const db = await openCacheDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(channelId);
      req.onsuccess = () => {
        const rec = req.result as CachedChannelRecord | undefined;
        resolve(Array.isArray(rec?.messages) ? rec.messages : []);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function loadAllCachedChannels(): Promise<Record<string, Message[]>> {
  const db = await openCacheDb();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const records = (req.result || []) as CachedChannelRecord[];
        const out: Record<string, Message[]> = {};
        for (const rec of records) {
          if (rec?.channelId && Array.isArray(rec.messages) && rec.messages.length > 0) {
            out[rec.channelId] = rec.messages;
          }
        }
        resolve(out);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function saveOfflineOutboxToDb(queue: OfflineQueuedMessage[]): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(OUTBOX_STORE_NAME, 'readwrite');
      const store = tx.objectStore(OUTBOX_STORE_NAME);
      store.clear();
      for (const item of queue) {
        if (item?.localId) store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadOfflineOutboxFromDb(): Promise<OfflineQueuedMessage[]> {
  const db = await openCacheDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(OUTBOX_STORE_NAME, 'readonly');
      const req = tx.objectStore(OUTBOX_STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as OfflineQueuedMessage[]) : [];
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function clearOfflineOutboxDb(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(OUTBOX_STORE_NAME, 'readwrite');
    tx.objectStore(OUTBOX_STORE_NAME).clear();
  } catch {}
}
