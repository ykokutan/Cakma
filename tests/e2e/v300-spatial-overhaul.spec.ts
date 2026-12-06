import { expect, test } from '@playwright/test';

test.describe('Çakma v3.0.0 Spatial Glass 2.0 Yenileme Paketi', () => {
  test('Auth v3.0.0 studio, ServerSettings & LicenseStore WorkspaceShell, VoiceRoomArea polish, Friends & Profile modal', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // 1. Cinematic 2-Column AuthModal Studio + v3.0.0 badge
    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();
    await expect(page.getByText('Spatial Glass 2.0 · Ses & Topluluk').first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 2. ServerSettingsModal (WorkspaceShell): nav search, unsaved diff floating save bar & ESC close
    await page.locator('aside header').first().click();
    await page.getByRole('button', { name: /Sunucu Ayarları/ }).click();
    const serverDialog = page.getByRole('dialog', { name: /Sunucu Ayarları$/ });
    await expect(serverDialog).toBeVisible({ timeout: 10_000 });

    const serverSearch = serverDialog.locator('input[placeholder*="ara" i]:visible').first();
    await serverSearch.fill('Roller');
    await expect(serverDialog.getByRole('button', { name: /Roller/ }).first()).toBeVisible();
    await serverSearch.fill('');
    await serverDialog.getByRole('button', { name: /Genel Bakış & Tema/ }).first().click();

    const nameInput = serverDialog.locator('label', { hasText: 'Sunucu Adı' }).locator('..').locator('input');
    const origName = await nameInput.inputValue();
    await nameInput.fill(`${origName} V300`);
    await expect(serverDialog.getByText('Kaydedilmemiş sunucu değişiklikleri var')).toBeVisible();
    await serverDialog.getByRole('button', { name: 'Geri Al' }).first().click();
    await expect(serverDialog.getByText('Kaydedilmemiş sunucu değişiklikleri var')).not.toBeVisible();

    await serverDialog.locator('button[title="Kapat (Esc)"]').click();
    await expect(serverDialog).not.toBeVisible();

    // 3. LicenseStoreModal (WorkspaceShell): tiers, Lisanslarım, Kurulum Rehberi & ESC close
    await page.getByRole('button', { name: /Lisans Mağazası/ }).click();
    const storeDialog = page.getByRole('dialog', { name: 'Mağaza & Lisans Merkezi' });
    await expect(storeDialog).toBeVisible({ timeout: 10_000 });

    await storeDialog.getByRole('button', { name: /Lisanslarım/ }).first().click();
    await storeDialog.getByRole('button', { name: /Kurulum Rehberi/ }).first().click();
    await expect(storeDialog.getByText('Dedicated Ses Sunucusu Kurulum Rehberi')).toBeVisible();

    await storeDialog.locator('button[title="Kapat (Esc)"]').click();
    await expect(storeDialog).not.toBeVisible();

    // 4. VoiceRoomArea: join voice room, verify Spatial Glass 2.0 dock, leave cleanly
    await page.getByRole('button', { name: 'Ses Odası', exact: true }).click();
    const joinBtn = page.getByRole('button', { name: 'Ses Odasına Katıl' });
    const leaveBtn = page.getByRole('button', { name: 'Ayrıl' });
    if (await joinBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await joinBtn.click();
    }
    await expect(leaveBtn).toBeVisible({ timeout: 10_000 });
    await leaveBtn.click();
    await expect(joinBtn).toBeVisible({ timeout: 10_000 });

    // 5. FriendsDashboard & UserProfileModal
    await page.locator('button[aria-label="Direkt Mesajlar"]:visible').first().click();
    await expect(page.getByRole('button', { name: /Arkadaş Ekle/ }).first()).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Arkadaş Ekle/ }).first().click();
    await expect(page.getByRole('button', { name: 'İstek Gönder' })).toBeVisible();

    await page.locator('[title="Profilimi Görüntüle ve Düzenle"]:visible').first().click();
    const profileDialog = page.getByRole('dialog', { name: /Profili$/ });
    await expect(profileDialog).toBeVisible({ timeout: 10_000 });
    await profileDialog.getByRole('button', { name: /Sunucular/ }).first().click();
    await page.keyboard.press('Escape');
    await expect(profileDialog).not.toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
