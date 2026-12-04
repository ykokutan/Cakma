import type { LiveCaptionEntry } from './liveCaptionHelpers';

const MAX_CAPTIONS_PER_CHANNEL = 500;
const buffers = new Map<string, LiveCaptionEntry[]>();

export function pushLiveCaptionEntry(channelId: string, entry: LiveCaptionEntry): void {
  const key = String(channelId || '').trim();
  if (!key || !entry?.id || !entry.text?.trim()) return;

  const list = buffers.get(key) || [];
  const existingIdx = list.findIndex((item) => item.id === entry.id);
  if (existingIdx >= 0) {
    list[existingIdx] = { ...list[existingIdx], ...entry };
  } else {
    list.push(entry);
    if (list.length > MAX_CAPTIONS_PER_CHANNEL) {
      list.splice(0, list.length - MAX_CAPTIONS_PER_CHANNEL);
    }
  }
  buffers.set(key, list);
}

export function getLiveCaptionEntries(channelId: string): LiveCaptionEntry[] {
  const key = String(channelId || '').trim();
  return [...(buffers.get(key) || [])];
}

export function getLiveCaptionCount(channelId: string): number {
  const key = String(channelId || '').trim();
  return buffers.get(key)?.length ?? 0;
}

export function getLiveCaptionTranscript(channelId: string): string {
  const entries = getLiveCaptionEntries(channelId);
  if (entries.length === 0) return '';
  return entries
    .map((e) => {
      const text = e.translatedText ? `${e.text} (${e.translatedText})` : e.text;
      return `[${e.time}] ${e.author}: ${text}`;
    })
    .join('\n');
}

export function clearLiveCaptionBuffer(channelId: string): void {
  const key = String(channelId || '').trim();
  if (!key) return;
  buffers.delete(key);
}
