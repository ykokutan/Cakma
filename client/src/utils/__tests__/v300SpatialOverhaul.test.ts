import { describe, expect, it } from 'vitest';
import type { Server } from '../../types';
import {
  computeServerOverviewDiff,
  extractServerBaselineSnapshot,
} from '../serverSettingsDiff';
import {
  LICENSE_TIER_FEATURES,
  computeLicenseExtendPrice,
  computeLicenseStorePrice,
} from '../licenseStoreHelpers';

function makeServer(): Server {
  return {
    id: 'srv-test',
    name: 'Deneme Sunucusu',
    icon: '🎮',
    ownerId: 'usr-1',
    roles: [],
    members: [],
    channels: [{ id: 'ch-1', name: 'genel', type: 'text', serverId: 'srv-test' }],
    category: 'gaming',
    tags: ['fps'],
    bitrateKbps: 128,
    sfuMode: 'auto',
    isPublic: true,
    verificationLevel: 'low',
    autoModEnabled: true,
  };
}

describe('v3.0.0 Spatial Glass 2.0 Helpers', () => {
  it('computes clean field-level server overview diffs and masks data-url images', () => {
    const srv = makeServer();
    const base = extractServerBaselineSnapshot(srv, 'from-blue-600 via-indigo-600 to-purple-600');
    expect(computeServerOverviewDiff(base, base)).toEqual([]);

    const updated = {
      ...base,
      name: 'Yeni Sunucu',
      bitrateKbps: 256,
      tags: ['fps', 'valorant'],
      bannerImage: 'data:image/png;base64,AAA',
    };
    const diffs = computeServerOverviewDiff(base, updated);
    expect(diffs.map((d) => d.key)).toEqual(['name', 'bannerImage', 'tags', 'bitrateKbps']);
    expect(diffs.find((d) => d.key === 'bannerImage')?.after).toBe('(özel görsel)');
  });

  it('computes discounted store license pricing, extension pricing, and tier matrix rows', () => {
    const res = computeLicenseStorePrice({
      slots: 64,
      durationDays: 90,
      tier: 'Pro',
      storeSettings: {
        isOpen: true,
        packages: {
          starter: { tier: 'Starter', enabled: true, name: 'Starter', slots: 16, price: 100, description: '' },
          pro: { tier: 'Pro', enabled: true, name: 'Pro', slots: 64, price: 200, description: '' },
          enterprise: { tier: 'Enterprise', enabled: true, name: 'Enterprise', slots: 256, price: 500, description: '' },
        },
        customSlotUnitPrice: 4,
        allowLifetimePurchase: true,
        discountPercentage: 10,
        currencySymbol: '₺',
        durationMultipliers: { days90: 2.5, days180: 4.5, days365: 8, lifetime: 12 },
        paymentMethods: [],
      },
    });
    expect(res.rawPrice).toBe(500);
    expect(res.discountPct).toBe(10);
    expect(res.finalPrice).toBe(450);

    expect(computeLicenseExtendPrice({ maxSlots: 50 }, 30)).toBe(200);
    expect(LICENSE_TIER_FEATURES.length).toBeGreaterThanOrEqual(4);
  });
});
