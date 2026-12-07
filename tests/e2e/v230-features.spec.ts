import { expect, test } from '@playwright/test';

test.describe('Çakma v2.3.0 Özellik Testleri', () => {
  test('server snapshot import/export, SSRF feed protection, /cekilis, collab pad, Kendime Notlar, and v2.3.0 changelog', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();

    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 1. Import snapshot -> Export sanitized snapshot -> Verify SSRF block on localhost feed URL
    const apiAudit = await page.evaluate(async () => {
      let token = '';
      try {
        const raw = localStorage.getItem('dc_clone_auth');
        if (raw) {
          const parsed = JSON.parse(raw) as { token?: string };
          if (parsed?.token && parsed.token !== '__cookie__') token = parsed.token;
        }
      } catch {}
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const impRes = await fetch('/api/servers/import-snapshot', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          snapshot: {
            version: 1,
            serverName: 'E2E Snapshot Sunucu',
            icon: '🛡️',
            channels: [{ name: 'genel', type: 'text' }],
          },
        }),
      });
      const impData = await impRes.json();
      const newSrvId = impData?.server?.id as string | undefined;
      const newChId = impData?.server?.channels?.[0]?.id as string | undefined;

      const snapRes = newSrvId
        ? await fetch(`/api/servers/${encodeURIComponent(newSrvId)}/snapshot`, {
            credentials: 'include',
            headers,
          })
        : null;
      const snapData = snapRes ? await snapRes.json() : null;

      const ssrfFeedRes = newSrvId && newChId
        ? await fetch(`/api/servers/${encodeURIComponent(newSrvId)}/feeds`, {
            method: 'POST',
            credentials: 'include',
            headers,
            body: JSON.stringify({
              channelId: newChId,
              url: 'http://127.0.0.1:9000/secret-rss',
              label: 'Blocked Feed',
            }),
          })
        : null;

      return {
        impStatus: impRes.status,
        snapStatus: snapRes?.status ?? 0,
        snapVersion: snapData?.snapshot?.version ?? 0,
        snapName: snapData?.snapshot?.serverName ?? '',
        ssrfStatus: ssrfFeedRes?.status ?? 0,
      };
    });

    expect(apiAudit.impStatus).toBe(200);
    expect(apiAudit.snapStatus).toBe(200);
    expect(apiAudit.snapVersion).toBe(1);
    expect(apiAudit.snapName).toBe('E2E Snapshot Sunucu');
    expect(apiAudit.ssrfStatus).toBe(400);

    // 2. /cekilis slash command creates interactive giveaway card
    const composer = page.locator('textarea[aria-label="Mesaj yaz"]');
    await composer.fill('/cekilis 5dk E2E Oyuncu Paketi');
    await composer.press('Enter');

    await expect(page.getByText('E2E Oyuncu Paketi').last()).toBeVisible({ timeout: 10_000 });
    const joinBtn = page.getByRole('button', { name: /Katıl/ }).last();
    await expect(joinBtn).toBeVisible();
    await joinBtn.click();
    await expect(page.getByText('1 katılımcı').last()).toBeVisible({ timeout: 5_000 });

    // 3. Collaborative Pad modal opens from Channel Tools menu
    await page.locator('button[aria-label="Kanal Araçları"]').click();
    await page.getByRole('button', { name: /Ortak Kod & Not Defteri/ }).click();
    await expect(page.getByRole('dialog', { name: 'Canlı Ortak Kod & Markdown Defteri' })).toBeVisible({ timeout: 10_000 });
    await page.locator('button[title="Kapat"]').last().click();

    // 4. Global Inbox -> Kendime Notlar tab
    await page.locator('button[aria-label="Kanal Araçları"]').click();
    await page.getByRole('button', { name: /Gelen Kutusu & Global Arama/ }).click();
    await page.getByRole('button', { name: /Kendime Notlar/ }).click();
    await page.locator('input[placeholder*="kişisel not yazın"]').fill('v2.3.0 E2E kişisel not');
    await page.getByRole('button', { name: 'Ekle', exact: true }).click();
    await expect(page.getByText('v2.3.0 E2E kişisel not')).toBeVisible();
    await page.locator('button[aria-label="Gelen Kutusunu Kapat"]').click();

    // 5. Open Settings -> Hakkında and verify v2.3.0 changelog card
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    await page.getByRole('button', { name: /Hakkında/i }).click();
    await expect(page.getByText(/v2\.3\.0 — Medya Stüdyosu/).first()).toBeVisible({ timeout: 10_000 });

    expect(pageErrors).toEqual([]);
  });
});
