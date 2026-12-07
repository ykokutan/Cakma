import crypto from 'crypto';
import type { DedicatedMessage, DedicatedMessageAttachment } from './types.js';

export interface DedicatedLfgParticipant {
  username: string;
  avatar: string;
  joinedAt: string;
}

export interface DedicatedLfgPostData {
  id: string;
  game: string;
  title: string;
  rankOrNote?: string;
  maxSlots: number;
  voiceChannelId?: string | null;
  voiceChannelName?: string;
  creatorUsername: string;
  closed: boolean;
  createdAt: string;
  participants: DedicatedLfgParticipant[];
}

export interface DedicatedAntiRaidConfig {
  enabled: boolean;
  maxJoinsInWindow: number;
  windowSeconds: number;
  lockdownDurationMinutes: number;
}

export const DEFAULT_DEDICATED_ANTI_RAID: DedicatedAntiRaidConfig = {
  enabled: false,
  maxJoinsInWindow: 6,
  windowSeconds: 60,
  lockdownDurationMinutes: 15,
};

export function normalizeDedicatedAntiRaidConfig(
  raw?: Partial<DedicatedAntiRaidConfig> | Record<string, unknown>
): DedicatedAntiRaidConfig {
  const r = (raw || {}) as Record<string, unknown>;
  const maxJoins = Number(r.maxJoinsInWindow);
  const winSec = Number(r.windowSeconds);
  const lockMin = Number(r.lockdownDurationMinutes);
  return {
    enabled: Boolean(r.enabled),
    maxJoinsInWindow: Number.isFinite(maxJoins) ? Math.min(50, Math.max(2, Math.floor(maxJoins))) : 6,
    windowSeconds: Number.isFinite(winSec) ? Math.min(600, Math.max(10, Math.floor(winSec))) : 60,
    lockdownDurationMinutes: Number.isFinite(lockMin) ? Math.min(1440, Math.max(1, Math.floor(lockMin))) : 15,
  };
}

export class DedicatedAntiRaidTracker {
  private readonly joins: number[] = [];

  recordJoinAndCheck(
    config: DedicatedAntiRaidConfig,
    nowMs = Date.now()
  ): { triggered: boolean; recentCount: number; lockdownUntil: number | null } {
    if (!config.enabled) return { triggered: false, recentCount: 0, lockdownUntil: null };
    const cutoff = nowMs - config.windowSeconds * 1000;
    while (this.joins.length > 0 && this.joins[0] < cutoff) {
      this.joins.shift();
    }
    this.joins.push(nowMs);
    if (this.joins.length >= config.maxJoinsInWindow) {
      const lockdownUntil = nowMs + config.lockdownDurationMinutes * 60_000;
      return { triggered: true, recentCount: this.joins.length, lockdownUntil };
    }
    return { triggered: false, recentCount: this.joins.length, lockdownUntil: null };
  }
}

export function createDedicatedLfgData(input: {
  game: string;
  title: string;
  rankOrNote?: string;
  maxSlots?: number;
  voiceChannelId?: string | null;
  voiceChannelName?: string;
  creatorUsername: string;
  creatorAvatar?: string;
}): DedicatedLfgPostData | null {
  const cleanGame = String(input.game || '').trim().slice(0, 64);
  const cleanTitle = String(input.title || '').trim().slice(0, 120);
  if (!cleanGame || !cleanTitle || !input.creatorUsername) return null;
  const maxSlotsRaw = Number(input.maxSlots);
  const maxSlots = Number.isFinite(maxSlotsRaw) ? Math.min(20, Math.max(2, Math.floor(maxSlotsRaw))) : 5;
  const cleanNote = input.rankOrNote ? String(input.rankOrNote).trim().slice(0, 80) : undefined;
  const nowIso = new Date().toISOString();
  return {
    id: `lfg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    game: cleanGame,
    title: cleanTitle,
    ...(cleanNote ? { rankOrNote: cleanNote } : {}),
    maxSlots,
    voiceChannelId: input.voiceChannelId || null,
    ...(input.voiceChannelName ? { voiceChannelName: String(input.voiceChannelName).slice(0, 48) } : {}),
    creatorUsername: input.creatorUsername,
    closed: false,
    createdAt: nowIso,
    participants: [
      {
        username: input.creatorUsername,
        avatar: input.creatorAvatar || '🎮',
        joinedAt: nowIso,
      },
    ],
  };
}

export function toggleDedicatedLfgParticipant(
  lfg: DedicatedLfgPostData,
  username: string,
  avatar?: string
): { updated: boolean; reason?: string; lfg: DedicatedLfgPostData } {
  if (lfg.closed) {
    return { updated: false, reason: 'Bu takım arama ilanı kapatılmış.', lfg };
  }
  const lower = username.toLowerCase();
  const existingIdx = lfg.participants.findIndex((p) => p.username.toLowerCase() === lower);
  if (existingIdx !== -1) {
    if (lfg.creatorUsername.toLowerCase() === lower) {
      return { updated: false, reason: 'İlan sahibi kendi kadrosundan ayrılamaz; ilanı kapatabilirsiniz.', lfg };
    }
    return {
      updated: true,
      lfg: { ...lfg, participants: lfg.participants.filter((p) => p.username.toLowerCase() !== lower) },
    };
  }
  if (lfg.participants.length >= lfg.maxSlots) {
    return { updated: false, reason: 'Bu takım kadrosu dolu.', lfg };
  }
  return {
    updated: true,
    lfg: {
      ...lfg,
      participants: [
        ...lfg.participants,
        { username, avatar: avatar || '👤', joinedAt: new Date().toISOString() },
      ],
    },
  };
}

export function clampDedicatedTtlSeconds(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === 0 || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.min(604_800, Math.max(30, Math.round(num)));
}

export function appendDedicatedEditHistory(
  existing: Array<{ content: string; editedAt: string }> | undefined,
  previousContent: string,
  editedAtIso: string,
  maxEntries = 5
): Array<{ content: string; editedAt: string }> {
  const list = Array.isArray(existing) ? existing.slice() : [];
  list.push({ content: String(previousContent || ''), editedAt: String(editedAtIso || new Date().toISOString()) });
  return list.length > maxEntries ? list.slice(list.length - maxEntries) : list;
}

export function sweepDedicatedExpiredMessages(
  messagesMap: Record<string, DedicatedMessage[]>,
  onDeleted: (channelId: string, messageId: string) => void,
  nowMs = Date.now()
): number {
  let purged = 0;
  for (const [channelId, list] of Object.entries(messagesMap)) {
    if (!Array.isArray(list) || list.length === 0) continue;
    const expired: DedicatedMessage[] = [];
    const kept: DedicatedMessage[] = [];
    for (const msg of list) {
      if (msg?.expiresAt) {
        const expMs = Date.parse(msg.expiresAt);
        if (Number.isFinite(expMs) && expMs <= nowMs) {
          expired.push(msg);
          continue;
        }
      }
      kept.push(msg);
    }
    if (expired.length === 0) continue;
    messagesMap[channelId] = kept;
    for (const msg of expired) {
      onDeleted(channelId, msg.id);
    }
    purged += expired.length;
  }
  return purged;
}

const URL_RE = /https?:\/\/[^\s]+/i;
const FENCED_CODE_RE = /```([a-zA-Z0-9_+-]*)\n[\s\S]*?```/g;
const LANG_ALIASES: Record<string, string[]> = {
  js: ['js', 'javascript'],
  javascript: ['js', 'javascript'],
  ts: ['ts', 'typescript'],
  typescript: ['ts', 'typescript'],
  py: ['py', 'python'],
  python: ['py', 'python'],
  rs: ['rs', 'rust'],
  rust: ['rs', 'rust'],
  go: ['go', 'golang'],
  sh: ['sh', 'bash', 'shell'],
  bash: ['sh', 'bash', 'shell'],
};

export function searchDedicatedMessages(
  allMessages: Record<string, DedicatedMessage[]>,
  query: string,
  allowedChannelIds?: Set<string>,
  limit = 50
): Array<{ channelId: string; message: DedicatedMessage }> {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const parts = raw.split(/\s+/).filter(Boolean);
  const textTokens: string[] = [];
  let hasImage = false;
  let hasFile = false;
  let hasLink = false;
  let hasCode = false;
  let hasVideo = false;
  let hasAudio = false;
  let isPinned = false;
  const extensions: string[] = [];
  const codeLanguages: string[] = [];
  let fromUser = '';

  for (const token of parts) {
    const lower = token.toLowerCase();
    if (lower === 'has:image' || lower === 'has:resim') hasImage = true;
    else if (lower === 'has:file' || lower === 'has:dosya') hasFile = true;
    else if (lower === 'has:link') hasLink = true;
    else if (lower === 'has:code' || lower === 'has:kod') hasCode = true;
    else if (lower === 'has:video') hasVideo = true;
    else if (lower === 'has:audio' || lower === 'has:ses' || lower === 'has:voice') hasAudio = true;
    else if (lower === 'is:pinned' || lower === 'is:sabit') isPinned = true;
    else if (lower.startsWith('from:')) fromUser = token.slice(5).replace(/^@/, '').trim().toLowerCase();
    else if (lower.startsWith('ext:')) {
      const ext = lower.slice(4).replace(/^\./, '').trim();
      if (ext && !extensions.includes(ext)) extensions.push(ext);
    } else if (lower.startsWith('lang:')) {
      const lang = lower.slice(5).trim();
      if (lang && !codeLanguages.includes(lang)) codeLanguages.push(lang);
    } else {
      textTokens.push(token);
    }
  }
  const textQuery = textTokens.join(' ').toLowerCase();
  const nowMs = Date.now();
  const hits: Array<{ channelId: string; message: DedicatedMessage }> = [];

  for (const [chId, list] of Object.entries(allMessages)) {
    if (allowedChannelIds && !allowedChannelIds.has(chId)) continue;
    if (!Array.isArray(list)) continue;
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      if (!m) continue;
      if (m.expiresAt) {
        const expMs = Date.parse(m.expiresAt);
        if (Number.isFinite(expMs) && expMs <= nowMs) continue;
      }
      const content = String(m.content || '');
      const atts: DedicatedMessageAttachment[] = Array.isArray(m.attachments) ? m.attachments : [];
      if (isPinned && !m.isPinned) continue;
      if (fromUser && !String(m.author?.username || '').toLowerCase().includes(fromUser)) continue;
      if (hasImage && !atts.some((a) => String(a?.e2ee?.origType || a?.type || '').startsWith('image/'))) continue;
      if (hasVideo && !atts.some((a) => String(a?.e2ee?.origType || a?.type || '').startsWith('video/'))) continue;
      if (hasAudio && !atts.some((a) => String(a?.e2ee?.origType || a?.type || '').startsWith('audio/'))) continue;
      if (hasFile && atts.length === 0) continue;
      if (hasLink && !URL_RE.test(content)) continue;
      if (
        extensions.length > 0 &&
        !extensions.every((reqExt) =>
          atts.some((a) => {
            const n = String(a?.e2ee?.origName || a?.name || '').toLowerCase();
            const dot = n.lastIndexOf('.');
            return dot > 0 && n.slice(dot + 1) === reqExt;
          })
        )
      ) {
        continue;
      }
      if (hasCode || codeLanguages.length > 0) {
        FENCED_CODE_RE.lastIndex = 0;
        const foundLangs: string[] = [];
        let foundBlock = false;
        let match: RegExpExecArray | null;
        while ((match = FENCED_CODE_RE.exec(content)) !== null) {
          foundBlock = true;
          const l = (match[1] || '').trim().toLowerCase();
          if (l) foundLangs.push(l);
        }
        if (!foundBlock) continue;
        if (
          codeLanguages.length > 0 &&
          !codeLanguages.every((req) => (LANG_ALIASES[req] || [req]).some((v) => foundLangs.includes(v)))
        ) {
          continue;
        }
      }
      if (textQuery) {
        const attNames = atts.map((a) => a?.e2ee?.origName || a?.name || '').join(' ');
        const lfgText = m.lfg ? `${m.lfg.game} ${m.lfg.title}` : '';
        const hay = `${m.author?.username || ''} ${content} ${attNames} ${m.forumPost?.title || ''} ${lfgText}`.toLowerCase();
        if (!hay.includes(textQuery)) continue;
      }
      hits.push({ channelId: chId, message: m });
      if (hits.length >= limit) return hits;
    }
  }
  return hits;
}
