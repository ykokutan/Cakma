import { useEffect, useMemo, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type { Channel, GroupDmRoom, Message, Server, User } from '../../types';
import type { UiThemeId } from '../types/common';
import type { NotificationLevel } from '../../utils/notificationPrefs';
import type { CustomThemeConfig } from '../../utils/themeBuilder';
import type { UserAudioEq } from '../../hooks/useRemoteAudioEqNormalizer';
import type { NoiseDspProfile } from '../../utils/noiseDspProfiles';
import { authFetch, getStoredAuthToken } from '../../utils/authFetch';
import { getDraftsSnapshot, mergeSyncedDrafts } from '../../utils/channelDrafts';
import { parseDeepLinkUrl } from '../../utils/deepLink';
import { loadCustomGameRules, resolveGameAudioProfile, type CustomGameRule } from '../../utils/gameDetectionRules';
import { upsertSavedAccount } from '../../utils/accountSwitcherStore';
import { configureGifCloudSync, hydrateGifPrefsFromCloud } from '../../utils/gifFavoritesStore';
import { getNetworkMetricsSnapshot } from '../NetworkMetricsContext';
import { useDesktopTrayAndShortcuts } from '../../hooks/useDesktopTrayAndShortcuts';

interface UseRealtimeNativeTrayAndCloudPrefsParams {
  socket: Socket | null;
  socketRef: MutableRefObject<Socket | null>;
  isAuthenticated: boolean;
  currentUser: User | null;
  currentUserRef: MutableRefObject<User | null>;
  currentServerHost: string;
  servers: Server[];
  groupDms: GroupDmRoom[];
  activeServer: Server | null;
  activeChannel: Channel | null;
  messagesMap: Record<string, Message[]>;
  onlineUsers: User[];
  connectedVoiceChannelId: string | null;
  isMuted: boolean;
  isDeafened: boolean;
  isSpeaking: boolean;
  isScreenSharing: boolean;
  screenStream: MediaStream | null;
  ping: number;
  userVolumes: Record<string, number>;
  inputModeRef: MutableRefObject<'vad' | 'ptt'>;
  noiseProfileRef: MutableRefObject<NoiseDspProfile>;
  autoGameDndRef: MutableRefObject<boolean>;
  preGameStatusRef: MutableRefObject<'online' | 'idle' | null>;
  preGameAudioProfileRef: MutableRefObject<{ inputMode: 'vad' | 'ptt'; noiseProfile: NoiseDspProfile } | null>;
  detectedGameStartedAtRef: MutableRefObject<{ name: string; startedAt: number } | null>;
  setDetectedGame: Dispatch<SetStateAction<string | null>>;
  setInputMode: (mode: 'vad' | 'ptt') => void;
  setNoiseProfile: (profile: NoiseDspProfile) => void;
  setOverlayEnabled: (enabled: boolean) => Promise<void>;
  globalMuteShortcut: string;
  globalDeafenShortcut: string;
  soundboardShortcut: string;
  interactiveOverlayShortcut: string;
  toggleMute: () => void;
  toggleDeafen: () => void;
  leaveVoiceChannel: () => void;
  joinVoiceChannel: (channelId: string, password?: string) => void;
  sendMessage: (content: string) => void;
  setUserVolume: (userId: string, volume: number) => void;
  updateProfileDetails: (details: { status?: 'online' | 'idle' | 'dnd' | 'offline' }) => void;
  joinServerByInvite: (code: string) => Promise<unknown>;
  stopRemoteAssist: () => void;
  pauseRemoteAssist: (paused: boolean) => void;
  pushDirectCallToast: (msg: string, variant?: 'info' | 'warning' | 'error' | 'success') => void;
  toggleOverlayWindow: () => Promise<void>;
  toggleMuteRef: MutableRefObject<() => void>;
  toggleDeafenRef: MutableRefObject<() => void>;
  leaveVoiceChannelRef: MutableRefObject<() => void>;
  cloudSyncLoadedUserRef: MutableRefObject<string | null>;
  uiTheme: UiThemeId;
  setUiTheme: (t: UiThemeId) => void;
  customTheme: CustomThemeConfig;
  setCustomTheme: (p: Partial<CustomThemeConfig>) => void;
  language: 'tr' | 'en' | 'de' | 'ru' | 'fr';
  setLanguage: (l: 'tr' | 'en' | 'de' | 'ru' | 'fr') => void;
  ringtonePack: 'modern' | 'classic' | 'minimal' | 'silent';
  setRingtonePack: (r: 'modern' | 'classic' | 'minimal' | 'silent') => void;
  showLinkPreviews: boolean;
  setShowLinkPreviews: (v: boolean) => void;
  userNotes: Record<string, string>;
  setUserNotes: Dispatch<SetStateAction<Record<string, string>>>;
  bookmarkedMessages: Message[];
  setBookmarkedMessages: (next: Message[]) => void;
  showcaseBadges: string[];
  setShowcaseBadgesState: Dispatch<SetStateAction<string[]>>;
  bookmarkMeta: Record<string, { note?: string; tag?: string }>;
  setBookmarkMetaState: Dispatch<SetStateAction<Record<string, { note?: string; tag?: string }>>>;
  personalNotes: Array<{ id: string; text: string; pinned: boolean; createdAt: string }>;
  setPersonalNotesState: Dispatch<SetStateAction<Array<{ id: string; text: string; pinned: boolean; createdAt: string }>>>;
  keywordAlerts: string[];
  setKeywordAlertsState: Dispatch<SetStateAction<string[]>>;
  setUserVolumes: Dispatch<SetStateAction<Record<string, number>>>;
  userAudioEq: Record<string, UserAudioEq>;
  setUserAudioEqState: Dispatch<SetStateAction<Record<string, UserAudioEq>>>;
  notificationPrefs: Record<string, NotificationLevel>;
  setNotificationPrefsState: Dispatch<SetStateAction<Record<string, NotificationLevel>>>;
}

export function useRealtimeNativeTrayAndCloudPrefs({
  socket,
  socketRef,
  isAuthenticated,
  currentUser,
  currentUserRef,
  currentServerHost,
  servers,
  groupDms,
  activeServer,
  activeChannel,
  messagesMap,
  onlineUsers,
  connectedVoiceChannelId,
  isMuted,
  isDeafened,
  isSpeaking,
  isScreenSharing,
  screenStream,
  ping,
  userVolumes,
  inputModeRef,
  noiseProfileRef,
  autoGameDndRef,
  preGameStatusRef,
  preGameAudioProfileRef,
  detectedGameStartedAtRef,
  setDetectedGame,
  setInputMode,
  setNoiseProfile,
  setOverlayEnabled,
  globalMuteShortcut,
  globalDeafenShortcut,
  soundboardShortcut,
  interactiveOverlayShortcut,
  toggleMute,
  toggleDeafen,
  leaveVoiceChannel,
  joinVoiceChannel,
  sendMessage,
  setUserVolume,
  updateProfileDetails,
  joinServerByInvite,
  stopRemoteAssist,
  pauseRemoteAssist,
  pushDirectCallToast,
  toggleOverlayWindow,
  toggleMuteRef,
  toggleDeafenRef,
  leaveVoiceChannelRef,
  cloudSyncLoadedUserRef,
  uiTheme,
  setUiTheme,
  customTheme,
  setCustomTheme,
  language,
  setLanguage,
  ringtonePack,
  setRingtonePack,
  showLinkPreviews,
  setShowLinkPreviews,
  userNotes,
  setUserNotes,
  bookmarkedMessages,
  setBookmarkedMessages,
  showcaseBadges,
  setShowcaseBadgesState,
  bookmarkMeta,
  setBookmarkMetaState,
  personalNotes,
  setPersonalNotesState,
  keywordAlerts,
  setKeywordAlertsState,
  setUserVolumes,
  userAudioEq,
  setUserAudioEqState,
  notificationPrefs,
  setNotificationPrefsState,
}: UseRealtimeNativeTrayAndCloudPrefsParams) {
  const joinVoiceChannelRef = useRef(joinVoiceChannel);
  const sendMessageRef = useRef(sendMessage);
  const setUserVolumeRef = useRef(setUserVolume);
  const updateProfileDetailsRef = useRef(updateProfileDetails);
  const joinServerByInviteRef = useRef(joinServerByInvite);
  const stopRemoteAssistRef = useRef(stopRemoteAssist);
  const pauseRemoteAssistRef = useRef(pauseRemoteAssist);
  const pushDirectCallToastRef = useRef(pushDirectCallToast);
  const toggleOverlayWindowRef = useRef(toggleOverlayWindow);

  useEffect(() => {
    toggleMuteRef.current = toggleMute;
    toggleDeafenRef.current = toggleDeafen;
    leaveVoiceChannelRef.current = leaveVoiceChannel;
    joinVoiceChannelRef.current = joinVoiceChannel;
    sendMessageRef.current = sendMessage;
    setUserVolumeRef.current = setUserVolume;
    updateProfileDetailsRef.current = updateProfileDetails;
    joinServerByInviteRef.current = joinServerByInvite;
    stopRemoteAssistRef.current = stopRemoteAssist;
    pauseRemoteAssistRef.current = pauseRemoteAssist;
    pushDirectCallToastRef.current = pushDirectCallToast;
    toggleOverlayWindowRef.current = toggleOverlayWindow;
  });

  useEffect(() => {
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (!isTauri) return;

    let cancelled = false;
    const unlistenTrayFns: Array<() => void> = [];
    let gameTimer: ReturnType<typeof setInterval> | null = null;
    let lastDetectedGame: string | null = null;

    (async () => {
      try {
        const { listen } = await import('@tauri-apps/api/event');
        const fns = await Promise.all([
          listen('tray-toggle-mute', () => toggleMuteRef.current()),
          listen('tray-toggle-deafen', () => toggleDeafenRef.current()),
          listen('tray-leave-voice', () => leaveVoiceChannelRef.current()),
          listen('tray-toggle-overlay', () => {
            void toggleOverlayWindowRef.current();
          }),
          listen('tray-open-settings', () => {
            window.dispatchEvent(new CustomEvent('cakma:open-settings'));
          }),
          listen<string>('tray-set-status', (ev) => {
            const st = ev.payload;
            if (st === 'online' || st === 'idle' || st === 'dnd' || st === 'offline') {
              updateProfileDetailsRef.current({ status: st });
            }
          }),
          listen<string>('deep-link-url', (ev) => {
            const parsed = parseDeepLinkUrl(ev.payload);
            if (parsed?.type === 'invite' && isAuthenticated) {
              void joinServerByInviteRef.current(parsed.code);
            }
          }),
          listen('remote-assist-emergency-stop', () => {
            stopRemoteAssistRef.current();
            pushDirectCallToastRef.current('Acil Durdurma (Ctrl+Alt+Esc / Pause): Uzaktan kontrol kesildi.', 'warning');
          }),
          listen<{ action?: string; paused?: boolean }>('remote-assist-hud-action', (ev) => {
            const p = ev.payload || {};
            if (p.action === 'stop') stopRemoteAssistRef.current();
            else if (p.action === 'toggle_pause') pauseRemoteAssistRef.current(Boolean(p.paused));
          }),
        ]);
        if (cancelled) fns.forEach((fn) => fn());
        else unlistenTrayFns.push(...fns);
      } catch {}

      if (cancelled) return;

      try {
        const { invoke } = await import('@tauri-apps/api/core');
        if (localStorage.getItem('dc_overlay_enabled') === 'true' && isAuthenticated) {
          invoke('set_overlay_window', { enabled: true }).catch(() => {});
        }
        if (isAuthenticated) {
          invoke<string | null>('take_pending_deep_link')
            .then((pendingUrl) => {
              const parsed = parseDeepLinkUrl(pendingUrl);
              if (parsed?.type === 'invite') void joinServerByInviteRef.current(parsed.code);
            })
            .catch(() => {});
        }
        const pollGame = async () => {
          if (!socket || !isAuthenticated) return;
          try {
            const customRules = loadCustomGameRules();
            const game = await invoke<string | null>('detect_running_game_with_rules', { customRules });
            setDetectedGame(game || null);
            if (game !== lastDetectedGame) {
              lastDetectedGame = game;
              if (game) {
                const startedAt = Date.now();
                detectedGameStartedAtRef.current = { name: game, startedAt };
                socket.emit('user_update_activity', { activity: { type: 'playing', name: game, startedAt } });
                const prof = resolveGameAudioProfile(game, customRules as CustomGameRule[]);
                if (prof) {
                  if (!preGameAudioProfileRef.current) {
                    preGameAudioProfileRef.current = {
                      inputMode: inputModeRef.current,
                      noiseProfile: noiseProfileRef.current,
                    };
                  }
                  if (prof.inputMode) setInputMode(prof.inputMode);
                  if (prof.dspProfile) setNoiseProfile(prof.dspProfile);
                  if (prof.autoOpenOverlay) invoke('set_overlay_window', { enabled: true }).catch(() => {});
                }
              } else {
                detectedGameStartedAtRef.current = null;
                if (currentUserRef.current?.activity?.type !== 'custom') {
                  socket.emit('user_update_activity', { activity: null });
                }
                if (preGameAudioProfileRef.current) {
                  const prev = preGameAudioProfileRef.current;
                  preGameAudioProfileRef.current = null;
                  setInputMode(prev.inputMode);
                  setNoiseProfile(prev.noiseProfile);
                }
              }
              if (autoGameDndRef.current) {
                const currSt = currentUserRef.current?.status;
                if (game && (currSt === 'online' || currSt === 'idle')) {
                  preGameStatusRef.current = currSt;
                  updateProfileDetailsRef.current({ status: 'dnd' });
                } else if (!game && preGameStatusRef.current) {
                  const restoreTo = preGameStatusRef.current;
                  preGameStatusRef.current = null;
                  updateProfileDetailsRef.current({ status: restoreTo });
                }
              }
            }
          } catch {}
        };
        pollGame();
        gameTimer = setInterval(pollGame, 10000);
      } catch {}
    })();

    return () => {
      cancelled = true;
      unlistenTrayFns.forEach((fn) => fn());
      if (gameTimer) clearInterval(gameTimer);
    };
  }, [socket, isAuthenticated]);

  const activeTrayVoiceChannelName = useMemo(() => {
    if (!connectedVoiceChannelId) return undefined;
    const srvCh = servers.flatMap((s) => s.channels).find((c) => c.id === connectedVoiceChannelId)?.name;
    if (srvCh) return srvCh;
    const gdm = groupDms.find((g) => g.voiceChannelId === connectedVoiceChannelId);
    return gdm ? gdm.name : undefined;
  }, [connectedVoiceChannelId, servers, groupDms]);

  useDesktopTrayAndShortcuts({
    isTauri:
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:') &&
      !window.location.search.includes('overlay=1'),
    isAuthenticated,
    inVoice: Boolean(connectedVoiceChannelId),
    isMuted,
    isDeafened,
    status: currentUser?.status || 'online',
    voiceChannelName: activeTrayVoiceChannelName,
    globalMuteShortcut,
    globalDeafenShortcut,
    soundboardShortcut,
    interactiveOverlayShortcut,
    clipShortcut: (() => {
      try {
        return localStorage.getItem('dc_clip_shortcut') || 'Alt+F10';
      } catch {
        return 'Alt+F10';
      }
    })(),
    onToggleMute: toggleMute,
    onToggleDeafen: toggleDeafen,
    onTriggerSoundboard: () => window.dispatchEvent(new CustomEvent('cakma-open-soundboard')),
    onTriggerClip: () => window.dispatchEvent(new CustomEvent('cakma-capture-clip')),
  });

  const emitOverlayStateRef = useRef<() => void>(() => {});
  useEffect(() => {
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (!isTauri || (typeof window !== 'undefined' && window.location.search.includes('overlay=1'))) return;

    const currentVoiceCh = servers.flatMap((s) => s.channels).find((c) => c.id === connectedVoiceChannelId);
    const speakers = onlineUsers
      .filter((u) => connectedVoiceChannelId && u.currentVoiceChannelId === connectedVoiceChannelId)
      .map((u) => ({
        id: u.id,
        username: u.username,
        avatar: u.avatar,
        isSpeaking: u.id === currentUser?.id ? isSpeaking : u.isSpeaking,
        isMuted: u.id === currentUser?.id ? isMuted : u.isMuted,
        isDeafened: u.id === currentUser?.id ? isDeafened : u.isDeafened,
        isHandRaised: u.isHandRaised,
        volume: userVolumes[u.id] ?? 100,
      }));
    const voiceChannels = (activeServer?.channels || [])
      .filter((c) => c.type === 'voice' || c.type === 'stage')
      .map((c) => ({
        id: c.id,
        name: c.name,
        userCount: onlineUsers.filter((u) => u.currentVoiceChannelId === c.id).length,
      }));
    const activeChatMsgs = activeChannel ? messagesMap[activeChannel.id] || [] : [];
    const recentMessages = activeChatMsgs.slice(-15).map((m) => ({
      id: m.id,
      author: m.author.username,
      content: m.content,
      timestamp: m.timestamp,
    }));

    const pushOverlay = () => {
      import('@tauri-apps/api/event')
        .then(({ emit }) =>
          emit('overlay-speakers-update', {
            speakers,
            voiceChannels,
            recentMessages,
            activeChatName: activeChannel?.name || '',
            inVoice: Boolean(connectedVoiceChannelId),
            channelId: connectedVoiceChannelId || '',
            channelName: currentVoiceCh?.name || '',
            ping: getNetworkMetricsSnapshot().ping,
            isMuted,
            isDeafened,
            isScreenSharing,
            streamFps: isScreenSharing
              ? Math.round(screenStream?.getVideoTracks()?.[0]?.getSettings?.()?.frameRate || 30)
              : 0,
          })
        )
        .catch(() => {});
    };

    emitOverlayStateRef.current = pushOverlay;
    pushOverlay();
  }, [onlineUsers, connectedVoiceChannelId, isSpeaking, isMuted, isDeafened, isScreenSharing, screenStream, ping, currentUser, servers, userVolumes, activeServer, activeChannel, messagesMap]);

  useEffect(() => {
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (!isTauri || (typeof window !== 'undefined' && window.location.search.includes('overlay=1'))) return;

    let unlisteners: Array<() => void> = [];
    import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        unlisteners = await Promise.all([
          listen('overlay-ready', () => emitOverlayStateRef.current()),
          listen('overlay-close-requested', () => setOverlayEnabled(false)),
          listen('overlay-toggle-mute', () => toggleMuteRef.current()),
          listen('overlay-toggle-deafen', () => toggleDeafenRef.current()),
          listen('overlay-leave-voice', () => leaveVoiceChannelRef.current()),
          listen<{ userId?: string; volume?: number }>('overlay-set-user-volume', (ev) => {
            const uid = ev.payload?.userId;
            const vol = Number(ev.payload?.volume);
            if (uid && Number.isFinite(vol)) setUserVolumeRef.current(uid, Math.max(0, Math.min(200, vol)));
          }),
          listen<{ channelId?: string }>('overlay-switch-voice-channel', (ev) => {
            if (ev.payload?.channelId) joinVoiceChannelRef.current(ev.payload.channelId);
          }),
          listen<{ text?: string }>('overlay-send-chat', (ev) => {
            const text = String(ev.payload?.text || '').trim();
            if (text) sendMessageRef.current(text);
          }),
          listen('overlay-capture-clip', () => window.dispatchEvent(new CustomEvent('cakma-capture-clip'))),
        ]);
      })
      .catch(() => {});

    return () => unlisteners.forEach((u) => u());
  }, [setOverlayEnabled]);

  useEffect(() => {
    const uname = currentUser?.username?.trim();
    if (!uname || !isAuthenticated) return;
    try {
      const raw = localStorage.getItem('dc_clone_auth');
      if (raw) {
        const parsed = JSON.parse(raw) as { token?: string; mediaToken?: string };
        if (parsed?.token && parsed.token !== '__cookie__') {
          upsertSavedAccount({
            id: currentUser?.id || uname.toLowerCase(),
            username: uname,
            avatar: currentUser?.avatar || '🎮',
            serverHost: currentServerHost,
            token: parsed.token,
            mediaToken: parsed.mediaToken,
            role: currentUser?.role,
          });
        }
      }
    } catch {}
  }, [currentUser?.id, currentUser?.username, currentUser?.avatar, currentUser?.role, isAuthenticated, currentServerHost]);

  useEffect(() => {
    const uname = currentUser?.username?.trim();
    if (!uname || !isAuthenticated) {
      configureGifCloudSync('', null);
      return;
    }
    configureGifCloudSync(currentServerHost, uname);
    if (cloudSyncLoadedUserRef.current === uname) return;
    cloudSyncLoadedUserRef.current = uname;
    authFetch(currentServerHost, `/api/user-prefs/${encodeURIComponent(uname)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        const prefs = res?.prefs;
        if (!prefs) return;
        hydrateGifPrefsFromCloud(prefs);
        if (prefs.uiTheme) setUiTheme(prefs.uiTheme);
        if (prefs.customTheme && typeof prefs.customTheme === 'object') setCustomTheme(prefs.customTheme);
        if (prefs.language) setLanguage(prefs.language);
        if (prefs.ringtonePack) setRingtonePack(prefs.ringtonePack);
        if (typeof prefs.showLinkPreviews === 'boolean') setShowLinkPreviews(prefs.showLinkPreviews);
        if (prefs.userNotes && typeof prefs.userNotes === 'object') {
          setUserNotes(prefs.userNotes);
          try { localStorage.setItem('dc_user_notes', JSON.stringify(prefs.userNotes)); } catch {}
        }
        if (Array.isArray(prefs.bookmarkedMessages)) {
          setBookmarkedMessages(prefs.bookmarkedMessages);
          try { localStorage.setItem('dc_bookmarked_messages', JSON.stringify(prefs.bookmarkedMessages)); } catch {}
        }
        if (prefs.userVolumes && typeof prefs.userVolumes === 'object') {
          setUserVolumes(prefs.userVolumes);
          try { localStorage.setItem('dc_user_volumes', JSON.stringify(prefs.userVolumes)); } catch {}
        }
        if (prefs.userAudioEq && typeof prefs.userAudioEq === 'object') {
          setUserAudioEqState(prefs.userAudioEq);
          try { localStorage.setItem('cakma_user_audio_eq', JSON.stringify(prefs.userAudioEq)); } catch {}
        }
        if (prefs.notificationPrefs && typeof prefs.notificationPrefs === 'object') {
          setNotificationPrefsState(prefs.notificationPrefs);
          try { localStorage.setItem('dc_notification_prefs', JSON.stringify(prefs.notificationPrefs)); } catch {}
        }
        if (prefs.drafts && typeof prefs.drafts === 'object') mergeSyncedDrafts(prefs.drafts);
        if (Array.isArray(prefs.showcaseBadges)) {
          const clean = prefs.showcaseBadges.slice(0, 3);
          setShowcaseBadgesState(clean);
          try { localStorage.setItem('dc_showcase_badges', JSON.stringify(clean)); } catch {}
        }
        if (prefs.bookmarkMeta && typeof prefs.bookmarkMeta === 'object') {
          setBookmarkMetaState(prefs.bookmarkMeta);
          try { localStorage.setItem('dc_bookmark_meta', JSON.stringify(prefs.bookmarkMeta)); } catch {}
        }
        if (Array.isArray(prefs.personalNotes)) {
          setPersonalNotesState(prefs.personalNotes);
          try { localStorage.setItem('dc_personal_notes', JSON.stringify(prefs.personalNotes)); } catch {}
        }
        if (Array.isArray(prefs.keywordAlerts)) {
          setKeywordAlertsState(prefs.keywordAlerts);
          try { localStorage.setItem('dc_keyword_alerts', JSON.stringify(prefs.keywordAlerts)); } catch {}
        }
      })
      .catch(() => {});
  }, [currentUser?.username, isAuthenticated, currentServerHost]);

  useEffect(() => {
    const uname = currentUser?.username?.trim();
    if (!uname || !isAuthenticated) return;
    let timer: number | undefined;
    const onDraftChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<{ channelId?: string; text?: string }>).detail;
      if (!detail?.channelId) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        socketRef.current?.emit('sync_message_draft', {
          channelId: detail.channelId,
          text: detail.text || '',
        });
        if (cloudSyncLoadedUserRef.current === uname && getStoredAuthToken()) {
          authFetch(currentServerHost, `/api/user-prefs/${encodeURIComponent(uname)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ drafts: getDraftsSnapshot() }),
          }).catch(() => {});
        }
      }, 1200);
    };
    window.addEventListener('cakma-draft-changed', onDraftChanged);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('cakma-draft-changed', onDraftChanged);
    };
  }, [currentUser?.username, isAuthenticated, currentServerHost, socketRef, cloudSyncLoadedUserRef]);

  useEffect(() => {
    const uname = currentUser?.username?.trim();
    if (!uname || !isAuthenticated || cloudSyncLoadedUserRef.current !== uname) return;
    const timer = window.setTimeout(() => {
      authFetch(currentServerHost, `/api/user-prefs/${encodeURIComponent(uname)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uiTheme,
          customTheme,
          language,
          ringtonePack,
          showLinkPreviews,
          userNotes,
          bookmarkedMessages,
          showcaseBadges,
          bookmarkMeta,
          personalNotes,
          keywordAlerts,
          userVolumes,
          userAudioEq,
          notificationPrefs,
        }),
      }).catch(() => {});
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    currentUser?.username,
    isAuthenticated,
    currentServerHost,
    uiTheme,
    customTheme,
    language,
    ringtonePack,
    showLinkPreviews,
    userNotes,
    bookmarkedMessages,
    showcaseBadges,
    bookmarkMeta,
    personalNotes,
    keywordAlerts,
    userVolumes,
    userAudioEq,
    notificationPrefs,
  ]);
}
