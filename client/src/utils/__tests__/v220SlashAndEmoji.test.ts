import { describe, expect, it } from 'vitest';
import {
  applyBuiltInEmojiAutocomplete,
  executeDiceRollCommand,
  findBuiltInEmojiMatches,
  parseReminderDurationMs,
} from '../builtInSlashCommands';
import { matchesSmartSearch, parseSmartSearchQuery } from '../chatExportAndFilters';
import type { Message } from '../../types';

describe('v2.2.0 Built-in Slash Commands, Emoji Autocomplete & Transcript Search', () => {
  it('parses Turkish and English reminder durations including days', () => {
    expect(parseReminderDurationMs('10sn')).toBe(10_000);
    expect(parseReminderDurationMs('15dk')).toBe(15 * 60_000);
    expect(parseReminderDurationMs('2sa')).toBe(2 * 3600_000);
    expect(parseReminderDurationMs('1g')).toBe(24 * 3600_000);
    expect(parseReminderDurationMs('3d')).toBe(3 * 24 * 3600_000);
    expect(parseReminderDurationMs('2sn')).toBeNull(); // < 5s rejected
    expect(parseReminderDurationMs('bad')).toBeNull();
  });

  it('rolls single and NdM dice accurately', () => {
    const fixedZero = () => 0;
    expect(executeDiceRollCommand(undefined, fixedZero)).toContain('(1d6):** 1 geldi!');
    expect(executeDiceRollCommand('3d20', fixedZero)).toContain('(3d20):** [1, 1, 1] → Toplam **3**');
  });

  it('matches built-in emoji shortcodes and replaces trailing query cleanly', () => {
    const matches = findBuiltInEmojiMatches('selam :fir');
    expect(matches.some((m) => m.name === 'fire' && m.emoji === '🔥')).toBe(true);
    expect(applyBuiltInEmojiAutocomplete('selam :fir', '🔥')).toBe('selam 🔥 ');
  });

  it('matches voice message transcripts in client smart search', () => {
    const msg: Message = {
      id: 'm1',
      serverId: 's1',
      channelId: 'c1',
      author: { id: 'u1', username: 'yusuf', avatar: '🎤' },
      content: '🎤 Sesli Mesaj',
      timestamp: '10:00',
      transcript: 'Sunucu bakımı gece ikiye ertelendi.',
    };
    expect(matchesSmartSearch(msg, parseSmartSearchQuery('ertelendi'))).toBe(true);
    expect(matchesSmartSearch(msg, parseSmartSearchQuery('bulunmayan'))).toBe(false);
  });
});
