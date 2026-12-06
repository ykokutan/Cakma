export interface DedicatedServerBookmark {
  host: string;
  label: string;
  favorite: boolean;
  lastConnectedAt: string;
  lastLatencyMs?: number;
  lastVersion?: string;
}

export interface DedicatedHealthProbeResult {
  ok: boolean;
  latencyMs: number;
  version?: string;
  serverName?: string;
  error?: string;
}

export const DEDICATED_BOOKMARKS_STORAGE_KEY = 'cakma_dedicated_bookmarks_v1';
const MAX_BOOKMARKS = 12;

export function normalizeDedicatedHost(rawHost: string): string {
  const trimmed = String(rawHost || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      return u.host.toLowerCase();
    } catch {
      return trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
    }
  }
  return trimmed.replace(/\/+$/, '').split('/')[0].toLowerCase();
}

export function sortDedicatedBookmarks(items: DedicatedServerBookmark[]): DedicatedServerBookmark[] {
  return [...items].sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    return b.lastConnectedAt.localeCompare(a.lastConnectedAt) || a.host.localeCompare(b.host);
  });
}

export function loadDedicatedBookmarks(): DedicatedServerBookmark[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(DEDICATED_BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned: DedicatedServerBookmark[] = [];
    const seen = new Set<string>();
    for (const row of parsed) {
      if (!row || typeof row !== 'object') continue;
      const host = normalizeDedicatedHost(String((row as DedicatedServerBookmark).host || ''));
      if (!host || seen.has(host)) continue;
      seen.add(host);
      cleaned.push({
        host,
        label: String((row as DedicatedServerBookmark).label || host).slice(0, 64),
        favorite: Boolean((row as DedicatedServerBookmark).favorite),
        lastConnectedAt:
          typeof (row as DedicatedServerBookmark).lastConnectedAt === 'string'
            ? (row as DedicatedServerBookmark).lastConnectedAt
            : new Date(0).toISOString(),
        ...(typeof (row as DedicatedServerBookmark).lastLatencyMs === 'number'
          ? { lastLatencyMs: (row as DedicatedServerBookmark).lastLatencyMs }
          : {}),
        ...(typeof (row as DedicatedServerBookmark).lastVersion === 'string'
          ? { lastVersion: (row as DedicatedServerBookmark).lastVersion }
          : {}),
      });
    }
    return sortDedicatedBookmarks(cleaned).slice(0, MAX_BOOKMARKS);
  } catch {
    return [];
  }
}

export function saveDedicatedBookmarks(items: DedicatedServerBookmark[]): DedicatedServerBookmark[] {
  const sorted = sortDedicatedBookmarks(items).slice(0, MAX_BOOKMARKS);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEDICATED_BOOKMARKS_STORAGE_KEY, JSON.stringify(sorted));
    }
  } catch {}
  return sorted;
}

export function upsertDedicatedBookmark(
  items: DedicatedServerBookmark[],
  input: {
    host: string;
    label?: string;
    favorite?: boolean;
    lastLatencyMs?: number;
    lastVersion?: string;
  }
): DedicatedServerBookmark[] {
  const host = normalizeDedicatedHost(input.host);
  if (!host) return sortDedicatedBookmarks(items);

  const existing = items.find((b) => b.host === host);
  const nextEntry: DedicatedServerBookmark = {
    host,
    label: (input.label || existing?.label || host).trim().slice(0, 64) || host,
    favorite: input.favorite !== undefined ? input.favorite : existing?.favorite ?? false,
    lastConnectedAt: new Date().toISOString(),
    lastLatencyMs: input.lastLatencyMs ?? existing?.lastLatencyMs,
    lastVersion: input.lastVersion ?? existing?.lastVersion,
  };

  const remaining = items.filter((b) => b.host !== host);
  return saveDedicatedBookmarks([nextEntry, ...remaining]);
}

export function toggleDedicatedBookmarkFavorite(
  items: DedicatedServerBookmark[],
  rawHost: string
): DedicatedServerBookmark[] {
  const host = normalizeDedicatedHost(rawHost);
  if (!host) return sortDedicatedBookmarks(items);
  const existing = items.find((b) => b.host === host);
  if (!existing) {
    return upsertDedicatedBookmark(items, { host, favorite: true });
  }
  const updated = items.map((b) => (b.host === host ? { ...b, favorite: !b.favorite } : b));
  return saveDedicatedBookmarks(updated);
}

export function removeDedicatedBookmark(
  items: DedicatedServerBookmark[],
  rawHost: string
): DedicatedServerBookmark[] {
  const host = normalizeDedicatedHost(rawHost);
  return saveDedicatedBookmarks(items.filter((b) => b.host !== host));
}

export function buildDedicatedHealthUrl(rawHost: string): string | null {
  const normalized = normalizeDedicatedHost(rawHost);
  if (!normalized) return null;
  const trimmed = String(rawHost || '').trim();
  const useHttp =
    /^http:\/\//i.test(trimmed) ||
    /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(normalized) ||
    /:[0-9]{2,5}$/.test(normalized);
  const proto = /^https:\/\//i.test(trimmed) ? 'https://' : useHttp ? 'http://' : 'https://';
  return `${proto}${normalized}/api/health`;
}

export async function probeDedicatedServerHealth(rawHost: string): Promise<DedicatedHealthProbeResult> {
  const healthUrl = buildDedicatedHealthUrl(rawHost);
  if (!healthUrl) {
    return { ok: false, latencyMs: 0, error: 'Geçersiz sunucu adresi.' };
  }
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 4500);
  const started = performance.now();
  try {
    const resp = await fetch(healthUrl, { signal: controller.signal, mode: 'cors' });
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    if (!resp.ok) {
      return { ok: false, latencyMs, error: `HTTP ${resp.status} yanıtı alındı.` };
    }
    const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    return {
      ok: true,
      latencyMs,
      version: typeof data?.version === 'string' ? data.version : undefined,
      serverName: typeof data?.serverName === 'string' ? data.serverName : undefined,
    };
  } catch (err: unknown) {
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Bağlantı zaman aşımına uğradı (4.5 sn).'
        : 'Sunucuya ulaşılamıyor veya CORS/SSL engeli var.';
    return { ok: false, latencyMs, error: msg };
  } finally {
    globalThis.clearTimeout(timer);
  }
}
