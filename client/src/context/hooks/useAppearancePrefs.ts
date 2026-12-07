import { useCallback, useEffect, useState } from 'react';
import {
  CustomThemeConfig,
  DEFAULT_CUSTOM_THEME,
  applyCustomThemeVariables,
} from '../../utils/themeBuilder';
import { appToast } from '../../utils/appDialogs';
import { readLiteralFromStorage } from '../../utils/voiceSoundAndBitrate';
import { ensureLanguageLoaded, subscribeLanguageLoaded, type AppLanguage } from '../../utils/i18n';
import { resolveEffectiveThemeMode } from '../../utils/uiLayoutPrefs';
import type { ChatLayoutMode } from '../ChatContext';
import { LIGHT_THEMES, type UiThemeId } from '../socketContextTypes';

export function useAppearancePrefs() {
  const [uiTheme, setUiThemeState] = useState<UiThemeId>(() => {
    return (localStorage.getItem('dc_ui_theme') as UiThemeId) || 'vision-dark';
  });
  const [customTheme, setCustomThemeState] = useState<CustomThemeConfig>(() => {
    try {
      const raw = localStorage.getItem('dc_custom_theme');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.mode === 'dark' || parsed.mode === 'light') && parsed.bgColor && parsed.accentColor) {
          return parsed;
        }
      }
    } catch {}
    return DEFAULT_CUSTOM_THEME;
  });
  const [chatFontSize, setChatFontSizeState] = useState<'sm' | 'base' | 'lg'>(() =>
    readLiteralFromStorage('dc_chat_font_size', ['sm', 'base', 'lg'] as const, 'base')
  );
  const [glassIntensity, setGlassIntensityState] = useState<'low' | 'normal' | 'high'>(() =>
    readLiteralFromStorage('dc_glass_intensity', ['low', 'normal', 'high'] as const, 'normal')
  );
  const [messageDensity, setMessageDensityState] = useState<'cozy' | 'compact'>(() =>
    readLiteralFromStorage('dc_message_density', ['cozy', 'compact'] as const, 'cozy')
  );
  const [chatLayout, setChatLayoutState] = useState<ChatLayoutMode>(() =>
    readLiteralFromStorage('dc_chat_layout', ['auto', 'classic', 'bubble'] as const, 'auto')
  );
  const [cornerStyle, setCornerStyleState] = useState<'rounded' | 'sharp'>(() =>
    readLiteralFromStorage('dc_corner_style', ['rounded', 'sharp'] as const, 'rounded')
  );
  const [bgPattern, setBgPatternState] = useState<'grid' | 'dots' | 'clean'>(() =>
    readLiteralFromStorage('dc_bg_pattern', ['grid', 'dots', 'clean'] as const, 'grid')
  );
  const [reduceMotion, setReduceMotionState] = useState<boolean>(() => {
    return localStorage.getItem('dc_reduce_motion') === 'true';
  });
  const [language, setLanguageState] = useState<AppLanguage>(() =>
    readLiteralFromStorage('dc_app_language', ['tr', 'en', 'de', 'ru', 'fr'] as const, 'tr')
  );
  const [languageRevision, setLanguageRevision] = useState(0);

  useEffect(() => {
    if (language !== 'tr') {
      void ensureLanguageLoaded(language);
    }
    return subscribeLanguageLoaded((loadedLang) => {
      if (loadedLang === language) {
        setLanguageRevision((r) => r + 1);
      }
    });
  }, [language]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('dc_app_language', lang);
    } catch {}
    document.documentElement.lang = lang;
    void ensureLanguageLoaded(lang);
  }, []);

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemPrefersDark(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener?.(sync);
    return () => mq.removeListener?.(sync);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', uiTheme);
    const mode = resolveEffectiveThemeMode(uiTheme, customTheme.mode, LIGHT_THEMES, systemPrefersDark);
    document.documentElement.setAttribute('data-theme-mode', mode);
    applyCustomThemeVariables(document.documentElement, customTheme);
    try {
      localStorage.setItem('dc_ui_theme', uiTheme);
    } catch {}
  }, [uiTheme, customTheme, systemPrefersDark]);

  const setCustomTheme = useCallback((patch: Partial<CustomThemeConfig>) => {
    setCustomThemeState((prev) => {
      const next: CustomThemeConfig = { ...prev, ...patch };
      try {
        localStorage.setItem('dc_custom_theme', JSON.stringify(next));
      } catch {}
      applyCustomThemeVariables(document.documentElement, next);
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-glass', glassIntensity);
    try {
      localStorage.setItem('dc_glass_intensity', glassIntensity);
    } catch {}
  }, [glassIntensity]);

  useEffect(() => {
    document.documentElement.setAttribute('data-density', messageDensity);
    try {
      localStorage.setItem('dc_message_density', messageDensity);
    } catch {}
  }, [messageDensity]);

  useEffect(() => {
    document.documentElement.setAttribute('data-chat-layout', chatLayout);
    try {
      localStorage.setItem('dc_chat_layout', chatLayout);
    } catch {}
  }, [chatLayout]);

  useEffect(() => {
    document.documentElement.setAttribute('data-corners', cornerStyle);
    try {
      localStorage.setItem('dc_corner_style', cornerStyle);
    } catch {}
  }, [cornerStyle]);

  useEffect(() => {
    document.documentElement.setAttribute('data-pattern', bgPattern);
    try {
      localStorage.setItem('dc_bg_pattern', bgPattern);
    } catch {}
  }, [bgPattern]);

  useEffect(() => {
    document.documentElement.setAttribute('data-reduce-motion', reduceMotion ? 'true' : 'false');
    try {
      localStorage.setItem('dc_reduce_motion', reduceMotion ? 'true' : 'false');
    } catch {}
  }, [reduceMotion]);

  const setUiTheme = useCallback((theme: UiThemeId) => {
    setUiThemeState(theme);
  }, []);

  useEffect(() => {
    const onSharedTheme = (e: Event) => {
      const detail = (e as CustomEvent<{ name?: string; config?: CustomThemeConfig }>).detail;
      if (detail?.config) {
        setUiThemeState('custom');
        try {
          localStorage.setItem('dc_ui_theme', 'custom');
        } catch {}
        setCustomThemeState((prev) => {
          const next = { ...prev, ...detail.config };
          try {
            localStorage.setItem('dc_custom_theme', JSON.stringify(next));
          } catch {}
          return next;
        });
        appToast(`"${detail.name || 'Özel Tema'}" teması uygulandı!`, 'success');
      }
    };
    window.addEventListener('cakma-apply-shared-theme', onSharedTheme);
    return () => window.removeEventListener('cakma-apply-shared-theme', onSharedTheme);
  }, []);

  const setGlassIntensity = useCallback((v: 'low' | 'normal' | 'high') => setGlassIntensityState(v), []);
  const setMessageDensity = useCallback((v: 'cozy' | 'compact') => setMessageDensityState(v), []);
  const setChatLayout = useCallback((v: ChatLayoutMode) => setChatLayoutState(v), []);
  const setCornerStyle = useCallback((v: 'rounded' | 'sharp') => setCornerStyleState(v), []);
  const setBgPattern = useCallback((v: 'grid' | 'dots' | 'clean') => setBgPatternState(v), []);
  const setReduceMotion = useCallback((v: boolean) => setReduceMotionState(v), []);

  return {
    uiTheme,
    setUiTheme,
    customTheme,
    setCustomTheme,
    chatFontSize,
    setChatFontSizeState,
    glassIntensity,
    setGlassIntensity,
    messageDensity,
    setMessageDensity,
    chatLayout,
    setChatLayout,
    cornerStyle,
    setCornerStyle,
    bgPattern,
    setBgPattern,
    reduceMotion,
    setReduceMotion,
    language,
    languageRevision,
    setLanguage,
  };
}
