/**
 * Android Capacitor native voice foreground service + Bluetooth MediaSession + notification action bridge.
 * Safely degrades to no-op in Web / Tauri desktop environments.
 */

interface AndroidVoiceBridge {
  startVoiceService?: (roomName: string, username: string) => void;
  stopVoiceService?: () => void;
  updateMuteState?: (muted: boolean) => void;
  updateVoiceState?: (muted: boolean, deafened: boolean) => void;
  triggerHaptic?: (style?: 'light' | 'heavy') => void;
  setStreamWatchState?: (watching: boolean, autoPip: boolean) => void;
  enterPipMode?: () => boolean;
  consumePendingSharedPayload?: () => string;
  showChatReplyNotification?: (
    title: string,
    body: string,
    targetType: string,
    targetId: string,
    serverId: string,
    serverHost: string,
    sessionToken: string,
    allowQuickReply: boolean
  ) => void;
  showIncomingCallNotification?: (callerName: string, callId: string) => void;
  dismissIncomingCallNotification?: () => void;
}

export interface AndroidSharedPayload {
  mimeType?: string;
  text?: string;
  fileName?: string;
  fileSize?: number;
  dataUrl?: string;
  error?: string;
}

export const ANDROID_ACTION_TOGGLE_MUTE = 'com.cakma.app.ACTION_TOGGLE_MUTE';
export const ANDROID_ACTION_TOGGLE_DEAFEN = 'com.cakma.app.ACTION_TOGGLE_DEAFEN';
export const ANDROID_ACTION_LEAVE_VOICE = 'com.cakma.app.ACTION_LEAVE_VOICE';

function getAndroidBridge(): AndroidVoiceBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { CakmaAndroidBridge?: AndroidVoiceBridge };
  return w.CakmaAndroidBridge || null;
}

export function startNativeVoiceForegroundService(roomName: string, username: string): void {
  try {
    getAndroidBridge()?.startVoiceService?.(
      String(roomName || 'Ses Odası'),
      String(username || 'Kullanıcı')
    );
  } catch {
    // ignore outside Android WebView
  }
}

export function updateNativeVoiceState(muted: boolean, deafened: boolean): void {
  try {
    const bridge = getAndroidBridge();
    if (!bridge) return;
    if (bridge.updateVoiceState) {
      bridge.updateVoiceState(Boolean(muted), Boolean(deafened));
    } else {
      bridge.updateMuteState?.(Boolean(muted));
    }
  } catch {
    // ignore outside Android WebView
  }
}

export function stopNativeVoiceForegroundService(): void {
  try {
    getAndroidBridge()?.stopVoiceService?.();
  } catch {
    // ignore outside Android WebView
  }
}

export function triggerMobileHaptic(style: 'light' | 'heavy' = 'light'): void {
  try {
    const bridge = getAndroidBridge();
    if (bridge?.triggerHaptic) {
      bridge.triggerHaptic(style);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(style === 'heavy' ? 28 : 12);
    }
  } catch {
    // ignore unsupported environments
  }
}

export function subscribeNativeVoiceActions(handlers: {
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onDisconnect: () => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (ev: Event) => {
    const detail = (ev as CustomEvent<string>).detail;
    if (detail === ANDROID_ACTION_TOGGLE_MUTE) {
      handlers.onToggleMute();
    } else if (detail === ANDROID_ACTION_TOGGLE_DEAFEN) {
      handlers.onToggleDeafen();
    } else if (detail === ANDROID_ACTION_LEAVE_VOICE) {
      handlers.onDisconnect();
    }
  };
  window.addEventListener('cakma:android-voice-action', listener as EventListener);
  return () => {
    window.removeEventListener('cakma:android-voice-action', listener as EventListener);
  };
}

export function setupBluetoothVoiceMediaSession(opts: {
  roomName: string;
  username: string;
  isMuted: boolean;
  isDeafened?: boolean;
  onToggleMute: () => void;
  onDisconnect: () => void;
}): () => void {
  updateNativeVoiceState(opts.isMuted, Boolean(opts.isDeafened));

  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return () => {};
  }
  const ms = navigator.mediaSession;
  try {
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: `${opts.roomName || 'Ses Odası'} (${opts.isDeafened ? 'Sağırlaştırıldı' : opts.isMuted ? 'Mikrofon Kapalı' : 'Canlı Ses'})`,
        artist: opts.username || 'Çakma',
        album: 'Çakma Sesli İletişim',
      });
    }
    ms.playbackState = opts.isMuted ? 'paused' : 'playing';
  } catch {
    // ignore unsupported MediaMetadata environments
  }

  const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {
      // ignore action unsupported on this browser/webview
    }
  };

  setHandler('play', () => opts.onToggleMute());
  setHandler('pause', () => opts.onToggleMute());
  setHandler('stop', () => opts.onDisconnect());

  return () => {
    setHandler('play', null);
    setHandler('pause', null);
    setHandler('stop', null);
    try {
      ms.playbackState = 'none';
    } catch {
      // ignore
    }
  };
}

const AUTO_PIP_STORAGE_KEY = 'dc_auto_pip';
const activeStreamWatchSources = new Set<string>();

export function isAutoPipEnabled(): boolean {
  try {
    return typeof window === 'undefined' || localStorage.getItem(AUTO_PIP_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setAutoPipEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  try {
    localStorage.setItem(AUTO_PIP_STORAGE_KEY, next ? 'true' : 'false');
  } catch {}
  try {
    getAndroidBridge()?.setStreamWatchState?.(activeStreamWatchSources.size > 0, next);
  } catch {}
}

export function syncAndroidStreamWatchState(watching: boolean, sourceId = 'default'): void {
  const key = String(sourceId || 'default');
  if (watching) {
    activeStreamWatchSources.add(key);
  } else {
    activeStreamWatchSources.delete(key);
  }
  try {
    getAndroidBridge()?.setStreamWatchState?.(activeStreamWatchSources.size > 0, isAutoPipEnabled());
  } catch {}
}

export function requestAndroidPip(): boolean {
  try {
    const fn = getAndroidBridge()?.enterPipMode;
    if (typeof fn === 'function') {
      return Boolean(fn());
    }
  } catch {}
  return false;
}

export function consumeAndroidSharedPayload(): AndroidSharedPayload | null {
  try {
    const raw = getAndroidBridge()?.consumePendingSharedPayload?.();
    if (!raw || !raw.trim()) return null;
    const parsed = JSON.parse(raw) as AndroidSharedPayload;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function subscribeAndroidShareTarget(
  handler: (payload: AndroidSharedPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const checkNow = () => {
    const payload = consumeAndroidSharedPayload();
    if (payload) handler(payload);
  };
  checkNow();
  const listener = () => checkNow();
  window.addEventListener('cakma:android-share-received', listener);
  return () => {
    window.removeEventListener('cakma:android-share-received', listener);
  };
}

export function showNativeAndroidChatNotification(opts: {
  title: string;
  body: string;
  targetType: 'channel' | 'dm' | 'group_dm';
  targetId: string;
  serverId?: string;
  serverHost: string;
  sessionToken: string;
  allowQuickReply: boolean;
}): void {
  try {
    getAndroidBridge()?.showChatReplyNotification?.(
      String(opts.title || 'Yeni Mesaj'),
      String(opts.body || ''),
      opts.targetType,
      String(opts.targetId || ''),
      String(opts.serverId || ''),
      String(opts.serverHost || ''),
      String(opts.sessionToken || ''),
      Boolean(opts.allowQuickReply)
    );
  } catch {
    // ignore outside Android WebView
  }
}

export function showNativeIncomingCallNotification(callerName: string, callId: string): void {
  try {
    getAndroidBridge()?.showIncomingCallNotification?.(
      String(callerName || 'Kullanıcı'),
      String(callId || '')
    );
  } catch {
    // ignore outside Android WebView
  }
}

export function dismissNativeIncomingCallNotification(): void {
  try {
    getAndroidBridge()?.dismissIncomingCallNotification?.();
  } catch {
    // ignore outside Android WebView
  }
}

export function subscribeNativeCallActions(handlers: {
  onAccept: (callId?: string) => void;
  onDecline: (callId?: string) => void;
}): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<{ action?: string; callId?: string }>;
    const action = custom?.detail?.action;
    const callId = custom?.detail?.callId;
    if (action === 'accept') {
      handlers.onAccept(callId);
    } else if (action === 'decline') {
      handlers.onDecline(callId);
    }
  };
  window.addEventListener('cakma-native-call-action', listener);
  return () => {
    window.removeEventListener('cakma-native-call-action', listener);
  };
}
