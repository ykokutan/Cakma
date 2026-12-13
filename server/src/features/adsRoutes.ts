import type { Express, Request, RequestHandler } from 'express';
import type { IssuedLicense, RegisteredAccount } from '../types.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import { extractSessionToken } from '../utils/adminAuth.js';
import {
  adsCampaignUpsertSchema,
  adsEventBodySchema,
  adsSettingsUpdateSchema,
  validateBody,
} from '../validation/index.js';
import {
  type AdPlatformTarget,
  type AdProviderSettings,
  type AdsStore,
  buildAdsTxtContent,
  buildAppAdsTxtContent,
  computeCtrPercent,
  filterActiveCampaigns,
  type PublicAdCampaign,
  resolveUserAdFreeStatus,
  VALID_AD_PLATFORMS,
} from './adsService.js';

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

  app.post('/api/ads/event', validateBody(adsEventBodySchema), (req, res) => {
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

    const body = req.body as { campaignId: string; type: 'click' | 'impression' };
    const recorded = deps.store.recordEvent(body.campaignId, body.type);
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

  app.put(
    '/api/admin/ads/settings',
    deps.requireAdminPermission('manage_store'),
    validateBody(adsSettingsUpdateSchema),
    (req, res) => {
      const patch = req.body as Partial<AdProviderSettings>;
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
    }
  );

  app.post(
    '/api/admin/ads/campaigns',
    deps.requireAdminPermission('manage_store'),
    validateBody(adsCampaignUpsertSchema),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      const result = deps.store.createCampaign(body);
      if (!result.ok) {
        return res.status(400).json({ ok: false, error: result.error });
      }
      deps.addAuditLog('REKLAM_KAMPANYA_OLUSTUR', `${result.campaign.title} (${result.campaign.badgeLabel})`, 'info');
      return res.status(201).json({ ok: true, campaign: result.campaign });
    }
  );

  app.put(
    '/api/admin/ads/campaigns/:id',
    deps.requireAdminPermission('manage_store'),
    validateBody(adsCampaignUpsertSchema),
    (req, res) => {
      const body = req.body as Record<string, unknown>;
      const result = deps.store.updateCampaign(req.params.id, body);
      if (!result.ok) {
        return res.status(result.error === 'Kampanya bulunamadı.' ? 404 : 400).json({ ok: false, error: result.error });
      }
      deps.addAuditLog('REKLAM_KAMPANYA_GUNCELLE', `${result.campaign.title}`, 'info');
      return res.json({ ok: true, campaign: result.campaign });
    }
  );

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
