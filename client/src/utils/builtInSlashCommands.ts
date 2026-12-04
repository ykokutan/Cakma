export interface BuiltInEmojiShortcode {
  name: string;
  emoji: string;
}

export const BUILT_IN_EMOJI_SHORTCODES: BuiltInEmojiShortcode[] = [
  { name: 'fire', emoji: '🔥' },
  { name: 'kalp', emoji: '❤️' },
  { name: 'ok', emoji: '👌' },
  { name: 'gg', emoji: '🎮' },
  { name: 'alkis', emoji: '👏' },
  { name: 'gul', emoji: '😂' },
  { name: 'roket', emoji: '🚀' },
  { name: 'yildiz', emoji: '⭐' },
  { name: 'uyari', emoji: '⚠️' },
  { name: 'tik', emoji: '✅' },
  { name: 'goz', emoji: '👀' },
  { name: 'parti', emoji: '🎉' },
  { name: 'kahve', emoji: '☕' },
  { name: 'muzik', emoji: '🎵' },
  { name: 'kupa', emoji: '🏆' },
  { name: 'pasta', emoji: '🎂' },
  { name: 'selam', emoji: '👋' },
  { name: 'dusun', emoji: '🤔' },
  { name: 'basari', emoji: '💯' },
  { name: 'simsek', emoji: '⚡' },
];

const TRAILING_BUILTIN_EMOJI_RE = /(?:^|\s):([a-zA-Z0-9_-]{2,24})$/;

export function findBuiltInEmojiMatches(
  inputText: string,
  limit = 8
): BuiltInEmojiShortcode[] {
  if (!inputText) return [];
  const match = inputText.match(TRAILING_BUILTIN_EMOJI_RE);
  if (!match) return [];
  const partial = match[1].toLowerCase();
  const startsWith: BuiltInEmojiShortcode[] = [];
  const includes: BuiltInEmojiShortcode[] = [];
  for (const item of BUILT_IN_EMOJI_SHORTCODES) {
    if (item.name.startsWith(partial)) {
      startsWith.push(item);
    } else if (item.name.includes(partial)) {
      includes.push(item);
    }
  }
  return [...startsWith, ...includes].slice(0, Math.max(1, limit));
}

export function applyBuiltInEmojiAutocomplete(inputText: string, emojiChar: string): string {
  const match = inputText.match(TRAILING_BUILTIN_EMOJI_RE);
  if (!match || match.index === undefined) {
    return `${inputText}${emojiChar} `;
  }
  const hasLeadingSpace = match[0].startsWith(' ') || /\s/.test(match[0][0] || '');
  const prefix = inputText.slice(0, match.index) + (hasLeadingSpace ? match[0][0] : '');
  return `${prefix}${emojiChar} `;
}

export function parseReminderDurationMs(token: string): number | null {
  const raw = String(token || '').trim().toLowerCase();
  const match = raw.match(/^(\d+)(sn|s|dk|m|sa|h|g|d)$/);
  if (!match) return null;
  const amount = parseInt(match[1], 10);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = match[2];
  const multiplier =
    unit === 'sn' || unit === 's'
      ? 1000
      : unit === 'sa' || unit === 'h'
      ? 3600 * 1000
      : unit === 'g' || unit === 'd'
      ? 24 * 3600 * 1000
      : 60 * 1000;
  const delayMs = amount * multiplier;
  if (delayMs < 5000 || delayMs > 30 * 24 * 3600 * 1000) return null;
  return delayMs;
}

export function executeDiceRollCommand(arg?: string, rng: () => number = Math.random): string {
  const raw = String(arg || '').trim().toLowerCase();
  if (!raw) {
    const roll = Math.floor(rng() * 6) + 1;
    return `🎲 **Zar Attı (1d6):** ${roll} geldi!`;
  }
  const ndm = raw.match(/^(\d{1,2})d(\d{1,4})$/);
  if (!ndm) {
    const roll = Math.floor(rng() * 6) + 1;
    return `🎲 **Zar Attı (1d6):** ${roll} geldi!`;
  }
  const count = Math.max(1, Math.min(20, parseInt(ndm[1], 10) || 1));
  const sides = Math.max(2, Math.min(1000, parseInt(ndm[2], 10) || 6));
  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(Math.floor(rng() * sides) + 1);
  }
  const sum = rolls.reduce((a, b) => a + b, 0);
  if (count === 1) {
    return `🎲 **Zar Attı (1d${sides}):** ${sum} geldi!`;
  }
  return `🎲 **Zar Attı (${count}d${sides}):** [${rolls.join(', ')}] → Toplam **${sum}**!`;
}
