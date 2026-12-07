import { expect, test } from '@playwright/test';

test.describe('Çakma v3.1.0 Yerli Sponsorluk & AdSense/AdMob Altyapısı', () => {
  test('ads.txt & app-ads.txt endpoints, Admin Ads Studio CRUD, KVKK ad consent, and Sponsorlu cards across slots + session dismiss', async ({
    page,
    browser,
    request,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // 1. Public /ads.txt & /app-ads.txt endpoints
    const adsTxtRes = await request.get('/ads.txt');
    expect(adsTxtRes.status()).toBe(200);
    expect(adsTxtRes.headers()['content-type']).toContain('text/plain');

    const appAdsTxtRes = await request.get('/app-ads.txt');
    expect(appAdsTxtRes.status()).toBe(200);
    expect(appAdsTxtRes.headers()['content-type']).toContain('text/plain');

    // 2. Auth version badge + Admin login
    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 3. Open Admin Console -> Altyapı & Ticaret -> Reklam & Sponsorluk
    await page.getByRole('button', { name: /Sistem Yönetimi/ }).click();
    const adminDialog = page.getByRole('dialog', { name: 'Sistem Yönetim Konsolu' });
    await expect(adminDialog).toBeVisible({ timeout: 10_000 });

    await adminDialog.getByRole('button', { name: /Altyapı & Ticaret/ }).click();
    await adminDialog.getByRole('button', { name: /Reklam & Sponsorluk/ }).click();
    await expect(adminDialog.getByText('Reklam & Sponsorluk Stüdyosu')).toBeVisible({ timeout: 10_000 });

    // Create native sponsored campaign
    await adminDialog
      .getByPlaceholder('Örn: Düşük Pingli Türkiye Oyun Sunucuları')
      .fill('E2E Bulut Sunucu Sponsoru');
    await adminDialog
      .getByPlaceholder('Kısa, şeffaf sponsor mesajı...')
      .fill('Düşük gecikmeli Türkiye sunucuları ile kesintisiz sohbet.');
    await adminDialog
      .getByPlaceholder('https://partner.ornek.com')
      .fill('https://partner.example.org/bulut');
    await adminDialog.getByRole('button', { name: 'Kampanyayı Yayınla' }).click();

    await expect(adminDialog.getByText('E2E Bulut Sunucu Sponsoru').first()).toBeVisible({
      timeout: 10_000,
    });

    // Configure AdSense Publisher ID and verify /ads.txt updates
    await adminDialog.getByRole('button', { name: /AdSense & AdMob Altyapısı/ }).click();
    await adminDialog
      .getByPlaceholder('ca-pub-1234567890123456')
      .fill('ca-pub-5555666677778888');
    await adminDialog.getByRole('button', { name: 'Sağlayıcı Ayarlarını Kaydet' }).click();
    await expect(adminDialog.getByText('Reklam & sağlayıcı ayarları kaydedildi.')).toBeVisible({
      timeout: 10_000,
    });

    const updatedAdsTxt = await (await request.get('/ads.txt')).text();
    expect(updatedAdsTxt).toContain('google.com, pub-5555666677778888, DIRECT, f08c47fec0942fa0');

    await adminDialog.locator('button[title="Kapat (Esc)"]').click();
    await expect(adminDialog).not.toBeVisible();

    // 4. Verify KVKK Ad Consent toggle inside Ayarlar
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    const settingsDialog = page.getByRole('dialog');
    await expect(settingsDialog).toBeVisible();
    await settingsDialog.locator('input[placeholder*="Ayar ara"]:visible').fill('Reklam');
    await settingsDialog.getByRole('button', { name: /Üçüncü Parti Reklam & SDK Onayı/ }).click();
    const kvkkCard = settingsDialog.locator('[data-setting-card-id="privacy-ads-consent"]');
    await expect(kvkkCard).toBeVisible();

    const consentCheckbox = kvkkCard.locator('input[aria-label="Üçüncü Parti Reklam Ağlarına Açık Rıza Ver"]');
    await expect(consentCheckbox).not.toBeChecked();
    await consentCheckbox.check();
    await expect(consentCheckbox).toBeChecked();
    await consentCheckbox.uncheck();
    await expect(consentCheckbox).not.toBeChecked();

    await settingsDialog.locator('button[title="Kapat (Esc)"]').click();
    await expect(settingsDialog).not.toBeVisible();

    // 5. Guest & Non-Admin User Context: verify Sponsorlu cards across Auth, Friends & Discover + session dismiss
    const viewerCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const viewerPage = await viewerCtx.newPage();
    viewerPage.on('pageerror', (err) => pageErrors.push(err));

    try {
      await viewerPage.goto('/');

      // Slot 1: AuthModal Showcase
      await expect(viewerPage.getByText('E2E Bulut Sunucu Sponsoru').first()).toBeVisible({
        timeout: 10_000,
      });
      await expect(viewerPage.getByText('Sponsorlu').first()).toBeVisible();

      // Test session dismiss on AuthModal
      await viewerPage.locator('button[aria-label="Reklamı gizle"]').first().click();
      await expect(viewerPage.getByText('E2E Bulut Sunucu Sponsoru')).toHaveCount(0);

      // Clear sessionStorage so ad shows again after registering non-admin user
      await viewerPage.evaluate(() => sessionStorage.clear());
      await viewerPage.reload();

      // Register regular user
      await viewerPage.getByRole('button', { name: 'Kayıt Ol', exact: true }).click();
      await viewerPage.locator('input[autocomplete="username"]').fill('e2e_viewer_310');
      await viewerPage.locator('input[type="email"]').fill('viewer310@example.com');
      await viewerPage.locator('input[type="password"]').nth(0).fill('ViewerPass!123');
      await viewerPage.locator('input[type="password"]').nth(1).fill('ViewerPass!123');

      const challengeLabel = await viewerPage.getByText(/Güvenlik Doğrulaması:/).textContent();
      const match = (challengeLabel || '').match(/(\d+)\s*([+\-])\s*(\d+)/);
      if (match) {
        const a = Number(match[1]);
        const b = Number(match[3]);
        const ans = match[2] === '-' ? a - b : a + b;
        await viewerPage.getByPlaceholder('İşlemin sonucunu yazın...').fill(String(ans));
      }

      await viewerPage.locator('input[type="checkbox"][required]').check();
      await viewerPage.getByRole('button', { name: 'Hesap Oluştur ve Giriş Yap' }).click();

      await expect(viewerPage.locator('button[aria-label="Direkt Mesajlar"]:visible').first()).toBeVisible({
        timeout: 15_000,
      });

      // Brand-new users auto-open Keşfet & Sunucu Merkezi (Slot 3: HubDiscoverTab spotlight)
      const autoOpenedHubDialog = viewerPage.getByRole('dialog', { name: 'Keşfet & Sunucu Merkezi' });
      await expect(autoOpenedHubDialog).toBeVisible({ timeout: 15_000 });
      await expect(autoOpenedHubDialog.getByText('E2E Bulut Sunucu Sponsoru').first()).toBeVisible({
        timeout: 10_000,
      });
      await autoOpenedHubDialog.locator('button[title="Kapat (Esc)"]').click();
      await expect(autoOpenedHubDialog).not.toBeVisible();

      // Slot 2: FriendsDashboard right sidebar
      await viewerPage.locator('button[aria-label="Direkt Mesajlar"]:visible').first().click();
      await expect(viewerPage.getByText('E2E Bulut Sunucu Sponsoru').first()).toBeVisible({
        timeout: 10_000,
      });

      // Slot 3: Manual reopen of HubDiscoverTab spotlight
      await viewerPage.locator('button[aria-label="Keşfet & Dedicated Sunucular"]:visible').first().click();
      const hubDialog = viewerPage.getByRole('dialog', { name: 'Keşfet & Sunucu Merkezi' });
      await expect(hubDialog).toBeVisible({ timeout: 10_000 });
      await expect(hubDialog.getByText('E2E Bulut Sunucu Sponsoru').first()).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await viewerCtx.close();
    }

    expect(pageErrors).toEqual([]);
  });
});
