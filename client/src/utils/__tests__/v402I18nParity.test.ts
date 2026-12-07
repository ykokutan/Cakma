import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('v4.0.2 5-Language i18n Key Parity', () => {
  it('ensures tr, en, de, ru, and fr dictionaries contain 100% identical non-empty keys', () => {
    const filePath = path.resolve(__dirname, '../i18n.ts');
    const src = fs.readFileSync(filePath, 'utf-8');
    const langs = ['tr', 'en', 'de', 'ru', 'fr'] as const;
    const keysByLang: Record<string, Set<string>> = {};

    for (let i = 0; i < langs.length; i++) {
      const start = src.indexOf(`  ${langs[i]}: {`);
      expect(start).toBeGreaterThan(-1);
      const end =
        i < langs.length - 1 ? src.indexOf(`  ${langs[i + 1]}: {`, start) : src.indexOf('\n};', start);
      const slice = src.slice(start + 10, end);
      const matches = [...slice.matchAll(/^\s{4}([a-zA-Z0-9_]+):\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/gm)];
      const map = new Set<string>();
      for (const m of matches) {
        const val = m[2] ?? m[3] ?? '';
        expect(val.length).toBeGreaterThan(0);
        map.add(m[1]);
      }
      keysByLang[langs[i]] = map;
    }

    const baseKeys = [...keysByLang.tr].sort();
    expect(baseKeys.length).toBeGreaterThanOrEqual(240);
    for (const lang of langs) {
      expect([...keysByLang[lang]].sort()).toEqual(baseKeys);
    }
  });
});
