import { test, expect } from '@playwright/test';

test.describe('Çakma v4.0.4 Pro UX, Media & Productivity Suite', () => {
  test('version badge, channel history back/forward, forum card/list toggle, notification drawer, >zen command, and composer preview', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Live v4.0.x Version Badge & Auth Login
    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 2. TitleBar Channel History Back / Forward & Forum View Switcher (Kart / Liste)
    const backBtn = page.locator('button[aria-label="Önceki kanal"]');
    const forwardBtn = page.locator('button[aria-label="Sonraki kanal"]');
    await expect(backBtn).toBeVisible();
    await expect(forwardBtn).toBeVisible();

    await page.getByRole('button', { name: 'forum-alani' }).click();
    await expect(page.getByRole('button', { name: 'Yeni Konu Başlat', exact: true })).toBeVisible();

    const viewSwitcher = page.locator('[role="tablist"][aria-label="Forum görünüm modu"]');
    await expect(viewSwitcher).toBeVisible();
    await viewSwitcher.getByRole('tab', { name: 'Liste' }).click();
    await expect(viewSwitcher.getByRole('tab', { name: 'Liste' })).toHaveAttribute('aria-selected', 'true');
    await viewSwitcher.getByRole('tab', { name: 'Kart' }).click();
    await expect(viewSwitcher.getByRole('tab', { name: 'Kart' })).toHaveAttribute('aria-selected', 'true');

    await expect(backBtn).toBeEnabled();
    await backBtn.click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible();

    await expect(forwardBtn).toBeEnabled();
    await forwardBtn.click();
    await expect(page.getByRole('button', { name: 'Yeni Konu Başlat', exact: true })).toBeVisible();

    await backBtn.click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible();

    // 3. Notification Center Drawer Open & Close
    const bellBtn = page.locator('button[aria-label="Bildirim Geçmişi"]');
    await expect(bellBtn).toBeVisible();
    await bellBtn.click();
    const notifDrawer = page.getByRole('dialog', { name: 'Bildirim Geçmişi' });
    await expect(notifDrawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(notifDrawer).toBeHidden();

    // 4. Ctrl+K Quick Switcher >zen Command Toggle
    await page.keyboard.press('Control+k');
    const qsInput = page.locator('input[placeholder*="Nereye gitmek istersin"]');
    await expect(qsInput).toBeVisible();
    await qsInput.fill('>zen');
    await page.getByRole('button', { name: /Zen \/ Odak Modu Aç \/ Kapat/ }).click();
    const exitZenBtn = page.locator('button[aria-label="Zen Modundan Çık"]');
    await expect(exitZenBtn).toBeVisible();
    await exitZenBtn.click();
    await expect(exitZenBtn).toBeHidden();

    // 5. Composer Live Markdown Preview
    const composer = page.locator('textarea[aria-label="Mesaj yaz"]');
    await composer.fill('Merhaba **v404** önizleme');
    const previewToggle = page.locator('button[aria-label="Mesaj önizlemesini aç/kapat"]');
    await expect(previewToggle).toBeVisible();
    await previewToggle.click();
    const previewBox = page.getByTestId('composer-markdown-preview');
    await expect(previewBox).toBeVisible();
    await expect(previewBox.locator('strong', { hasText: 'v404' })).toBeVisible();
    await previewToggle.click();
    await expect(previewBox).toBeHidden();

    expect(pageErrors).toEqual([]);
  });
});
