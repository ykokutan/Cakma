import type { ServerOnboardingConfig } from '../types.js';

export interface EditHistoryEntry {
  content: string;
  editedAt: string;
}

export function parseFlexibleTimestampMs(raw?: string | null): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const trDateMatch = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(trimmed);
  if (trDateMatch) {
    const dd = Number(trDateMatch[1]);
    const mm = Number(trDateMatch[2]);
    const yyyy = Number(trDateMatch[3]);
    const ms = new Date(yyyy, mm - 1, dd).getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

export function canExchangeReadReceipt(
  senderPref?: boolean,
  readerPref?: boolean
): boolean {
  return senderPref !== false && readerPref !== false;
}

export function evaluateMemberScreeningGate(opts: {
  isOwnerOrAdmin: boolean;
  onboarding?: ServerOnboardingConfig | null;
  memberJoinedAtIso?: string | null;
  rulesAccepted: boolean;
  accountCreatedAtIso?: string | null;
  content: string;
  nowMs?: number;
}): {
  allowed: boolean;
  reason?: string;
  code?: 'RULES_REQUIRED' | 'ACCOUNT_AGE' | 'NEW_MEMBER_LINKS';
} {
  if (opts.isOwnerOrAdmin || !opts.onboarding?.enabled) {
    return { allowed: true };
  }
  const now = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  if (opts.onboarding.requireRulesAccept && !opts.rulesAccepted) {
    return {
      allowed: false,
      code: 'RULES_REQUIRED',
      reason: 'Mesaj göndermeden önce sunucu kurallarını onaylamalısınız.',
    };
  }
  const minAgeMin = Number(opts.onboarding.minAccountAgeMinutes || 0);
  if (minAgeMin > 0 && opts.accountCreatedAtIso) {
    const createdMs = parseFlexibleTimestampMs(opts.accountCreatedAtIso);
    if (createdMs !== null) {
      const ageMin = (now - createdMs) / 60_000;
      if (ageMin < minAgeMin) {
        const remaining = Math.max(1, Math.ceil(minAgeMin - ageMin));
        return {
          allowed: false,
          code: 'ACCOUNT_AGE',
          reason: `Bu sunucuda mesaj gönderebilmek için hesabınızın en az ${minAgeMin} dakika önce oluşturulmuş olması gerekir (kalan: ~${remaining} dk).`,
        };
      }
    }
  }
  const blockLinksMin = Number(opts.onboarding.blockLinksForNewMembersMinutes || 0);
  if (blockLinksMin > 0 && /(https?:\/\/|discord\.gg\/|www\.)/i.test(opts.content || '')) {
    const joinedMs = parseFlexibleTimestampMs(opts.memberJoinedAtIso);
    if (joinedMs !== null && (now - joinedMs) / 60_000 < blockLinksMin) {
      return {
        allowed: false,
        code: 'NEW_MEMBER_LINKS',
        reason: `Yeni üyeler ilk ${blockLinksMin} dakika boyunca harici bağlantı paylaşamaz.`,
      };
    }
  }
  return { allowed: true };
}

export function clampTtlSeconds(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === 0 || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.min(604_800, Math.max(30, Math.round(num)));
}

export function appendBoundedEditHistory(
  existing: EditHistoryEntry[] | undefined,
  previousContent: string,
  editedAtIso: string,
  maxEntries = 5
): EditHistoryEntry[] {
  const list = Array.isArray(existing) ? existing.slice() : [];
  list.push({
    content: String(previousContent || ''),
    editedAt: String(editedAtIso || new Date().toISOString()),
  });
  const cap = Math.max(1, Math.floor(maxEntries));
  return list.length > cap ? list.slice(list.length - cap) : list;
}
