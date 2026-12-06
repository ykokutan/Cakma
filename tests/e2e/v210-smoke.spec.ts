import { expect, test } from '@playwright/test';

test.describe('Çakma v2.1.0 Smoke & Release Verification', () => {
  test('health endpoint, v2.1.0 auth badge, admin watchdog checkpoint, and changelog', async ({ page, request }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // 1. Public health check endpoint
    const publicHealthRes = await request.get('/api/health');
    expect(publicHealthRes.status()).toBe(200);
    const publicHealth = (await publicHealthRes.json()) as { status?: string; uptimeSeconds?: number };
    expect(publicHealth.status).toBe('ok');
    expect(typeof publicHealth.uptimeSeconds).toBe('number');

    // 2. Auth screen displays current release badge and logs in as seeded admin
    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();

    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('header h3', { hasText: 'genel' })).toBeVisible();

    // Verify single desktop diagnostics entry point and non-overlapping Sistem Yönetimi button
    await expect(page.locator('[title*="Ağ Teşhisi"]:visible')).toHaveCount(1);
    const adminBtnBox = await page.getByRole('button', { name: /Sistem Yönetimi/ }).boundingBox();
    const dockBox = await page.locator('.app-nav-shell button[aria-label="Ayarlar"]:visible').boundingBox();
    expect(adminBtnBox).not.toBeNull();
    expect(dockBox).not.toBeNull();
    if (adminBtnBox && dockBox) {
      expect(adminBtnBox.y + adminBtnBox.height).toBeLessThanOrEqual(dockBox.y);
    }

    // Join voice channel and verify Sistem Yönetimi stays above FloatingUserPod & single diagnostics button remains
    await page.getByRole('button', { name: 'Ses Odası' }).click();
    await expect(page.getByRole('button', { name: 'Ses Odasından Ayrıl' }).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('[title*="Ağ Teşhisi"]:visible')).toHaveCount(1);
    const adminBtnBoxInVoice = await page.getByRole('button', { name: /Sistem Yönetimi/ }).boundingBox();
    const voiceStripBox = await page.locator('[title="Ses odasına dön"]:visible').boundingBox();
    expect(adminBtnBoxInVoice).not.toBeNull();
    expect(voiceStripBox).not.toBeNull();
    if (adminBtnBoxInVoice && voiceStripBox) {
      expect(adminBtnBoxInVoice.y + adminBtnBoxInVoice.height).toBeLessThanOrEqual(voiceStripBox.y);
    }
    await page.getByRole('button', { name: 'Ses Odasından Ayrıl' }).first().click();

    // 3. Authenticated /api/health telemetry & /api/admin/watchdog/checkpoint
    const adminApiResult = await page.evaluate(async () => {
      let token = '';
      try {
        const raw = localStorage.getItem('dc_clone_auth');
        if (raw) {
          const parsed = JSON.parse(raw) as { token?: string };
          if (typeof parsed?.token === 'string' && parsed.token !== '__cookie__') {
            token = parsed.token;
          }
        }
      } catch {
        token = '';
      }

      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const healthResp = await fetch('/api/health', {
        credentials: 'include',
        headers,
      });
      const healthBody = (await healthResp.json()) as {
        status?: string;
        storageEngine?: string;
        onlineUsers?: number;
      };

      const checkpointResp = await fetch('/api/admin/watchdog/checkpoint', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      const checkpointBody = (await checkpointResp.json()) as { ok?: boolean; error?: string };

      return {
        healthStatus: healthResp.status,
        healthBody,
        checkpointStatus: checkpointResp.status,
        checkpointBody,
      };
    });

    expect(adminApiResult.healthStatus).toBe(200);
    expect(adminApiResult.healthBody.status).toBe('ok');
    expect(typeof adminApiResult.healthBody.storageEngine).toBe('string');

    expect(adminApiResult.checkpointStatus).toBe(200);
    expect(adminApiResult.checkpointBody.ok).toBe(true);

    // 4. Settings -> About & Changelog shows v2.1.0 release notes
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    await page.getByRole('button', { name: /Hakkında/i }).click();
    await expect(page.getByText(/v2\.1\.0 — WebCodecs RAW Yayın/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
