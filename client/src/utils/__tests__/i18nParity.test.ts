import { describe, expect, it, vi } from 'vitest';
import tr from '../i18n/tr';
import en from '../i18n/en';
import de from '../i18n/de';
import ru from '../i18n/ru';
import fr from '../i18n/fr';
import {
  ensureLanguageLoaded,
  isLanguageLoaded,
  subscribeLanguageLoaded,
  t,
} from '../i18n';

describe('v4.0.5 modular lazy i18n loader & localization parity', () => {
  it('keeps Turkish synchronously available on initial boot', () => {
    expect(isLanguageLoaded('tr')).toBe(true);
    expect(t('tr', 'notifHistoryTitle')).toBe('Bildirim Geçmişi');
    expect(t('tr', 'composerPlusLabel')).toBe('Ekle ve Araçlar');
  });

  it('lazy-loads en, de, ru, fr locale modules and notifies subscribers', async () => {
    const listener = vi.fn();
    const unsub = subscribeLanguageLoaded(listener);
    try {
      const [enDict, deDict, ruDict, frDict] = await Promise.all([
        ensureLanguageLoaded('en'),
        ensureLanguageLoaded('de'),
        ensureLanguageLoaded('ru'),
        ensureLanguageLoaded('fr'),
      ]);
      expect(enDict).toEqual(en);
      expect(deDict).toEqual(de);
      expect(ruDict).toEqual(ru);
      expect(frDict).toEqual(fr);
      expect(isLanguageLoaded('en')).toBe(true);
      expect(isLanguageLoaded('de')).toBe(true);
      expect(isLanguageLoaded('ru')).toBe(true);
      expect(isLanguageLoaded('fr')).toBe(true);
      expect(t('en', 'notifHistoryTitle')).toBe('Notification History');
      expect(t('de', 'forumViewCard')).toBe('Karten');
      expect(t('ru', 'composerStartPoll')).toBe('Создать опрос');
      expect(t('fr', 'hubDiscoverTab')).toBe('Découvrir');
    } finally {
      unsub();
    }
  });

  it('ensures every new v4.0.5 UI chrome key exists in all 5 locales', () => {
    const dicts = [tr, en, de, ru, fr];
    const newKeys = [
      'prevChannelLabel',
      'nextChannelLabel',
      'notifHistoryTitle',
      'notifHistorySubtitle',
      'notifFilterAll',
      'notifFilterSuccess',
      'notifFilterAlerts',
      'clearBtn',
      'quickSwitcherPlaceholder',
      'forumViewCard',
      'forumViewList',
      'composerPlusLabel',
      'composerFileMedia',
      'composerScreenshot',
      'composerGifSearch',
      'composerStartPoll',
      'composerFindTeam',
      'settingsMediaGamingGroup',
      'settingsAudioDspTab',
      'settingsGamingShortcutsTab',
      'settingsChatNotifTab',
      'hubDiscoverTab',
      'hubCreateTab',
      'hubInviteTab',
      'hubDedicatedTab',
      'hubGuideTab',
      'memberSearchPlaceholder',
    ];
    for (const dict of dicts) {
      for (const k of newKeys) {
        expect(typeof dict[k]).toBe('string');
        expect(dict[k].trim().length).toBeGreaterThan(0);
      }
    }
  });
});
