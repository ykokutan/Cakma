import { describe, it, expect } from 'vitest';
import {
  applyMarkdownFormat,
  isSpoilerAttachment,
  reorderArray,
  resolveBentoGridLayout,
} from '../chatUiHelpers';

describe('v4.0.3 Chat UI Helpers', () => {
  it('applies Markdown formatting around selected text and preserves selection span', () => {
    const bold = applyMarkdownFormat('Merhaba dünya', 8, 13, 'bold');
    expect(bold.nextText).toBe('Merhaba **dünya**');
    expect(bold.nextSelectionStart).toBe(10);
    expect(bold.nextSelectionEnd).toBe(15);

    const spoiler = applyMarkdownFormat('gizli bilgi', 0, 5, 'spoiler');
    expect(spoiler.nextText).toBe('||gizli|| bilgi');

    const code = applyMarkdownFormat('const x = 1;', 0, 12, 'code');
    expect(code.nextText).toBe('`const x = 1;`');

    const quote = applyMarkdownFormat('satir1\nsatir2', 0, 13, 'quote');
    expect(quote.nextText).toBe('> satir1\n> satir2');

    const link = applyMarkdownFormat('buraya', 0, 6, 'link');
    expect(link.nextText).toBe('[buraya](https://)');
  });

  it('computes Bento media layouts cleanly for 1, 2, 3, 4, and 5+ images', () => {
    expect(resolveBentoGridLayout(1).visibleCount).toBe(1);
    expect(resolveBentoGridLayout(2).gridClass).toContain('grid-cols-2');
    const three = resolveBentoGridLayout(3);
    expect(three.tileClasses[0]).toContain('row-span-2');
    const five = resolveBentoGridLayout(5);
    expect(five.visibleCount).toBe(4);
    expect(five.overflowCount).toBe(1);
  });

  it('reorders arrays safely and detects SPOILER_ attachments', () => {
    expect(reorderArray(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(reorderArray(['a', 'b'], -1, 1)).toEqual(['a', 'b']);

    expect(isSpoilerAttachment({ name: 'photo.png', spoiler: false })).toBe(false);
    expect(isSpoilerAttachment({ name: 'photo.png', spoiler: true })).toBe(true);
    expect(isSpoilerAttachment({ name: 'SPOILER_secret.png' })).toBe(true);
  });
});
