import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';
import { useSocial } from '../context/SocialContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { LegalDocumentId } from '../data/legalDocuments';
import { appToast } from '../utils/appDialogs';
import { loadCustomGameRules, type CustomGameRule, type GameDspProfilePref, type GameInputModePref } from '../utils/gameDetectionRules';
import { createMicEchoLoopback, type MicEchoLoopbackHandle } from '../utils/micEchoTester';
import type { AudioStudioSubTab } from '../components/settings/SettingsAudioStudioTab';
import type { CommsSubTab } from '../components/settings/SettingsCommsTab';
import type { GamingSubTab } from '../components/settings/SettingsGamingTab';
import type { SecuritySubTab } from '../components/settings/SettingsSecurityTab';
import { SETTINGS_SEARCH_INDEX, type SearchIndexEntry, type SettingsCategoryId } from '../components/settings/settingsSearchIndex';
import { useSettingsSecurityAndUpdates } from './useSettingsSecurityAndUpdates';

export function useSettingsModalState() {
  const { currentUser, currentServerHost } = useAuth();
  const {
    setGlobalMuteShortcut,
    setGlobalDeafenShortcut,
    setSoundboardShortcut,
    setInteractiveOverlayShortcut,
  } = useVoice();
  const { updateProfile } = useSocial();
  const {
    socket,
    selectedInputDeviceId,
    outputVolume,
    isMicTesting,
    toggleMicTest,
    setOverlayCorner,
    updateProfileDetails,
  } = useWorkspace();

  const [category, setCategory] = useState<SettingsCategoryId>('audio_studio');
  const [audioSubTab, setAudioSubTab] = useState<AudioStudioSubTab>('audio');
  const [securitySubTab, setSecuritySubTab] = useState<SecuritySubTab>('auth');
  const [gamingSubTab, setGamingSubTab] = useState<GamingSubTab>('overlay');
  const [commsSubTab, setCommsSubTab] = useState<CommsSubTab>('chats');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [highlightCardId, setHighlightCardId] = useState<string | null>(null);
  const contentScrollRef = useRef<HTMLDivElement>(null);

  const [username, setUsername] = useState(currentUser?.username || '');
  const [avatar, setAvatar] = useState(currentUser?.avatar || '🎮');
  const [profileStatus, setProfileStatus] = useState<'online' | 'idle' | 'dnd' | 'offline'>(currentUser?.status || 'online');
  const [profileStatusMessage, setProfileStatusMessage] = useState(currentUser?.statusMessage || 'Çevrimiçi');
  const [profileBio, setProfileBio] = useState(currentUser?.bio || '');
  const [profileBannerColor, setProfileBannerColor] = useState(currentUser?.bannerColor || 'from-indigo-600 via-purple-600 to-pink-600');
  const [profileBannerImage, setProfileBannerImage] = useState(currentUser?.bannerImage || '');
  const [bannerUrlInput, setBannerUrlInput] = useState('');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [idCopied, setIdCopied] = useState(false);
  const [profileUploadErr, setProfileUploadErr] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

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
    } catch { /* ignore */ }
    return defaults;
  });

  const updateAdv = (patch: Partial<typeof advSettings>) => {
    setAdvSettings((prev: typeof advSettings) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem('cakma_advanced_settings', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const [recordingKey, setRecordingKey] = useState(false);
  const [recordingShortcutFor, setRecordingShortcutFor] = useState<null | 'muteShortcut' | 'deafenShortcut' | 'screenShareShortcut'>(null);
  const [recordingGlobalFor, setRecordingGlobalFor] = useState<null | 'mute' | 'deafen' | 'soundboard' | 'overlayInteractive'>(null);
  const [customGameRules, setCustomGameRules] = useState<CustomGameRule[]>(() => loadCustomGameRules());
  const [customGameExeInput, setCustomGameExeInput] = useState('');
  const [customGameNameInput, setCustomGameNameInput] = useState('');
  const [customGameInputMode, setCustomGameInputMode] = useState<GameInputModePref>('auto');
  const [customGameDspProfile, setCustomGameDspProfile] = useState<GameDspProfilePref>('auto');
  const [customGameAutoOverlay, setCustomGameAutoOverlay] = useState(false);
  const [runningProcesses, setRunningProcesses] = useState<string[]>([]);
  const [loadingProcesses, setLoadingProcesses] = useState(false);
  const [keywordInput, setKeywordInput] = useState('');
  const [legalModalDoc, setLegalModalDoc] = useState<LegalDocumentId | null>(null);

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
    try { echoTesterRef.current?.stop(); } catch { /* ignore */ }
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
    if (isEchoLoopbackActive && echoTesterRef.current) echoTesterRef.current.setDelayMs(micEchoDelayMs);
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
        selectedInputDeviceId && selectedInputDeviceId !== 'default' ? { deviceId: { exact: selectedInputDeviceId } } : true;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      echoStreamRef.current = stream;
      echoTesterRef.current = createMicEchoLoopback(stream, micEchoDelayMs, Math.min(1, outputVolume / 100));
      setIsEchoLoopbackActive(true);
    } catch {
      appToast('Mikrofon yankı testi başlatılamadı. Mikrofon iznini kontrol edin.', 'warning');
    }
  };

  useEffect(() => () => {
    if (cameraStreamRef.current) cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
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

  const handleSaveProfile = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!username.trim()) return;
    const trimmedUrl = avatarUrlInput.trim();
    const finalAvatar = trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://') ? trimmedUrl : avatar;
    const trimmedBannerUrl = bannerUrlInput.trim();
    const finalBannerImage = trimmedBannerUrl.startsWith('http://') || trimmedBannerUrl.startsWith('https://') ? trimmedBannerUrl : profileBannerImage;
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
        profileBannerColor !== (currentUser.bannerColor || 'from-indigo-600 via-purple-600 to-pink-600') ||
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
    setProfileBannerColor(currentUser.bannerColor || 'from-indigo-600 via-purple-600 to-pink-600');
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
    if (entry.category === 'audio_studio' && entry.subTab) setAudioSubTab(entry.subTab as AudioStudioSubTab);
    else if (entry.category === 'security' && entry.subTab) setSecuritySubTab(entry.subTab as SecuritySubTab);
    else if (entry.category === 'gaming' && entry.subTab) setGamingSubTab(entry.subTab as GamingSubTab);
    else if (entry.category === 'comms' && entry.subTab) setCommsSubTab(entry.subTab as CommsSubTab);
    setSettingsSearch('');
    if (entry.cardId) {
      const targetId = entry.cardId;
      setHighlightCardId(targetId);
      window.setTimeout(() => {
        const el = document.querySelector(`[data-setting-card-id="${targetId}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
      window.setTimeout(() => setHighlightCardId((prev) => (prev === targetId ? null : prev)), 2200);
    }
  };

  const secAndUpdates = useSettingsSecurityAndUpdates({ socket, currentServerHost, setOverlayCorner });

  return {
    category, setCategory,
    audioSubTab, setAudioSubTab,
    securitySubTab, setSecuritySubTab,
    gamingSubTab, setGamingSubTab,
    commsSubTab, setCommsSubTab,
    settingsSearch, setSettingsSearch,
    highlightCardId, contentScrollRef,
    username, setUsername,
    avatar, setAvatar,
    profileStatus, setProfileStatus,
    profileStatusMessage, setProfileStatusMessage,
    profileBio, setProfileBio,
    profileBannerColor, setProfileBannerColor,
    profileBannerImage, setProfileBannerImage,
    bannerUrlInput, setBannerUrlInput,
    avatarUrlInput, setAvatarUrlInput,
    idCopied, setIdCopied,
    profileUploadErr, setProfileUploadErr,
    savedSuccess,
    defaultStreamHdr, setDefaultStreamHdr,
    defaultViewerQuality, setDefaultViewerQuality,
    defaultStreamVolume, setDefaultStreamVolume,
    duckingEnabled, setDuckingEnabled,
    duckingLevel, setDuckingLevel,
    advSettings, updateAdv,
    recordingKey, setRecordingKey,
    recordingShortcutFor, setRecordingShortcutFor,
    recordingGlobalFor, setRecordingGlobalFor,
    customGameRules, setCustomGameRules,
    customGameExeInput, setCustomGameExeInput,
    customGameNameInput, setCustomGameNameInput,
    customGameInputMode, setCustomGameInputMode,
    customGameDspProfile, setCustomGameDspProfile,
    customGameAutoOverlay, setCustomGameAutoOverlay,
    runningProcesses, setRunningProcesses,
    loadingProcesses, setLoadingProcesses,
    keywordInput, setKeywordInput,
    legalModalDoc, setLegalModalDoc,
    isCameraTesting, cameraVideoRef, toggleCameraTest,
    micEchoDelayMs, setMicEchoDelayMs,
    isEchoLoopbackActive, stopLocalEchoLoopback, handleEchoMicTestToggle,
    handleSaveProfile, isProfileDirty, handleResetProfileChanges,
    normalizedSearch, filteredSearchMatches, jumpToSearchEntry,
    ...secAndUpdates,
  };
}
