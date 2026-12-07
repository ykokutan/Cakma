import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { Socket } from 'socket.io-client';
import type { User } from '../../types';
import { STATUS_EXPIRY_KEY, isStatusExpired } from '../../utils/statusExpiry';
import { authFetch, getStoredAuthToken } from '../../utils/authFetch';
import { appToast } from '../../utils/appDialogs';
import { playTeamSpeakChime, sendDesktopNotification } from '../../utils/tsSoundEffects';
import { setNetworkPing, setNetworkTelemetry } from '../NetworkMetricsContext';

interface UseSessionHealthAndIdleParams {
  socket: Socket | null;
  isAuthenticated: boolean;
  currentUser: User | null;
  currentUserRef: MutableRefObject<User | null>;
  currentServerHost: string;
  currentServerHostRef: MutableRefObject<string>;
  tsSoundEffectsRef: MutableRefObject<boolean>;
  unreadCounts: Record<string, number>;
}

export function useSessionHealthAndIdle({
  socket,
  isAuthenticated,
  currentUser,
  currentUserRef,
  currentServerHost,
  currentServerHostRef,
  tsSoundEffectsRef,
  unreadCounts,
}: UseSessionHealthAndIdleParams) {
  useEffect(() => {
    if (!socket || !isAuthenticated || !currentUser) return;
    const checkExpiry = () => {
      try {
        const raw = localStorage.getItem(STATUS_EXPIRY_KEY);
        if (!raw) return;
        const expiresAt = Number(raw);
        if (isStatusExpired(expiresAt)) {
          localStorage.removeItem(STATUS_EXPIRY_KEY);
          socket.emit('update_profile_details', { statusMessage: 'Çevrimiçi' });
        }
      } catch {}
    };
    checkExpiry();
    const timer = window.setInterval(checkExpiry, 30000);
    return () => window.clearInterval(timer);
  }, [socket, isAuthenticated, currentUser]);

  const lastUserActivityRef = useRef<number>(Date.now());
  const autoIdleTriggeredRef = useRef<boolean>(false);

  useEffect(() => {
    if (!socket || !isAuthenticated || !currentUser) return;

    const markActive = () => {
      lastUserActivityRef.current = Date.now();
      if (autoIdleTriggeredRef.current) {
        autoIdleTriggeredRef.current = false;
        socket.emit('update_user_state', { status: 'online' });
      }
    };

    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const idleTimer = window.setInterval(() => {
      if (
        currentUserRef.current?.status === 'online' &&
        !autoIdleTriggeredRef.current &&
        Date.now() - lastUserActivityRef.current >= 10 * 60 * 1000
      ) {
        autoIdleTriggeredRef.current = true;
        socket.emit('update_user_state', { status: 'idle' });
      }
    }, 30000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.clearInterval(idleTimer);
    };
  }, [socket, isAuthenticated, currentUser, currentUserRef]);

  useEffect(() => {
    const total = Object.values(unreadCounts).reduce((sum, n) => sum + (Number(n) || 0), 0);
    if (typeof document !== 'undefined') {
      document.title = total > 0 ? `(${total}) Çakma` : 'Çakma';
    }
    const isTauri =
      typeof window !== 'undefined' &&
      ('__TAURI_INTERNALS__' in window ||
        window.location.hostname === 'tauri.localhost' ||
        window.location.protocol === 'tauri:');
    if (isTauri) {
      import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('set_taskbar_badge', { count: total }))
        .catch(() => {});
    }
  }, [unreadCounts]);

  const [reminders, setReminders] = useState<Array<{ id: string; text: string; triggerAt: number }>>([]);
  const notifiedReminderIdsRef = useRef<Set<string>>(new Set());

  const fireReminderNotification = useCallback(
    (id: string, text: string) => {
      if (notifiedReminderIdsRef.current.has(id)) return;
      notifiedReminderIdsRef.current.add(id);
      setReminders((prev) => prev.filter((r) => r.id !== id));
      appToast(`⏰ Hatırlatıcı: ${text}`, 'info');
      if (currentUserRef.current?.status !== 'dnd') {
        sendDesktopNotification('Hatırlatıcı ⏰', text);
        if (tsSoundEffectsRef.current) {
          playTeamSpeakChime('levelup');
        }
      }
    },
    [currentUserRef, tsSoundEffectsRef]
  );

  const removeReminder = useCallback(
    (id: string) => {
      setReminders((prev) => prev.filter((r) => r.id !== id));
      if (getStoredAuthToken()) {
        authFetch(currentServerHostRef.current, `/api/reminders/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }).catch(() => {});
      }
    },
    [currentServerHostRef]
  );

  const addReminder = useCallback(
    (text: string, delayMs: number) => {
      const tempId = `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const triggerAt = Date.now() + delayMs;
      setReminders((prev) => [...prev, { id: tempId, text, triggerAt }]);
      let activeId = tempId;
      if (delayMs <= 2_147_483_647) {
        window.setTimeout(() => {
          fireReminderNotification(activeId, text);
        }, delayMs);
      }
      if (getStoredAuthToken()) {
        authFetch(currentServerHostRef.current, '/api/reminders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, delayMs }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { ok?: boolean; reminder?: { id: string; text: string; triggerAt: number } } | null) => {
            if (data?.ok && data.reminder?.id) {
              activeId = data.reminder.id;
              setReminders((prev) =>
                prev.map((r) =>
                  r.id === tempId
                    ? { id: data.reminder!.id, text: data.reminder!.text, triggerAt: data.reminder!.triggerAt }
                    : r
                )
              );
            }
          })
          .catch(() => {});
      }
    },
    [currentServerHostRef, fireReminderNotification]
  );

  useEffect(() => {
    if (!currentUser || !getStoredAuthToken()) return;
    let cancelled = false;
    authFetch(currentServerHost, '/api/reminders')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; reminders?: Array<{ id: string; text: string; triggerAt: number }> } | null) => {
        if (cancelled || !data?.ok || !Array.isArray(data.reminders)) return;
        setReminders(data.reminders.map((r) => ({ id: r.id, text: r.text, triggerAt: r.triggerAt })));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUser, currentServerHost]);

  const ping = 0;
  const jitter = 0;
  const packetLoss = 0;
  const pingHistory = useMemo<number[]>(() => [], []);
  const pingRef = useRef<number>(0);
  const jitterRef = useRef<number>(0);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState<boolean>(false);
  const packetResultsRef = useRef<boolean[]>([]);

  const openDiagnostics = useCallback(() => {
    setIsDiagnosticsOpen(true);
  }, []);

  const recordPacketResult = useCallback((ok: boolean) => {
    const next = [...packetResultsRef.current.slice(-29), ok];
    packetResultsRef.current = next;
    const lost = next.filter((v) => !v).length;
    setNetworkTelemetry({
      packetLoss: Number(((lost / next.length) * 100).toFixed(1)),
    });
  }, []);

  const measurePing = useCallback((): Promise<number> => {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        recordPacketResult(false);
        resolve(0);
        return;
      }
      let settled = false;
      const start = performance.now();
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        recordPacketResult(false);
        resolve(0);
      }, 1500);

      socket.emit('ping_check', Date.now(), () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        const roundTrip = Math.max(1, Math.round(performance.now() - start));
        recordPacketResult(true);
        const prev = pingRef.current;
        if (prev > 0) {
          const diff = Math.abs(roundTrip - prev);
          jitterRef.current = Number((jitterRef.current * 0.65 + diff * 0.35).toFixed(1));
        }
        pingRef.current = roundTrip;
        setNetworkPing(roundTrip);
        setNetworkTelemetry({
          ping: roundTrip,
          jitter: jitterRef.current,
          appendPing: roundTrip,
        });
        resolve(roundTrip);
      });
    });
  }, [socket, recordPacketResult]);

  useEffect(() => {
    if (!socket) return;
    if (socket.connected) measurePing();
    const onConn = () => measurePing();
    socket.on('connect', onConn);
    const intervalMs = isDiagnosticsOpen ? 1000 : 4000;
    const interval = setInterval(() => {
      if (socket.connected) measurePing();
    }, intervalMs);
    return () => {
      socket.off('connect', onConn);
      clearInterval(interval);
    };
  }, [socket, isAuthenticated, isDiagnosticsOpen, measurePing]);

  return {
    reminders,
    setReminders,
    addReminder,
    removeReminder,
    fireReminderNotification,
    ping,
    jitter,
    packetLoss,
    pingHistory,
    measurePing,
    isDiagnosticsOpen,
    setIsDiagnosticsOpen,
    openDiagnostics,
  };
}
