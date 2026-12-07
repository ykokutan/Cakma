import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  PaymentHubStore,
  initializeLiveProviderCheckout,
  registerPaymentHubRoutes,
  validateCouponCode,
} from '../features/paymentHubService.js';
import {
  THIRTY_DAYS_MS,
  processSubscriptionLifecycleTick,
  registerSubscriptionLifecycleRoutes,
} from '../features/subscriptionLifecycleService.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import type { IssuedLicense, RegisteredAccount, StoreSettings } from '../types.js';

describe('v4.0.1 Live POS Checkout, Coupons, Refunds & Wallet Auto-Renew', () => {
  it('validates coupons, initializes Stripe/iyzico live checkouts via HTTP API, and handles refunds cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-commerce-'));
    try {
      const store = new PaymentHubStore(path.join(tmpDir, 'payment_hub.json'));
      store.updateProviders([
        {
          id: 'stripe',
          enabled: true,
          sandbox: false,
          apiKey: 'pk_live_123',
          secretKey: 'sk_live_secret_123',
          webhookSecret: 'whsec_test',
          minAmountTry: 20,
          maxAmountTry: 10000,
        },
        {
          id: 'iyzico',
          enabled: true,
          sandbox: true,
          minAmountTry: 20,
          maxAmountTry: 10000,
        },
      ]);

      store.upsertCoupon({ code: 'CAKMA20', type: 'percent', value: 20, maxUses: 5, minAmountTry: 50 });
      const checkOk = validateCouponCode(store.listCoupons(), 'CAKMA20', 100);
      assert.equal(checkOk.valid, true);
      assert.equal(checkOk.discountAmount, 20);
      assert.equal(checkOk.finalAmount, 80);

      const stripeLive = await initializeLiveProviderCheckout({
        provider: store.getProviders().stripe,
        order: store.createOrder({
          provider: 'stripe',
          purpose: 'wallet_topup',
          username: 'alice',
          amount: 80,
          sandbox: false,
        }),
        email: 'alice@example.com',
        fetchImpl: async (url, init) => {
          assert.ok(String(url).includes('stripe.com'));
          assert.equal((init?.headers as Record<string, string>)?.Authorization, 'Bearer sk_live_secret_123');
          return new Response(
            JSON.stringify({ id: 'cs_live_1', url: 'https://checkout.stripe.com/pay/cs_live_1' }),
            { status: 200 }
          );
        },
      });
      assert.equal(stripeLive.ok, true);
      assert.equal(stripeLive.mode, 'live');
      assert.equal(stripeLive.checkoutUrl, 'https://checkout.stripe.com/pay/cs_live_1');

      const accounts = new Map<string, RegisteredAccount>();
      accounts.set('admin', {
        id: 'acc-admin',
        username: 'admin',
        email: 'admin@example.com',
        avatar: 'A',
        role: 'admin',
        adminTier: 'super_admin',
        password: 'x',
        walletBalance: 0,
        friends: [],
        createdAt: new Date().toISOString(),
      });
      accounts.set('alice', {
        id: 'acc-alice',
        username: 'alice',
        email: 'alice@example.com',
        avatar: 'A',
        role: 'user',
        password: 'x',
        walletBalance: 0,
        friends: [],
        createdAt: new Date().toISOString(),
      });

      const auth = createAuthMiddlewares({
        verifySessionTokenWithMeta: (t) =>
          t === 'tok-admin'
            ? { username: 'admin', iat: Date.now() }
            : t === 'tok-alice'
              ? { username: 'alice', iat: Date.now() }
              : null,
        getAccount: (u) => accounts.get(u),
      });

      const app = express();
      app.use(express.json());
      registerPaymentHubRoutes(app, {
        store,
        requireAuth: auth.requireAuth,
        requireAdminPermission: auth.requireAdminPermission,
        registeredAccounts: accounts,
        saveAccounts: () => {},
        emitToUserSockets: () => {},
        addAuditLog: () => {},
      });

      const server = app.listen(0);
      const port = (server.address() as { port: number }).port;
      const base = `http://127.0.0.1:${port}`;
      try {
        const checkoutRes = await fetch(`${base}/api/payments/checkout`, {
          method: 'POST',
          headers: { Authorization: 'Bearer tok-alice', 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: 'iyzico', amount: 100, couponCode: 'CAKMA20' }),
        });
        assert.equal(checkoutRes.status, 201);
        const checkoutJson = (await checkoutRes.json()) as {
          order: { id: string; amount: number; walletCreditAmount: number };
          sandboxConfirmToken: string;
        };
        assert.equal(checkoutJson.order.amount, 80);
        assert.equal(checkoutJson.order.walletCreditAmount, 100);

        const completeRes = await fetch(`${base}/api/payments/sandbox/complete`, {
          method: 'POST',
          headers: { Authorization: 'Bearer tok-alice', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: checkoutJson.order.id,
            sandboxConfirmToken: checkoutJson.sandboxConfirmToken,
          }),
        });
        assert.equal(completeRes.status, 200);
        assert.equal(accounts.get('alice')?.walletBalance, 100);

        const refundRes = await fetch(`${base}/api/admin/payments/orders/${checkoutJson.order.id}/refund`, {
          method: 'POST',
          headers: { Authorization: 'Bearer tok-admin', 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'Test iadesi' }),
        });
        assert.equal(refundRes.status, 200);
        const refundJson = (await refundRes.json()) as { order: { status: string }; walletBalance: number };
        assert.equal(refundJson.order.status, 'refunded');
        assert.equal(refundJson.walletBalance, 0);
      } finally {
        server.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('sends 3-day expiry reminder and auto-renews eligible licenses from wallet balance', async () => {
    const nowMs = Date.UTC(2026, 11, 7, 12, 0, 0);
    const accounts = new Map<string, RegisteredAccount>([
      [
        'alice',
        {
          id: 'acc-alice',
          username: 'alice',
          email: 'alice@example.com',
          avatar: 'A',
          role: 'user',
          password: 'x',
          walletBalance: 300,
          friends: [],
          createdAt: new Date(nowMs).toISOString(),
        },
      ],
    ]);

    const licenses = new Map<string, IssuedLicense>([
      [
        'lic-warn',
        {
          id: 'lic-warn',
          licenseKey: 'LIC2-WARN',
          licensee: 'alice-srv',
          assignedUsername: 'alice',
          maxSlots: 16,
          tier: 'Starter',
          status: 'active',
          issuedAt: new Date(nowMs - 28 * 86400_000).toISOString(),
          expiresAt: new Date(nowMs + 2 * 86400_000).toISOString(),
          source: 'store',
          autoRenew: true,
        },
      ],
      [
        'lic-renew',
        {
          id: 'lic-renew',
          licenseKey: 'LIC2-RENEW',
          licensee: 'alice-pro',
          assignedUsername: 'alice',
          maxSlots: 64,
          tier: 'Pro',
          status: 'active',
          issuedAt: new Date(nowMs - THIRTY_DAYS_MS).toISOString(),
          expiresAt: new Date(nowMs - 60_000).toISOString(),
          price: 249,
          source: 'store',
          autoRenew: true,
        },
      ],
    ]);

    const events: string[] = [];
    const storeSettings: StoreSettings = {
      isOpen: true,
      packages: {
        starter: { tier: 'Starter', enabled: true, name: 'S', description: 'Starter', price: 99, slots: 16 },
        pro: { tier: 'Pro', enabled: true, name: 'P', description: 'Pro', price: 249, slots: 64 },
        enterprise: { tier: 'Enterprise', enabled: true, name: 'E', description: 'Ent', price: 799, slots: 256 },
      },
      customSlotUnitPrice: 4,
      discountPercentage: 0,
      currencySymbol: '₺',
      paymentMethods: [{ id: 'wallet', name: 'Cüzdan', enabled: true, icon: '💳', description: 'Cüzdan' }],
    };

    const tick = processSubscriptionLifecycleTick({
      licenses,
      accounts,
      storeSettings,
      nowMs,
      saveLicenses: () => {},
      saveAccounts: () => {},
      emitToUserSockets: (_u, ev) => events.push(ev),
      addAuditLog: () => {},
    });

    assert.equal(tick.remindersSent, 1);
    assert.equal(tick.autoRenewed, 1);
    assert.equal(accounts.get('alice')?.walletBalance, 51);
    assert.equal(licenses.get('lic-renew')?.renewedCount, 1);
    assert.ok(events.includes('license_expiry_reminder'));
    assert.ok(events.includes('license_auto_renewed'));

    const auth = createAuthMiddlewares({
      verifySessionTokenWithMeta: (t) => (t === 'tok-alice' ? { username: 'alice', iat: nowMs } : null),
      getAccount: (u) => accounts.get(u),
    });
    const app = express();
    app.use(express.json());
    registerSubscriptionLifecycleRoutes(app, {
      issuedLicenses: licenses,
      saveLicenses: () => {},
      requireAuth: auth.requireAuth,
      addAuditLog: () => {},
    });
    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      const toggleRes = await fetch(`http://127.0.0.1:${port}/api/licenses/LIC2-WARN/auto-renew`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-alice', 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });
      assert.equal(toggleRes.status, 200);
      assert.equal(licenses.get('lic-warn')?.autoRenew, false);
    } finally {
      server.close();
    }
  });
});
