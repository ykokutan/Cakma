export type MarkdownFormatAction = 'bold' | 'italic' | 'code' | 'spoiler' | 'quote' | 'link';

export interface MarkdownFormatResult {
  nextText: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
}

export function applyMarkdownFormat(
  text: string,
  start: number,
  end: number,
  action: MarkdownFormatAction
): MarkdownFormatResult {
  const safeStart = Math.max(0, Math.min(text.length, start));
  const safeEnd = Math.max(safeStart, Math.min(text.length, end));
  const selected = text.slice(safeStart, safeEnd);
  const before = text.slice(0, safeStart);
  const after = text.slice(safeEnd);

  if (action === 'bold') {
    const wrapped = `**${selected || 'kalın'}**`;
    return {
      nextText: `${before}${wrapped}${after}`,
      nextSelectionStart: safeStart + 2,
      nextSelectionEnd: safeStart + wrapped.length - 2,
    };
  }

  if (action === 'italic') {
    const wrapped = `*${selected || 'italik'}*`;
    return {
      nextText: `${before}${wrapped}${after}`,
      nextSelectionStart: safeStart + 1,
      nextSelectionEnd: safeStart + wrapped.length - 1,
    };
  }

  if (action === 'code') {
    const isMultiLine = selected.includes('\n');
    const wrapped = isMultiLine ? `\`\`\`\n${selected}\n\`\`\`` : `\`${selected || 'kod'}\``;
    const pad = isMultiLine ? 4 : 1;
    return {
      nextText: `${before}${wrapped}${after}`,
      nextSelectionStart: safeStart + pad,
      nextSelectionEnd: safeStart + wrapped.length - pad,
    };
  }

  if (action === 'spoiler') {
    const wrapped = `||${selected || 'spoiler'}||`;
    return {
      nextText: `${before}${wrapped}${after}`,
      nextSelectionStart: safeStart + 2,
      nextSelectionEnd: safeStart + wrapped.length - 2,
    };
  }

  if (action === 'quote') {
    const inner = (selected || 'alıntı')
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    return {
      nextText: `${before}${inner}${after}`,
      nextSelectionStart: safeStart,
      nextSelectionEnd: safeStart + inner.length,
    };
  }

  // link
  const label = selected || 'bağlantı';
  const wrapped = `[${label}](https://)`;
  return {
    nextText: `${before}${wrapped}${after}`,
    nextSelectionStart: safeStart + label.length + 3,
    nextSelectionEnd: safeStart + wrapped.length - 1,
  };
}

export interface BentoTileLayout {
  visibleCount: number;
  overflowCount: number;
  gridClass: string;
  tileClasses: string[];
}

export function resolveBentoGridLayout(totalCount: number): BentoTileLayout {
  if (totalCount <= 0) {
    return { visibleCount: 0, overflowCount: 0, gridClass: '', tileClasses: [] };
  }
  if (totalCount === 1) {
    return {
      visibleCount: 1,
      overflowCount: 0,
      gridClass: 'grid grid-cols-1',
      tileClasses: ['col-span-1 max-h-72'],
    };
  }
  if (totalCount === 2) {
    return {
      visibleCount: 2,
      overflowCount: 0,
      gridClass: 'grid grid-cols-2 gap-1.5',
      tileClasses: ['h-40 sm:h-48', 'h-40 sm:h-48'],
    };
  }
  if (totalCount === 3) {
    return {
      visibleCount: 3,
      overflowCount: 0,
      gridClass: 'grid grid-cols-2 gap-1.5',
      tileClasses: ['row-span-2 h-60 sm:h-64', 'h-[117px] sm:h-[125px]', 'h-[117px] sm:h-[125px]'],
    };
  }
  return {
    visibleCount: 4,
    overflowCount: Math.max(0, totalCount - 4),
    gridClass: 'grid grid-cols-2 gap-1.5',
    tileClasses: ['h-32 sm:h-36', 'h-32 sm:h-36', 'h-32 sm:h-36', 'h-32 sm:h-36'],
  };
}

export function reorderArray<T>(items: readonly T[], fromIdx: number, toIdx: number): T[] {
  if (
    fromIdx === toIdx ||
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= items.length ||
    toIdx >= items.length
  ) {
    return [...items];
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

export function isSpoilerAttachment(att: { name?: string; spoiler?: boolean }): boolean {
  if (att.spoiler) return true;
  return Boolean(att.name && /^SPOILER_/i.test(att.name));
}
