import { expect, test } from '@playwright/test';

test.describe('Çakma v4.0.5 Hardening, Zod Validation, Virtualized MemberList & Release Suite', () => {
  test('displays v4.0.5 version badge, enforces standardized Zod VALIDATION_ERROR, renders virtualized MemberList & shows v4.0.5 changelog', async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Verify Zod VALIDATION_ERROR HTTP 400 payload contract
    const badRes = await request.post('/api/auth/set-cookie', {
      data: { token: '' },
    });
    expect(badRes.status()).toBe(400);
    const badJson = (await badRes.json()) as {
      ok?: boolean;
      code?: string;
      error?: string;
      details?: unknown;
    };
    expect(badJson.ok).toBe(false);
    expect(badJson.code).toBe('VALIDATION_ERROR');
    expect(typeof badJson.error).toBe('string');
    expect(badJson.details).toBeTruthy();

    // 2. Auth screen version badge & login
    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 3. Virtualized MemberList scroll container present cleanly
    const memberScroll = page.getByTestId('member-list-scroll-container');
    await expect(memberScroll).toBeVisible();
    await expect(memberScroll.getByText('e2e_admin').first()).toBeVisible();

    // 4. Settings -> About & Version shows v4.0.5 changelog
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    const settingsDialog = page.getByRole('dialog', { name: 'AYARLAR' });
    await expect(settingsDialog).toBeVisible({ timeout: 5_000 });
    await settingsDialog.getByRole('button', { name: /Hakkında & Sürüm/i }).first().click();
    await expect(settingsDialog.getByText(/v4\.0\.5 — Uçtan Uca Mimari Sertleştirme/).first()).toBeVisible({
      timeout: 5_000,
    });
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });
});
