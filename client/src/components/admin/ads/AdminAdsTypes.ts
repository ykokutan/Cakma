import type { AdAccentColor, AdBadgeLabel, AdPlatformTarget, AdSlotId } from '../../../utils/adEngine';

export interface AdminAdCampaign {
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
  enabled: boolean;
  startsAt?: string;
  endsAt?: string;
  impressions: number;
  clicks: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAdSettings {
  nativeEnabled: boolean;
  adFreeForAdmins: boolean;
  adFreeForLicensedUsers: boolean;
  allowSessionDismiss: boolean;
  adsense: {
    enabled: boolean;
    publisherId: string;
    slots: Record<AdSlotId, string>;
    customAdsTxt: string;
  };
  admob: {
    enabled: boolean;
    appId: string;
    bannerUnitId: string;
    nativeUnitId: string;
    interstitialUnitId: string;
    testMode: boolean;
    customAppAdsTxt: string;
  };
}

export interface AdminAdsResponse {
  ok: boolean;
  settings: AdminAdSettings;
  campaigns: AdminAdCampaign[];
  totals: {
    totalCampaigns: number;
    activeCampaigns: number;
    totalImpressions: number;
    totalClicks: number;
    overallCtr: number;
  };
  adsTxtPreview: string;
  appAdsTxtPreview: string;
}

export interface CampaignFormState {
  id: string | null;
  title: string;
  description: string;
  ctaLabel: string;
  targetUrl: string;
  imageUrl: string;
  badgeLabel: AdBadgeLabel;
  accentColor: AdAccentColor;
  slots: AdSlotId[];
  platforms: AdPlatformTarget[];
  weight: number;
  enabled: boolean;
  startsAt: string;
  endsAt: string;
}

export const EMPTY_AD_FORM: CampaignFormState = {
  id: null,
  title: '',
  description: '',
  ctaLabel: 'İncele',
  targetUrl: 'https://',
  imageUrl: '',
  badgeLabel: 'Sponsorlu',
  accentColor: 'indigo',
  slots: ['discover_spotlight', 'friends_sidebar', 'auth_showcase'],
  platforms: ['web', 'desktop', 'android'],
  weight: 7,
  enabled: true,
  startsAt: '',
  endsAt: '',
};

export const SLOT_LABELS: { id: AdSlotId; label: string }[] = [
  { id: 'discover_spotlight', label: 'Keşfet Spotlight' },
  { id: 'friends_sidebar', label: 'Arkadaşlar Sağ Panel' },
  { id: 'auth_showcase', label: 'Giriş Vitrini' },
  { id: 'social_feed', label: 'Sosyal Akış' },
];

export const PLATFORM_LABELS: { id: AdPlatformTarget; label: string }[] = [
  { id: 'web', label: 'Web' },
  { id: 'desktop', label: 'Masaüstü (Tauri)' },
  { id: 'android', label: 'Android (APK)' },
];

export const ACCENT_OPTIONS: { id: AdAccentColor; label: string }[] = [
  { id: 'indigo', label: 'İndigo' },
  { id: 'emerald', label: 'Zümrüt' },
  { id: 'amber', label: 'Kehribar' },
  { id: 'rose', label: 'Gül' },
  { id: 'cyan', label: 'Camgöbeği' },
];
