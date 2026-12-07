import { useCallback, useRef, useState } from 'react';
import { readLiteralFromStorage } from '../../utils/voiceSoundAndBitrate';

export type OverlayCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type RingtonePack = 'modern' | 'classic' | 'minimal' | 'silent';

export interface CustomSoundboardEntry {
  id: string;
  name: string;
  dataUrl: string;
}

export interface PersonalNoteEntry {
  id: string;
  text: string;
  pinned: boolean;
  createdAt: string;
}

export function useUserWorkspacePrefs() {
  const [overlayCorner, setOverlayCornerState] = useState<OverlayCorner>(() =>
    readLiteralFromStorage('dc_overlay_corner', ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const, 'top-left')
  );
  const [overlayOpacity, setOverlayOpacityState] = useState<number>(() => {
    const saved = Number(localStorage.getItem('dc_overlay_opacity'));
    return Number.isFinite(saved) && saved >= 15 && saved <= 100 ? saved : 75;
  });
  const [ringtonePack, setRingtonePackState] = useState<RingtonePack>(() =>
    readLiteralFromStorage('dc_ringtone_pack', ['modern', 'classic', 'minimal', 'silent'] as const, 'modern')
  );
  const [showLinkPreviews, setShowLinkPreviewsState] = useState<boolean>(() => {
    const v = localStorage.getItem('dc_show_link_previews');
    return v === null ? true : v === 'true';
  });
  const [customSoundboard, setCustomSoundboard] = useState<CustomSoundboardEntry[]>(() => {
    try {
      const raw = localStorage.getItem('dc_custom_soundboard');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [userNotes, setUserNotes] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('dc_user_notes');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [showcaseBadges, setShowcaseBadgesState] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('dc_showcase_badges');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
    } catch {
      return [];
    }
  });
  const [personalNotes, setPersonalNotesState] = useState<PersonalNoteEntry[]>(() => {
    try {
      const raw = localStorage.getItem('dc_personal_notes');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [keywordAlerts, setKeywordAlertsState] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('dc_keyword_alerts');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const keywordAlertsRef = useRef<string[]>(keywordAlerts);
  keywordAlertsRef.current = keywordAlerts;

  const setOverlayCorner = useCallback((v: OverlayCorner) => {
    setOverlayCornerState(v);
    try {
      localStorage.setItem('dc_overlay_corner', v);
    } catch {}
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (isTauri) {
      import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('position_overlay_window', { corner: v }))
        .catch(() => {});
    }
  }, []);

  const setOverlayOpacity = useCallback((v: number) => {
    const clamped = Math.min(100, Math.max(15, Math.round(v)));
    setOverlayOpacityState(clamped);
    try {
      localStorage.setItem('dc_overlay_opacity', String(clamped));
    } catch {}
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (isTauri) {
      import('@tauri-apps/api/event')
        .then(({ emit }) => emit('overlay-opacity-changed', clamped))
        .catch(() => {});
    }
  }, []);

  const setRingtonePack = useCallback((v: RingtonePack) => {
    setRingtonePackState(v);
    try {
      localStorage.setItem('dc_ringtone_pack', v);
    } catch {}
  }, []);

  const setShowLinkPreviews = useCallback((v: boolean) => {
    setShowLinkPreviewsState(v);
    try {
      localStorage.setItem('dc_show_link_previews', v ? 'true' : 'false');
    } catch {}
  }, []);

  const addCustomSound = useCallback((name: string, dataUrl: string) => {
    setCustomSoundboard((prev) => {
      const next = [...prev, { id: `cs-${Date.now()}`, name: name.slice(0, 30), dataUrl }];
      try {
        localStorage.setItem('dc_custom_soundboard', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const removeCustomSound = useCallback((id: string) => {
    setCustomSoundboard((prev) => {
      const next = prev.filter((s) => s.id !== id);
      try {
        localStorage.setItem('dc_custom_soundboard', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const setUserNote = useCallback((username: string, note: string) => {
    const key = username.toLowerCase();
    setUserNotes((prev) => {
      const next = { ...prev };
      if (!note.trim()) {
        delete next[key];
      } else {
        next[key] = note.slice(0, 400);
      }
      try {
        localStorage.setItem('dc_user_notes', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const setShowcaseBadges = useCallback((badgeIds: string[]) => {
    const clean = Array.from(new Set(badgeIds.map((b) => String(b).trim()).filter(Boolean))).slice(0, 3);
    setShowcaseBadgesState(clean);
    try {
      localStorage.setItem('dc_showcase_badges', JSON.stringify(clean));
    } catch {}
  }, []);

  const addPersonalNote = useCallback((text: string) => {
    const clean = String(text || '').trim().slice(0, 1000);
    if (!clean) return;
    setPersonalNotesState((prev) => {
      const next = [
        {
          id: `pnote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: clean,
          pinned: false,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 100);
      try {
        localStorage.setItem('dc_personal_notes', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const togglePinPersonalNote = useCallback((id: string) => {
    setPersonalNotesState((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n));
      try {
        localStorage.setItem('dc_personal_notes', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const deletePersonalNote = useCallback((id: string) => {
    setPersonalNotesState((prev) => {
      const next = prev.filter((n) => n.id !== id);
      try {
        localStorage.setItem('dc_personal_notes', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const setKeywordAlerts = useCallback((keywords: string[]) => {
    const clean = Array.from(
      new Set(keywords.map((k) => String(k || '').trim().slice(0, 48)).filter((k) => k.length >= 2))
    ).slice(0, 30);
    setKeywordAlertsState(clean);
    try {
      localStorage.setItem('dc_keyword_alerts', JSON.stringify(clean));
    } catch {}
  }, []);

  return {
    overlayCorner,
    setOverlayCorner,
    overlayOpacity,
    setOverlayOpacity,
    ringtonePack,
    setRingtonePack,
    showLinkPreviews,
    setShowLinkPreviews,
    customSoundboard,
    addCustomSound,
    removeCustomSound,
    userNotes,
    setUserNotes,
    setUserNote,
    showcaseBadges,
    setShowcaseBadgesState,
    setShowcaseBadges,
    personalNotes,
    setPersonalNotesState,
    addPersonalNote,
    togglePinPersonalNote,
    deletePersonalNote,
    keywordAlerts,
    keywordAlertsRef,
    setKeywordAlertsState,
    setKeywordAlerts,
  };
}
