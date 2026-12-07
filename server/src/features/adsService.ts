import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { Express, Request, RequestHandler } from 'express';
import type { IssuedLicense, RegisteredAccount } from '../types.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import { extractSessionToken, isPrivateOrReservedIp } from '../utils/adminAuth.js';
import type { SqliteKvBackend } from '../sqliteStore.js';

export type AdSlotId = 'discover_spotlight' | 'friends_sidebar' | 'auth_showcase';
export type AdPlatformTarget = 'web' | 'desktop' | 'android';
export type AdBadgeLabel = 'Sponsorlu' | 'Reklam';
export type AdAccentColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';

export const VALID_AD_SLOTS: AdSlotId[] = ['discover_spotlight', 'friends_sidebar', 'auth_showcase'];
export const VALID_AD_PLATFORMS: AdPlatformTarget[] = ['web', 'desktop', 'android'];
export const VALID_AD_BADGES: AdBadgeLabel[] = ['Sponsorlu', 'Reklam'];
export const VALID_AD_ACCENTS: AdAccentColor[] = ['indigo', 'emerald', 'amber', 'rose', 'cyan'];

export interface AdCampaign {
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

export interface AdSenseConfig {
  enabled: boolean;
  publisherId: string;
  slots: Record<AdSlotId, string>;
  customAdsTxt: string;
}

export interface AdMobConfig {
  enabled: boolean;
  appId: string;
  bannerUnitId: string;
  nativeUnitId: string;
  interstitialUnitId: string;
  testMode: boolean;
  customAppAdsTxt: string;
}

export interface AdProviderSettings {
  nativeEnabled: boolean;
  adFreeForAdmins: boolean;
  adFreeForLicensedUsers: boolean;
  allowSessionDismiss: boolean;
  adsense: AdSenseConfig;
  admob: AdMobConfig;
}

export interface PersistedAdsState {
  settings: AdProviderSettings;
  campaigns: AdCampaign[];
}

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

export function createDefaultAdSettings(): AdProviderSettings {
  return {
    nativeEnabled: true,
    adFreeForAdmins: true,
    adFreeForLicensedUsers: true,
    allowSessionDismiss: true,
    adsense: {
      enabled: false,
      publisherId: '',
      slots: {
        discover_spotlight: '',
        friends_sidebar: '',
        auth_showcase: '',
      },
      customAdsTxt: '',
    },
    admob: {
      enabled: false,
      appId: '',
      bannerUnitId: '',
      nativeUnitId: '',
      interstitialUnitId: '',
      testMode: true,
      customAppAdsTxt: '',
    },
  };
}

function normalizeSlots(input: unknown): AdSlotId[] {
  if (!Array.isArray(input)) return ['discover_spotlight', 'friends_sidebar'];
  const clean = input.filter((v): v is AdSlotId => VALID_AD_SLOTS.includes(v as AdSlotId));
  return clean.length > 0 ? Array.from(new Set(clean)) : ['discover_spotlight'];
}

function normalizePlatforms(input: unknown): AdPlatformTarget[] {
  if (!Array.isArray(input)) return ['web', 'desktop', 'android'];
  const clean = input.filter((v): v is AdPlatformTarget =>
    VALID_AD_PLATFORMS.includes(v as AdPlatformTarget)
  );
  return clean.length > 0 ? Array.from(new Set(clean)) : ['web', 'desktop', 'android'];
}

export function sanitizeAdUrl(raw: string): { ok: true; normalizedUrl: string } | { ok: false; error: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 1000) {
    return { ok: false, error: 'Geçerli bir hedef bağlantı (URL) girin.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Hedef URL biçimi geçersiz (https:// ile başlamalıdır).' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Yalnızca http:// veya https:// bağlantıları kabul edilir.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL içinde kullanıcı kimlik bilgileri kullanılamaz.' };
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal' ||
    (net.isIP(hostname) !== 0 && isPrivateOrReservedIp(hostname))
  ) {
    return { ok: false, error: 'Güvenlik: Yerel veya dahili ağ URL adresleri reklam hedefi olarak kullanılamaz.' };
  }
  return { ok: true, normalizedUrl: parsed.toString() };
}

export function sanitizeAdImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/uploads/') && !trimmed.includes('..') && trimmed.length <= 512) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 524_288 ? trimmed : undefined;
  }
  const urlCheck = sanitizeAdUrl(trimmed);
  return urlCheck.ok ? urlCheck.normalizedUrl : undefined;
}

export function normalizePublisherId(raw: unknown): string {
  const clean = String(raw || '').trim().replace(/\s+/g, '');
  if (!clean) return '';
  const match = clean.match(/^(ca-)?pub-\d{10,20}$/i);
  if (!match) return clean.slice(0, 48);
  return clean.toLowerCase();
}

function normalizeUnitId(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/[\r\n\t<>'"]/g, '')
    .slice(0, 96);
}

function normalizeTxtLines(raw: unknown): string {
  return String(raw || '')
    .replace(/\r/g, '')
    .split('\n')
    .slice(0, 64)
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

export function sanitizeAdProviderSettings(
  patch: Partial<AdProviderSettings> | undefined,
  current: AdProviderSettings = createDefaultAdSettings()
): AdProviderSettings {
  const nextAdSense = patch?.adsense;
  const nextAdMob = patch?.admob;
  return {
    nativeEnabled: typeof patch?.nativeEnabled === 'boolean' ? patch.nativeEnabled : current.nativeEnabled,
    adFreeForAdmins: typeof patch?.adFreeForAdmins === 'boolean' ? patch.adFreeForAdmins : current.adFreeForAdmins,
    adFreeForLicensedUsers:
      typeof patch?.adFreeForLicensedUsers === 'boolean'
        ? patch.adFreeForLicensedUsers
        : current.adFreeForLicensedUsers,
    allowSessionDismiss:
      typeof patch?.allowSessionDismiss === 'boolean' ? patch.allowSessionDismiss : current.allowSessionDismiss,
    adsense: {
      enabled: typeof nextAdSense?.enabled === 'boolean' ? nextAdSense.enabled : current.adsense.enabled,
      publisherId:
        nextAdSense?.publisherId !== undefined
          ? normalizePublisherId(nextAdSense.publisherId)
          : current.adsense.publisherId,
      slots: {
        discover_spotlight: normalizeUnitId(
          nextAdSense?.slots?.discover_spotlight ?? current.adsense.slots.discover_spotlight
        ),
        friends_sidebar: normalizeUnitId(
          nextAdSense?.slots?.friends_sidebar ?? current.adsense.slots.friends_sidebar
        ),
        auth_showcase: normalizeUnitId(
          nextAdSense?.slots?.auth_showcase ?? current.adsense.slots.auth_showcase
        ),
      },
      customAdsTxt:
        nextAdSense?.customAdsTxt !== undefined
          ? normalizeTxtLines(nextAdSense.customAdsTxt)
          : current.adsense.customAdsTxt,
    },
    admob: {
      enabled: typeof nextAdMob?.enabled === 'boolean' ? nextAdMob.enabled : current.admob.enabled,
      appId: nextAdMob?.appId !== undefined ? normalizeUnitId(nextAdMob.appId) : current.admob.appId,
      bannerUnitId:
        nextAdMob?.bannerUnitId !== undefined
          ? normalizeUnitId(nextAdMob.bannerUnitId)
          : current.admob.bannerUnitId,
      nativeUnitId:
        nextAdMob?.nativeUnitId !== undefined
          ? normalizeUnitId(nextAdMob.nativeUnitId)
          : current.admob.nativeUnitId,
      interstitialUnitId:
        nextAdMob?.interstitialUnitId !== undefined
          ? normalizeUnitId(nextAdMob.interstitialUnitId)
          : current.admob.interstitialUnitId,
      testMode: typeof nextAdMob?.testMode === 'boolean' ? nextAdMob.testMode : current.admob.testMode,
      customAppAdsTxt:
        nextAdMob?.customAppAdsTxt !== undefined
          ? normalizeTxtLines(nextAdMob.customAppAdsTxt)
          : current.admob.customAppAdsTxt,
    },
  };
}

function sanitizeIsoDateInput(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const ms = Date.parse(raw.trim());
  if (!Number.isFinite(ms)) return undefined;
  return new Date(ms).toISOString();
}

export function buildAdsTxtContent(settings: AdProviderSettings): string {
  const lines: string[] = [];
  const pub = normalizePublisherId(settings.adsense.publisherId);
  if (pub) {
    const barePub = pub.startsWith('ca-') ? pub.slice(3) : pub;
    if (/^pub-\d{10,20}$/i.test(barePub)) {
      lines.push(`google.com, ${barePub}, DIRECT, f08c47fec0942fa0`);
    }
  }
  const extra = (settings.adsense.customAdsTxt || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of extra) {
    if (!lines.includes(line)) lines.push(line);
  }
  if (lines.length === 0) {
    return '# Çakma ads.txt — Admin Paneli > Reklam & Sponsorluk üzerinden Google AdSense Publisher ID eklediğinizde otomatik doldurulur.\n';
  }
  return `${lines.join('\n')}\n`;
}

export function buildAppAdsTxtContent(settings: AdProviderSettings): string {
  const lines: string[] = [];
  const pub = normalizePublisherId(settings.adsense.publisherId);
  if (pub) {
    const barePub = pub.startsWith('ca-') ? pub.slice(3) : pub;
    if (/^pub-\d{10,20}$/i.test(barePub)) {
      lines.push(`google.com, ${barePub}, DIRECT, f08c47fec0942fa0`);
    }
  }
  const extra = (settings.admob.customAppAdsTxt || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of extra) {
    if (!lines.includes(line)) lines.push(line);
  }
  if (lines.length === 0) {
    return '# Çakma app-ads.txt — Admin Paneli > Reklam & Sponsorluk üzerinden AdMob / Publisher bilgileri girildiğinde otomatik doldurulur.\n';
  }
  return `${lines.join('\n')}\n`;
}

export function computeCtrPercent(impressions: number, clicks: number): number {
  if (!Number.isFinite(impressions) || impressions <= 0 || !Number.isFinite(clicks) || clicks <= 0) {
    return 0;
  }
  return Math.round((clicks / impressions) * 10000) / 100;
}

export function filterActiveCampaigns(
  campaigns: AdCampaign[],
  opts: { slot?: AdSlotId; platform?: AdPlatformTarget; nowMs?: number } = {}
): AdCampaign[] {
  const now = opts.nowMs ?? Date.now();
  return campaigns
    .filter((c) => {
      if (!c.enabled) return false;
      if (opts.slot && !c.slots.includes(opts.slot)) return false;
      if (opts.platform && !c.platforms.includes(opts.platform)) return false;
      if (c.startsAt) {
        const startMs = Date.parse(c.startsAt);
        if (Number.isFinite(startMs) && now < startMs) return false;
      }
      if (c.endsAt) {
        const endMs = Date.parse(c.endsAt);
        if (Number.isFinite(endMs) && now > endMs) return false;
      }
      return true;
    })
    .sort((a, b) => (b.weight || 1) - (a.weight || 1) || b.updatedAt.localeCompare(a.updatedAt));
}

export function resolveUserAdFreeStatus(
  account: RegisteredAccount | undefined,
  licenses: Iterable<IssuedLicense> | undefined,
  settings: AdProviderSettings,
  nowMs: number = Date.now()
): { adFree: boolean; reason: 'admin' | 'license' | null } {
  if (!account) return { adFree: false, reason: null };
  if (settings.adFreeForAdmins && account.role === 'admin') {
    return { adFree: true, reason: 'admin' };
  }
  if (settings.adFreeForLicensedUsers && licenses) {
    const unameLower = account.username.toLowerCase();
    for (const lic of licenses) {
      if (lic.status !== 'active') continue;
      if (lic.expiresAt) {
        const expMs = Date.parse(lic.expiresAt);
        if (Number.isFinite(expMs) && expMs <= nowMs) continue;
      }
      const matchesUser =
        (lic.assignedUserId && account.id && lic.assignedUserId === account.id) ||
        (lic.assignedUsername && lic.assignedUsername.toLowerCase() === unameLower);
      if (matchesUser) {
        return { adFree: true, reason: 'license' };
      }
    }
  }
  return { adFree: false, reason: null };
}

const ADS_STORE_KV_KEY = 'store:ads_config';

export class AdsStore {
  private readonly filePath: string;
  private kvBackend?: SqliteKvBackend;
  private state: PersistedAdsState;

  constructor(filePath: string, kvBackend?: SqliteKvBackend) {
    this.filePath = filePath;
    this.kvBackend = kvBackend;
    this.state = this.loadFromDisk();
  }

  attachKvBackend(kvBackend: SqliteKvBackend): void {
    this.kvBackend = kvBackend;
    if (!kvBackend.isActive()) return;
    const fromSql =
      kvBackend.get<Partial<PersistedAdsState>>(ADS_STORE_KV_KEY) ??
      kvBackend.importLegacy?.<Partial<PersistedAdsState>>(ADS_STORE_KV_KEY, this.filePath);
    if (fromSql) {
      this.state = {
        settings: sanitizeAdProviderSettings(fromSql.settings),
        campaigns: Array.isArray(fromSql.campaigns) ? fromSql.campaigns : [],
      };
    } else {
      kvBackend.set(ADS_STORE_KV_KEY, this.state);
    }
  }

  private loadFromDisk(): PersistedAdsState {
    if (this.kvBackend?.isActive()) {
      const fromSql =
        this.kvBackend.get<Partial<PersistedAdsState>>(ADS_STORE_KV_KEY) ??
        this.kvBackend.importLegacy?.<Partial<PersistedAdsState>>(ADS_STORE_KV_KEY, this.filePath);
      if (fromSql) {
        return {
          settings: sanitizeAdProviderSettings(fromSql.settings),
          campaigns: Array.isArray(fromSql.campaigns) ? fromSql.campaigns : [],
        };
      }
    }
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Partial<PersistedAdsState>;
        return {
          settings: sanitizeAdProviderSettings(raw.settings),
          campaigns: Array.isArray(raw.campaigns) ? raw.campaigns : [],
        };
      }
    } catch {
      // ignore corrupted file and start cleanly
    }
    return {
      settings: createDefaultAdSettings(),
      campaigns: [],
    };
  }

  private persist(): void {
    if (this.kvBackend?.isActive()) {
      this.kvBackend.set(ADS_STORE_KV_KEY, this.state);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // ignore disk write failures in ephemeral test contexts
    }
  }

  getSettings(): AdProviderSettings {
    return this.state.settings;
  }

  updateSettings(patch: Partial<AdProviderSettings>): AdProviderSettings {
    this.state.settings = sanitizeAdProviderSettings(patch, this.state.settings);
    this.persist();
    return this.state.settings;
  }

  listCampaigns(): AdCampaign[] {
    return this.state.campaigns;
  }

  getCampaign(id: string): AdCampaign | undefined {
    return this.state.campaigns.find((c) => c.id === id);
  }

  createCampaign(input: Record<string, unknown>): { ok: true; campaign: AdCampaign } | { ok: false; error: string } {
    const title = String(input.title || '').trim().slice(0, 80);
    const description = String(input.description || '').trim().slice(0, 220);
    const ctaLabel = String(input.ctaLabel || 'İncele').trim().slice(0, 32) || 'İncele';
    if (title.length < 3 || description.length < 4) {
      return { ok: false, error: 'Başlık (min 3 karakter) ve açıklama (min 4 karakter) zorunludur.' };
    }
    const urlCheck = sanitizeAdUrl(String(input.targetUrl || ''));
    if (!urlCheck.ok) {
      return { ok: false, error: urlCheck.error };
    }
    const nowIso = new Date().toISOString();
    const badgeLabel = VALID_AD_BADGES.includes(input.badgeLabel as AdBadgeLabel)
      ? (input.badgeLabel as AdBadgeLabel)
      : 'Sponsorlu';
    const accentColor = VALID_AD_ACCENTS.includes(input.accentColor as AdAccentColor)
      ? (input.accentColor as AdAccentColor)
      : 'indigo';
    const weightNum = Math.min(10, Math.max(1, Math.round(Number(input.weight) || 5)));

    const campaign: AdCampaign = {
      id: `ad_${crypto.randomBytes(6).toString('hex')}`,
      title,
      description,
      ctaLabel,
      targetUrl: urlCheck.normalizedUrl,
      imageUrl: sanitizeAdImageUrl(input.imageUrl),
      accentColor,
      badgeLabel,
      slots: normalizeSlots(input.slots),
      platforms: normalizePlatforms(input.platforms),
      weight: weightNum,
      enabled: input.enabled !== false,
      startsAt: sanitizeIsoDateInput(input.startsAt),
      endsAt: sanitizeIsoDateInput(input.endsAt),
      impressions: 0,
      clicks: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.campaigns.unshift(campaign);
    this.persist();
    return { ok: true, campaign };
  }

  updateCampaign(
    id: string,
    input: Record<string, unknown>
  ): { ok: true; campaign: AdCampaign } | { ok: false; error: string } {
    const idx = this.state.campaigns.findIndex((c) => c.id === id);
    if (idx === -1) return { ok: false, error: 'Kampanya bulunamadı.' };
    const existing = this.state.campaigns[idx];

    const title =
      input.title !== undefined ? String(input.title || '').trim().slice(0, 80) : existing.title;
    const description =
      input.description !== undefined
        ? String(input.description || '').trim().slice(0, 220)
        : existing.description;
    const ctaLabel =
      input.ctaLabel !== undefined
        ? String(input.ctaLabel || 'İncele').trim().slice(0, 32) || 'İncele'
        : existing.ctaLabel;
    if (title.length < 3 || description.length < 4) {
      return { ok: false, error: 'Başlık (min 3 karakter) ve açıklama (min 4 karakter) zorunludur.' };
    }
    let nextTargetUrl = existing.targetUrl;
    if (input.targetUrl !== undefined) {
      const urlCheck = sanitizeAdUrl(String(input.targetUrl || ''));
      if (!urlCheck.ok) return { ok: false, error: urlCheck.error };
      nextTargetUrl = urlCheck.normalizedUrl;
    }

    const updated: AdCampaign = {
      ...existing,
      title,
      description,
      ctaLabel,
      targetUrl: nextTargetUrl,
      imageUrl: input.imageUrl !== undefined ? sanitizeAdImageUrl(input.imageUrl) : existing.imageUrl,
      accentColor: VALID_AD_ACCENTS.includes(input.accentColor as AdAccentColor)
        ? (input.accentColor as AdAccentColor)
        : existing.accentColor,
      badgeLabel: VALID_AD_BADGES.includes(input.badgeLabel as AdBadgeLabel)
        ? (input.badgeLabel as AdBadgeLabel)
        : existing.badgeLabel,
      slots: input.slots !== undefined ? normalizeSlots(input.slots) : existing.slots,
      platforms: input.platforms !== undefined ? normalizePlatforms(input.platforms) : existing.platforms,
      weight:
        input.weight !== undefined
          ? Math.min(10, Math.max(1, Math.round(Number(input.weight) || 5)))
          : existing.weight,
      enabled: typeof input.enabled === 'boolean' ? input.enabled : existing.enabled,
      startsAt: input.startsAt !== undefined ? sanitizeIsoDateInput(input.startsAt) : existing.startsAt,
      endsAt: input.endsAt !== undefined ? sanitizeIsoDateInput(input.endsAt) : existing.endsAt,
      updatedAt: new Date().toISOString(),
    };
    this.state.campaigns[idx] = updated;
    this.persist();
    return { ok: true, campaign: updated };
  }

  deleteCampaign(id: string): boolean {
    const before = this.state.campaigns.length;
    this.state.campaigns = this.state.campaigns.filter((c) => c.id !== id);
    if (this.state.campaigns.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  resetCampaignStats(id: string): AdCampaign | null {
    const camp = this.getCampaign(id);
    if (!camp) return null;
    camp.impressions = 0;
    camp.clicks = 0;
    camp.updatedAt = new Date().toISOString();
    this.persist();
    return camp;
  }

  recordEvent(campaignId: string, type: 'impression' | 'click'): boolean {
    const camp = this.getCampaign(campaignId);
    if (!camp || !camp.enabled) return false;
    if (type === 'click') {
      camp.clicks += 1;
    } else {
      camp.impressions += 1;
    }
    this.persist();
    return true;
  }
}

export function registerAdsRoutes(
  app: Express,
  deps: {
    store: AdsStore;
    requireAdminPermission: (permission: AdminPermission) => RequestHandler;
    verifySessionTokenWithMeta: (token: string) => { username: string; iat: number } | null;
    getAccount: (usernameLower: string) => RegisteredAccount | undefined;
    getLicenses: () => Iterable<IssuedLicense>;
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  }
): void {
  const resolveOptionalUser = (req: Request): RegisteredAccount | undefined => {
    const token = extractSessionToken(req);
    if (!token) return undefined;
    const meta = deps.verifySessionTokenWithMeta(token);
    if (!meta?.username) return undefined;
    const account = deps.getAccount(meta.username.toLowerCase());
    if (!account) return undefined;
    if (account.minTokenIssuedAt && meta.iat < account.minTokenIssuedAt) return undefined;
    return account;
  };

  // Simple in-memory IP burst guard for public ad event beacons
  const recentBeaconWindow = new Map<string, { count: number; resetAt: number }>();

  app.get('/ads.txt', (_req, res) => {
    const body = buildAdsTxtContent(deps.store.getSettings());
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(body);
  });

  app.get('/app-ads.txt', (_req, res) => {
    const body = buildAppAdsTxtContent(deps.store.getSettings());
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(body);
  });

  app.get('/api/ads/config', (req, res) => {
    const settings = deps.store.getSettings();
    const account = resolveOptionalUser(req);
    const adFreeStatus = resolveUserAdFreeStatus(account, deps.getLicenses(), settings);
    const platformParam = String(req.query.platform || '').trim() as AdPlatformTarget;
    const platformFilter = VALID_AD_PLATFORMS.includes(platformParam) ? platformParam : undefined;

    const activeCampaigns: PublicAdCampaign[] =
      !adFreeStatus.adFree && settings.nativeEnabled
        ? filterActiveCampaigns(deps.store.listCampaigns(), { platform: platformFilter }).map((c) => ({
            id: c.id,
            title: c.title,
            description: c.description,
            ctaLabel: c.ctaLabel,
            targetUrl: c.targetUrl,
            imageUrl: c.imageUrl,
            accentColor: c.accentColor,
            badgeLabel: c.badgeLabel,
            slots: c.slots,
            platforms: c.platforms,
            weight: c.weight,
            startsAt: c.startsAt,
            endsAt: c.endsAt,
          }))
        : [];

    res.json({
      ok: true,
      adFree: adFreeStatus.adFree,
      adFreeReason: adFreeStatus.reason,
      settings: {
        nativeEnabled: settings.nativeEnabled,
        allowSessionDismiss: settings.allowSessionDismiss,
        adsense: {
          enabled: settings.adsense.enabled,
          publisherId: settings.adsense.publisherId,
          slots: settings.adsense.slots,
        },
        admob: {
          enabled: settings.admob.enabled,
          appId: settings.admob.appId,
          bannerUnitId: settings.admob.bannerUnitId,
          nativeUnitId: settings.admob.nativeUnitId,
          interstitialUnitId: settings.admob.interstitialUnitId,
          testMode: settings.admob.testMode,
        },
      },
      campaigns: activeCampaigns,
    });
  });

  app.post('/api/ads/event', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = recentBeaconWindow.get(ip);
    if (entry && now < entry.resetAt) {
      if (entry.count >= 120) {
        return res.status(429).json({ ok: false, error: 'Çok fazla reklam olayı.' });
      }
      entry.count += 1;
    } else {
      recentBeaconWindow.set(ip, { count: 1, resetAt: now + 60_000 });
      if (recentBeaconWindow.size > 2000) {
        for (const [k, v] of recentBeaconWindow.entries()) {
          if (v.resetAt <= now) recentBeaconWindow.delete(k);
        }
      }
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const campaignId = String(body.campaignId || '').trim();
    const type = body.type === 'click' ? 'click' : body.type === 'impression' ? 'impression' : null;
    if (!campaignId || !type) {
      return res.status(400).json({ ok: false, error: 'Geçersiz reklam olayı.' });
    }
    const recorded = deps.store.recordEvent(campaignId, type);
    return res.json({ ok: recorded });
  });

  app.get('/api/admin/ads', deps.requireAdminPermission('manage_store'), (_req, res) => {
    const settings = deps.store.getSettings();
    const campaigns = deps.store.listCampaigns();
    const totalImpressions = campaigns.reduce((s, c) => s + (c.impressions || 0), 0);
    const totalClicks = campaigns.reduce((s, c) => s + (c.clicks || 0), 0);
    res.json({
      ok: true,
      settings,
      campaigns,
      totals: {
        totalCampaigns: campaigns.length,
        activeCampaigns: filterActiveCampaigns(campaigns).length,
        totalImpressions,
        totalClicks,
        overallCtr: computeCtrPercent(totalImpressions, totalClicks),
      },
      adsTxtPreview: buildAdsTxtContent(settings),
      appAdsTxtPreview: buildAppAdsTxtContent(settings),
    });
  });

  app.put('/api/admin/ads/settings', deps.requireAdminPermission('manage_store'), (req, res) => {
    const patch = (req.body && typeof req.body === 'object' ? req.body : {}) as Partial<AdProviderSettings>;
    const updated = deps.store.updateSettings(patch);
    deps.addAuditLog(
      'REKLAM_AYARLARI',
      `Yerli: ${updated.nativeEnabled ? 'Açık' : 'Kapalı'}, AdSense: ${updated.adsense.enabled ? 'Açık' : 'Kapalı'}, AdMob: ${updated.admob.enabled ? 'Açık' : 'Kapalı'}`,
      'info'
    );
    res.json({
      ok: true,
      settings: updated,
      adsTxtPreview: buildAdsTxtContent(updated),
      appAdsTxtPreview: buildAppAdsTxtContent(updated),
    });
  });

  app.post('/api/admin/ads/campaigns', deps.requireAdminPermission('manage_store'), (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = deps.store.createCampaign(body);
    if (!result.ok) {
      return res.status(400).json({ ok: false, error: result.error });
    }
    deps.addAuditLog('REKLAM_KAMPANYA_OLUSTUR', `${result.campaign.title} (${result.campaign.badgeLabel})`, 'info');
    return res.status(201).json({ ok: true, campaign: result.campaign });
  });

  app.put('/api/admin/ads/campaigns/:id', deps.requireAdminPermission('manage_store'), (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = deps.store.updateCampaign(req.params.id, body);
    if (!result.ok) {
      return res.status(result.error === 'Kampanya bulunamadı.' ? 404 : 400).json({ ok: false, error: result.error });
    }
    deps.addAuditLog('REKLAM_KAMPANYA_GUNCELLE', `${result.campaign.title}`, 'info');
    return res.json({ ok: true, campaign: result.campaign });
  });

  app.delete('/api/admin/ads/campaigns/:id', deps.requireAdminPermission('manage_store'), (req, res) => {
    const removed = deps.store.deleteCampaign(req.params.id);
    if (!removed) {
      return res.status(404).json({ ok: false, error: 'Kampanya bulunamadı.' });
    }
    deps.addAuditLog('REKLAM_KAMPANYA_SIL', `ID: ${req.params.id}`, 'info');
    return res.json({ ok: true });
  });

  app.post('/api/admin/ads/campaigns/:id/reset-stats', deps.requireAdminPermission('manage_store'), (req, res) => {
    const reset = deps.store.resetCampaignStats(req.params.id);
    if (!reset) {
      return res.status(404).json({ ok: false, error: 'Kampanya bulunamadı.' });
    }
    deps.addAuditLog('REKLAM_ISTATISTIK_SIFIRLA', `${reset.title}`, 'info');
    return res.json({ ok: true, campaign: reset });
  });
}
