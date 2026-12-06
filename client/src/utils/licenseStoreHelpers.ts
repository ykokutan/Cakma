import type { IssuedLicense, StoreSettings } from '../types';

export type LicenseTierName = 'Starter' | 'Pro' | 'Enterprise';

export interface LicenseTierFeatureRow {
  label: string;
  starter: string;
  pro: string;
  enterprise: string;
}

export const LICENSE_TIER_FEATURES: LicenseTierFeatureRow[] = [
  {
    label: 'Önerilen Kapasite',
    starter: '16 – 32 Slot',
    pro: '64 – 128 Slot',
    enterprise: '256 – 1024+ Slot',
  },
  {
    label: 'Ses Kodeği & DSP',
    starter: '48 kHz Opus HD',
    pro: '48 kHz + Spatial 3D',
    enterprise: '48 kHz + Özel SFU',
  },
  {
    label: 'Ekran Yayını & WASAPI',
    starter: '1080p / 30 FPS',
    pro: '1080p / 60 FPS + WASAPI',
    enterprise: '1440p / 60 FPS RAW + HDR',
  },
  {
    label: 'Ed25519 Lisans İmza & Makbuz',
    starter: 'Dahil',
    pro: 'Dahil',
    enterprise: 'Öncelikli + Özel SLA',
  },
];

export function computeLicenseStorePrice(params: {
  slots: number;
  durationDays: number;
  tier: LicenseTierName;
  storeSettings?: StoreSettings | null;
}): { rawPrice: number; finalPrice: number; discountPct: number } {
  const { slots, durationDays, tier, storeSettings } = params;
  let base = 99;
  if (storeSettings?.packages) {
    if (tier === 'Starter') base = storeSettings.packages.starter.price;
    else if (tier === 'Pro') base = storeSettings.packages.pro.price;
    else if (tier === 'Enterprise') base = storeSettings.packages.enterprise.price;
    else base = slots * (storeSettings.customSlotUnitPrice || 4);
  } else {
    if (slots === 32) base = 169;
    else if (slots === 64) base = 249;
    else if (slots === 128) base = 399;
    else if (slots >= 512) base = 799;
  }

  const mults = storeSettings?.durationMultipliers || {
    days90: 2.5,
    days180: 4.5,
    days365: 8,
    lifetime: 12,
  };
  let mult = 1;
  if (durationDays === 90) mult = mults.days90 ?? 2.5;
  else if (durationDays === 180) mult = mults.days180 ?? 4.5;
  else if (durationDays === 365) mult = mults.days365 ?? 8;
  else if (durationDays === -1) mult = mults.lifetime ?? 12;

  const rawPrice = Math.round(base * mult);
  const discountPct = storeSettings && storeSettings.discountPercentage > 0 ? storeSettings.discountPercentage : 0;
  const finalPrice = discountPct > 0 ? Math.max(1, Math.round(rawPrice * (1 - discountPct / 100))) : rawPrice;
  return { rawPrice, finalPrice, discountPct };
}

export function computeLicenseExtendPrice(
  license: Pick<IssuedLicense, 'maxSlots'>,
  addDays: number,
  storeSettings?: StoreSettings | null
): number {
  const baseMonthlyPrice = Math.round(license.maxSlots * (storeSettings?.customSlotUnitPrice || 4));
  let rawPrice: number;
  if (addDays === 30) rawPrice = baseMonthlyPrice;
  else if (addDays === 90) rawPrice = Math.round(baseMonthlyPrice * 2.7);
  else if (addDays === 180) rawPrice = Math.round(baseMonthlyPrice * 5.2);
  else if (addDays === 365) rawPrice = Math.round(baseMonthlyPrice * 9.5);
  else if (addDays === -1) rawPrice = Math.round(baseMonthlyPrice * 20);
  else rawPrice = Math.round(baseMonthlyPrice * (addDays / 30));

  if (storeSettings && storeSettings.discountPercentage > 0) {
    rawPrice = Math.max(1, Math.round(rawPrice * (1 - storeSettings.discountPercentage / 100)));
  }
  return rawPrice;
}
