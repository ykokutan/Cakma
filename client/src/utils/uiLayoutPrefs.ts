export type VoiceStageMode = 'spotlight' | 'filmstrip' | 'gallery';

export const DEFAULT_CHANNEL_SIDEBAR_WIDTH = 288;
export const MIN_CHANNEL_SIDEBAR_WIDTH = 220;
export const MAX_CHANNEL_SIDEBAR_WIDTH = 420;

export const DEFAULT_MEMBER_LIST_WIDTH = 256;
export const MIN_MEMBER_LIST_WIDTH = 200;
export const MAX_MEMBER_LIST_WIDTH = 360;

export const DEFAULT_QUICK_REACTIONS = ['👍', '❤️', '😂'] as const;

const SIDEBAR_WIDTH_KEY = 'dc_channel_sidebar_width';
const MEMBER_WIDTH_KEY = 'dc_member_list_width';
const FAVORITE_CHANNELS_KEY = 'dc_favorite_channels_v1';
const VOICE_STAGE_MODE_KEY = 'dc_voice_stage_mode';
const QUICK_REACTIONS_KEY = 'dc_quick_reactions_v1';
const ZEN_MODE_KEY = 'dc_zen_mode';

export function clampSidebarWidth(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CHANNEL_SIDEBAR_WIDTH;
  return Math.min(MAX_CHANNEL_SIDEBAR_WIDTH, Math.max(MIN_CHANNEL_SIDEBAR_WIDTH, Math.round(value)));
}

export function clampMemberListWidth(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MEMBER_LIST_WIDTH;
  return Math.min(MAX_MEMBER_LIST_WIDTH, Math.max(MIN_MEMBER_LIST_WIDTH, Math.round(value)));
}

export function loadSidebarWidth(): number {
  try {
    const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (!raw) return DEFAULT_CHANNEL_SIDEBAR_WIDTH;
    return clampSidebarWidth(Number(raw));
  } catch {
    return DEFAULT_CHANNEL_SIDEBAR_WIDTH;
  }
}

export function saveSidebarWidth(widthPx: number): number {
  const clamped = clampSidebarWidth(widthPx);
  try {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(clamped));
  } catch {}
  return clamped;
}

export function loadMemberListWidth(): number {
  try {
    const raw = localStorage.getItem(MEMBER_WIDTH_KEY);
    if (!raw) return DEFAULT_MEMBER_LIST_WIDTH;
    return clampMemberListWidth(Number(raw));
  } catch {
    return DEFAULT_MEMBER_LIST_WIDTH;
  }
}

export function saveMemberListWidth(widthPx: number): number {
  const clamped = clampMemberListWidth(widthPx);
  try {
    localStorage.setItem(MEMBER_WIDTH_KEY, String(clamped));
  } catch {}
  return clamped;
}

function readFavoriteMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(FAVORITE_CHANNELS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function loadFavoriteChannels(serverId: string): string[] {
  if (!serverId) return [];
  const map = readFavoriteMap();
  const list = map[serverId];
  return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
}

export function toggleFavoriteChannel(serverId: string, channelId: string): string[] {
  if (!serverId || !channelId) return [];
  const map = readFavoriteMap();
  const prev = Array.isArray(map[serverId]) ? map[serverId] : [];
  const next = prev.includes(channelId)
    ? prev.filter((id) => id !== channelId)
    : [...prev, channelId];
  map[serverId] = next;
  try {
    localStorage.setItem(FAVORITE_CHANNELS_KEY, JSON.stringify(map));
  } catch {}
  return next;
}

export function loadVoiceStageMode(): VoiceStageMode {
  try {
    const raw = localStorage.getItem(VOICE_STAGE_MODE_KEY);
    if (raw === 'spotlight' || raw === 'filmstrip' || raw === 'gallery') return raw;
  } catch {}
  return 'spotlight';
}

export function saveVoiceStageMode(mode: VoiceStageMode): void {
  try {
    localStorage.setItem(VOICE_STAGE_MODE_KEY, mode);
  } catch {}
}

export function loadQuickReactions(): string[] {
  try {
    const raw = localStorage.getItem(QUICK_REACTIONS_KEY);
    if (!raw) return [...DEFAULT_QUICK_REACTIONS];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed.filter((e): e is string => typeof e === 'string' && e.trim().length > 0);
      if (cleaned.length > 0) {
        const merged = [...cleaned];
        for (const fallback of DEFAULT_QUICK_REACTIONS) {
          if (!merged.includes(fallback) && merged.length < 3) merged.push(fallback);
        }
        return merged.slice(0, 3);
      }
    }
  } catch {}
  return [...DEFAULT_QUICK_REACTIONS];
}

export function recordQuickReaction(emoji: string): string[] {
  const clean = String(emoji || '').trim();
  const current = loadQuickReactions();
  if (!clean) return current;
  const next = [clean, ...current.filter((item) => item !== clean)].slice(0, 3);
  while (next.length < 3) {
    const fallback = DEFAULT_QUICK_REACTIONS.find((d) => !next.includes(d));
    if (!fallback) break;
    next.push(fallback);
  }
  try {
    localStorage.setItem(QUICK_REACTIONS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function loadZenMode(): boolean {
  try {
    return localStorage.getItem(ZEN_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveZenMode(enabled: boolean): void {
  try {
    localStorage.setItem(ZEN_MODE_KEY, enabled ? 'true' : 'false');
  } catch {}
}

export function resolveEffectiveThemeMode(
  uiTheme: string,
  customMode: 'dark' | 'light',
  lightThemes: ReadonlySet<string>,
  systemPrefersDark: boolean
): 'dark' | 'light' {
  if (uiTheme === 'system') return systemPrefersDark ? 'dark' : 'light';
  if (uiTheme === 'custom') return customMode;
  return lightThemes.has(uiTheme) ? 'light' : 'dark';
}
