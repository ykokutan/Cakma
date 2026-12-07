import { authFetch, getStoredServerHost, isCapacitorRuntime, resolveBackendBaseUrl } from './authFetch';

export type ParsedDeepLink =
  | { kind: 'invite'; code: string }
  | { kind: 'server'; serverId: string }
  | { kind: 'dm'; username: string }
  | { kind: 'none' };

export function parseDeepLinkIntent(rawUrl: string): ParsedDeepLink {
  const input = String(rawUrl || '').trim();
  if (!input) return { kind: 'none' };

  try {
    const url = input.startsWith('/') ? new URL(input, 'https://cakma.local') : new URL(input);
    const protocol = url.protocol.toLowerCase();

    if (protocol === 'cakma:') {
      const host = url.hostname.toLowerCase();
      const firstSeg = url.pathname.replace(/^\/+/, '').split('/')[0] || '';
      if (host === 'invite' && firstSeg) {
        return { kind: 'invite', code: decodeURIComponent(firstSeg).slice(0, 64) };
      }
      if (host === 'server' && firstSeg) {
        return { kind: 'server', serverId: decodeURIComponent(firstSeg).slice(0, 80) };
      }
      if (host === 'dm' && firstSeg) {
        return { kind: 'dm', username: decodeURIComponent(firstSeg).slice(0, 64) };
      }
      return { kind: 'none' };
    }

    const inviteMatch = url.pathname.match(/^\/invite\/([^/?#]+)/i);
    if (inviteMatch?.[1]) {
      return { kind: 'invite', code: decodeURIComponent(inviteMatch[1]).slice(0, 64) };
    }
    const queryInvite = (url.searchParams.get('invite') || '').trim();
    if (queryInvite) {
      return { kind: 'invite', code: queryInvite.slice(0, 64) };
    }
  } catch {
    const bareMatch = input.match(/\/invite\/([A-Za-z0-9_-]{2,64})/i);
    if (bareMatch?.[1]) {
      return { kind: 'invite', code: bareMatch[1] };
    }
  }

  return { kind: 'none' };
}

export async function registerConditionalAndroidFcmToken(): Promise<{
  registered: boolean;
  reason?: string;
}> {
  if (typeof window === 'undefined' || !isCapacitorRuntime()) {
    return { registered: false, reason: 'not-android-capacitor' };
  }

  try {
    const cap = (window as unknown as {
      Capacitor?: {
        Plugins?: {
          PushNotifications?: {
            checkPermissions?: () => Promise<{ receive?: string }>;
            requestPermissions?: () => Promise<{ receive?: string }>;
            register?: () => Promise<void>;
            addListener?: (
              event: string,
              cb: (data: { value?: string }) => void
            ) => Promise<{ remove: () => Promise<void> }>;
          };
        };
      };
    }).Capacitor;

    const push = cap?.Plugins?.PushNotifications;
    if (!push?.register || !push?.addListener) {
      return { registered: false, reason: 'fcm-plugin-not-bundled' };
    }

    const perm = push.checkPermissions ? await push.checkPermissions() : { receive: 'prompt' };
    let status = perm?.receive || 'prompt';
    if (status === 'prompt' && push.requestPermissions) {
      const reqRes = await push.requestPermissions();
      status = reqRes?.receive || 'denied';
    }
    if (status !== 'granted') {
      return { registered: false, reason: 'permission-denied' };
    }

    return await new Promise((resolve) => {
      const timeout = window.setTimeout(() => resolve({ registered: false, reason: 'timeout' }), 6000);
      void push.addListener?.('registration', async (tokenData) => {
        window.clearTimeout(timeout);
        const token = String(tokenData?.value || '').trim();
        if (!token) {
          resolve({ registered: false, reason: 'empty-token' });
          return;
        }
        try {
          const base = resolveBackendBaseUrl(getStoredServerHost()) || '';
          const res = await authFetch(`${base}/api/push/fcm/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, platform: 'android' }),
          });
          resolve({ registered: res.ok });
        } catch {
          resolve({ registered: false, reason: 'network-error' });
        }
      });
      void push.register?.();
    });
  } catch {
    return { registered: false, reason: 'bridge-error' };
  }
}
