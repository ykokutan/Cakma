import { useEffect, useState } from 'react';
import { authFetch, getStoredServerHost, resolveBackendBaseUrl } from '../../utils/authFetch';

interface DynamicIcePayload {
  ok?: boolean;
  mode?: 'hmac-turn' | 'static-turn' | 'stun-only';
  ttlSeconds?: number;
  iceServers?: RTCIceServer[];
}

export function useDynamicIceServers(params: {
  defaultIceServers: RTCIceServer[];
  isAuthenticated: boolean;
}) {
  const { defaultIceServers, isAuthenticated } = params;
  const [iceServers, setIceServers] = useState<RTCIceServer[]>(defaultIceServers);

  useEffect(() => {
    if (!isAuthenticated) {
      setIceServers(defaultIceServers);
      return;
    }

    let cancelled = false;
    let refreshTimer: number | null = null;

    const loadDynamicIce = async () => {
      try {
        const base = resolveBackendBaseUrl(getStoredServerHost()) || '';
        const res = await authFetch(`${base}/api/rtc/ice-servers`);
        if (!res.ok) return;
        const json = (await res.json()) as DynamicIcePayload;
        if (!cancelled && json.ok && Array.isArray(json.iceServers) && json.iceServers.length > 0) {
          setIceServers(json.iceServers);
          const ttlMs = Math.max(60_000, Math.floor((json.ttlSeconds || 3600) * 800));
          refreshTimer = window.setTimeout(() => {
            void loadDynamicIce();
          }, ttlMs);
        }
      } catch {
        // Keep existing or default ICE servers cleanly
      }
    };

    void loadDynamicIce();
    return () => {
      cancelled = true;
      if (refreshTimer) window.clearTimeout(refreshTimer);
    };
  }, [defaultIceServers, isAuthenticated]);

  return { iceServers, setIceServers };
}
