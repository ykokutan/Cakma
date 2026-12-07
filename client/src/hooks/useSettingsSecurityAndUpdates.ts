import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { getInstalledAppVersion, isCapacitorAndroid, checkAndroidApkUpdate } from '../utils/androidUpdater';
import { authFetch } from '../utils/authFetch';

interface UseSettingsSecurityAndUpdatesParams {
  socket: Socket | null;
  currentServerHost: string;
  setOverlayCorner: (corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right') => void;
}

export function useSettingsSecurityAndUpdates({
  socket,
  currentServerHost,
  setOverlayCorner,
}: UseSettingsSecurityAndUpdatesParams) {
  const [appVersion, setAppVersion] = useState<string>('4.0.4');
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

  const [autostartEnabled, setAutostartEnabled] = useState(false);
  const [closeToTrayEnabled, setCloseToTrayEnabled] = useState(true);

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

  useEffect(() => {
    void getInstalledAppVersion().then((v) => setAppVersion(v));
  }, []);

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

  const updateOverlayConfig = async (patch: Partial<typeof overlayConfig>) => {
    const next = { ...overlayConfig, ...patch };
    setOverlayConfig(next);
    try { localStorage.setItem('dc_overlay_config', JSON.stringify(next)); } catch { /* ignore */ }
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      try {
        const { emit } = await import('@tauri-apps/api/event');
        await emit('overlay-config-changed', next);
      } catch { /* ignore */ }
    }
  };

  const toggleOverlayLockSetting = async () => {
    const next = !overlayLocked;
    setOverlayLocked(next);
    try { localStorage.setItem('dc_overlay_locked', next ? '1' : '0'); } catch { /* ignore */ }
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        const { emit } = await import('@tauri-apps/api/event');
        await invoke('set_overlay_ignore_cursor', { ignore: next });
        await emit('overlay-lock-changed', next);
      } catch { /* ignore */ }
    }
  };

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
    } catch { /* ignore */ }
  };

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
    socket.once('2fa_status_response', (res: { success: boolean; enabled?: boolean; backupCodes?: string[]; message?: string; error?: string }) => {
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
    });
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

  const handleManualUpdateCheck = async () => {
    setIsCheckingUpdate(true);
    setUpdateStatusMsg(null);
    setUpdateProgress(null);
    try {
      const isTauri =
        typeof window !== 'undefined' &&
        ('__TAURI_INTERNALS__' in window || window.location.hostname === 'tauri.localhost' || window.location.protocol === 'tauri:');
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
            setUpdateProgress({ percent: 0, downloadedMb: '0.0', totalMb: totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : '?' });
          } else if (event.event === 'Progress') {
            downloadedBytes += Number(event.data?.chunkLength || 0);
            const pct = totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 50;
            setUpdateProgress({ percent: pct, downloadedMb: (downloadedBytes / 1048576).toFixed(1), totalMb: totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : '?' });
          } else if (event.event === 'Finished') {
            setUpdateProgress((prev) => ({ percent: 100, downloadedMb: prev?.totalMb && prev.totalMb !== '?' ? prev.totalMb : prev?.downloadedMb || '0', totalMb: prev?.totalMb || '0' }));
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

  return {
    appVersion,
    updateProgress,
    pushRegStatus,
    notifPermission,
    overlayConfig,
    overlayLocked,
    autostartEnabled,
    closeToTrayEnabled,
    updateStatusMsg,
    isCheckingUpdate,
    twoFaSetup,
    setTwoFaSetup,
    twoFaQrDataUrl,
    setTwoFaQrDataUrl,
    twoFaCodeInput,
    setTwoFaCodeInput,
    twoFaDisablePassword,
    setTwoFaDisablePassword,
    twoFaDisableCode,
    setTwoFaDisableCode,
    qrApproveCode,
    setQrApproveCode,
    qrApproveLoading,
    qrApproveMsg,
    twoFaBackupCodes,
    twoFaStatusMsg,
    twoFaLoading,
    updateOverlayConfig,
    toggleOverlayLockSetting,
    handleToggleAutostart,
    handleToggleCloseToTray,
    handleOverlayCornerChange,
    handleApproveQrDevice,
    handleInit2fa,
    handleVerifyEnable2fa,
    handleDisable2fa,
    handleManualUpdateCheck,
    handleRegisterWebPush,
    requestNotificationPermission,
  };
}
