import { expect, test } from '@playwright/test';

test.describe('Çakma v2.5.0 Keşfet & Sunucu Merkezi', () => {
  test('Create Studio live preview, Discover spotlight & drawer, Invite, Dedicated bookmark/ping, and Interactive Guide', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();

    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 1. Open Server Hub via "+" Create Server button -> Create Studio
    await page.locator('button[aria-label="Sunucu Oluştur"]:visible').first().click();
    const hubDialog = page.getByRole('dialog', { name: 'Keşfet & Sunucu Merkezi' });
    await expect(hubDialog).toBeVisible({ timeout: 10_000 });
    await expect(hubDialog.getByRole('heading', { name: 'Sunucu Oluşturma Stüdyosu' })).toBeVisible();

    await hubDialog.locator('#hub-create-server-name').fill('V250 Stüdyo Topluluğu');
    await hubDialog.locator('#hub-create-server-desc').fill('Canlı önizleme açıklaması');
    await hubDialog.locator('#hub-create-server-tags').fill('valorant');
    await hubDialog.locator('#hub-create-server-tags').press('Enter');

    await expect(hubDialog.getByText('Canlı Keşfet Kartı Önizlemesi')).toBeVisible();
    await expect(hubDialog.getByText('V250 Stüdyo Topluluğu')).toBeVisible();
    await expect(hubDialog.locator('p', { hasText: 'Canlı önizleme açıklaması' })).toBeVisible();
    await expect(hubDialog.getByText('takim-arama')).toBeVisible();

    await hubDialog.getByRole('button', { name: 'Sunucuyu Oluştur' }).click();
    await expect(hubDialog).not.toBeVisible({ timeout: 10_000 });

    // 2. Re-open Hub via Compass ("Keşfet & Dedicated Sunucular") -> Discover tab + Preview Drawer
    await page.locator('button[aria-label="Keşfet & Dedicated Sunucular"]:visible').first().click();
    await expect(hubDialog).toBeVisible({ timeout: 10_000 });
    await expect(hubDialog.getByRole('heading', { name: 'Toplulukları Keşfet' })).toBeVisible();
    await expect(hubDialog.getByText('V250 Stüdyo Topluluğu').first()).toBeVisible({ timeout: 10_000 });

    await hubDialog.getByRole('button', { name: /Detay/ }).first().click();
    await expect(hubDialog.getByText(/Herkese Açık Kanallar/)).toBeVisible({ timeout: 5_000 });
    await hubDialog.locator('button[aria-label="Detay çekmecesini kapat"]').click();

    // 3. Switch to Invite, Dedicated & IP Bookmarks, and Interactive Guide via sidebar
    const sidebar = hubDialog.locator('aside');

    await sidebar.getByRole('button', { name: 'Davet Kodu ile Katıl' }).click();
    await expect(hubDialog.locator('#hub-invite-code-input')).toBeVisible();
    await expect(hubDialog.getByRole('button', { name: 'Panodan Yapıştır' })).toBeVisible();

    await sidebar.getByRole('button', { name: /Dedicated & Özel IP/ }).click();
    await hubDialog.locator('#hub-dedicated-host').fill('127.0.0.1:4179');
    await hubDialog.locator('button[aria-label="Favorilere Kaydet"]').click();
    await expect(hubDialog.getByText('127.0.0.1:4179').first()).toBeVisible();

    await sidebar.getByRole('button', { name: 'Platform Rehberi & Kısayollar' }).click();
    await expect(hubDialog.getByText('Ctrl + K').first()).toBeVisible();
    const diceCmdBtn = hubDialog.getByRole('button', { name: /\/zar 2d20/ });
    await expect(diceCmdBtn).toBeVisible();
    await diceCmdBtn.click();
    await expect(hubDialog.getByText('Kopyalandı')).toBeVisible();

    await hubDialog.locator('button[title="Kapat (Esc)"]').click();
    await expect(hubDialog).not.toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
