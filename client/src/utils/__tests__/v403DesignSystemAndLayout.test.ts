import { describe, it, expect, beforeEach } from 'vitest';
import {
  clampSidebarWidth,
  clampMemberListWidth,
  DEFAULT_CHANNEL_SIDEBAR_WIDTH,
  DEFAULT_MEMBER_LIST_WIDTH,
  MAX_CHANNEL_SIDEBAR_WIDTH,
  MIN_CHANNEL_SIDEBAR_WIDTH,
  MAX_MEMBER_LIST_WIDTH,
  MIN_MEMBER_LIST_WIDTH,
  loadFavoriteChannels,
  toggleFavoriteChannel,
  loadVoiceStageMode,
  saveVoiceStageMode,
  loadQuickReactions,
  recordQuickReaction,
  resolveEffectiveThemeMode,
} from '../uiLayoutPrefs';
import { LIGHT_THEMES } from '../../context/socketContextTypes';

describe('v4.0.3 Design System & Layout Prefs', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => {
          store.clear();
        },
      },
    });
  });

  it('clamps channel sidebar and member list widths safely within desktop bounds', () => {
    expect(clampSidebarWidth(120)).toBe(MIN_CHANNEL_SIDEBAR_WIDTH);
    expect(clampSidebarWidth(600)).toBe(MAX_CHANNEL_SIDEBAR_WIDTH);
    expect(clampSidebarWidth(Number.NaN)).toBe(DEFAULT_CHANNEL_SIDEBAR_WIDTH);
    expect(clampSidebarWidth(312.6)).toBe(313);

    expect(clampMemberListWidth(90)).toBe(MIN_MEMBER_LIST_WIDTH);
    expect(clampMemberListWidth(500)).toBe(MAX_MEMBER_LIST_WIDTH);
    expect(clampMemberListWidth(Number.NaN)).toBe(DEFAULT_MEMBER_LIST_WIDTH);
    expect(clampMemberListWidth(280)).toBe(280);
  });

  it('toggles favorite channels per server and persists cleanly', () => {
    expect(loadFavoriteChannels('srv-1')).toEqual([]);
    const afterAdd = toggleFavoriteChannel('srv-1', 'ch-general');
    expect(afterAdd).toEqual(['ch-general']);
    expect(loadFavoriteChannels('srv-1')).toEqual(['ch-general']);
    expect(loadFavoriteChannels('srv-2')).toEqual([]);

    const afterRemove = toggleFavoriteChannel('srv-1', 'ch-general');
    expect(afterRemove).toEqual([]);
    expect(loadFavoriteChannels('srv-1')).toEqual([]);
  });

  it('persists voice stage layout modes and tracks quick reactions LRU top-3', () => {
    expect(loadVoiceStageMode()).toBe('spotlight');
    saveVoiceStageMode('filmstrip');
    expect(loadVoiceStageMode()).toBe('filmstrip');
    saveVoiceStageMode('gallery');
    expect(loadVoiceStageMode()).toBe('gallery');

    expect(loadQuickReactions()).toEqual(['👍', '❤️', '😂']);
    const next = recordQuickReaction('🔥');
    expect(next).toEqual(['🔥', '👍', '❤️']);
    expect(loadQuickReactions()).toEqual(['🔥', '👍', '❤️']);
  });

  it('resolves auto system theme mode dynamically against OS dark preference', () => {
    expect(resolveEffectiveThemeMode('system', 'dark', LIGHT_THEMES, true)).toBe('dark');
    expect(resolveEffectiveThemeMode('system', 'dark', LIGHT_THEMES, false)).toBe('light');
    expect(resolveEffectiveThemeMode('pearl-white', 'dark', LIGHT_THEMES, true)).toBe('light');
    expect(resolveEffectiveThemeMode('vision-dark', 'light', LIGHT_THEMES, false)).toBe('dark');
    expect(resolveEffectiveThemeMode('custom', 'light', LIGHT_THEMES, true)).toBe('light');
  });
});
