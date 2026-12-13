import { beforeEach, describe, expect, it } from 'vitest';
import {
  type PublicAdCampaign,
  type PublicAdsPayload,
  resolveSlotRenderPlan,
} from '../adEngine';

function makePayload(overrides: Partial<PublicAdsPayload> = {}): PublicAdsPayload {
  return {
    ok: true,
    adFree: false,
    adFreeReason: null,
    settings: {
      nativeEnabled: true,
      allowSessionDismiss: true,
      adsense: {
        enabled: false,
        publisherId: 'ca-pub-1234567890123456',
        slots: {
          discover_spotlight: 'slot-1',
          friends_sidebar: 'slot-2',
          auth_showcase: '',
          social_feed: '',
        },
      },
      admob: {
        enabled: false,
        appId: 'ca-app-pub-1234567890123456~111',
        bannerUnitId: 'ca-app-pub-1234567890123456/222',
        nativeUnitId: '',
        interstitialUnitId: '',
        testMode: true,
      },
    },
    campaigns: [],
    ...overrides,
  };
}

const sampleCampaign: PublicAdCampaign = {
  id: 'ad_1',
  title: 'Yüksek Hızlı Oyun Sunucusu',
  description: 'NVMe SSD altyapı ve DDoS korumalı özel odalar.',
  ctaLabel: 'Keşfet',
  targetUrl: 'https://partner.example.com',
  accentColor: 'indigo',
  badgeLabel: 'Sponsorlu',
  slots: ['discover_spotlight', 'friends_sidebar', 'auth_showcase'],
  platforms: ['web', 'desktop', 'android'],
  weight: 7,
};

describe('v3.1.0 Client AdEngine & Provider Resolution', () => {
  beforeEach(() => {
    // Pure resolution unit tests do not require browser globals
  });

  it('hides all ads when adFree is true for admin or licensed users', () => {
    const payload = makePayload({
      adFree: true,
      adFreeReason: 'license',
      campaigns: [sampleCampaign],
    });
    expect(
      resolveSlotRenderPlan({
        payload,
        slot: 'discover_spotlight',
        platform: 'web',
        thirdPartyConsent: 'granted',
        dismissedIds: [],
      })
    ).toEqual({ mode: 'hidden', reason: 'ad_free' });
  });

  it('resolves native sponsorship card and respects session dismiss & slot filtering', () => {
    const payload = makePayload({ campaigns: [sampleCampaign] });
    const shown = resolveSlotRenderPlan({
      payload,
      slot: 'friends_sidebar',
      platform: 'desktop',
      thirdPartyConsent: 'denied',
      dismissedIds: [],
    });
    expect(shown.mode).toBe('native');
    if (shown.mode === 'native') {
      expect(shown.campaign.id).toBe('ad_1');
    }

    const dismissed = resolveSlotRenderPlan({
      payload,
      slot: 'friends_sidebar',
      platform: 'desktop',
      thirdPartyConsent: 'denied',
      dismissedIds: ['ad_1'],
    });
    expect(dismissed).toEqual({ mode: 'hidden', reason: 'dismissed' });
  });

  it('gates Web AdSense and Android AdMob strictly behind KVKK consent and never exposes them on Desktop', () => {
    const payload = makePayload({
      campaigns: [sampleCampaign],
      settings: {
        ...makePayload().settings,
        adsense: {
          enabled: true,
          publisherId: 'ca-pub-1234567890123456',
          slots: {
            discover_spotlight: '11111',
            friends_sidebar: '22222',
            auth_showcase: '',
            social_feed: '',
          },
        },
        admob: {
          enabled: true,
          appId: 'ca-app-pub-1234567890123456~111',
          bannerUnitId: 'ca-app-pub-1234567890123456/222',
          nativeUnitId: '',
          interstitialUnitId: '',
          testMode: true,
        },
      },
    });

    // Without KVKK consent -> Web falls back to native sponsorship
    expect(
      resolveSlotRenderPlan({
        payload,
        slot: 'discover_spotlight',
        platform: 'web',
        thirdPartyConsent: 'denied',
        dismissedIds: [],
      }).mode
    ).toBe('native');

    // With KVKK consent -> Web upgrades to adsense (with native fallback preserved)
    const webConsent = resolveSlotRenderPlan({
      payload,
      slot: 'discover_spotlight',
      platform: 'web',
      thirdPartyConsent: 'granted',
      dismissedIds: [],
    });
    expect(webConsent.mode).toBe('adsense');

    // Desktop stays native even when consent is granted
    expect(
      resolveSlotRenderPlan({
        payload,
        slot: 'discover_spotlight',
        platform: 'desktop',
        thirdPartyConsent: 'granted',
        dismissedIds: [],
      }).mode
    ).toBe('native');

    // Android with consent upgrades to admob
    expect(
      resolveSlotRenderPlan({
        payload,
        slot: 'friends_sidebar',
        platform: 'android',
        thirdPartyConsent: 'granted',
        dismissedIds: [],
      }).mode
    ).toBe('admob');
  });
});
