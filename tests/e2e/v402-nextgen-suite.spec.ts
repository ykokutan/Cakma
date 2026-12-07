import { test, expect } from '@playwright/test';

test.describe('Çakma v4.0.2 Next-Gen Architecture & Enterprise Suite', () => {
  test('OpenAPI 3.1 + CSP-safe Docs + X-Request-Id + SIEM JSONL + DLQ + Creator Economy lifecycle', async ({ page, request }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Live v4.0.2 UI & Authentication (verifies 5-Context Split without useSocket works end-to-end)
    await page.goto('/');
    await expect(page.getByText('v4.0.2').first()).toBeVisible();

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

    // 2. OpenAPI 3.1.0 + X-Request-Id + Script-Free CSP-Safe Docs HTML
    const openapiRes = await request.get('/api/openapi.json');
    expect(openapiRes.status()).toBe(200);
    const requestIdHeader = openapiRes.headers()['x-request-id'] || '';
    expect(requestIdHeader.length).toBeGreaterThan(4);

    const spec = (await openapiRes.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.paths).length).toBeGreaterThanOrEqual(5);

    const docsRes = await request.get('/api/docs');
    expect(docsRes.status()).toBe(200);
    const docsHtml = await docsRes.text();
    expect(docsHtml).toContain('OpenAPI 3.1.0');
    expect(docsHtml.toLowerCase()).not.toContain('<script');

    // 3. SIEM JSONL Audit Export & Webhook DLQ Admin Endpoint
    const siemRes = await request.get('/api/admin/audit/siem?format=jsonl&limit=50', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(siemRes.status()).toBe(200);
    const siemBody = await siemRes.text();
    const siemLines = siemBody.trim().split('\n').filter(Boolean);
    expect(siemLines.length).toBeGreaterThanOrEqual(1);
    for (const line of siemLines) {
      const parsed = JSON.parse(line) as { service?: string; action?: string };
      expect(parsed.service).toBe('cakma');
      expect(typeof parsed.action).toBe('string');
    }

    const dlqRes = await request.get('/api/admin/webhooks/dlq', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(dlqRes.status()).toBe(200);
    const dlqJson = (await dlqRes.json()) as { ok: boolean; items: unknown[] };
    expect(dlqJson.ok).toBe(true);
    expect(Array.isArray(dlqJson.items)).toBe(true);

    // 4. Creator Economy VIP Role Lifecycle (Wallet Topup -> VIP Offer -> Purchase -> Payout Request -> Step-Up Reject Refund)
    const payCfgRes = await request.put('/api/admin/payments/config', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: {
        providers: [{ id: 'iyzico', enabled: true, sandbox: true }],
      },
    });
    expect(payCfgRes.status()).toBe(200);

    const topupCheckout = await request.post('/api/payments/checkout', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { provider: 'iyzico', amount: 120, purpose: 'wallet_topup' },
    });
    expect(topupCheckout.status()).toBe(201);
    const topupJson = (await topupCheckout.json()) as {
      order: { id: string };
      sandboxConfirmToken: string;
    };

    const topupComplete = await request.post('/api/payments/sandbox/complete', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { orderId: topupJson.order.id, sandboxConfirmToken: topupJson.sandboxConfirmToken },
    });
    expect(topupComplete.status()).toBe(200);

    const offerRes = await request.post('/api/servers/srv-e2e/vip-offers', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: {
        roleId: 'role-admin',
        priceTry: 100,
        durationDays: 30,
        description: 'E2E v4.0.2 VIP Role',
      },
    });
    expect(offerRes.status()).toBe(200);
    const offerJson = (await offerRes.json()) as { ok: boolean; offer: { id: string } };
    expect(offerJson.ok).toBe(true);

    const purchaseRes = await request.post(`/api/servers/srv-e2e/vip-offers/${offerJson.offer.id}/purchase`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(purchaseRes.status()).toBe(200);
    const purchaseJson = (await purchaseRes.json()) as {
      ok: boolean;
      purchase: { grossTry: number; platformFeeTry: number; netTry: number };
    };
    expect(purchaseJson.ok).toBe(true);
    expect(purchaseJson.purchase.grossTry).toBe(100);
    expect(purchaseJson.purchase.platformFeeTry).toBe(10);
    expect(purchaseJson.purchase.netTry).toBe(90);

    const payoutRes = await request.post('/api/creator/payouts', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { amountTry: 50, ibanOrNote: 'TR120000000000001234' },
    });
    expect(payoutRes.status()).toBe(200);
    const payoutJson = (await payoutRes.json()) as { ok: boolean; request: { id: string } };
    expect(payoutJson.ok).toBe(true);

    const stepUpRes = await request.post('/api/admin/step-up/verify', {
      headers: { Authorization: `Bearer ${authToken}` },
      data: { password: 'E2eTestPass!123' },
    });
    expect(stepUpRes.status()).toBe(200);
    const stepUpJson = (await stepUpRes.json()) as { stepUpToken: string };

    const reviewRes = await request.post(`/api/admin/creator/payouts/${payoutJson.request.id}/review`, {
      headers: {
        Authorization: `Bearer ${authToken}`,
        'X-Step-Up-Token': stepUpJson.stepUpToken,
      },
      data: { decision: 'reject', note: 'E2E balance refund check' },
    });
    expect(reviewRes.status()).toBe(200);
    const reviewJson = (await reviewRes.json()) as { ok: boolean; request: { status: string } };
    expect(reviewJson.ok).toBe(true);
    expect(reviewJson.request.status).toBe('rejected');

    const summaryRes = await request.get('/api/creator/summary', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(summaryRes.status()).toBe(200);
    const summaryJson = (await summaryRes.json()) as { ok: boolean; balanceTry: number };
    expect(summaryJson.ok).toBe(true);
    expect(summaryJson.balanceTry).toBeGreaterThanOrEqual(90);

    expect(pageErrors).toEqual([]);
  });
});
