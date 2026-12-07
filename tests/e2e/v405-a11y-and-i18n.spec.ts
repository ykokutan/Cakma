import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

function formatCriticalOrSerious(
  violations: Awaited<ReturnType<AxeBuilder['analyze']>>['violations']
) {
  return violations
    .filter((v) => v.impact === 'critical' || v.impact === 'serious')
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      targets: v.nodes.slice(0, 5).map((node) => ({
        target: node.target.join(' '),
        html: node.html.slice(0, 140),
      })),
    }));
}

test.describe('Çakma v4.0.5 WCAG 2.1 AA Accessibility & Lazy 5-Language i18n', () => {
  test('passes Axe WCAG 2.1 AA with 0 critical/serious violations across Auth, Workspace, Settings & Server Hub and switches locales lazily', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Auth Screen scan
    await page.goto('/');
    await expect(page.locator('input[autocomplete="username"]')).toBeVisible();
    const authScan = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(formatCriticalOrSerious(authScan.violations)).toEqual([]);

    // 2. Login -> Workspace / Chat scan
    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    const workspaceScan = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(formatCriticalOrSerious(workspaceScan.violations)).toEqual([]);

    // 3. Settings Modal scan + Dynamic Lazy Locale Switching (tr -> en -> de -> tr)
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    const settingsDialog = page.getByRole('dialog', { name: 'AYARLAR' });
    await expect(settingsDialog).toBeVisible({ timeout: 5_000 });
    const settingsScan = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(formatCriticalOrSerious(settingsScan.violations)).toEqual([]);

    // Switch to Görünüm / Appearance and toggle languages
    await settingsDialog.getByRole('button', { name: /Görünüm/i }).first().click();
    await expect(page.getByRole('heading', { name: /Görünüm, Tema & Dil/i })).toBeVisible();

    await page.getByRole('button', { name: /English/i }).click();
    await expect(page.getByRole('heading', { name: /Appearance, Theme & Language/i })).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await page.getByRole('button', { name: /Deutsch/i }).click();
    await expect(page.getByRole('heading', { name: /Erscheinungsbild, Thema & Sprache/i })).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');

    // Restore Turkish cleanly
    await page.getByRole('button', { name: /Türkçe/i }).click();
    await expect(page.getByRole('heading', { name: /Görünüm, Tema & Dil/i })).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');

    await page.keyboard.press('Escape');

    // 4. Server Hub Modal scan
    await page.locator('button[aria-label="Keşfet & Dedicated Sunucular"]:visible').first().click();
    const hubDialog = page.getByRole('dialog', { name: 'Keşfet & Sunucu Merkezi' });
    await expect(hubDialog).toBeVisible({ timeout: 10_000 });
    const hubScan = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(formatCriticalOrSerious(hubScan.violations)).toEqual([]);
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });
});
