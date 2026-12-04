import { expect, test } from '@playwright/test';

test.describe('Çakma v2.2.0 Özellik Testleri', () => {
  test('QR device login endpoint & UI, /zar 2d20 slash command, and v2.2.0 changelog', async ({ page, request }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // 1. Verify QR pairing API initializes cleanly
    const qrInitRes = await request.post('/api/auth/qr/init');
    expect(qrInitRes.status()).toBe(200);
    const qrInit = (await qrInitRes.json()) as {
      ok?: boolean;
      challengeId?: string;
      code?: string;
      qrUri?: string;
    };
    expect(qrInit.ok).toBe(true);
    expect(typeof qrInit.challengeId).toBe('string');
    expect(typeof qrInit.code).toBe('string');
    expect((qrInit.code || '').length).toBeGreaterThanOrEqual(4);

    // 2. AuthModal opens QrLoginPanel via data-testid="qr-login-btn" and returns cleanly
    await page.goto('/');
    const qrBtn = page.getByTestId('qr-login-btn');
    await expect(qrBtn).toBeVisible();
    await qrBtn.click();

    await expect(page.getByText('QR Kod ile Hızlı Giriş')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByAltText('QR Giriş Kodu')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Şifreye Dön' }).click();

    // 3. Log in as seeded admin and test /zar 2d20 built-in slash command
    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();

    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });
    const composer = page.locator('textarea[aria-label="Mesaj yaz"]');
    await composer.fill('/zar 2d20');
    await composer.press('Enter');

    await expect(page.getByText(/Zar Attı \(2d20\):/).last()).toBeVisible({ timeout: 10_000 });

    // 4. Open Settings -> Hakkında and verify v2.2.0 release card
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    await page.getByRole('button', { name: /Hakkında/i }).click();
    await expect(page.getByText(/v2\.2\.0/).first()).toBeVisible({ timeout: 10_000 });

    expect(pageErrors).toEqual([]);
  });
});
