import { describe, expect, it } from 'vitest';
import { parseSocialContentTokens } from '../socialApi';

describe('v5.0.0 Social Helpers (parseSocialContentTokens)', () => {
  it('tokenizes hashtags (including Turkish characters), mentions, and plain text', () => {
    const tokens = parseSocialContentTokens(
      'Selam @Efe_99! Yeni #çakma5 ve #GüzelGüncelleme yayında harika!'
    );

    expect(tokens.some((tok) => tok.type === 'mention' && tok.username === 'Efe_99' && tok.raw === '@Efe_99')).toBe(true);
    expect(tokens.some((tok) => tok.type === 'hashtag' && tok.tag === 'çakma5' && tok.raw === '#çakma5')).toBe(true);
    expect(
      tokens.some((tok) => tok.type === 'hashtag' && tok.tag === 'güzelgüncelleme' && tok.raw === '#GüzelGüncelleme')
    ).toBe(true);
    expect(tokens.some((tok) => tok.type === 'text' && tok.value.includes('Selam'))).toBe(true);
  });

  it('returns empty array for empty content and plain text token when no special tokens exist', () => {
    expect(parseSocialContentTokens('')).toEqual([]);
    expect(parseSocialContentTokens('Sadece düz bir metin.')).toEqual([
      { type: 'text', value: 'Sadece düz bir metin.' },
    ]);
  });
});
