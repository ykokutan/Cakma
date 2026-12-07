import { expect, test } from '@playwright/test';

test.describe('Çakma v4.0.0 Tam Platform Suite (Ödeme Hub, HMAC TURN, App Links, OpenGraph Invite & Verimlilik)', () => {
  test('assetlinks.json, v4.0.0 Auth, /api/rtc/ice-servers, iyzico Sandbox Wallet Top-Up, OpenGraph /invite/:code, Bookmarks & Missed Calls', async ({
    page,
    request,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // 1. Android Digital Asset Links endpoint
    const assetLinksRes = await request.get('/.well-known/assetlinks.json');
    expect(assetLinksRes.status()).toBe(200);
    const assetLinksJson = (await assetLinksRes.json()) as Array<{
      target?: { package_name?: string; sha256_cert_fingerprints?: string[] };
    }>;
    expect(Array.isArray(assetLinksJson)).toBe(true);
    expect(assetLinksJson[0]?.target?.package_name).toBe('com.cakma.app');

    // 2. Auth version check + Admin Login
    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // Extract session token from browser storage for API assertions
    const authToken = await page.evaluate(() => {
      try {
        const raw = localStorage.getItem('dc_clone_auth');
        return raw ? (JSON.parse(raw) as { token?: string }).token || '' : '';
      } catch {
        return '';
      }
    });
    expect(authToken.length).toBeGreaterThan(10);

    // 3. Dynamic /api/rtc/ice-servers check
    const iceRes = await request.get('/api/rtc/ice-servers', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(iceRes.status()).toBe(200);
    const iceJson = (await iceRes.json()) as { ok: boolean; iceServers: Array<{ urls: unknown }> };
    expect(iceJson.ok).toBe(true);
    expect(Array.isArray(iceJson.iceServers)).toBe(true);
    expect(iceJson.iceServers.length).toBeGreaterThan(0);

    // 4. Enable iyzico Sandbox via Admin Store Tab
    await page.getByRole('button', { name: /Sistem Yönetimi/ }).click();
    const adminDialog = page.getByRole('dialog', { name: 'Sistem Yönetim Konsolu' });
    await expect(adminDialog).toBeVisible({ timeout: 10_000 });

    await adminDialog.getByRole('button', { name: /Altyapı & Ticaret/ }).click();
    await adminDialog.getByRole('button', { name: /Mağaza & Fiyatlandırma/ }).click();

    const iyzicoCheckbox = adminDialog.locator('input[aria-label="iyzico aktif"]');
    await expect(iyzicoCheckbox).toBeVisible({ timeout: 10_000 });
    if (!(await iyzicoCheckbox.isChecked())) {
      await iyzicoCheckbox.check();
    }
    await adminDialog.getByRole('button', { name: 'Ödeme Sağlayıcılarını Kaydet' }).click();
    await expect(adminDialog.getByText(/kaydedildi/i).first()).toBeVisible({ timeout: 10_000 });

    await adminDialog.locator('button[title="Kapat (Esc)"]').click();
    await expect(adminDialog).not.toBeVisible();

    // 5. Open Lisans Mağazası -> Bakiye Yükle -> ₺100 Sandbox Top-Up
    await page.getByRole('button', { name: /Lisans Mağazası/ }).click();
    const storeDialog = page.getByRole('dialog', { name: 'Mağaza & Lisans Merkezi' });
    await expect(storeDialog).toBeVisible({ timeout: 10_000 });

    await storeDialog.getByRole('button', { name: /Bakiye Yükle/ }).click();
    await expect(page.getByText('Cüzdana Bakiye Yükle')).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: '₺100', exact: true }).click();
    await page.getByRole('button', { name: /₺100 Ödeme Başlat/ }).click();
    await page.getByRole('button', { name: 'Sandbox Ödemeyi Onayla' }).click();
    await expect(page.getByText('Ödendi').first()).toBeVisible({ timeout: 10_000 });

    // Close Wallet Top-Up + License Store modals via Escape
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(storeDialog).not.toBeVisible({ timeout: 5_000 });

    // 6. Create Invite via /davet and verify OpenGraph HTML /invite/:code
    const composer = page.locator('textarea[aria-label="Mesaj yaz"]');
    await composer.fill('/davet');
    await composer.press('Enter');

    const inviteMsg = page.getByText(/\?invite=/).last();
    await expect(inviteMsg).toBeVisible({ timeout: 10_000 });
    const inviteText = (await inviteMsg.textContent()) || '';
    const match = inviteText.match(/\?invite=([A-Za-z0-9_-]+)/);
    expect(match?.[1]).toBeTruthy();
    const inviteCode = match![1];

    const ogRes = await request.get(`/invite/${inviteCode}`);
    expect(ogRes.status()).toBe(200);
    const ogHtml = await ogRes.text();
    expect(ogHtml).toContain('property="og:title"');
    expect(ogHtml).toContain(`/?invite=${inviteCode}`);
    expect(ogHtml).toContain(`cakma://invite/${inviteCode}`);

    const badOgRes = await request.get('/invite/NOT-FOUND-999');
    expect(badOgRes.status()).toBe(404);

    // 7. Cross-device Bookmarks & Missed Calls API check
    const bmPut = await request.put('/api/bookmarks', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: {
        message: {
          id: 'e2e-bm-1',
          serverId: 'srv-default',
          channelId: 'genel',
          author: { id: 'admin', username: 'e2e_admin', avatar: 'A' },
          content: 'v4.0.0 Bookmark Sync Test',
          timestamp: '10:00',
          reactions: {},
        },
        note: 'E2E notu',
      },
    });
    expect(bmPut.status()).toBe(200);

    const bmGet = await request.get('/api/bookmarks', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(bmGet.status()).toBe(200);
    const bmJson = (await bmGet.json()) as { bookmarks: Array<{ message: { id: string } }> };
    expect(bmJson.bookmarks.some((b) => b.message.id === 'e2e-bm-1')).toBe(true);

    const mcGet = await request.get('/api/calls/missed', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(mcGet.status()).toBe(200);
    const mcJson = (await mcGet.json()) as { ok: boolean; calls: unknown[] };
    expect(mcJson.ok).toBe(true);
    expect(Array.isArray(mcJson.calls)).toBe(true);

    expect(pageErrors).toEqual([]);
  });
});
