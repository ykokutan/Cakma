import {
  authFetch,
  getStoredServerHost,
  isCapacitorRuntime,
  isTauriRuntime,
  resolveBackendBaseUrl,
} from './authFetch';

export type AdSlotId = 'discover_spotlight' | 'friends_sidebar' | 'auth_showcase' | 'social_feed';
export type AdPlatformTarget = 'web' | 'desktop' | 'android';
export type AdBadgeLabel = 'Sponsorlu' | 'Reklam';
export type AdAccentColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';
export type AdConsentPreference = 'granted' | 'denied';

export interface PublicAdCampaign {
  id: string;
  title: string;
  description: string;
  ctaLabel: string;
  targetUrl: string;
  imageUrl?: string;
  accentColor: AdAccentColor;
  badgeLabel: AdBadgeLabel;
  slots: AdSlotId[];
  platforms: AdPlatformTarget[];
  weight: number;
  startsAt?: string;
  endsAt?: string;
}

export interface PublicAdsPayload {
  ok: boolean;
  adFree: boolean;
  adFreeReason: 'admin' | 'license' | null;
  settings: {
    nativeEnabled: boolean;
    allowSessionDismiss: boolean;
    adsense: {
      enabled: boolean;
      publisherId: string;
      slots: Record<AdSlotId, string>;
    };
    admob: {
      enabled: boolean;
      appId: string;
      bannerUnitId: string;
      nativeUnitId: string;
      interstitialUnitId: string;
      testMode: boolean;
    };
  };
  campaigns: PublicAdCampaign[];
}

export type ResolvedSlotPlan =
  | {
      mode: 'hidden';
      reason: 'loading' | 'ad_free' | 'dismissed' | 'disabled' | 'no_campaign';
    }
  | {
      mode: 'native';
      campaign: PublicAdCampaign;
      allowDismiss: boolean;
    }
  | {
      mode: 'adsense';
      publisherId: string;
      slotUnitId: string;
      fallbackCampaign: PublicAdCampaign | null;
      allowDismiss: boolean;
    }
  | {
      mode: 'admob';
      appId: string;
      unitId: string;
      testMode: boolean;
      fallbackCampaign: PublicAdCampaign | null;
      allowDismiss: boolean;
    };

export const AD_CONSENT_STORAGE_KEY = 'cakma_ad_third_party_consent_v1';
export const AD_DISMISSED_SESSION_KEY = 'cakma_dismissed_ads_v1';
const AD_IMPRESSION_SESSION_KEY = 'cakma_ad_impressed_v1';

export function detectAdPlatform(): AdPlatformTarget {
  if (isTauriRuntime()) return 'desktop';
  if (isCapacitorRuntime()) return 'android';
  return 'web';
}

export function getThirdPartyAdConsent(): AdConsentPreference {
  try {
    const raw = localStorage.getItem(AD_CONSENT_STORAGE_KEY);
    return raw === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export function setThirdPartyAdConsent(pref: AdConsentPreference): void {
  try {
    localStorage.setItem(AD_CONSENT_STORAGE_KEY, pref);
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cakma-ad-consent-changed', { detail: { pref } }));
  }
}

export function getDismissedAdIds(): string[] {
  try {
    const raw = sessionStorage.getItem(AD_DISMISSED_SESSION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function dismissAdInSession(campaignId: string): string[] {
  const next = Array.from(new Set([...getDismissedAdIds(), campaignId]));
  try {
    sessionStorage.setItem(AD_DISMISSED_SESSION_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cakma-ads-dismissed-changed'));
  }
  return next;
}

function hasRecordedImpression(campaignId: string): boolean {
  try {
    const raw = sessionStorage.getItem(AD_IMPRESSION_SESSION_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) && list.includes(campaignId);
  } catch {
    return false;
  }
}

function markImpressionRecorded(campaignId: string): void {
  try {
    const raw = sessionStorage.getItem(AD_IMPRESSION_SESSION_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    const next = Array.isArray(list) ? Array.from(new Set([...list, campaignId])) : [campaignId];
    sessionStorage.setItem(AD_IMPRESSION_SESSION_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function resolveSlotRenderPlan(params: {
  payload: PublicAdsPayload | null;
  slot: AdSlotId;
  platform: AdPlatformTarget;
  thirdPartyConsent: AdConsentPreference;
  dismissedIds: string[];
  nowMs?: number;
}): ResolvedSlotPlan {
  const { payload, slot, platform, thirdPartyConsent, dismissedIds, nowMs = Date.now() } = params;
  if (!payload) {
    return { mode: 'hidden', reason: 'loading' };
  }
  if (payload.adFree) {
    return { mode: 'hidden', reason: 'ad_free' };
  }

  const dismissedSet = new Set(dismissedIds);
  const eligibleCampaigns = payload.settings.nativeEnabled
    ? (payload.campaigns || [])
        .filter((c) => {
          if (!c.slots.includes(slot)) return false;
          if (!c.platforms.includes(platform)) return false;
          if (dismissedSet.has(c.id)) return false;
          if (c.startsAt) {
            const ms = Date.parse(c.startsAt);
            if (Number.isFinite(ms) && nowMs < ms) return false;
          }
          if (c.endsAt) {
            const ms = Date.parse(c.endsAt);
            if (Number.isFinite(ms) && nowMs > ms) return false;
          }
          return true;
        })
        .sort((a, b) => (b.weight || 1) - (a.weight || 1))
    : [];

  const primaryFallback = eligibleCampaigns[0] || null;
  const allowDismiss = Boolean(payload.settings.allowSessionDismiss);

  // Desktop (Tauri) intentionally never loads 3rd-party web/mobile Ad SDKs
  if (platform === 'web' && payload.settings.adsense.enabled && thirdPartyConsent === 'granted') {
    const pub = (payload.settings.adsense.publisherId || '').trim();
    const slotUnit = (payload.settings.adsense.slots?.[slot] || '').trim();
    if (pub && slotUnit) {
      return {
        mode: 'adsense',
        publisherId: pub,
        slotUnitId: slotUnit,
        fallbackCampaign: primaryFallback,
        allowDismiss,
      };
    }
  }

  if (platform === 'android' && payload.settings.admob.enabled && thirdPartyConsent === 'granted') {
    const appId = (payload.settings.admob.appId || '').trim();
    const unitId = (payload.settings.admob.bannerUnitId || payload.settings.admob.nativeUnitId || '').trim();
    if (appId && unitId) {
      return {
        mode: 'admob',
        appId,
        unitId,
        testMode: Boolean(payload.settings.admob.testMode),
        fallbackCampaign: primaryFallback,
        allowDismiss,
      };
    }
  }

  if (primaryFallback) {
    return {
      mode: 'native',
      campaign: primaryFallback,
      allowDismiss,
    };
  }

  return {
    mode: 'hidden',
    reason: !payload.settings.nativeEnabled
      ? 'disabled'
      : dismissedIds.length > 0
      ? 'dismissed'
      : 'no_campaign',
  };
}

let cachedAdsKey = '';
let cachedAdsPayload: PublicAdsPayload | null = null;
let cachedAdsFetchedAt = 0;
let inFlightPromise: Promise<PublicAdsPayload | null> | null = null;

export function invalidatePublicAdsCache(): void {
  cachedAdsKey = '';
  cachedAdsPayload = null;
  cachedAdsFetchedAt = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cakma-ads-cache-invalidated'));
  }
}

export async function fetchPublicAdsConfig(
  platform: AdPlatformTarget = detectAdPlatform(),
  forceRefresh = false
): Promise<PublicAdsPayload | null> {
  const base = resolveBackendBaseUrl(getStoredServerHost()) || '';
  const key = `${base}::${platform}`;
  if (!forceRefresh && cachedAdsPayload && cachedAdsKey === key && Date.now() - cachedAdsFetchedAt < 45_000) {
    return cachedAdsPayload;
  }
  if (!forceRefresh && inFlightPromise && cachedAdsKey === key) {
    return inFlightPromise;
  }

  cachedAdsKey = key;
  inFlightPromise = (async () => {
    try {
      const res = await authFetch(`${base}/api/ads/config?platform=${encodeURIComponent(platform)}`);
      if (!res.ok) return null;
      const json = (await res.json()) as PublicAdsPayload;
      if (!json?.ok) return null;
      cachedAdsPayload = json;
      cachedAdsFetchedAt = Date.now();
      return json;
    } catch {
      return null;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

export async function reportAdEvent(
  campaignId: string,
  type: 'impression' | 'click'
): Promise<void> {
  if (!campaignId) return;
  if (type === 'impression') {
    if (hasRecordedImpression(campaignId)) return;
    markImpressionRecorded(campaignId);
  }
  const base = resolveBackendBaseUrl(getStoredServerHost()) || '';
  try {
    await authFetch(`${base}/api/ads/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaignId, type }),
    });
  } catch {
    // Telemetry is best-effort
  }
}

const loadedAdSensePublishers = new Set<string>();

export async function ensureAdSenseScriptLoaded(publisherId: string): Promise<boolean> {
  if (typeof document === 'undefined' || !publisherId || isTauriRuntime() || isCapacitorRuntime()) {
    return false;
  }
  if (loadedAdSensePublishers.has(publisherId)) return true;

  const existing = document.querySelector<HTMLScriptElement>('script[data-cakma-adsense="true"]');
  if (existing) {
    loadedAdSensePublishers.add(publisherId);
    return true;
  }

  return new Promise<boolean>((resolve) => {
    try {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.dataset.cakmaAdsense = 'true';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        publisherId
      )}`;
      script.onload = () => {
        loadedAdSensePublishers.add(publisherId);
        resolve(true);
      };
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    } catch {
      resolve(false);
    }
  });
}

export async function tryShowCapacitorAdMobBanner(opts: {
  unitId: string;
  testMode: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !isCapacitorRuntime()) return false;
  try {
    const cap = (window as unknown as { Capacitor?: { Plugins?: { AdMob?: Record<string, unknown> } } })
      .Capacitor;
    const admobPlugin = cap?.Plugins?.AdMob as
      | {
          initialize?: (arg?: Record<string, unknown>) => Promise<void>;
          showBanner?: (arg: Record<string, unknown>) => Promise<void>;
        }
      | undefined;
    if (!admobPlugin?.showBanner) {
      return false;
    }
    if (admobPlugin.initialize) {
      await admobPlugin.initialize({ initializeForTesting: opts.testMode });
    }
    await admobPlugin.showBanner({
      adId: opts.unitId,
      isTesting: opts.testMode,
    });
    return true;
  } catch {
    return false;
  }
}
