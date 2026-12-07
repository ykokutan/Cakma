import tr from './i18n/tr';
import { LANGUAGE_OPTIONS, type AppLanguage, type TranslationDict } from './i18n/types';

export { LANGUAGE_OPTIONS, type AppLanguage, type TranslationDict };

const loadedDicts: Partial<Record<AppLanguage, TranslationDict>> = {
  tr,
};

const inFlightLoads = new Map<AppLanguage, Promise<TranslationDict>>();
const loadListeners = new Set<(lang: AppLanguage) => void>();

const LOCALE_LOADERS: Record<Exclude<AppLanguage, 'tr'>, () => Promise<{ default: TranslationDict }>> = {
  en: () => import('./i18n/en'),
  de: () => import('./i18n/de'),
  ru: () => import('./i18n/ru'),
  fr: () => import('./i18n/fr'),
};

function notifyLoaded(lang: AppLanguage): void {
  loadListeners.forEach((cb) => {
    try {
      cb(lang);
    } catch {}
  });
}

export function isLanguageLoaded(lang: AppLanguage): boolean {
  return Boolean(loadedDicts[lang]);
}

export function subscribeLanguageLoaded(listener: (lang: AppLanguage) => void): () => void {
  loadListeners.add(listener);
  return () => {
    loadListeners.delete(listener);
  };
}

export async function ensureLanguageLoaded(lang: AppLanguage): Promise<TranslationDict> {
  const existing = loadedDicts[lang];
  if (existing) return existing;

  const inflight = inFlightLoads.get(lang);
  if (inflight) return inflight;

  const loader = LOCALE_LOADERS[lang as Exclude<AppLanguage, 'tr'>];
  if (!loader) return tr;

  const promise = loader()
    .then((mod) => {
      const dict = mod.default;
      loadedDicts[lang] = dict;
      inFlightLoads.delete(lang);
      notifyLoaded(lang);
      return dict;
    })
    .catch(() => {
      inFlightLoads.delete(lang);
      return tr;
    });

  inFlightLoads.set(lang, promise);
  return promise;
}

export async function loadAllLanguages(): Promise<void> {
  await Promise.all((['en', 'de', 'ru', 'fr'] as const).map((lang) => ensureLanguageLoaded(lang)));
}

export function getDictionaryKeys(lang: AppLanguage): string[] {
  return Object.keys(loadedDicts[lang] || {});
}

export function t(lang: AppLanguage, key: string): string {
  if (lang !== 'tr' && !loadedDicts[lang]) {
    void ensureLanguageLoaded(lang);
  }
  return loadedDicts[lang]?.[key] || loadedDicts.tr?.[key] || key;
}
