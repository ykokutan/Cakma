import type { Channel } from '../types';

export interface EmojiGroup {
  label: string;
  emojis: string[];
}

export const CHAT_EMOJI_GROUPS: EmojiGroup[] = [
  { label: 'Popüler', emojis: ['😊', '😂', '❤️', '🔥', '👍', '🎉', '🙌', '😎', '🤔', '👀', '💀', '💯'] },
  { label: 'İfadeler', emojis: ['😁', '😅', '🤣', '😍', '🥰', '🤩', '🥳', '😭', '😡', '🤯', '😴', '🙏'] },
  { label: 'Oyun & Teknoloji', emojis: ['🎮', '🎧', '🎤', '💻', '🚀', '⚡', '🏆', '🥇', '💎', '🛡️', '⚔️', '🎲'] },
];

export interface ChannelAutocompleteResult {
  query: string;
  matches: Channel[];
}

const CHANNEL_QUERY_RE = /(?:^|\s)#([a-zA-Z0-9_ğüşıöçĞÜŞİÖÇ-]*)$/;

export function findChannelAutocompleteMatches(
  inputText: string,
  channels: Channel[] | undefined,
  limit = 6
): ChannelAutocompleteResult | null {
  if (!channels || channels.length === 0) return null;
  const match = inputText.match(CHANNEL_QUERY_RE);
  if (!match) return null;
  const query = match[1].toLowerCase();
  const matches = channels
    .filter((ch) => !query || ch.name.toLowerCase().includes(query))
    .slice(0, limit);
  if (matches.length === 0) return null;
  return { query, matches };
}

export function applyChannelAutocomplete(inputText: string, channelName: string): string {
  const match = inputText.match(CHANNEL_QUERY_RE);
  if (!match) return inputText;
  const cutIdx = inputText.length - match[1].length - 1;
  return `${inputText.slice(0, cutIdx)}#${channelName} `;
}
