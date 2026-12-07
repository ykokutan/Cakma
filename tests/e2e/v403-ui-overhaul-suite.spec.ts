import { test, expect } from '@playwright/test';

test.describe('Çakma v4.0.3 UI/UX Overhaul & Spatial Design Suite', () => {
  test('resizable sidebars, Ctrl+\\ zen mode, sidebar filter & favorites, categorized tools, markdown toolbar, system theme, and mobile sheet', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Live v4.0.3 UI & Auth Login
    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 2. Desktop Resizable Sidebar Handle & Double-Click Reset
    const resizeHandle = page.locator('[role="separator"][aria-label="Kanal paneli genişliğini ayarla"]');
    await expect(resizeHandle).toBeVisible();
    await resizeHandle.focus();
    await page.keyboard.press('ArrowRight');
    await expect(resizeHandle).toHaveAttribute('aria-valuenow', '304');
    await resizeHandle.dblclick();
    await expect(resizeHandle).toHaveAttribute('aria-valuenow', '288');

    // 3. Ctrl+\ Zen Mode Toggle + Exit Pill
    await page.keyboard.press('Control+Backslash');
    const exitZenBtn = page.locator('button[aria-label="Zen Modundan Çık"]');
    await expect(exitZenBtn).toBeVisible();
    await expect(page.locator('input[aria-label="Kanallarda filtrele"]')).toBeHidden();
    await exitZenBtn.click();
    await expect(page.locator('input[aria-label="Kanallarda filtrele"]')).toBeVisible();

    // 4. Channel Sidebar Quick Filter & Favorite Channels Pinning
    const channelFilterInput = page.locator('input[aria-label="Kanallarda filtrele"]');
    await channelFilterInput.fill('olmayan-kanal-xyz');
    await expect(page.getByText('Kanal bulunamadı')).toBeVisible();
    await page.getByRole('button', { name: 'Filtreyi Temizle' }).click();
    await expect(channelFilterInput).toHaveValue('');

    await page.getByRole('button', { name: 'genel', exact: true }).hover();
    const favBtn = page.locator('button[data-favorite-toggle="ch-e2e-text"]').first();
    await favBtn.click();
    await expect(page.getByText('Favori Kanallar')).toBeVisible();

    // 5. Categorized Header Channel Tools Menu
    await page.locator('button[aria-label="Kanal Araçları"]').click();
    await expect(page.getByText('Görünüm & Akıllı Araçlar')).toBeVisible();
    await expect(page.getByRole('button', { name: /Zen \/ Odak Modu/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Medya & Dosya Galerisi/ })).toBeVisible();
    await page.locator('button[aria-label="Kanal Araçları"]').click();

    // 6. Composer Selection-Triggered Floating Markdown Toolbar
    const composer = page.locator('textarea[aria-label="Mesaj yaz"]');
    await composer.fill('Merhaba dünya');
    await composer.evaluate((el) => {
      const ta = el as HTMLTextAreaElement;
      ta.focus();
      ta.setSelectionRange(8, 13);
      ta.dispatchEvent(new Event('select', { bubbles: true }));
      ta.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    const mdToolbar = page.locator('[role="toolbar"][aria-label="Metin biçimlendirme araçları"]');
    await expect(mdToolbar).toBeVisible();
    await mdToolbar.locator('button[aria-label="Kalın (**...**)"]').click();
    await expect(composer).toHaveValue('Merhaba **dünya**');

    // 7. Auto OS Day/Night System Theme
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    await page.getByRole('button', { name: /Görünüm/i }).first().click();
    await page.getByRole('button', { name: /Otomatik \(Sistem\)/ }).click();
    const themeAttrs = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      mode: document.documentElement.getAttribute('data-theme-mode'),
    }));
    expect(themeAttrs.theme).toBe('system');
    expect(['dark', 'light']).toContain(themeAttrs.mode);
    await page.keyboard.press('Escape');

    // 8. Mobile Viewport (390x844) BottomSheet Channel Tools
    await page.locator('button[aria-label="Kişi Listesini Göster veya Gizle"]').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('button[aria-label="Kanal Araçları"]').click();
    await expect(page.getByRole('dialog', { name: 'Kanal Araçları' })).toBeVisible();
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });
});
