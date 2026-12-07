import { expect, test } from '@playwright/test';

test.describe('Çakma v4.0.1 Enterprise Suite (Step-Up, Kupon/İade, MOS Telemetri, E2EE Kasa & CSP)', () => {
  test('v4.0.1 Auth, strict CSP headers, Step-Up verify, Coupon + Refund lifecycle, Voice MOS Telemetry + Admin chart, and E2EE Vault', async ({
    page,
    request,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // 1. Strict CSP headers check + v4.0.1 Auth badge + Admin Login
    const homeRes = await request.get('/');
    expect(homeRes.status()).toBe(200);
    const cspHeader = homeRes.headers()['content-security-policy'] || '';
    expect(cspHeader).toContain("frame-ancestors 'none'");
    expect(cspHeader).toContain("form-action 'self'");

    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    const authToken = await page.evaluate(() => {
      try {
        const raw = localStorage.getItem('dc_clone_auth');
        return raw ? (JSON.parse(raw) as { token?: string }).token || '' : '';
      } catch {
        return '';
      }
    });
    expect(authToken.length).toBeGreaterThan(10);

    // 2. Step-Up Admin Auth endpoint (200 with valid password, 403 with wrong password)
    const badStepUp = await request.post('/api/admin/step-up/verify', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { password: 'WrongPassword!' },
    });
    expect(badStepUp.status()).toBe(403);

    const goodStepUp = await request.post('/api/admin/step-up/verify', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { password: 'E2eTestPass!123' },
    });
    expect(goodStepUp.status()).toBe(200);
    const stepUpJson = (await goodStepUp.json()) as { ok: boolean; stepUpToken: string };
    expect(stepUpJson.ok).toBe(true);
    expect(stepUpJson.stepUpToken).toContain('.');

    // 3. Coupon Creation -> Validation -> Discounted Sandbox Checkout -> Admin Refund
    const cfgRes = await request.put('/api/admin/payments/config', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: {
        providers: [{ id: 'iyzico', enabled: true, sandbox: true }],
      },
    });
    expect(cfgRes.status()).toBe(200);

    const couponCreate = await request.post('/api/admin/payments/coupons', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { code: 'E2E20', type: 'percent', value: 20, maxUses: 10 },
    });
    expect(couponCreate.status()).toBe(201);

    const couponValidate = await request.post('/api/payments/coupons/validate', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { code: 'E2E20', amount: 100 },
    });
    expect(couponValidate.status()).toBe(200);
    const cvJson = (await couponValidate.json()) as { finalAmount: number; discountAmount: number };
    expect(cvJson.discountAmount).toBe(20);
    expect(cvJson.finalAmount).toBe(80);

    const checkoutRes = await request.post('/api/payments/checkout', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { provider: 'iyzico', amount: 100, couponCode: 'E2E20', purpose: 'wallet_topup' },
    });
    expect(checkoutRes.status()).toBe(201);
    const coJson = (await checkoutRes.json()) as {
      order: { id: string; amount: number };
      sandboxConfirmToken: string;
    };
    expect(coJson.order.amount).toBe(80);

    const completeRes = await request.post('/api/payments/sandbox/complete', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { orderId: coJson.order.id, sandboxConfirmToken: coJson.sandboxConfirmToken },
    });
    expect(completeRes.status()).toBe(200);

    const refundRes = await request.post(`/api/admin/payments/orders/${coJson.order.id}/refund`, {
      headers: {
        Authorization: `Bearer ${authToken}`,
        'X-Step-Up-Token': stepUpJson.stepUpToken,
      },
      data: { reason: 'E2E iade testi' },
    });
    expect(refundRes.status()).toBe(200);
    const refundJson = (await refundRes.json()) as { ok: boolean; order: { status: string } };
    expect(refundJson.ok).toBe(true);
    expect(refundJson.order.status).toBe('refunded');

    // 4. Voice MOS Telemetry + Admin Overview MOS Card + Prometheus metrics
    const mosPost = await request.post('/api/telemetry/voice-mos', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { rttMs: 22, jitterMs: 3, packetLossPct: 0.1, transport: 'sfu', channelId: 'genel-ses' },
    });
    expect(mosPost.status()).toBe(201);
    const mosJson = (await mosPost.json()) as { ok: boolean; mos: number };
    expect(mosJson.ok).toBe(true);
    expect(mosJson.mos).toBeGreaterThanOrEqual(4.0);

    const promRes = await request.get('/metrics', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(promRes.status()).toBe(200);
    const promText = await promRes.text();
    expect(promText).toContain('cakma_voice_mos_average');
    expect(promText).toContain('cakma_voice_mos_samples_total');

    await page.getByRole('button', { name: /Sistem Yönetimi/ }).click();
    const adminDialog = page.getByRole('dialog', { name: 'Sistem Yönetim Konsolu' });
    await expect(adminDialog).toBeVisible({ timeout: 10_000 });
    await expect(adminDialog.getByText(/Ses Kalitesi Telemetrisi/i)).toBeVisible({ timeout: 10_000 });
    await adminDialog.locator('button[title="Kapat (Esc)"]').click();

    // 5. E2EE Key Vault round-trip
    const vaultEnvelope = JSON.stringify({
      format: 'cakma-e2ee-backup-v2',
      kdf: 'PBKDF2-SHA256',
      cipher: 'AES-256-GCM',
      salt: 'e2e-salt',
      iv: 'e2e-iv',
      ciphertext: 'e2e-ciphertext-payload',
    });
    const vaultPut = await request.put('/api/e2ee/vault', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: {
        envelopeJson: vaultEnvelope,
        hint: 'e2e-hint',
      },
    });
    expect(vaultPut.status()).toBe(200);

    const vaultGet = await request.get('/api/e2ee/vault', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(vaultGet.status()).toBe(200);
    const vaultJson = (await vaultGet.json()) as { hasVault?: boolean; envelopeJson?: string };
    expect(vaultJson.hasVault).toBe(true);
    expect(vaultJson.envelopeJson).toContain('e2e-ciphertext-payload');

    expect(pageErrors).toEqual([]);
  });
});
