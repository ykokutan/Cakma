import { expect, test } from '@playwright/test';

test.describe('Çakma v2.4.0 Spatial Glass 2.0 Ayarlar & Sistem Konsolu', () => {
  test('redesigned Settings workspace, JSON backup search jump, Admin Ctrl+K palette, readiness, live diff & rollback revision', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();

    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 1. User Settings: full-screen Spatial Glass 2.0 workspace, live search jump to JSON Backup + v2.4.0 changelog
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    const settingsDialog = page.getByRole('dialog');
    await expect(settingsDialog).toBeVisible();

    const settingsSearch = settingsDialog.locator('input[placeholder*="Ayar ara"]:visible');
    await settingsSearch.fill('JSON');
    await settingsDialog.getByRole('button', { name: /JSON Ayar Yedeği/ }).click();

    await expect(settingsDialog.locator('[data-setting-card-id="settings-backup"]')).toBeVisible();
    await expect(settingsDialog.getByRole('button', { name: /Ayarları Dışa Aktar/ })).toBeVisible();
    await expect(settingsDialog.getByText(/v2\.4\.0 — Spatial Glass 2\.0/).first()).toBeVisible();

    await settingsDialog.locator('button[title="Kapat (Esc)"]').click();
    await expect(settingsDialog).not.toBeVisible();

    // 2. System Admin Console: Overview Readiness card + Ctrl+K Command Palette + Diff Bar + Revisions
    await page.getByRole('button', { name: /Sistem Yönetimi/ }).click();
    const adminDialog = page.getByRole('dialog', { name: 'Sistem Yönetim Konsolu' });
    await expect(adminDialog).toBeVisible({ timeout: 10_000 });

    await expect(adminDialog.getByText('Hazır Bulunuşluk & Sistem Sağlığı Kontrol Listesi')).toBeVisible({ timeout: 10_000 });
    await expect(adminDialog.getByText(/Skor: \d+\/100/).first()).toBeVisible({ timeout: 10_000 });
    await expect(adminDialog.getByText('Yükleme Disk Kotası & Ödeme Webhook Geçmişi')).toBeVisible();

    // Open Ctrl+K Command Palette inside Admin Console
    await page.keyboard.press('Control+k');
    const paletteDialog = page.getByRole('dialog', { name: 'Yönetici Komut Paleti' });
    await expect(paletteDialog).toBeVisible({ timeout: 5_000 });
    await paletteDialog.getByRole('button', { name: 'Sistem Yapılandırma', exact: true }).click();
    await expect(paletteDialog).not.toBeVisible();

    // Mutate Max Message Length and verify Floating Diff Save Bar
    await expect(adminDialog.getByText('Sistem Yapılandırma & Güvenlik Politikası')).toBeVisible();
    const msgLenInput = adminDialog
      .locator('label', { hasText: 'Maks. Mesaj Uzunluğu' })
      .locator('..')
      .locator('input[type="number"]');
    await msgLenInput.fill('2500');

    await expect(adminDialog.getByText(/Kaydedilmemiş sistem değişiklikleri var/)).toBeVisible();
    await adminDialog.getByRole('button', { name: /Farkı Gör/ }).click();
    await expect(adminDialog.getByText('Maksimum Mesaj Uzunluğu')).toBeVisible();
    await adminDialog.getByRole('button', { name: 'Sistem Ayarlarını Kaydet' }).last().click();

    await expect(adminDialog.getByText(/Sistem yapılandırması başarıyla kaydedildi/).first()).toBeVisible({
      timeout: 10_000,
    });

    // Check Revisions segmented tab shows the saved revision
    await adminDialog.getByRole('button', { name: 'Revizyonlar', exact: true }).click();
    await expect(adminDialog.getByText(/maxMessageLength:/)).toBeVisible({ timeout: 10_000 });

    // Check Security & Audit module (Canlı Akış + 5651 Şikayetler)
    await adminDialog.getByRole('button', { name: /Güvenlik & Denetim/ }).click();
    await expect(adminDialog.getByRole('button', { name: 'Canlı Akış', exact: true })).toBeVisible();
    await adminDialog.getByRole('button', { name: /Şikayetler \(5651\)/ }).click();

    await adminDialog.locator('button[title="Kapat (Esc)"]').click();
    await expect(adminDialog).not.toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
