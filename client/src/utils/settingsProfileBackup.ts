export const SETTINGS_BACKUP_VERSION = 1;

export type SettingsResetCategory =
  | 'appearance'
  | 'audio'
  | 'video'
  | 'gaming'
  | 'comms';

export const PORTABLE_SETTINGS_KEYS = [
  // Appearance & Accessibility & Language
  'dc_ui_theme',
  'dc_custom_theme',
  'dc_chat_font_size',
  'dc_glass_intensity',
  'dc_message_density',
  'dc_chat_layout',
  'dc_corner_style',
  'dc_bg_pattern',
  'dc_reduce_motion',
  'dc_app_language',
  // Audio & DSP
  'dsp_inputMode',
  'dsp_pttKey',
  'dsp_noiseSuppression',
  'dsp_echoCancellation',
  'dsp_autoGainControl',
  'dsp_studioAudioDsp',
  'dsp_aiNoiseSuppression',
  'dsp_lowLatencyAudio',
  'dsp_inputSensitivity',
  'dsp_inputVolume',
  'dsp_outputVolume',
  'dsp_pttBeep',
  'dc_noise_agg',
  'dc_noise_profile',
  'dc_voice_gate_db',
  'cakma_user_audio_eq',
  'cakma_voice_fx_preset',
  'cakma_ducking_enabled',
  'cakma_ducking_level',
  // Video & Stream
  'cakma_default_stream_hdr',
  'cakma_default_viewer_quality',
  'cakma_default_stream_volume',
  'cakma_webcam_blur',
  'cakma_webcam_vbg_mode',
  // Gaming & Overlay & Shortcuts
  'dc_overlay_enabled',
  'dc_overlay_corner',
  'dc_overlay_opacity',
  'dc_overlay_config',
  'dc_overlay_locked',
  'dc_auto_game_dnd',
  'dc_global_mute_shortcut',
  'dc_global_deafen_shortcut',
  'dc_soundboard_shortcut',
  'dc_clip_shortcut',
  'dc_ptt_release_delay_ms',
  // Comms, Notifications & Advanced
  'dc_ts_sound_effects',
  'dsp_soundPack',
  'dc_ringtone_pack',
  'dc_desktop_notifications',
  'dc_notification_prefs',
  'dc_show_link_previews',
  'dc_keyword_alerts',
  'cakma_advanced_settings',
] as const;

const PORTABLE_KEY_SET = new Set<string>(PORTABLE_SETTINGS_KEYS);
const FORBIDDEN_KEY_PATTERN = /(auth|token|password|secret|private|e2ee|saved_accounts)/i;

const CATEGORY_KEYS: Record<SettingsResetCategory, string[]> = {
  appearance: [
    'dc_ui_theme',
    'dc_custom_theme',
    'dc_chat_font_size',
    'dc_glass_intensity',
    'dc_message_density',
    'dc_chat_layout',
    'dc_corner_style',
    'dc_bg_pattern',
    'dc_reduce_motion',
    'dc_app_language',
  ],
  audio: [
    'dsp_inputMode',
    'dsp_pttKey',
    'dsp_noiseSuppression',
    'dsp_echoCancellation',
    'dsp_autoGainControl',
    'dsp_studioAudioDsp',
    'dsp_aiNoiseSuppression',
    'dsp_lowLatencyAudio',
    'dsp_inputSensitivity',
    'dsp_inputVolume',
    'dsp_outputVolume',
    'dsp_pttBeep',
    'dc_noise_agg',
    'dc_noise_profile',
    'dc_voice_gate_db',
    'cakma_user_audio_eq',
    'cakma_voice_fx_preset',
    'cakma_ducking_enabled',
    'cakma_ducking_level',
  ],
  video: [
    'cakma_default_stream_hdr',
    'cakma_default_viewer_quality',
    'cakma_default_stream_volume',
    'cakma_webcam_blur',
    'cakma_webcam_vbg_mode',
  ],
  gaming: [
    'dc_overlay_enabled',
    'dc_overlay_corner',
    'dc_overlay_opacity',
    'dc_overlay_config',
    'dc_overlay_locked',
    'dc_auto_game_dnd',
    'dc_global_mute_shortcut',
    'dc_global_deafen_shortcut',
    'dc_soundboard_shortcut',
    'dc_clip_shortcut',
    'dc_ptt_release_delay_ms',
  ],
  comms: [
    'dc_ts_sound_effects',
    'dsp_soundPack',
    'dc_ringtone_pack',
    'dc_desktop_notifications',
    'dc_notification_prefs',
    'dc_show_link_previews',
    'dc_keyword_alerts',
  ],
};

export interface PortableSettingsBackup {
  version: number;
  exportedAt: string;
  appVersion?: string;
  entries: Record<string, string>;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export function collectPortableUserSettings(
  storage: StorageLike | undefined = typeof window !== 'undefined' ? window.localStorage : undefined,
  appVersion?: string
): PortableSettingsBackup {
  const entries: Record<string, string> = {};
  if (storage) {
    for (const key of PORTABLE_SETTINGS_KEYS) {
      if (FORBIDDEN_KEY_PATTERN.test(key)) continue;
      try {
        const val = storage.getItem(key);
        if (val !== null) {
          entries[key] = String(val).slice(0, 8192);
        }
      } catch {
        // ignore storage errors
      }
    }
  }
  return {
    version: SETTINGS_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    ...(appVersion ? { appVersion } : {}),
    entries,
  };
}

export function validateSettingsProfileImport(
  raw: unknown
): { ok: true; backup: PortableSettingsBackup } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Geçersiz yedek JSON formatı.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== SETTINGS_BACKUP_VERSION) {
    return { ok: false, error: `Desteklenmeyen yedek sürümü: ${String(obj.version ?? 'bilinmiyor')}.` };
  }
  if (!obj.entries || typeof obj.entries !== 'object' || Array.isArray(obj.entries)) {
    return { ok: false, error: 'Yedek dosyasında ayar listesi (entries) eksik.' };
  }

  const safeEntries: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj.entries as Record<string, unknown>)) {
    if (FORBIDDEN_KEY_PATTERN.test(k) || !PORTABLE_KEY_SET.has(k)) continue;
    if (typeof v !== 'string') continue;
    safeEntries[k] = v.slice(0, 8192);
  }

  const count = Object.keys(safeEntries).length;
  if (count === 0) {
    return { ok: false, error: 'Yedek dosyasında içe aktarılabilir güvenli ayar bulunamadı.' };
  }

  return {
    ok: true,
    backup: {
      version: SETTINGS_BACKUP_VERSION,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      ...(typeof obj.appVersion === 'string' ? { appVersion: obj.appVersion } : {}),
      entries: safeEntries,
    },
  };
}

export function applyPortableUserSettings(
  backup: PortableSettingsBackup,
  storage: StorageLike | undefined = typeof window !== 'undefined' ? window.localStorage : undefined
): number {
  if (!storage) return 0;
  let applied = 0;
  for (const [key, val] of Object.entries(backup.entries || {})) {
    if (!PORTABLE_KEY_SET.has(key) || FORBIDDEN_KEY_PATTERN.test(key)) continue;
    if (typeof val !== 'string') continue;
    try {
      storage.setItem(key, val);
      applied += 1;
    } catch {
      // ignore
    }
  }
  return applied;
}

export function resetSettingsCategoryDefaults(
  category: SettingsResetCategory,
  storage: StorageLike | undefined = typeof window !== 'undefined' ? window.localStorage : undefined
): number {
  if (!storage) return 0;
  const keys = CATEGORY_KEYS[category] || [];
  let removed = 0;
  for (const key of keys) {
    try {
      storage.removeItem(key);
      removed += 1;
    } catch {
      // ignore
    }
  }
  return removed;
}
