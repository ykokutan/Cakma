import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Info,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  Palette,
  Radio,
  Search,
  Settings as SettingsIcon,
  User as UserIcon,
  Video,
  X,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useVoice } from '../context/VoiceContext';
import { useMicVolumeLevel } from '../context/VoiceMetricsContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { LegalDocumentId } from '../data/legalDocuments';
import { appToast } from '../utils/appDialogs';
import { getInstalledAppVersion, isCapacitorAndroid, checkAndroidApkUpdate } from '../utils/androidUpdater';
import { authFetch } from '../utils/authFetch';
import {
  DEFAULT_INTERACTIVE_OVERLAY_HOTKEY,
  loadCustomGameRules,
  type CustomGameRule,
  type GameDspProfilePref,
  type GameInputModePref,
} from '../utils/gameDetectionRules';
import { t } from '../utils/i18n';
import { createMicEchoLoopback, type MicEchoLoopbackHandle } from '../utils/micEchoTester';
import { resetSettingsCategoryDefaults } from '../utils/settingsProfileBackup';
import { DEFAULT_CUSTOM_THEME } from '../utils/themeBuilder';
import { LegalDocumentsModal } from './LegalDocumentsModal';
import {
  WorkspaceFloatingSaveBar,
  WorkspaceShell,
  type WorkspaceNavGroup,
} from './ui/WorkspaceShell';
import type { AudioStudioSubTab } from './settings/SettingsAudioStudioTab';
import type { CommsSubTab } from './settings/SettingsCommsTab';
import type { GamingSubTab } from './settings/SettingsGamingTab';
import type { SecuritySubTab } from './settings/SettingsSecurityTab';

const SettingsProfileTab = lazy(() =>
  import('./settings/SettingsProfileTab').then((m) => ({ default: m.SettingsProfileTab }))
);
const SettingsSecurityTab = lazy(() =>
  import('./settings/SettingsSecurityTab').then((m) => ({ default: m.SettingsSecurityTab }))
);
const SettingsAppearanceTab = lazy(() =>
  import('./settings/SettingsAppearanceTab').then((m) => ({ default: m.SettingsAppearanceTab }))
);
const SettingsAudioStudioTab = lazy(() =>
  import('./settings/SettingsAudioStudioTab').then((m) => ({ default: m.SettingsAudioStudioTab }))
);
const SettingsVideoTab = lazy(() =>
  import('./settings/SettingsVideoTab').then((m) => ({ default: m.SettingsVideoTab }))
);
const SettingsGamingTab = lazy(() =>
  import('./settings/SettingsGamingTab').then((m) => ({ default: m.SettingsGamingTab }))
);
const SettingsCommsTab = lazy(() =>
  import('./settings/SettingsCommsTab').then((m) => ({ default: m.SettingsCommsTab }))
);
const SettingsAboutAndBackupTab = lazy(() =>
  import('./settings/SettingsAboutAndBackupTab').then((m) => ({ default: m.SettingsAboutAndBackupTab }))
);

interface SettingsModalProps {
  onClose: () => void;
}

type SettingsCategoryId =
  | 'audio_studio'
  | 'video'
  | 'gaming'
  | 'profile'
  | 'security'
  | 'appearance'
  | 'comms'
  | 'about';

interface SearchIndexEntry {
  id: string;
  label: string;
  categoryLabel: string;
  category: SettingsCategoryId;
  subTab?: string;
  cardId?: string;
  kw: string;
}

const SETTINGS_SEARCH_INDEX: SearchIndexEntry[] = [
  { id: 's-prof-id', label: 'Profil & Durum', categoryLabel: 'Hesabım', category: 'profile', cardId: 'profile-identity', kw: 'profil avatar durum bio rozet afiş banner' },
  { id: 's-prof-av', label: 'Avatar & GIF Yükleme', categoryLabel: 'Hesabım', category: 'profile', cardId: 'profile-avatar', kw: 'avatar emoji resim gif url' },
  { id: 's-sec-2fa', label: 'İki Faktörlü Doğrulama (2FA)', categoryLabel: 'Güvenlik', category: 'security', subTab: 'auth', cardId: 'security-2fa', kw: '2fa iki faktörlü doğrulama qr kurtarma' },
  { id: 's-sec-passkey', label: 'Passkey & WebAuthn / E2EE', categoryLabel: 'Güvenlik', category: 'security', subTab: 'auth', cardId: 'security-passkey', kw: 'passkey webauthn parmak izi doğrulama biometric e2ee kasa kvkk' },
  { id: 's-sec-qr', label: 'QR / Eşleştirme ile Cihaz Onayla', categoryLabel: 'Güvenlik', category: 'security', subTab: 'auth', cardId: 'security-qr', kw: 'qr kod cihaz eşleştirme' },
  { id: 's-sec-sess', label: 'Aktif Oturumlar & Şifre Değiştirme', categoryLabel: 'Güvenlik', category: 'security', subTab: 'sessions', cardId: 'security-sessions', kw: 'şifre oturum gizlilik engellenen' },
  { id: 's-sec-ads', label: 'Üçüncü Parti Reklam & SDK Onayı (KVKK)', categoryLabel: 'Güvenlik', category: 'security', subTab: 'sessions', cardId: 'privacy-ads-consent', kw: 'reklam sponsorluk kvkk adsense admob çerez gizlilik onay' },
  { id: 's-app-lang', label: 'Uygulama Dili', categoryLabel: 'Görünüm', category: 'appearance', cardId: 'appearance-language', kw: 'dil language türkçe english français deutsch' },
  { id: 's-app-theme', label: 'Tema, Özel Tema & Cam Efekti', categoryLabel: 'Görünüm', category: 'appearance', cardId: 'appearance-themes', kw: 'tema görünüm cam font blur oled neon' },
  { id: 's-app-a11y', label: 'Erişilebilirlik & Yüksek Kontrast', categoryLabel: 'Görünüm', category: 'appearance', cardId: 'appearance-accessibility', kw: 'erişilebilirlik yüksek kontrast renk körlüğü dar monitör motion' },
  { id: 's-app-desk', label: 'Windows Başlangıç & Tepsi', categoryLabel: 'Görünüm', category: 'appearance', cardId: 'appearance-desktop', kw: 'başlangıç autostart tepsi tray bildirim izin' },
  { id: 's-aud-dev', label: 'Mikrofon, Hoparlör & Soundboard', categoryLabel: 'Ses & DSP', category: 'audio_studio', subTab: 'audio', kw: 'ses mikrofon hoparlör cihaz test yankı soundboard' },
  { id: 's-aud-dsp', label: 'Stüdyo DSP, Ducking & Voice Gate', categoryLabel: 'Ses & DSP', category: 'audio_studio', subTab: 'voice_processing', kw: 'dsp gürültü yankı agc ducking tampon noise gate klavye izolasyon stüdyo' },
  { id: 's-vid-codec', label: 'Video Codec & GPU Hızlandırma', categoryLabel: 'Video', category: 'video', cardId: 'video-codecs', kw: 'video av1 vp9 h264 openh264 codec gpu' },
  { id: 's-vid-cam', label: 'Kamera Testi & HDR Yayın', categoryLabel: 'Video', category: 'video', cardId: 'video-hdr', kw: 'kamera hdr çözünürlük fps klip yayın kalite' },
  { id: 's-game-ov', label: 'Oyun İçi Overlay & Oto DND', categoryLabel: 'Oyun', category: 'gaming', subTab: 'overlay', cardId: 'gaming-overlay', kw: 'overlay oyun saydamlık ping kilit köşe dnd' },
  { id: 's-game-exe', label: 'Özel Oyun .exe Algılama Kuralları', categoryLabel: 'Oyun', category: 'gaming', subTab: 'overlay', cardId: 'gaming-exe-rules', kw: 'oyun exe işlem algılama kural' },
  { id: 's-game-ptt', label: 'Bas-Konuş (Mouse4/5) & Global Hotkey', categoryLabel: 'Oyun', category: 'gaming', subTab: 'keybindings', cardId: 'gaming-global-hotkeys', kw: 'kısayol ptt tuş bas konuş mouse4 mouse5 alt+shift+o ctrl+shift+m' },
  { id: 's-com-chat', label: 'Sohbet, Okundu Bilgisi & Fısıltı', categoryLabel: 'İletişim', category: 'comms', subTab: 'chats', cardId: 'comms-chat', kw: 'sohbet fısıltı whisper link gif okundu' },
  { id: 's-com-push', label: 'Web Push & Ses Paketi', categoryLabel: 'İletişim', category: 'comms', subTab: 'notifications', cardId: 'comms-sounds', kw: 'web push bildirim zil ses paketi teamspeak' },
  { id: 's-com-kw', label: 'Anahtar Kelime Alarmları & Hatırlatıcılar', categoryLabel: 'İletişim', category: 'comms', subTab: 'alerts', cardId: 'comms-keywords', kw: 'anahtar kelime alarm hatırlatıcı kullanıcı not' },
  { id: 's-abt-bak', label: 'JSON Ayar Yedeği & Bulut Eşitleme', categoryLabel: 'Hakkında', category: 'about', cardId: 'settings-backup', kw: 'yedek backup json bulut sıfırla' },
  { id: 's-abt-upd', label: 'Hakkında, Sürüm Notları & Yasal Belgeler', categoryLabel: 'Hakkında', category: 'about', kw: 'hakkında sürüm güncelleme yasal sözleşme kvkk gizlilik' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const {
    socket,
    currentUser,
    updateProfile,
    inputMode,
    setInputMode,
    pttKey,
    setPttKey,
    isSpeaking,
    audioInputDevices,
    audioOutputDevices,
    selectedInputDeviceId,
    setSelectedInputDeviceId,
    selectedOutputDeviceId,
    setSelectedOutputDeviceId,
    noiseSuppression,
    setNoiseSuppression,
    echoCancellation,
    setEchoCancellation,
    autoGainControl,
    setAutoGainControl,
    studioAudioDsp,
    setStudioAudioDsp,
    aiNoiseSuppression,
    setAiNoiseSuppression,
    lowLatencyAudio,
    setLowLatencyAudio,
    inputSensitivity,
    setInputSensitivity,
    inputVolume,
    setInputVolume,
    outputVolume,
    setOutputVolume,
    isMicTesting,
    toggleMicTest,
    refreshAudioDevices,
    logout,
    isAuthenticated,
    tsSoundEffectsEnabled,
    setTsSoundEffectsEnabled,
    soundPack,
    setSoundPack,
    pttBeepEnabled,
    setPttBeepEnabled,
    desktopNotificationsEnabled,
    setDesktopNotificationsEnabled,
    unblockUser,
    uiTheme,
    setUiTheme,
    customTheme,
    setCustomTheme,
    chatFontSize,
    setChatFontSize,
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
    currentServerHost,
    overlayEnabled,
    setOverlayEnabled,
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
    setUserNote,
    reminders,
    removeReminder,
    detectedGame,
    refreshDetectedGame,
    language,
    setLanguage,
    updateProfileDetails,
    pttReleaseDelayMs,
    setPttReleaseDelayMs,
    autoGameDnd,
    setAutoGameDnd,
    keywordAlerts,
    setKeywordAlerts,
    webcamBgMode,
    setWebcamBgMode,
  } = useSocket();
  const {
    globalMuteShortcut,
    setGlobalMuteShortcut,
    globalDeafenShortcut,
    setGlobalDeafenShortcut,
    soundboardShortcut,
    setSoundboardShortcut,
    interactiveOverlayShortcut,
    setInteractiveOverlayShortcut,
    globalLoudnessNormalize,
    setGlobalLoudnessNormalize,
    noiseProfile,
    setNoiseProfile,
    voiceFxPreset,
    setVoiceFxPreset,
  } = useVoice();
  const micVolumeLevel = useMicVolumeLevel();

  // Category & sub-tab navigation state
  const [category, setCategory] = useState<SettingsCategoryId>('audio_studio');
  const [audioSubTab, setAudioSubTab] = useState<AudioStudioSubTab>('audio');
  const [securitySubTab, setSecuritySubTab] = useState<SecuritySubTab>('auth');
  const [gamingSubTab, setGamingSubTab] = useState<GamingSubTab>('overlay');
  const [commsSubTab, setCommsSubTab] = useState<CommsSubTab>('chats');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [highlightCardId, setHighlightCardId] = useState<string | null>(null);
  const contentScrollRef = useRef<HTMLDivElement>(null);

  // Profile form state
  const [username, setUsername] = useState(currentUser?.username || '');
  const [avatar, setAvatar] = useState(currentUser?.avatar || '🎮');
  const [profileStatus, setProfileStatus] = useState<'online' | 'idle' | 'dnd' | 'offline'>(currentUser?.status || 'online');
  const [profileStatusMessage, setProfileStatusMessage] = useState(currentUser?.statusMessage || 'Çevrimiçi');
  const [profileBio, setProfileBio] = useState(currentUser?.bio || '');
  const [profileBannerColor, setProfileBannerColor] = useState(
    currentUser?.bannerColor || 'from-indigo-600 via-purple-600 to-pink-600'
  );
  const [profileBannerImage, setProfileBannerImage] = useState(currentUser?.bannerImage || '');
  const [bannerUrlInput, setBannerUrlInput] = useState('');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [idCopied, setIdCopied] = useState(false);
  const [profileUploadErr, setProfileUploadErr] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Video & Ducking & Advanced Settings
  const [defaultStreamHdr, setDefaultStreamHdr] = useState<boolean>(() => {
    try { return localStorage.getItem('cakma_default_stream_hdr') === 'true'; } catch { return false; }
  });
  const [defaultViewerQuality, setDefaultViewerQuality] = useState<string>(() => {
    try { return localStorage.getItem('cakma_default_viewer_quality') || 'auto'; } catch { return 'auto'; }
  });
  const [defaultStreamVolume, setDefaultStreamVolume] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem('cakma_default_stream_volume'));
      return Number.isFinite(raw) ? raw : 80;
    } catch { return 80; }
  });
  const [duckingEnabled, setDuckingEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('cakma_ducking_enabled');
      return raw !== null ? raw === 'true' : true;
    } catch { return true; }
  });
  const [duckingLevel, setDuckingLevel] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem('cakma_ducking_level'));
      return Number.isFinite(raw) && raw >= 10 && raw <= 70 ? raw : 30;
    } catch { return 30; }
  });

  const [advSettings, setAdvSettings] = useState(() => {
    const defaults = {
      useOpenH264: true,
      hardwareAcceleration: true,
      preferredCodec: 'auto' as 'auto' | 'AV1' | 'H264' | 'VP9' | 'VP8',
      av1Backend: 'Hardware (Auto)',
      h264Backend: 'Hardware (Auto)',
      vp9Backend: 'Internal (Software)',
      vp8Backend: 'Internal (Software)',
      cameraResolution: '720p' as '480p' | '720p' | '1080p',
      cameraFps: 30 as 15 | 30 | 60,
      muteShortcut: 'KeyM',
      deafenShortcut: 'KeyD',
      screenShareShortcut: 'KeyS',
      enterToSend: true,
      showLinkPreviews: true,
      autoPlayGifs: true,
      whisperMode: 'everyone' as 'everyone' | 'friends' | 'disabled',
      whisperVolume: 100,
      soundOnJoinLeave: true,
      soundOnMention: true,
      soundOnWhisper: true,
      soundOnStreamStart: true,
    };
    try {
      const saved = localStorage.getItem('cakma_advanced_settings');
      if (saved) return { ...defaults, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return defaults;
  });

  const updateAdv = (patch: Partial<typeof advSettings>) => {
    setAdvSettings((prev: typeof advSettings) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('cakma_advanced_settings', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Shortcuts, Game rules, Mic Echo, Camera Test, Overlay, Desktop, Updates, 2FA, QR
  const [recordingKey, setRecordingKey] = useState(false);
  const [recordingShortcutFor, setRecordingShortcutFor] = useState<
    null | 'muteShortcut' | 'deafenShortcut' | 'screenShareShortcut'
  >(null);
  const [recordingGlobalFor, setRecordingGlobalFor] = useState<
    null | 'mute' | 'deafen' | 'soundboard' | 'overlayInteractive'
  >(null);
  const [customGameRules, setCustomGameRules] = useState<CustomGameRule[]>(() => loadCustomGameRules());
  const [customGameExeInput, setCustomGameExeInput] = useState('');
  const [customGameNameInput, setCustomGameNameInput] = useState('');
  const [customGameInputMode, setCustomGameInputMode] = useState<GameInputModePref>('auto');
  const [customGameDspProfile, setCustomGameDspProfile] = useState<GameDspProfilePref>('auto');
  const [customGameAutoOverlay, setCustomGameAutoOverlay] = useState(false);
  const [runningProcesses, setRunningProcesses] = useState<string[]>([]);
  const [loadingProcesses, setLoadingProcesses] = useState(false);

  useEffect(() => {
    if (!recordingGlobalFor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingGlobalFor(null);
        return;
      }
      const modifierOnly = new Set(['Control', 'Shift', 'Alt', 'Meta', 'CapsLock', 'Tab']);
      if (modifierOnly.has(e.key)) return;
      const mods: string[] = [];
      if (e.ctrlKey) mods.push('Ctrl');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      if (e.metaKey) mods.push('Super');
      if (mods.length === 0) return;

      let keyName = e.code || e.key;
      if (e.code.startsWith('Key') && e.code.length === 4) keyName = e.code.slice(3).toUpperCase();
      else if (e.code.startsWith('Digit') && e.code.length === 6) keyName = e.code.slice(5);
      else if (e.code === 'Space') keyName = 'Space';
      else if (e.key.length === 1) keyName = e.key.toUpperCase();
      const combo = [...mods, keyName].join('+');
      if (recordingGlobalFor === 'mute') setGlobalMuteShortcut(combo);
      else if (recordingGlobalFor === 'deafen') setGlobalDeafenShortcut(combo);
      else if (recordingGlobalFor === 'overlayInteractive') setInteractiveOverlayShortcut(combo);
      else setSoundboardShortcut(combo);
      setRecordingGlobalFor(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recordingGlobalFor, setGlobalMuteShortcut, setGlobalDeafenShortcut, setSoundboardShortcut, setInteractiveOverlayShortcut]);

  const [isCameraTesting, setIsCameraTesting] = useState(false);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [micEchoDelayMs, setMicEchoDelayMs] = useState<number>(0);
  const [isEchoLoopbackActive, setIsEchoLoopbackActive] = useState(false);
  const echoTesterRef = useRef<MicEchoLoopbackHandle | null>(null);
  const echoStreamRef = useRef<MediaStream | null>(null);

  const stopLocalEchoLoopback = () => {
    try { echoTesterRef.current?.stop(); } catch {}
    echoTesterRef.current = null;
    if (echoStreamRef.current) {
      echoStreamRef.current.getTracks().forEach((tr) => tr.stop());
      echoStreamRef.current = null;
    }
    setIsEchoLoopbackActive(false);
  };

  useEffect(() => () => stopLocalEchoLoopback(), []);
  useEffect(() => {
    if (category !== 'audio_studio' || audioSubTab !== 'audio') stopLocalEchoLoopback();
  }, [category, audioSubTab]);

  useEffect(() => {
    if (isEchoLoopbackActive && echoTesterRef.current) {
      echoTesterRef.current.setDelayMs(micEchoDelayMs);
    }
  }, [micEchoDelayMs, isEchoLoopbackActive]);

  const handleEchoMicTestToggle = async () => {
    if (isMicTesting || isEchoLoopbackActive) {
      if (isMicTesting) toggleMicTest();
      stopLocalEchoLoopback();
      return;
    }
    if (micEchoDelayMs === 0) {
      toggleMicTest();
      return;
    }
    try {
      const audioConstraint: boolean | MediaTrackConstraints =
        selectedInputDeviceId && selectedInputDeviceId !== 'default'
          ? { deviceId: { exact: selectedInputDeviceId } }
          : true;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      echoStreamRef.current = stream;
      echoTesterRef.current = createMicEchoLoopback(stream, micEchoDelayMs, Math.min(1, outputVolume / 100));
      setIsEchoLoopbackActive(true);
    } catch {
      appToast('Mikrofon yankı testi başlatılamadı. Mikrofon iznini kontrol edin.', 'warning');
    }
  };

  const [appVersion, setAppVersion] = useState<string>('4.0.1');
  const [keywordInput, setKeywordInput] = useState('');
  const [legalModalDoc, setLegalModalDoc] = useState<LegalDocumentId | null>(null);
  const [updateProgress, setUpdateProgress] = useState<{
    percent: number;
    downloadedMb: string;
    totalMb: string;
  } | null>(null);
  const [pushRegStatus, setPushRegStatus] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [overlayConfig, setOverlayConfig] = useState<{
    onlySpeaking: boolean;
    showControls: boolean;
    showPing: boolean;
    size: 'compact' | 'standard' | 'wide';
  }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('dc_overlay_config') || 'null');
      return {
        onlySpeaking: Boolean(saved?.onlySpeaking),
        showControls: saved?.showControls !== false,
        showPing: saved?.showPing !== false,
        size: saved?.size === 'compact' || saved?.size === 'wide' ? saved.size : 'standard',
      };
    } catch {
      return { onlySpeaking: false, showControls: true, showPing: true, size: 'standard' };
    }
  });
  const [overlayLocked, setOverlayLocked] = useState<boolean>(() => {
    try { return localStorage.getItem('dc_overlay_locked') === '1'; } catch { return false; }
  });

  const updateOverlayConfig = async (patch: Partial<typeof overlayConfig>) => {
    const next = { ...overlayConfig, ...patch };
    setOverlayConfig(next);
    try { localStorage.setItem('dc_overlay_config', JSON.stringify(next)); } catch {}
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      try {
        const { emit } = await import('@tauri-apps/api/event');
        await emit('overlay-config-changed', next);
      } catch {}
    }
  };

  const toggleOverlayLockSetting = async () => {
    const next = !overlayLocked;
    setOverlayLocked(next);
    try { localStorage.setItem('dc_overlay_locked', next ? '1' : '0'); } catch {}
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        const { emit } = await import('@tauri-apps/api/event');
        await invoke('set_overlay_ignore_cursor', { ignore: next });
        await emit('overlay-lock-changed', next);
      } catch {}
    }
  };

  const [autostartEnabled, setAutostartEnabled] = useState(false);
  const [closeToTrayEnabled, setCloseToTrayEnabled] = useState(true);
  useEffect(() => {
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
    import('@tauri-apps/api/core')
      .then(async ({ invoke }) => {
        const [autoRes, trayRes] = await Promise.all([
          invoke<boolean>('get_autostart').catch(() => false),
          invoke<boolean>('get_close_to_tray').catch(() => true),
        ]);
        setAutostartEnabled(Boolean(autoRes));
        setCloseToTrayEnabled(Boolean(trayRes));
      })
      .catch(() => {});
  }, []);

  const handleToggleAutostart = async () => {
    const next = !autostartEnabled;
    setAutostartEnabled(next);
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('set_autostart', { enabled: next });
    } catch {
      setAutostartEnabled(!next);
    }
  };

  const handleToggleCloseToTray = async () => {
    const next = !closeToTrayEnabled;
    setCloseToTrayEnabled(next);
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('set_close_to_tray', { enabled: next });
    } catch {
      setCloseToTrayEnabled(!next);
    }
  };

  const handleOverlayCornerChange = async (corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right') => {
    setOverlayCorner(corner);
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('position_overlay_window', { corner });
    } catch {}
  };

  const [updateStatusMsg, setUpdateStatusMsg] = useState<string | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [twoFaSetup, setTwoFaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [twoFaQrDataUrl, setTwoFaQrDataUrl] = useState<string | null>(null);
  const [twoFaCodeInput, setTwoFaCodeInput] = useState('');
  const [twoFaDisablePassword, setTwoFaDisablePassword] = useState('');
  const [twoFaDisableCode, setTwoFaDisableCode] = useState('');
  const [qrApproveCode, setQrApproveCode] = useState('');
  const [qrApproveLoading, setQrApproveLoading] = useState(false);
  const [qrApproveMsg, setQrApproveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [twoFaBackupCodes, setTwoFaBackupCodes] = useState<string[] | null>(null);
  const [twoFaStatusMsg, setTwoFaStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [twoFaLoading, setTwoFaLoading] = useState(false);

  const handleApproveQrDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = qrApproveCode.trim();
    if (!cleaned || qrApproveLoading) return;
    setQrApproveLoading(true);
    setQrApproveMsg(null);
    try {
      const res = await authFetch(currentServerHost, '/api/auth/qr/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setQrApproveCode('');
        setQrApproveMsg({ type: 'success', text: 'Yeni cihaz girişi başarıyla onaylandı!' });
      } else {
        setQrApproveMsg({ type: 'error', text: data?.error || 'Kod geçersiz veya süresi dolmuş.' });
      }
    } catch {
      setQrApproveMsg({ type: 'error', text: 'Sunucuya ulaşılamadı.' });
    } finally {
      setQrApproveLoading(false);
    }
  };

  const handleInit2fa = () => {
    if (!socket) return;
    setTwoFaStatusMsg(null);
    setTwoFaBackupCodes(null);
    setTwoFaLoading(true);
    socket.emit('2fa_setup_init');
    socket.once('2fa_setup_data', async ({ secret, otpauthUri }: { secret: string; otpauthUri: string }) => {
      setTwoFaSetup({ secret, otpauthUri });
      try {
        const QRCode = await import('qrcode');
        const url = await QRCode.toDataURL(otpauthUri, { width: 180, margin: 1 });
        setTwoFaQrDataUrl(url);
      } catch {
        setTwoFaQrDataUrl(null);
      }
      setTwoFaLoading(false);
    });
  };

  const handleVerifyEnable2fa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !twoFaCodeInput.trim()) return;
    setTwoFaStatusMsg(null);
    setTwoFaLoading(true);
    socket.emit('2fa_setup_verify', { code: twoFaCodeInput.trim() });
    socket.once(
      '2fa_status_response',
      (res: { success: boolean; enabled?: boolean; backupCodes?: string[]; message?: string; error?: string }) => {
        setTwoFaLoading(false);
        if (res.success && res.enabled) {
          setTwoFaSetup(null);
          setTwoFaQrDataUrl(null);
          setTwoFaCodeInput('');
          setTwoFaBackupCodes(res.backupCodes || null);
          setTwoFaStatusMsg({ type: 'success', text: res.message || '2FA etkinleştirildi!' });
        } else {
          setTwoFaStatusMsg({ type: 'error', text: res.error || '2FA doğrulanamadı.' });
        }
      }
    );
  };

  const handleDisable2fa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket) return;
    setTwoFaStatusMsg(null);
    setTwoFaLoading(true);
    socket.emit('2fa_disable', { password: twoFaDisablePassword, code: twoFaDisableCode.trim() });
    socket.once('2fa_status_response', (res: { success: boolean; message?: string; error?: string }) => {
      setTwoFaLoading(false);
      if (res.success) {
        setTwoFaDisablePassword('');
        setTwoFaDisableCode('');
        setTwoFaBackupCodes(null);
        setTwoFaStatusMsg({ type: 'success', text: res.message || '2FA devre dışı bırakıldı.' });
      } else {
        setTwoFaStatusMsg({ type: 'error', text: res.error || '2FA kapatılamadı.' });
      }
    });
  };

  useEffect(() => {
    void getInstalledAppVersion().then((v) => setAppVersion(v));
  }, []);

  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  const toggleCameraTest = async () => {
    if (isCameraTesting) {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
        cameraStreamRef.current = null;
      }
      setIsCameraTesting(false);
      return;
    }
    try {
      const dims =
        advSettings.cameraResolution === '1080p'
          ? { width: 1920, height: 1080 }
          : advSettings.cameraResolution === '720p'
          ? { width: 1280, height: 720 }
          : { width: 854, height: 480 };
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { ...dims, frameRate: { ideal: advSettings.cameraFps } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setIsCameraTesting(true);
      setTimeout(() => {
        if (cameraVideoRef.current) cameraVideoRef.current.srcObject = stream;
      }, 50);
    } catch {
      appToast('Kamera erişimi reddedildi veya kamera bulunamadı.', 'error');
    }
  };

  const handleManualUpdateCheck = async () => {
    setIsCheckingUpdate(true);
    setUpdateStatusMsg(null);
    setUpdateProgress(null);
    try {
      const isTauri =
        typeof window !== 'undefined' &&
        ('__TAURI_INTERNALS__' in window ||
          window.location.hostname === 'tauri.localhost' ||
          window.location.protocol === 'tauri:');
      if (!isTauri) {
        if (isCapacitorAndroid()) {
          const info = await checkAndroidApkUpdate(currentServerHost, appVersion);
          if (info.available) {
            setUpdateStatusMsg(`Yeni Android APK bulundu (v${info.latestVersion}). İndirme başlatılıyor...`);
            window.open(info.apkUrl, '_system');
          } else {
            setUpdateStatusMsg(`Android uygulaması güncel (v${info.currentVersion}).`);
          }
          return;
        }
        setUpdateStatusMsg('Web sürümünde her zaman en güncel sürümü kullanıyorsunuz.');
        return;
      }
      const { check } = await import('@tauri-apps/plugin-updater');
      const update = await check();
      if (update) {
        setUpdateStatusMsg(`Yeni sürüm bulundu: v${update.version}. İndiriliyor...`);
        let totalBytes = 0;
        let downloadedBytes = 0;
        await update.downloadAndInstall((event: { event: string; data?: { contentLength?: number; chunkLength?: number } }) => {
          if (event.event === 'Started') {
            totalBytes = Number(event.data?.contentLength || 0);
            setUpdateProgress({
              percent: 0,
              downloadedMb: '0.0',
              totalMb: totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : '?',
            });
          } else if (event.event === 'Progress') {
            downloadedBytes += Number(event.data?.chunkLength || 0);
            const pct = totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 50;
            setUpdateProgress({
              percent: pct,
              downloadedMb: (downloadedBytes / 1048576).toFixed(1),
              totalMb: totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : '?',
            });
          } else if (event.event === 'Finished') {
            setUpdateProgress((prev) => ({
              percent: 100,
              downloadedMb: prev?.totalMb && prev.totalMb !== '?' ? prev.totalMb : prev?.downloadedMb || '0',
              totalMb: prev?.totalMb || '0',
            }));
          }
        });
        const { relaunch } = await import('@tauri-apps/plugin-process');
        await relaunch();
      } else {
        setUpdateStatusMsg(`Uygulama güncel (v${appVersion}).`);
      }
    } catch {
      setUpdateStatusMsg('Güncelleme sunucusuna şu anda ulaşılamadı.');
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleRegisterWebPush = async () => {
    setPushRegStatus(null);
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      setPushRegStatus('Bu tarayıcı/ortam Service Worker (PWA Push) desteklemiyor.');
      return;
    }
    try {
      if ('Notification' in window && Notification.permission !== 'granted') {
        const perm = await Notification.requestPermission();
        setNotifPermission(perm);
        if (perm !== 'granted') {
          setPushRegStatus('Bildirim izni verilmediği için Web Push etkinleştirilemedi.');
          return;
        }
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await reg.update().catch(() => {});
      setPushRegStatus(`PWA Service Worker aktif (${reg.scope}). Arka plan bildirimleri hazır.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setPushRegStatus(`Service Worker kaydı başarısız: ${msg || 'Bilinmeyen hata'}`);
    }
  };

  const requestNotificationPermission = async () => {
    if ('Notification' in window) {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
    }
  };

  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, true, legalModalDoc ? undefined : onClose);

  const handleSaveProfile = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!username.trim()) return;
    const trimmedUrl = avatarUrlInput.trim();
    const finalAvatar =
      trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')
        ? trimmedUrl
        : avatar;
    const trimmedBannerUrl = bannerUrlInput.trim();
    const finalBannerImage =
      trimmedBannerUrl.startsWith('http://') || trimmedBannerUrl.startsWith('https://')
        ? trimmedBannerUrl
        : profileBannerImage;
    updateProfile(username.trim(), finalAvatar);
    updateProfileDetails({
      avatar: finalAvatar,
      status: profileStatus,
      statusMessage: profileStatusMessage.trim(),
      bio: profileBio.trim(),
      bannerColor: profileBannerColor,
      bannerImage: finalBannerImage,
    });
    setAvatar(finalAvatar);
    setProfileBannerImage(finalBannerImage);
    setBannerUrlInput('');
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const isProfileDirty = Boolean(
    currentUser &&
      (username !== (currentUser.username || '') ||
        avatar !== (currentUser.avatar || '🎮') ||
        profileStatus !== (currentUser.status || 'online') ||
        profileStatusMessage !== (currentUser.statusMessage || 'Çevrimiçi') ||
        profileBio !== (currentUser.bio || '') ||
        profileBannerColor !==
          (currentUser.bannerColor || 'from-indigo-600 via-purple-600 to-pink-600') ||
        profileBannerImage !== (currentUser.bannerImage || '') ||
        avatarUrlInput.trim().length > 0 ||
        bannerUrlInput.trim().length > 0)
  );

  const handleResetProfileChanges = () => {
    if (!currentUser) return;
    setUsername(currentUser.username || '');
    setAvatar(currentUser.avatar || '🎮');
    setProfileStatus(currentUser.status || 'online');
    setProfileStatusMessage(currentUser.statusMessage || 'Çevrimiçi');
    setProfileBio(currentUser.bio || '');
    setProfileBannerColor(
      currentUser.bannerColor || 'from-indigo-600 via-purple-600 to-pink-600'
    );
    setProfileBannerImage(currentUser.bannerImage || '');
    setAvatarUrlInput('');
    setBannerUrlInput('');
    setProfileUploadErr(null);
  };

  const normalizedSearch = settingsSearch.trim().toLowerCase();
  const filteredSearchMatches = useMemo(() => {
    if (!normalizedSearch) return [];
    return SETTINGS_SEARCH_INDEX.filter(
      (item) =>
        item.label.toLowerCase().includes(normalizedSearch) ||
        item.categoryLabel.toLowerCase().includes(normalizedSearch) ||
        item.kw.includes(normalizedSearch)
    );
  }, [normalizedSearch]);

  const jumpToSearchEntry = (entry: SearchIndexEntry) => {
    setCategory(entry.category);
    if (entry.category === 'audio_studio' && entry.subTab) {
      setAudioSubTab(entry.subTab as AudioStudioSubTab);
    } else if (entry.category === 'security' && entry.subTab) {
      setSecuritySubTab(entry.subTab as SecuritySubTab);
    } else if (entry.category === 'gaming' && entry.subTab) {
      setGamingSubTab(entry.subTab as GamingSubTab);
    } else if (entry.category === 'comms' && entry.subTab) {
      setCommsSubTab(entry.subTab as CommsSubTab);
    }
    setSettingsSearch('');
    if (entry.cardId) {
      const targetId = entry.cardId;
      setHighlightCardId(targetId);
      window.setTimeout(() => {
        const el = document.querySelector(`[data-setting-card-id="${targetId}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
      window.setTimeout(() => {
        setHighlightCardId((prev) => (prev === targetId ? null : prev));
      }, 2200);
    }
  };

  const navGroups: WorkspaceNavGroup[] = [
    {
      title: t(language, 'userGroup'),
      items: [
        {
          id: 'profile',
          label: t(language, 'tabProfile'),
          icon: UserIcon,
          dirty: isProfileDirty,
        },
        {
          id: 'security',
          label: t(language, 'tabSecurity'),
          icon: Lock,
        },
        {
          id: 'appearance',
          label: t(language, 'tabAppearance'),
          icon: Palette,
        },
      ],
    },
    {
      title: 'Medya & Oyun',
      items: [
        {
          id: 'audio_studio',
          label: 'Ses & DSP',
          icon: Mic,
          children: [
            {
              id: 'voice_processing',
              label: t(language, 'tabVoiceProcessing'),
              active: category === 'audio_studio' && audioSubTab === 'voice_processing',
              onClick: () => {
                setCategory('audio_studio');
                setAudioSubTab('voice_processing');
              },
            },
          ],
        },
        {
          id: 'video',
          label: t(language, 'tabVideo'),
          icon: Video,
        },
        {
          id: 'gaming',
          label: 'Oyun & Kısayollar',
          icon: Radio,
          children: [
            {
              id: 'overlay',
              label: t(language, 'tabOverlay'),
              active: category === 'gaming' && gamingSubTab === 'overlay',
              onClick: () => {
                setCategory('gaming');
                setGamingSubTab('overlay');
              },
            },
            {
              id: 'keybindings',
              label: t(language, 'tabKeybindings'),
              active: category === 'gaming' && gamingSubTab === 'keybindings',
              onClick: () => {
                setCategory('gaming');
                setGamingSubTab('keybindings');
              },
            },
          ],
        },
      ],
    },
    {
      title: t(language, 'appGroup'),
      items: [
        {
          id: 'comms',
          label: 'Sohbet & Bildirim',
          icon: MessageSquare,
          badge:
            keywordAlerts.length > 0
              ? { text: String(keywordAlerts.length), tone: 'amber' }
              : undefined,
        },
        {
          id: 'about',
          label: t(language, 'tabAbout'),
          icon: Info,
          badge: { text: `v${appVersion}`, tone: 'indigo' },
        },
      ],
    },
  ];

  const categoryTitles: Record<SettingsCategoryId, string> = {
    profile: t(language, 'tabProfile'),
    security: t(language, 'tabSecurity'),
    appearance: t(language, 'tabAppearance'),
    audio_studio: audioSubTab === 'voice_processing' ? t(language, 'tabVoiceProcessing') : 'Ses & DSP',
    video: t(language, 'tabVideo'),
    gaming: gamingSubTab === 'keybindings' ? t(language, 'tabKeybindings') : t(language, 'tabOverlay'),
    comms: 'Sohbet & Bildirim',
    about: t(language, 'tabAbout'),
  };

  return (
    <>
      <WorkspaceShell
        modalRef={modalRef}
        ariaLabel={t(language, 'settings')}
        accent="indigo"
        brandTitle={t(language, 'settings')}
        brandSubtitle={currentUser ? `@${currentUser.username}` : 'Spatial Glass 2.0'}
        brandIcon={
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/35 to-sky-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
            <SettingsIcon className="w-4 h-4 text-indigo-300" />
          </div>
        }
        navGroups={navGroups}
        activeNavId={category}
        onSelectNav={(id) => setCategory(id as SettingsCategoryId)}
        contentScrollRef={contentScrollRef}
        sidebarTopSlot={
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={settingsSearch}
              onChange={(e) => setSettingsSearch(e.target.value)}
              placeholder="Ayar ara (Passkey, DSP, HDR...)"
              className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-white/35 outline-none focus:border-indigo-400"
            />
            {settingsSearch && (
              <button
                type="button"
                onClick={() => setSettingsSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
                title="Temizle"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {normalizedSearch && (
              <div className="mt-1.5 max-h-52 overflow-y-auto rounded-xl bg-[#0e1320]/98 border border-white/15 p-1 space-y-0.5 shadow-2xl">
                {filteredSearchMatches.length === 0 ? (
                  <div className="px-2 py-2 text-[11px] text-white/45 text-center">
                    Eşleşen ayar bulunamadı
                  </div>
                ) : (
                  filteredSearchMatches.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => jumpToSearchEntry(item)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 text-[11px] text-white/85 hover:text-white transition flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-medium">{item.label}</span>
                      <span className="text-[9px] text-white/45 shrink-0">{item.categoryLabel}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        }
        sidebarFooterSlot={
          <div className="space-y-2.5">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  logout();
                  onClose();
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500 text-rose-300 hover:text-white border border-rose-500/30 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Hesaptan Çıkış Yap</span>
              </button>
            )}
            <div className="text-[11px] text-white/35 px-1.5 flex items-center justify-between">
              <span className="font-semibold text-white/55">Studio Pro Audio</span>
              <span className="font-mono text-[10px]">48kHz Opus</span>
            </div>
          </div>
        }
        breadcrumbs={[t(language, 'settings'), categoryTitles[category]]}
        onClose={onClose}
        floatingBarSlot={
          <WorkspaceFloatingSaveBar
            visible={category === 'profile' && isProfileDirty}
            title="Profilinizde kaydedilmemiş değişiklikler var"
            onReset={handleResetProfileChanges}
            onSave={() => handleSaveProfile()}
            saveLabel={t(language, 'save')}
            resetLabel="Vazgeç"
          />
        }
      >
        <Suspense
          fallback={
            <div className="py-12 text-center text-xs text-white/50">Ayarlar yükleniyor...</div>
          }
        >
          {category === 'profile' && (
            <SettingsProfileTab
              language={language}
              currentUser={currentUser}
              username={username}
              setUsername={setUsername}
              avatar={avatar}
              setAvatar={setAvatar}
              avatarUrlInput={avatarUrlInput}
              setAvatarUrlInput={setAvatarUrlInput}
              profileStatus={profileStatus}
              setProfileStatus={setProfileStatus}
              profileStatusMessage={profileStatusMessage}
              setProfileStatusMessage={setProfileStatusMessage}
              profileBio={profileBio}
              setProfileBio={setProfileBio}
              profileBannerColor={profileBannerColor}
              setProfileBannerColor={setProfileBannerColor}
              profileBannerImage={profileBannerImage}
              setProfileBannerImage={setProfileBannerImage}
              bannerUrlInput={bannerUrlInput}
              setBannerUrlInput={setBannerUrlInput}
              profileUploadErr={profileUploadErr}
              setProfileUploadErr={setProfileUploadErr}
              idCopied={idCopied}
              setIdCopied={setIdCopied}
              savedSuccess={savedSuccess}
              onSaveProfile={handleSaveProfile}
              highlightCardId={highlightCardId}
            />
          )}

          {category === 'security' && (
            <SettingsSecurityTab
              subTab={securitySubTab}
              onChangeSubTab={setSecuritySubTab}
              currentUser={currentUser}
              isAuthenticated={isAuthenticated}
              twoFaSetup={twoFaSetup}
              twoFaQrDataUrl={twoFaQrDataUrl}
              twoFaCodeInput={twoFaCodeInput}
              setTwoFaCodeInput={setTwoFaCodeInput}
              twoFaDisablePassword={twoFaDisablePassword}
              setTwoFaDisablePassword={setTwoFaDisablePassword}
              twoFaDisableCode={twoFaDisableCode}
              setTwoFaDisableCode={setTwoFaDisableCode}
              twoFaBackupCodes={twoFaBackupCodes}
              twoFaStatusMsg={twoFaStatusMsg}
              twoFaLoading={twoFaLoading}
              onInit2fa={handleInit2fa}
              onVerifyEnable2fa={handleVerifyEnable2fa}
              onDisable2fa={handleDisable2fa}
              onCancel2faSetup={() => {
                setTwoFaSetup(null);
                setTwoFaQrDataUrl(null);
              }}
              qrApproveCode={qrApproveCode}
              setQrApproveCode={setQrApproveCode}
              qrApproveLoading={qrApproveLoading}
              qrApproveMsg={qrApproveMsg}
              onApproveQrDevice={handleApproveQrDevice}
              onUnblockUser={unblockUser}
              highlightCardId={highlightCardId}
            />
          )}

          {category === 'appearance' && (
            <SettingsAppearanceTab
              language={language}
              setLanguage={setLanguage}
              currentUser={currentUser}
              uiTheme={uiTheme}
              setUiTheme={setUiTheme}
              customTheme={customTheme}
              setCustomTheme={setCustomTheme}
              chatFontSize={chatFontSize}
              setChatFontSize={setChatFontSize}
              messageDensity={messageDensity}
              setMessageDensity={setMessageDensity}
              chatLayout={chatLayout}
              setChatLayout={setChatLayout}
              glassIntensity={glassIntensity}
              setGlassIntensity={setGlassIntensity}
              cornerStyle={cornerStyle}
              setCornerStyle={setCornerStyle}
              bgPattern={bgPattern}
              setBgPattern={setBgPattern}
              reduceMotion={reduceMotion}
              setReduceMotion={setReduceMotion}
              autostartEnabled={autostartEnabled}
              onToggleAutostart={handleToggleAutostart}
              closeToTrayEnabled={closeToTrayEnabled}
              onToggleCloseToTray={handleToggleCloseToTray}
              notifPermission={notifPermission}
              onRequestNotifPermission={requestNotificationPermission}
              pushRegStatus={pushRegStatus}
              onRegisterWebPush={handleRegisterWebPush}
              onResetAppearanceDefaults={() => {
                resetSettingsCategoryDefaults('appearance', window.localStorage);
                setUiTheme('vision-dark');
                setCustomTheme(DEFAULT_CUSTOM_THEME);
                setChatFontSize('base');
                setMessageDensity('cozy');
                setChatLayout('auto');
                setGlassIntensity('normal');
                setCornerStyle('rounded');
                setBgPattern('grid');
                setReduceMotion(false);
                appToast('Görünüm tercihleri varsayılana döndürüldü.', 'success');
              }}
              highlightCardId={highlightCardId}
            />
          )}

          {category === 'audio_studio' && (
            <SettingsAudioStudioTab
              subTab={audioSubTab}
              onChangeSubTab={setAudioSubTab}
              language={language}
              currentServerHost={currentServerHost}
              refreshAudioDevices={refreshAudioDevices}
              audioInputDevices={audioInputDevices}
              audioOutputDevices={audioOutputDevices}
              selectedInputDeviceId={selectedInputDeviceId}
              setSelectedInputDeviceId={setSelectedInputDeviceId}
              selectedOutputDeviceId={selectedOutputDeviceId}
              setSelectedOutputDeviceId={setSelectedOutputDeviceId}
              inputVolume={inputVolume}
              setInputVolume={setInputVolume}
              outputVolume={outputVolume}
              setOutputVolume={setOutputVolume}
              inputMode={inputMode}
              setInputMode={setInputMode}
              pttKey={pttKey}
              setPttKey={setPttKey}
              recordingKey={recordingKey}
              setRecordingKey={setRecordingKey}
              pttReleaseDelayMs={pttReleaseDelayMs}
              setPttReleaseDelayMs={setPttReleaseDelayMs}
              handleEchoMicTestToggle={handleEchoMicTestToggle}
              isMicTesting={isMicTesting}
              isEchoLoopbackActive={isEchoLoopbackActive}
              micEchoDelayMs={micEchoDelayMs}
              toggleMicTest={toggleMicTest}
              stopLocalEchoLoopback={stopLocalEchoLoopback}
              setMicEchoDelayMs={setMicEchoDelayMs}
              isSpeaking={isSpeaking}
              micVolumeLevel={micVolumeLevel}
              customSoundboard={customSoundboard}
              addCustomSound={addCustomSound}
              removeCustomSound={removeCustomSound}
              noiseSuppression={noiseSuppression}
              setNoiseSuppression={setNoiseSuppression}
              echoCancellation={echoCancellation}
              setEchoCancellation={setEchoCancellation}
              autoGainControl={autoGainControl}
              setAutoGainControl={setAutoGainControl}
              studioAudioDsp={studioAudioDsp}
              setStudioAudioDsp={setStudioAudioDsp}
              aiNoiseSuppression={aiNoiseSuppression}
              setAiNoiseSuppression={setAiNoiseSuppression}
              noiseProfile={noiseProfile}
              setNoiseProfile={setNoiseProfile}
              voiceFxPreset={voiceFxPreset}
              setVoiceFxPreset={setVoiceFxPreset}
              lowLatencyAudio={lowLatencyAudio}
              setLowLatencyAudio={setLowLatencyAudio}
              globalLoudnessNormalize={globalLoudnessNormalize}
              setGlobalLoudnessNormalize={setGlobalLoudnessNormalize}
              duckingEnabled={duckingEnabled}
              setDuckingEnabled={setDuckingEnabled}
              duckingLevel={duckingLevel}
              setDuckingLevel={setDuckingLevel}
              inputSensitivity={inputSensitivity}
              setInputSensitivity={setInputSensitivity}
              tsSoundEffectsEnabled={tsSoundEffectsEnabled}
              setTsSoundEffectsEnabled={setTsSoundEffectsEnabled}
              desktopNotificationsEnabled={desktopNotificationsEnabled}
              setDesktopNotificationsEnabled={setDesktopNotificationsEnabled}
              onResetAudioDefaults={() => {
                resetSettingsCategoryDefaults('audio', window.localStorage);
                setInputVolume(100);
                setOutputVolume(100);
                setInputMode('vad');
                setNoiseSuppression(true);
                setEchoCancellation(true);
                setAutoGainControl(true);
                setStudioAudioDsp(true);
                setNoiseProfile('balanced');
                setVoiceFxPreset('none');
                appToast('Ses ve DSP ayarları varsayılana döndürüldü.', 'success');
              }}
            />
          )}

          {category === 'video' && (
            <SettingsVideoTab
              advSettings={advSettings}
              updateAdv={updateAdv}
              defaultStreamHdr={defaultStreamHdr}
              onToggleDefaultStreamHdr={() => {
                const next = !defaultStreamHdr;
                setDefaultStreamHdr(next);
                try { localStorage.setItem('cakma_default_stream_hdr', String(next)); } catch {}
              }}
              defaultViewerQuality={defaultViewerQuality}
              onChangeDefaultViewerQuality={(q) => {
                setDefaultViewerQuality(q);
                try { localStorage.setItem('cakma_default_viewer_quality', q); } catch {}
              }}
              defaultStreamVolume={defaultStreamVolume}
              onChangeDefaultStreamVolume={(v) => {
                setDefaultStreamVolume(v);
                try { localStorage.setItem('cakma_default_stream_volume', String(v)); } catch {}
              }}
              isCameraTesting={isCameraTesting}
              onToggleCameraTest={toggleCameraTest}
              cameraVideoRef={cameraVideoRef}
              webcamBgMode={webcamBgMode}
              onChangeWebcamBgMode={setWebcamBgMode}
              onResetVideoDefaults={() => {
                resetSettingsCategoryDefaults('video', window.localStorage);
                setDefaultStreamHdr(false);
                setDefaultViewerQuality('auto');
                setDefaultStreamVolume(80);
                updateAdv({
                  useOpenH264: true,
                  hardwareAcceleration: true,
                  preferredCodec: 'auto',
                  cameraResolution: '720p',
                  cameraFps: 30,
                });
                appToast('Video tercihleri varsayılana döndürüldü.', 'success');
              }}
              highlightCardId={highlightCardId}
            />
          )}

          {category === 'gaming' && (
            <SettingsGamingTab
              subTab={gamingSubTab}
              onChangeSubTab={setGamingSubTab}
              language={language}
              currentUser={currentUser}
              overlayEnabled={overlayEnabled}
              setOverlayEnabled={setOverlayEnabled}
              detectedGame={detectedGame}
              refreshDetectedGame={refreshDetectedGame}
              autoGameDnd={autoGameDnd}
              setAutoGameDnd={setAutoGameDnd}
              overlayCorner={overlayCorner}
              onOverlayCornerChange={handleOverlayCornerChange}
              overlayOpacity={overlayOpacity}
              setOverlayOpacity={setOverlayOpacity}
              overlayConfig={overlayConfig}
              onUpdateOverlayConfig={updateOverlayConfig}
              overlayLocked={overlayLocked}
              onToggleOverlayLock={toggleOverlayLockSetting}
              customGameRules={customGameRules}
              setCustomGameRules={setCustomGameRules}
              customGameExeInput={customGameExeInput}
              setCustomGameExeInput={setCustomGameExeInput}
              customGameNameInput={customGameNameInput}
              setCustomGameNameInput={setCustomGameNameInput}
              customGameInputMode={customGameInputMode}
              setCustomGameInputMode={setCustomGameInputMode}
              customGameDspProfile={customGameDspProfile}
              setCustomGameDspProfile={setCustomGameDspProfile}
              customGameAutoOverlay={customGameAutoOverlay}
              setCustomGameAutoOverlay={setCustomGameAutoOverlay}
              runningProcesses={runningProcesses}
              setRunningProcesses={setRunningProcesses}
              loadingProcesses={loadingProcesses}
              setLoadingProcesses={setLoadingProcesses}
              pttKey={pttKey}
              setPttKey={setPttKey}
              recordingKey={recordingKey}
              setRecordingKey={setRecordingKey}
              pttReleaseDelayMs={pttReleaseDelayMs}
              setPttReleaseDelayMs={setPttReleaseDelayMs}
              advShortcuts={{
                muteShortcut: advSettings.muteShortcut,
                deafenShortcut: advSettings.deafenShortcut,
                screenShareShortcut: advSettings.screenShareShortcut,
              }}
              updateAdvShortcuts={(patch) => updateAdv(patch)}
              recordingShortcutFor={recordingShortcutFor}
              setRecordingShortcutFor={setRecordingShortcutFor}
              globalMuteShortcut={globalMuteShortcut}
              setGlobalMuteShortcut={setGlobalMuteShortcut}
              globalDeafenShortcut={globalDeafenShortcut}
              setGlobalDeafenShortcut={setGlobalDeafenShortcut}
              soundboardShortcut={soundboardShortcut}
              setSoundboardShortcut={setSoundboardShortcut}
              interactiveOverlayShortcut={interactiveOverlayShortcut}
              setInteractiveOverlayShortcut={setInteractiveOverlayShortcut}
              recordingGlobalFor={recordingGlobalFor}
              setRecordingGlobalFor={setRecordingGlobalFor}
              onResetGamingDefaults={() => {
                resetSettingsCategoryDefaults('gaming', window.localStorage);
                setOverlayEnabled(false);
                setOverlayCorner('top-right');
                setOverlayOpacity(90);
                setAutoGameDnd(false);
                setGlobalMuteShortcut('Ctrl+Shift+M');
                setGlobalDeafenShortcut('Ctrl+Shift+D');
                setSoundboardShortcut('Ctrl+Shift+B');
                setInteractiveOverlayShortcut(DEFAULT_INTERACTIVE_OVERLAY_HOTKEY);
                appToast('Oyun ve kısayol ayarları varsayılana döndürüldü.', 'success');
              }}
              highlightCardId={highlightCardId}
            />
          )}

          {category === 'comms' && (
            <SettingsCommsTab
              subTab={commsSubTab}
              onChangeSubTab={setCommsSubTab}
              currentServerHost={currentServerHost}
              currentUser={currentUser}
              updateProfileDetails={updateProfileDetails}
              advComms={{
                enterToSend: advSettings.enterToSend,
                autoPlayGifs: advSettings.autoPlayGifs,
                whisperMode: advSettings.whisperMode,
                whisperVolume: advSettings.whisperVolume,
                soundOnJoinLeave: advSettings.soundOnJoinLeave,
                soundOnMention: advSettings.soundOnMention,
                soundOnWhisper: advSettings.soundOnWhisper,
                soundOnStreamStart: advSettings.soundOnStreamStart,
              }}
              updateAdvComms={(patch) => updateAdv(patch)}
              showLinkPreviews={showLinkPreviews}
              setShowLinkPreviews={setShowLinkPreviews}
              userNotes={userNotes}
              setUserNote={setUserNote}
              tsSoundEffectsEnabled={tsSoundEffectsEnabled}
              setTsSoundEffectsEnabled={setTsSoundEffectsEnabled}
              soundPack={soundPack}
              setSoundPack={setSoundPack}
              pttBeepEnabled={pttBeepEnabled}
              setPttBeepEnabled={setPttBeepEnabled}
              desktopNotificationsEnabled={desktopNotificationsEnabled}
              setDesktopNotificationsEnabled={setDesktopNotificationsEnabled}
              notifPermission={notifPermission}
              onRequestNotifPermission={requestNotificationPermission}
              ringtonePack={ringtonePack}
              setRingtonePack={setRingtonePack}
              keywordAlerts={keywordAlerts}
              setKeywordAlerts={setKeywordAlerts}
              keywordInput={keywordInput}
              setKeywordInput={setKeywordInput}
              reminders={reminders}
              removeReminder={removeReminder}
              onResetCommsDefaults={() => {
                resetSettingsCategoryDefaults('comms', window.localStorage);
                setTsSoundEffectsEnabled(true);
                setSoundPack('modern');
                setRingtonePack('modern');
                setShowLinkPreviews(true);
                updateAdv({ enterToSend: true, autoPlayGifs: true, whisperMode: 'everyone', whisperVolume: 100 });
                appToast('Sohbet ve bildirim tercihleri varsayılana döndürüldü.', 'success');
              }}
              highlightCardId={highlightCardId}
            />
          )}

          {category === 'about' && (
            <SettingsAboutAndBackupTab
              appVersion={appVersion}
              isCheckingUpdate={isCheckingUpdate}
              onCheckUpdate={handleManualUpdateCheck}
              updateStatusMsg={updateStatusMsg}
              updateProgress={updateProgress}
              currentServerHost={currentServerHost}
              preferredCodec={advSettings.preferredCodec}
              onOpenLegalDoc={(docId) => setLegalModalDoc(docId)}
              highlightCardId={highlightCardId}
            />
          )}
        </Suspense>
      </WorkspaceShell>

      <LegalDocumentsModal
        isOpen={Boolean(legalModalDoc)}
        initialDocId={legalModalDoc || 'terms'}
        onClose={() => setLegalModalDoc(null)}
      />
    </>
  );
};
