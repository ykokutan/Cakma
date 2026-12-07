export type AppLanguage = 'tr' | 'en' | 'de' | 'ru' | 'fr';

export type TranslationDict = Record<string, string>;

export const LANGUAGE_OPTIONS: Array<{ id: AppLanguage; label: string; native: string; flag: string }> = [
  { id: 'tr', label: 'Turkish', native: 'Türkçe', flag: '🇹🇷' },
  { id: 'en', label: 'English', native: 'English', flag: '🇬🇧' },
  { id: 'de', label: 'German', native: 'Deutsch', flag: '🇩🇪' },
  { id: 'ru', label: 'Russian', native: 'Русский', flag: '🇷🇺' },
  { id: 'fr', label: 'French', native: 'Français', flag: '🇫🇷' },
];
