export const SAVED_ACCOUNTS_STORAGE_KEY = 'cakma_saved_accounts_v1';
export const MAX_SAVED_ACCOUNTS = 5;

export interface SavedAccountSession {
  id: string;
  username: string;
  avatar: string;
  serverHost: string;
  token: string;
  mediaToken?: string;
  role?: 'user' | 'admin';
  savedAt: string;
}

export function normalizeAccountHost(host?: string): string {
  return String(host || '')
    .trim()
    .replace(/\/+$/, '');
}

export function loadSavedAccounts(storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): SavedAccountSession[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedAccountSession =>
          Boolean(item && typeof item.username === 'string' && typeof item.token === 'string' && item.token && item.token !== '__cookie__')
      )
      .slice(0, MAX_SAVED_ACCOUNTS);
  } catch {
    return [];
  }
}

export function upsertSavedAccount(
  entry: Omit<SavedAccountSession, 'savedAt'>,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null
): SavedAccountSession[] {
  const cleanUser = String(entry.username || '').trim();
  const cleanToken = String(entry.token || '').trim();
  if (!cleanUser || !cleanToken || cleanToken === '__cookie__') {
    return loadSavedAccounts(storage);
  }
  const normalizedHost = normalizeAccountHost(entry.serverHost);
  const existing = loadSavedAccounts(storage).filter(
    (acc) => !(acc.username.toLowerCase() === cleanUser.toLowerCase() && normalizeAccountHost(acc.serverHost) === normalizedHost)
  );
  const updated: SavedAccountSession[] = [
    {
      id: entry.id || cleanUser.toLowerCase(),
      username: cleanUser,
      avatar: entry.avatar || '🎮',
      serverHost: normalizedHost,
      token: cleanToken,
      mediaToken: entry.mediaToken,
      role: entry.role,
      savedAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, MAX_SAVED_ACCOUNTS);

  if (storage) {
    try {
      storage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
  }
  return updated;
}

export function removeSavedAccount(
  username: string,
  serverHost: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null
): SavedAccountSession[] {
  const cleanUser = String(username || '').trim().toLowerCase();
  const normalizedHost = normalizeAccountHost(serverHost);
  const next = loadSavedAccounts(storage).filter(
    (acc) => !(acc.username.toLowerCase() === cleanUser && normalizeAccountHost(acc.serverHost) === normalizedHost)
  );
  if (storage) {
    try {
      storage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function activateSavedAccountSession(
  entry: SavedAccountSession,
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null
): void {
  if (!storage || !entry.token || entry.token === '__cookie__') return;
  try {
    storage.setItem(
      'dc_clone_auth',
      JSON.stringify({
        username: entry.username,
        token: entry.token,
        mediaToken: entry.mediaToken,
      })
    );
    if (entry.serverHost) {
      storage.setItem('dc_server_host', normalizeAccountHost(entry.serverHost));
    }
  } catch {
    // ignore
  }
}
