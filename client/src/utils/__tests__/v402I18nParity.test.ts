import { describe, expect, it } from 'vitest';
import tr from '../i18n/tr';
import en from '../i18n/en';
import de from '../i18n/de';
import ru from '../i18n/ru';
import fr from '../i18n/fr';
import type { AppLanguage, TranslationDict } from '../i18n/types';

const DICTS: Record<AppLanguage, TranslationDict> = { tr, en, de, ru, fr };

describe('v4.0.2 5-Language i18n Key Parity', () => {
  it('ensures tr, en, de, ru, and fr dictionaries contain 100% identical non-empty keys', () => {
    const langs: AppLanguage[] = ['tr', 'en', 'de', 'ru', 'fr'];
    const baseKeys = Object.keys(tr).sort();
    expect(baseKeys.length).toBeGreaterThanOrEqual(270);

    for (const lang of langs) {
      const dict = DICTS[lang];
      const keys = Object.keys(dict).sort();
      expect(keys).toEqual(baseKeys);
      for (const k of keys) {
        expect(typeof dict[k]).toBe('string');
        expect(dict[k].trim().length).toBeGreaterThan(0);
      }
    }
  });
});
