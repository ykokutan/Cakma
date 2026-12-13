import { expect, test } from '@playwright/test';

test.describe('Çakma v4.0.7 Media Embeds, #Channel Mentions, GIF Favorites & Polish', () => {
  test('verifies v4.0.7 badge, Spotify CSP, click-to-play YouTube embed, #channel autocomplete, GIF favorites & changelog', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Version badge & CSP header check
    const response = await page.goto('/');
    expect(response?.ok()).toBeTruthy();
    const csp = response?.headers()['content-security-policy'] || '';
    expect(csp).toContain('https://open.spotify.com');

    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 2. Send a YouTube link and verify click-to-play media embed (no eager iframe until clicked)
    const composer = page.locator('textarea[aria-label="Mesaj yaz"]');
    await composer.fill('Dinle bakalım https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await composer.press('Enter');

    const ytCard = page.getByTestId('chat-media-embed-card').last();
    await expect(ytCard).toBeVisible({ timeout: 10_000 });
    await expect(ytCard).toHaveAttribute('data-embed-provider', 'youtube');
    await expect(ytCard.getByTestId('chat-media-embed-iframe')).toHaveCount(0);

    await ytCard.getByRole('button', { name: 'Videoyu Oynat' }).click();
    const ytIframe = ytCard.getByTestId('chat-media-embed-iframe');
    await expect(ytIframe).toBeVisible();
    await expect(ytIframe).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);

    // 3. #channel autocomplete in composer and clickable #channel link in sent message
    await composer.fill('Bak #ge');
    const channelPopover = page.getByTestId('channel-autocomplete-popover');
    await expect(channelPopover).toBeVisible({ timeout: 5_000 });
    await composer.press('Enter');
    await expect(composer).toHaveValue('Bak #genel ');
    await composer.press('Enter');
    await expect(page.getByTestId('channel-link-genel').last()).toBeVisible({ timeout: 10_000 });

    // 4. GIF Picker -> star GIF -> Favorites tab displays it
    await page.locator('button[aria-label="Ekle ve Araçlar"]:visible').first().click();
    await page.getByRole('button', { name: /GIF Ara/i }).click();

    const gifModal = page.getByTestId('gif-picker-modal');
    await expect(gifModal).toBeVisible({ timeout: 5_000 });

    const favTab = gifModal.getByTestId('gif-tab-favorites');
    await expect(favTab).toBeVisible({ timeout: 5_000 });

    const addFavBtn = gifModal.getByTestId('gif-picker-fav-btn').first();
    await addFavBtn.click({ force: true });

    await favTab.click();
    await expect(gifModal.locator('button[aria-label="Favorilerden Çıkar"]').first()).toBeVisible({
      timeout: 5_000,
    });
    await gifModal.getByRole('button', { name: 'Kapat' }).click();

    // 5. Settings -> About & Version shows v4.0.7 changelog entry
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    const settingsDialog = page.getByRole('dialog', { name: 'AYARLAR' });
    await expect(settingsDialog).toBeVisible({ timeout: 5_000 });
    await settingsDialog.getByRole('button', { name: /Hakkında & Sürüm/i }).first().click();
    await expect(settingsDialog.getByText(/v4\.0\.7 — Favori GIF/).first()).toBeVisible({
      timeout: 5_000,
    });
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });
});
