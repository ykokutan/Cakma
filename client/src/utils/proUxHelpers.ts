import type { Message } from '../types';
import { extractMessageEpochMs } from './chatDateHelpers';

export interface NavHistoryEntry {
  serverId: string;
  channelId: string;
  label?: string;
}

export interface NavHistoryState {
  entries: NavHistoryEntry[];
  index: number;
}

const MAX_NAV_HISTORY = 30;
const RECENT_CHANNELS_KEY = 'dc_recent_channels_v1';
const MAX_RECENT_CHANNELS = 6;

export function pushNavHistory(
  state: NavHistoryState,
  entry: NavHistoryEntry
): NavHistoryState {
  if (!entry.serverId || !entry.channelId) return state;
  const current = state.entries[state.index];
  if (
    current &&
    current.serverId === entry.serverId &&
    current.channelId === entry.channelId
  ) {
    return state;
  }
  const truncated = state.entries.slice(0, state.index + 1);
  const nextEntries = [...truncated, entry].slice(-MAX_NAV_HISTORY);
  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
  };
}

export function canGoBack(state: NavHistoryState): boolean {
  return state.index > 0;
}

export function canGoForward(state: NavHistoryState): boolean {
  return state.index >= 0 && state.index < state.entries.length - 1;
}

export function loadRecentChannels(): NavHistoryEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_CHANNELS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is NavHistoryEntry =>
        Boolean(item && typeof item.serverId === 'string' && typeof item.channelId === 'string')
    );
  } catch {
    return [];
  }
}

export function recordRecentChannel(entry: NavHistoryEntry): NavHistoryEntry[] {
  if (!entry.serverId || !entry.channelId) return loadRecentChannels();
  const prev = loadRecentChannels().filter(
    (item) => !(item.serverId === entry.serverId && item.channelId === entry.channelId)
  );
  const next = [entry, ...prev].slice(0, MAX_RECENT_CHANNELS);
  try {
    localStorage.setItem(RECENT_CHANNELS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export type QuickSwitcherScope = 'all' | 'channel' | 'user' | 'action' | 'favorites';

export interface ParsedQuickSwitcherQuery {
  scope: QuickSwitcherScope;
  term: string;
}

export function parseQuickSwitcherQuery(raw: string): ParsedQuickSwitcherQuery {
  const trimmed = raw.trim();
  if (!trimmed) return { scope: 'all', term: '' };
  const head = trimmed[0];
  if (head === '#') return { scope: 'channel', term: trimmed.slice(1).trim() };
  if (head === '@') return { scope: 'user', term: trimmed.slice(1).trim() };
  if (head === '>') return { scope: 'action', term: trimmed.slice(1).trim() };
  if (head === '*') return { scope: 'favorites', term: trimmed.slice(1).trim() };
  return { scope: 'all', term: trimmed };
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
}

export function highlightMatchSegments(text: string, term: string): HighlightSegment[] {
  const cleanTerm = term.trim();
  if (!cleanTerm || !text) return [{ text, matched: false }];
  const lowerText = text.toLowerCase();
  const lowerTerm = cleanTerm.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  let idx = lowerText.indexOf(lowerTerm, cursor);
  while (idx !== -1) {
    if (idx > cursor) {
      segments.push({ text: text.slice(cursor, idx), matched: false });
    }
    segments.push({ text: text.slice(idx, idx + cleanTerm.length), matched: true });
    cursor = idx + cleanTerm.length;
    idx = lowerText.indexOf(lowerTerm, cursor);
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), matched: false });
  }
  return segments.length > 0 ? segments : [{ text, matched: false }];
}

function parseShortTimeMinutes(ts: string | undefined): number | null {
  if (!ts) return null;
  const m = ts.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function shouldGroupConsecutiveMessages(
  prev: Message | undefined | null,
  curr: Message,
  maxGapMs: number = 5 * 60 * 1000
): boolean {
  if (!prev) return false;
  if (
    prev.author?.id === 'system-call' ||
    curr.author?.id === 'system-call' ||
    prev.author?.id === 'system' ||
    curr.author?.id === 'system'
  ) {
    return false;
  }
  if (curr.replyTo || curr.forwardedFrom) return false;
  if (curr.poll || curr.giveaway || curr.lfg) return false;
  if (prev.author?.id !== curr.author?.id) return false;

  const prevMs = extractMessageEpochMs(prev);
  const currMs = extractMessageEpochMs(curr);
  if (prevMs !== null && currMs !== null) {
    const diff = currMs - prevMs;
    return diff >= 0 && diff <= maxGapMs;
  }
  const prevMin = parseShortTimeMinutes(prev.timestamp);
  const currMin = parseShortTimeMinutes(curr.timestamp);
  if (prevMin !== null && currMin !== null) {
    const diffMin = currMin - prevMin;
    return diffMin >= 0 && diffMin * 60 * 1000 <= maxGapMs;
  }
  return prev.timestamp === curr.timestamp;
}

export function detectPastedCodeLanguage(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('```')) return null;
  const lines = trimmed.split(/\r?\n/);
  if (lines.length < 3) return null;

  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {}
  }
  if (/\b(interface|type|const|let|async function|export default|import .* from)\b/.test(trimmed) || /=>\s*\{/.test(trimmed)) {
    return 'ts';
  }
  if (/\b(def |import |from .+ import |elif |print\()/.test(trimmed)) {
    return 'python';
  }
  if (/\b(fn |let mut |pub fn |impl |match |println!\()/.test(trimmed)) {
    return 'rust';
  }
  if (/\b(SELECT |INSERT INTO |UPDATE |DELETE FROM |CREATE TABLE )\b/i.test(trimmed)) {
    return 'sql';
  }
  if (/^\s*<[a-zA-Z][\s\S]*<\/[a-zA-Z]+>\s*$/.test(trimmed)) {
    return 'html';
  }
  if (/[.#@a-zA-Z-]+\s*\{[^}]*:[^}]*;/.test(trimmed)) {
    return 'css';
  }
  const indentedOrCodeLines = lines.filter((l) => /^\s{2,}|\t|[{};=()]/.test(l)).length;
  return indentedOrCodeLines >= Math.ceil(lines.length * 0.6) ? 'txt' : null;
}

export interface MarkdownHeading {
  id: string;
  level: 1 | 2 | 3;
  text: string;
}

export function extractMarkdownHeadings(markdown: string): MarkdownHeading[] {
  if (!markdown) return [];
  const lines = markdown.split(/\r?\n/);
  const headings: MarkdownHeading[] = [];
  let inCodeBlock = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;
    const match = line.match(/^(#{1,3})\s+(.+?)\s*$/);
    if (match) {
      const level = match[1].length as 1 | 2 | 3;
      const text = match[2].replace(/[*_`~]/g, '').trim();
      if (text) {
        headings.push({ id: `h-${i}-${text.toLowerCase().replace(/[^a-z0-9ğüşıöç]+/gi, '-')}`, level, text });
      }
    }
  }
  return headings;
}

export function estimateReadingMinutes(markdown: string): number {
  const clean = (markdown || '').trim();
  if (!clean) return 1;
  const words = clean.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}
