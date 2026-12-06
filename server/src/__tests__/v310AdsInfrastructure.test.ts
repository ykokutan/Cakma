import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  AdsStore,
  buildAdsTxtContent,
  buildAppAdsTxtContent,
  computeCtrPercent,
  createDefaultAdSettings,
  filterActiveCampaigns,
  registerAdsRoutes,
  resolveUserAdFreeStatus,
  sanitizeAdUrl,
} from '../features/adsService.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import type { IssuedLicense, RegisteredAccount } from '../types.js';

describe('v3.1.0 Native Sponsorship & AdSense / AdMob Infrastructure', () => {
  it('validates ad target URLs strictly and rejects localhost/SSRF/javascript schemes', () => {
    assert.equal(sanitizeAdUrl('https://partner.example.com/promo').ok, true);
    assert.equal(sanitizeAdUrl('javascript:alert(1)').ok, false);
    assert.equal(sanitizeAdUrl('http://localhost:3000/test').ok, false);
    assert.equal(sanitizeAdUrl('http://127.0.0.1/admin').ok, false);
    assert.equal(sanitizeAdUrl('http://169.254.169.254/latest').ok, false);
  });

  it('generates Google ads.txt and app-ads.txt lines cleanly from publisher IDs & custom entries', () => {
    const settings = createDefaultAdSettings();
    settings.adsense.publisherId = 'ca-pub-1234567890123456';
    settings.adsense.customAdsTxt = 'example.net, 9999, RESELLER';
    settings.admob.customAppAdsTxt = 'applovin.com, 1111, DIRECT';

    const adsTxt = buildAdsTxtContent(settings);
    const appAdsTxt = buildAppAdsTxtContent(settings);

    assert.match(adsTxt, /google\.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0/);
    assert.match(adsTxt, /example\.net, 9999, RESELLER/);
    assert.match(appAdsTxt, /google\.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0/);
    assert.match(appAdsTxt, /applovin\.com, 1111, DIRECT/);
  });

  it('computes ad-free eligibility for admins and active non-expired license holders', () => {
    const settings = createDefaultAdSettings();
    const adminAcc = { id: 'u1', username: 'boss', role: 'admin' } as RegisteredAccount;
    const licensedAcc = { id: 'u2', username: 'prouser', role: 'user' } as RegisteredAccount;
    const freeAcc = { id: 'u3', username: 'freeuser', role: 'user' } as RegisteredAccount;

    const licenses: IssuedLicense[] = [
      {
        id: 'lic1',
        licenseKey: 'LIC2-PRO',
        licensee: 'prouser',
        assignedUsername: 'prouser',
        assignedUserId: 'u2',
        maxSlots: 50,
        tier: 'Pro',
        status: 'active',
        issuedAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2099-01-01T00:00:00.000Z',
        source: 'store',
      },
      {
        id: 'lic2',
        licenseKey: 'LIC2-REV',
        licensee: 'freeuser',
        assignedUsername: 'freeuser',
        assignedUserId: 'u3',
        maxSlots: 20,
        tier: 'Starter',
        status: 'revoked',
        issuedAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2099-01-01T00:00:00.000Z',
        source: 'store',
      },
    ];

    assert.deepEqual(resolveUserAdFreeStatus(adminAcc, licenses, settings), { adFree: true, reason: 'admin' });
    assert.deepEqual(resolveUserAdFreeStatus(licensedAcc, licenses, settings), { adFree: true, reason: 'license' });
    assert.deepEqual(resolveUserAdFreeStatus(freeAcc, licenses, settings), { adFree: false, reason: null });
    assert.equal(computeCtrPercent(200, 5), 2.5);
  });

  it('filters campaigns by slot, platform, and schedule window and supports full HTTP CRUD & beacon metrics', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-ads-test-'));
    const store = new AdsStore(path.join(tmpDir, 'ads_config.json'));

    const accounts = new Map<string, RegisteredAccount>([
      ['admin', { id: 'a1', username: 'admin', role: 'admin', adminTier: 'super_admin' } as RegisteredAccount],
      ['alice', { id: 'u1', username: 'alice', role: 'user' } as RegisteredAccount],
    ]);

    const app = express();
    app.use(express.json());
    const authMiddlewares = createAuthMiddlewares({
      verifySessionTokenWithMeta: (tok) => {
        if (tok === 'admin-tok') return { username: 'admin', iat: Date.now() };
        if (tok === 'alice-tok') return { username: 'alice', iat: Date.now() };
        return null;
      },
      getAccount: (u) => accounts.get(u),
    });

    const audit: string[] = [];
    registerAdsRoutes(app, {
      store,
      requireAdminPermission: authMiddlewares.requireAdminPermission,
      verifySessionTokenWithMeta: (tok) => {
        if (tok === 'admin-tok') return { username: 'admin', iat: Date.now() };
        if (tok === 'alice-tok') return { username: 'alice', iat: Date.now() };
        return null;
      },
      getAccount: (u) => accounts.get(u),
      getLicenses: () => [],
      addAuditLog: (action) => audit.push(action),
    });

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Failed to bind ephemeral port');
      const base = `http://127.0.0.1:${addr.port}`;

      // Anonymous /user access to admin route must be denied
      const unauthAdminRes = await fetch(`${base}/api/admin/ads`, {
        headers: { Authorization: 'Bearer alice-tok' },
      });
      assert.equal(unauthAdminRes.status, 403);

      // Create campaign via admin
      const createRes = await fetch(`${base}/api/admin/ads/campaigns`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-tok',
        },
        body: JSON.stringify({
          title: 'Bulut Oyun Sunucuları',
          description: 'Düşük ping ile Türkiye lokasyon dedicated sunucular.',
          ctaLabel: 'Paketleri Gör',
          targetUrl: 'https://partner.example.org/cloud',
          badgeLabel: 'Sponsorlu',
          accentColor: 'emerald',
          slots: ['discover_spotlight', 'auth_showcase'],
          platforms: ['web', 'desktop'],
          weight: 9,
        }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as { ok: boolean; campaign: { id: string } };
      assert.equal(created.ok, true);

      // Update provider settings with AdSense Publisher ID
      const putSettingsRes = await fetch(`${base}/api/admin/ads/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-tok',
        },
        body: JSON.stringify({
          adsense: {
            enabled: false,
            publisherId: 'ca-pub-9876543210987654',
            slots: { discover_spotlight: '111', friends_sidebar: '222', auth_showcase: '' },
            customAdsTxt: '',
          },
        }),
      });
      assert.equal(putSettingsRes.status, 200);

      // Public /ads.txt serves Publisher line
      const adsTxtRes = await fetch(`${base}/ads.txt`);
      assert.equal(adsTxtRes.status, 200);
      assert.match(await adsTxtRes.text(), /pub-9876543210987654/);

      // Admin receives adFree: true and empty campaigns
      const adminCfg = (await (
        await fetch(`${base}/api/ads/config`, { headers: { Authorization: 'Bearer admin-tok' } })
      ).json()) as { adFree: boolean; campaigns: unknown[] };
      assert.equal(adminCfg.adFree, true);
      assert.equal(adminCfg.campaigns.length, 0);

      // Normal user on web receives active campaign; android filtered out
      const aliceWebCfg = (await (
        await fetch(`${base}/api/ads/config?platform=web`, {
          headers: { Authorization: 'Bearer alice-tok' },
        })
      ).json()) as { adFree: boolean; campaigns: Array<{ id: string }> };
      assert.equal(aliceWebCfg.adFree, false);
      assert.equal(aliceWebCfg.campaigns.length, 1);

      const aliceAndroidCfg = (await (
        await fetch(`${base}/api/ads/config?platform=android`, {
          headers: { Authorization: 'Bearer alice-tok' },
        })
      ).json()) as { campaigns: Array<{ id: string }> };
      assert.equal(aliceAndroidCfg.campaigns.length, 0);

      // Record impression and click beacons
      await fetch(`${base}/api/ads/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId: created.campaign.id, type: 'impression' }),
      });
      await fetch(`${base}/api/ads/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId: created.campaign.id, type: 'click' }),
      });

      const adminSummary = (await (
        await fetch(`${base}/api/admin/ads`, { headers: { Authorization: 'Bearer admin-tok' } })
      ).json()) as { totals: { totalImpressions: number; totalClicks: number; overallCtr: number } };
      assert.equal(adminSummary.totals.totalImpressions, 1);
      assert.equal(adminSummary.totals.totalClicks, 1);
      assert.equal(adminSummary.totals.overallCtr, 100);

      // Direct filter helper respects dates
      const futureList = filterActiveCampaigns(
        [
          {
            ...store.listCampaigns()[0],
            startsAt: '2099-01-01T00:00:00.000Z',
          },
        ],
        { slot: 'discover_spotlight', platform: 'web', nowMs: Date.parse('2026-06-01T00:00:00.000Z') }
      );
      assert.equal(futureList.length, 0);
      assert.ok(audit.includes('REKLAM_KAMPANYA_OLUSTUR'));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
