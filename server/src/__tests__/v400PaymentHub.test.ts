import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  PaymentHubStore,
  buildPaymentReceiptHtml,
  registerPaymentHubRoutes,
  verifyIyzicoWebhookSignature,
  verifyPaytrCallbackSignature,
  verifyShopierSignature,
  verifyStripeWebhookSignature,
} from '../features/paymentHubService.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import type { RegisteredAccount } from '../types.js';

describe('v4.0.0 Multi-Provider Payment Hub', () => {
  it('verifies cryptographic webhook signatures for Stripe, iyzico, PayTR, and Shopier', () => {
    const payload = JSON.stringify({ orderId: 'ord_1', status: 'paid' });

    // Stripe
    const stripeSec = 'whsec_test_123';
    const ts = 1_796_560_000;
    const stripeSig = crypto.createHmac('sha256', stripeSec).update(`${ts}.${payload}`).digest('hex');
    assert.equal(
      verifyStripeWebhookSignature({
        webhookSecret: stripeSec,
        stripeSignatureHeader: `t=${ts},v1=${stripeSig}`,
        payloadString: payload,
        nowSec: ts + 10,
      }),
      true
    );
    assert.equal(
      verifyStripeWebhookSignature({
        webhookSecret: stripeSec,
        stripeSignatureHeader: `t=${ts},v1=${stripeSig}`,
        payloadString: payload,
        nowSec: ts + 999,
      }),
      false
    );

    // iyzico
    const iyzSec = 'iyz_secret_key';
    const iyzSig = crypto.createHmac('sha256', iyzSec).update(payload).digest('hex');
    assert.equal(
      verifyIyzicoWebhookSignature({ secretKey: iyzSec, payloadString: payload, receivedSignature: iyzSig }),
      true
    );

    // PayTR
    const paytrSig = crypto
      .createHmac('sha256', 'paytr_key')
      .update('ord_1paytr_saltsuccess10000')
      .digest('base64');
    assert.equal(
      verifyPaytrCallbackSignature({
        merchantOid: 'ord_1',
        merchantSalt: 'paytr_salt',
        status: 'success',
        totalAmount: 10000,
        merchantKey: 'paytr_key',
        receivedHash: paytrSig,
      }),
      true
    );

    // Shopier
    const shopierSig = crypto
      .createHmac('sha256', 'shopier_sec')
      .update('98765ord_11500')
      .digest('base64');
    assert.equal(
      verifyShopierSignature({
        randomNr: '98765',
        platformOrderId: 'ord_1',
        totalOrderValue: '150',
        currency: '0',
        apiSecret: 'shopier_sec',
        receivedSignature: shopierSig,
      }),
      true
    );
  });

  it('completes sandbox checkout, rejects duplicate webhook crediting, masks admin secrets, and escapes receipts', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-pay-test-'));
    const store = new PaymentHubStore(path.join(tmpDir, 'payment_hub.json'));

    const accounts = new Map<string, RegisteredAccount>([
      [
        'admin',
        {
          id: 'a1',
          username: 'admin',
          role: 'admin',
          adminTier: 'super_admin',
          walletBalance: 100,
        } as RegisteredAccount,
      ],
      [
        'alice',
        {
          id: 'u1',
          username: 'alice',
          role: 'user',
          walletBalance: 50,
          email: 'alice@example.com',
        } as RegisteredAccount,
      ],
    ]);

    const app = express();
    app.use(express.json());
    const authMiddlewares = createAuthMiddlewares({
      verifySessionTokenWithMeta: (tok) => {
        if (tok === 'admin-tok') return { username: 'admin', iat: Date.now() };
        if (tok === 'alice-tok') return { username: 'alice', iat: Date.now() };
        return null;
      },
      getAccount: (u) => accounts.get(u),
    });

    const emitted: Array<{ username: string; event: string }> = [];
    registerPaymentHubRoutes(app, {
      store,
      requireAuth: authMiddlewares.requireAuth,
      requireAdminPermission: authMiddlewares.requireAdminPermission,
      registeredAccounts: accounts,
      saveAccounts: () => {},
      emitToUserSockets: (username, event) => emitted.push({ username, event }),
      addAuditLog: () => {},
    });

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Port bind failed');
      const base = `http://127.0.0.1:${addr.port}`;

      // Admin enables iyzico sandbox and sets PayTR secret (masked on GET)
      const putRes = await fetch(`${base}/api/admin/payments/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-tok',
        },
        body: JSON.stringify({
          providers: [
            { id: 'iyzico', enabled: true, sandbox: true, webhookSecret: 'sec_iyz_webhook' },
            { id: 'paytr', enabled: true, sandbox: false, secretKey: 'secret_paytr', apiKey: 'key_paytr' },
          ],
        }),
      });
      assert.equal(putRes.status, 200);
      const adminCfg = (await (
        await fetch(`${base}/api/admin/payments/config`, {
          headers: { Authorization: 'Bearer admin-tok' },
        })
      ).json()) as { providers: Array<{ id: string; secretKey: string }> };
      assert.equal(adminCfg.providers.find((p) => p.id === 'paytr')?.secretKey, '***');

      // Alice sees enabled providers without any secret fields
      const pubRes = (await (
        await fetch(`${base}/api/payments/providers`, {
          headers: { Authorization: 'Bearer alice-tok' },
        })
      ).json()) as { providers: Array<Record<string, unknown>> };
      assert.equal(pubRes.providers.length, 2);
      assert.equal(pubRes.providers[0].secretKey, undefined);

      // Alice creates iyzico sandbox topup for ₺100 and completes it
      const chkRes = (await (
        await fetch(`${base}/api/payments/checkout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer alice-tok',
          },
          body: JSON.stringify({ provider: 'iyzico', amount: 100 }),
        })
      ).json()) as { ok: boolean; order: { id: string }; sandboxConfirmToken: string };
      assert.equal(chkRes.ok, true);

      const compRes = (await (
        await fetch(`${base}/api/payments/sandbox/complete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer alice-tok',
          },
          body: JSON.stringify({
            orderId: chkRes.order.id,
            sandboxConfirmToken: chkRes.sandboxConfirmToken,
          }),
        })
      ).json()) as { ok: boolean; walletBalance: number };
      assert.equal(compRes.ok, true);
      assert.equal(compRes.walletBalance, 150);

      // Webhook idempotency: second call on already paid order with valid signature must NOT double credit
      const whBody = { orderId: chkRes.order.id, paymentId: 'iyz_999' };
      const whSig = crypto
        .createHmac('sha256', 'sec_iyz_webhook')
        .update(JSON.stringify(whBody))
        .digest('hex');
      const whRes = (await (
        await fetch(`${base}/api/payments/webhook/iyzico`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-iyz-signature-v3': whSig,
          },
          body: JSON.stringify(whBody),
        })
      ).json()) as { ok: boolean; duplicate?: boolean };
      assert.equal(whRes.duplicate, true);
      assert.equal(accounts.get('alice')?.walletBalance, 150);
      assert.ok(emitted.some((e) => e.username === 'alice' && e.event === 'wallet_balance_updated'));

      // XSS safety in receipt HTML
      const receipt = buildPaymentReceiptHtml({
        id: 'ord_<script>',
        provider: 'iyzico',
        purpose: 'wallet_topup',
        username: 'alice<img src=x>',
        amount: 100,
        currency: 'TRY',
        status: 'paid',
        sandbox: true,
        createdAt: '2026-12-07T00:00:00Z',
      });
      assert.ok(!receipt.includes('<script>'));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
