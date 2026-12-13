import { expect, test } from '@playwright/test';

test.describe('Çakma v5.0.0 Hybrid Social Media Platform', () => {
  test('verifies v5.0.0 badge, social feed post & poll creation, interactions, trending hashtag, 24h story, profile wall, admin moderation & changelog', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Auth screen displays v5.0.0 badge and logs in
    await page.goto('/');
    await expect(page.getByText('v5.0.0').first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 2. Navigate to Hybrid Social Feed via rail button
    await page.getByTestId('nav-social-feed-btn').click();
    await expect(page.getByTestId('social-feed-workspace')).toBeVisible({ timeout: 10_000 });

    // 3. Create post with #cakma5 hashtag + 2-option Poll
    await page.getByTestId('social-post-input').fill('Çakma Sosyal Akış yayında #cakma5 harika!');
    await page.getByTestId('social-toggle-poll-btn').click();
    await page.getByTestId('social-poll-question-input').fill('Favori özelliğin hangisi?');
    await page.getByTestId('social-poll-option-0').fill('24s Hikayeler');
    await page.getByTestId('social-poll-option-1').fill('Canlı Ses Daveti');
    await page.getByTestId('social-post-submit-btn').click();

    const firstCard = page.getByTestId('social-post-card').first();
    await expect(firstCard).toContainText('Çakma Sosyal Akış yayında', { timeout: 10_000 });

    // 4. Vote in poll, like, comment, repost, and bookmark
    await firstCard.getByRole('button', { name: /24s Hikayeler/i }).click();
    await expect(firstCard).toContainText('100%', { timeout: 8_000 });

    await firstCard.getByTestId('social-like-btn').click();
    await expect(firstCard.getByTestId('social-like-btn')).toContainText('1', { timeout: 8_000 });

    await firstCard.getByTestId('social-comment-btn').click();
    await firstCard.getByTestId('social-comment-input').fill('İlk E2E yorumum!');
    await firstCard.getByTestId('social-comment-submit-btn').click();
    await expect(firstCard).toContainText('İlk E2E yorumum!', { timeout: 8_000 });

    await firstCard.getByTestId('social-repost-btn').click();
    await expect(firstCard.getByTestId('social-repost-btn')).toContainText('1', { timeout: 8_000 });

    await firstCard.getByTestId('social-bookmark-btn').click();

    // 5. Filter feed by trending #cakma5 hashtag and clear filter
    const trendingBox = page.getByTestId('social-trending-tags');
    await expect(trendingBox).toContainText('#cakma5', { timeout: 8_000 });
    await trendingBox.getByRole('button', { name: /#cakma5/i }).click();
    await expect(firstCard).toContainText('#cakma5');
    await page.getByTestId('social-feed-workspace').getByRole('button', { name: /^#cakma5$/i }).first().click();

    // 6. Create & view 24h Story
    await page.getByTestId('social-add-story-btn').click();
    await expect(page.getByTestId('social-story-creator')).toBeVisible();
    await page.getByTestId('social-story-caption-input').fill('E2E 24s Hikaye Testi');
    await page.getByTestId('social-story-submit-btn').click();

    const storyRing = page.getByTestId('social-story-ring-btn').first();
    await expect(storyRing).toBeVisible({ timeout: 10_000 });
    await storyRing.click();
    const storyViewer = page.getByTestId('social-story-viewer');
    await expect(storyViewer).toBeVisible({ timeout: 8_000 });
    await expect(storyViewer).toContainText('E2E 24s Hikaye Testi');
    await storyViewer.getByRole('button', { name: 'Hikaye görüntüleyiciyi kapat' }).click();
    await expect(storyViewer).not.toBeVisible();

    // 7. Open @e2e_admin Profile Wall and toggle private social account setting
    await firstCard.getByRole('button', { name: '@e2e_admin' }).first().click();
    const privacyBtn = page.getByTestId('social-privacy-toggle');
    await expect(privacyBtn).toBeVisible({ timeout: 10_000 });
    await privacyBtn.click();
    await expect(privacyBtn).toContainText('Gizli Hesap: Açık', { timeout: 8_000 });
    await privacyBtn.click();
    await expect(privacyBtn).toContainText('Gizli Hesap: Kapalı', { timeout: 8_000 });

    // 8. Leave Social Feed -> Admin Dashboard -> Güvenlik & Denetim -> Sosyal Moderasyon
    await page.locator('button[aria-label="Direkt Mesajlar"]').first().click();
    await page.getByRole('button', { name: /Sistem Yönetimi/ }).click();
    await page.getByRole('button', { name: /Güvenlik & Denetim/i }).click();
    await page.getByRole('button', { name: /Sosyal Moderasyon/i }).click();
    const modTab = page.getByTestId('admin-social-moderation-tab');
    await expect(modTab).toBeVisible({ timeout: 10_000 });
    await expect(modTab).toContainText('Çakma Sosyal Akış yayında');
    await page.locator('button[title="Kapat (Esc)"]').last().click();

    // 9. Settings -> About & Version shows v5.0.0 changelog entry
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    const settingsDialog = page.getByRole('dialog', { name: 'AYARLAR' });
    await expect(settingsDialog).toBeVisible({ timeout: 5_000 });
    await settingsDialog.getByRole('button', { name: /Hakkında & Sürüm/i }).first().click();
    await expect(settingsDialog.getByText(/v5\.0\.0 — Hibrit Sosyal Medya Platformu/).first()).toBeVisible({
      timeout: 5_000,
    });
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });
});
