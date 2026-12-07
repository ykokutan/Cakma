import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {
  createRequireStepUpMiddleware,
  registerStepUpAuthRoutes,
  signStepUpToken,
  verifyStepUpToken,
} from '../features/stepUpAuthService.js';
import {
  AlertNotifierService,
  formatAlertMessage,
} from '../features/alertNotifierService.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import { hashPassword } from '../utils/authCrypto.js';
import type { RegisteredAccount } from '../types.js';

describe('v4.0.1 Step-Up Admin Auth & Proactive Watchdog Alerts', () => {
  it('signs/verifies Step-Up tokens bound to username and enforces HTTP password check', async () => {
    const secret = 'test-step-up-secret-value';
    const tok = signStepUpToken('admin', secret, 300, 1_000_000);
    assert.equal(verifyStepUpToken(tok, 'admin', secret, 1_100_000), true);
    assert.equal(verifyStepUpToken(tok, 'other', secret, 1_100_000), false);
    assert.equal(verifyStepUpToken(tok, 'admin', secret, 1_400_000), false);

    const adminAcc: RegisteredAccount = {
      id: 'acc-admin',
      username: 'admin',
      email: 'admin@example.com',
      avatar: 'A',
      role: 'admin',
      adminTier: 'super_admin',
      password: hashPassword('StrongPass!123'),
      walletBalance: 0,
      friends: [],
      createdAt: new Date().toISOString(),
    };
    const auth = createAuthMiddlewares({
      verifySessionTokenWithMeta: (t) => (t === 'tok-admin' ? { username: 'admin', iat: Date.now() } : null),
      getAccount: (u) => (u === 'admin' ? adminAcc : undefined),
    });

    const app = express();
    app.use(express.json());
    registerStepUpAuthRoutes(app, {
      requireAdmin: auth.requireAdmin,
      getSessionSecret: () => secret,
      getAccount: (u) => (u === 'admin' ? adminAcc : undefined),
      addAuditLog: () => {},
    });
    const stepUpMw = createRequireStepUpMiddleware({
      getSessionSecret: () => secret,
      getSystemConfig: () => ({ requireAdminStepUp: true }),
    });
    app.post('/api/admin/critical', auth.requireAdmin, stepUpMw, (_req, res) => {
      res.json({ ok: true });
    });

    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      const badStepUp = await fetch(`http://127.0.0.1:${port}/api/admin/step-up/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'WrongPassword' }),
      });
      assert.equal(badStepUp.status, 403);

      const goodStepUp = await fetch(`http://127.0.0.1:${port}/api/admin/step-up/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'StrongPass!123' }),
      });
      assert.equal(goodStepUp.status, 200);
      const { stepUpToken } = (await goodStepUp.json()) as { stepUpToken: string };
      assert.ok(stepUpToken.includes('.'));

      const denied = await fetch(`http://127.0.0.1:${port}/api/admin/critical`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-admin' },
      });
      assert.equal(denied.status, 403);

      const allowed = await fetch(`http://127.0.0.1:${port}/api/admin/critical`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-admin', 'X-Step-Up-Token': stepUpToken },
      });
      assert.equal(allowed.status, 200);
    } finally {
      server.close();
    }
  });

  it('delivers proactive Webhook/Telegram alerts with cooldown throttling and blocks SSRF webhook targets', async () => {
    const deliveredUrls: string[] = [];
    const notifier = new AlertNotifierService({
      cooldownMs: 60_000,
      skipDnsCheck: true,
      fetchImpl: async (url) => {
        deliveredUrls.push(String(url));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });

    const alert = {
      ts: new Date().toISOString(),
      level: 'warn' as const,
      code: 'WAL_CHECKPOINT' as const,
      message: 'WAL boyutu eşiği aşıldı',
    };
    assert.ok(formatAlertMessage(alert).includes('(WAL_CHECKPOINT)'));

    const first = await notifier.notify(
      alert,
      {
        alertWebhookUrl: 'http://127.0.0.1:9999/ssrf',
        alertTelegramBotToken: '123456:ABC',
        alertTelegramChatId: '998877',
      },
      { nowMs: 1_000_000 }
    );
    assert.equal(first.webhookSent, false); // blocked local SSRF URL
    assert.equal(first.telegramSent, true);
    assert.equal(deliveredUrls.length, 1);
    assert.ok(deliveredUrls[0].includes('api.telegram.org'));

    const second = await notifier.notify(
      alert,
      {
        alertWebhookUrl: 'https://hooks.example.org/watchdog',
        alertTelegramBotToken: '123456:ABC',
        alertTelegramChatId: '998877',
      },
      { nowMs: 1_005_000 }
    );
    assert.equal(second.skippedCooldown, true);
  });
});
