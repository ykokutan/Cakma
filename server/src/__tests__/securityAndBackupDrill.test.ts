import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  verifyEncryptedBackup,
} from '../utils/encryptedBackup.js';
import { validateExternalWebhookUrl } from '../utils/adminAuth.js';
import { registerHttpSecurityAndRateLimit } from '../app/httpCoreRoutes.js';
import {
  authLoginSocketSchema,
  validateBody,
  validateSocketPayload,
  webhookInboundBodySchema,
} from '../validation/index.js';

describe('v4.0.5 Security & Encrypted Backup Drill', () => {
  it('encrypts AES-256-GCM backup, verifies integrity, and rejects wrong passphrase & tampered ciphertext', () => {
    const samplePayload = JSON.stringify({
      version: '4.0.5',
      users: [{ username: 'admin', role: 'admin' }],
      servers: [{ id: 'srv-1', name: 'Drill Hub' }],
    });
    const passphrase = 'Drill-Strong-Passphrase!2026';

    const envelope = encryptBackupPayload(samplePayload, passphrase);
    assert.equal(envelope.format, 'cakma-backup-enc-v1');
    assert.equal(envelope.alg, 'aes-256-gcm');

    const okVerify = verifyEncryptedBackup(envelope, passphrase);
    assert.equal(okVerify.valid, true);
    const restored = decryptBackupPayload(envelope, passphrase).toString('utf-8');
    assert.equal(restored, samplePayload);

    // Wrong passphrase must fail
    const wrongVerify = verifyEncryptedBackup(envelope, 'Wrong-Passphrase-999');
    assert.equal(wrongVerify.valid, false);
    assert.throws(() => decryptBackupPayload(envelope, 'Wrong-Passphrase-999'));

    // Tampered ciphertext must fail GCM authTag/SHA check
    const rawCt = Buffer.from(envelope.ciphertext, 'base64');
    rawCt[0] = rawCt[0] ^ 0xff;
    const tampered = { ...envelope, ciphertext: rawCt.toString('base64') };
    assert.equal(verifyEncryptedBackup(tampered, passphrase).valid, false);
    assert.throws(() => decryptBackupPayload(tampered, passphrase));
  });

  it('blocks SSRF targets across loopback, RFC1918, metadata & file schemes while allowing public HTTPS', async () => {
    const blocked = [
      'http://127.0.0.1:4000/api/health',
      'http://localhost:8080/hook',
      'http://10.0.0.12/internal',
      'http://172.16.4.5/status',
      'http://192.168.1.1/admin',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]:4000/',
      'file:///etc/passwd',
    ];
    for (const url of blocked) {
      const check = await validateExternalWebhookUrl(url, { skipDns: true });
      assert.equal(check.ok, false, `SSRF URL should have been blocked: ${url}`);
    }

    const allowed = await validateExternalWebhookUrl('https://hooks.example.com/services/T1/B1/S1', {
      skipDns: true,
    });
    assert.equal(allowed.ok, true);
  });

  it('enforces CSP/security headers, Zod VALIDATION_ERROR format, and API rate limiting', async () => {
    const prevRateLimit = process.env.API_RATE_LIMIT_MAX;
    process.env.API_RATE_LIMIT_MAX = '300';

    const app = express();
    const limitsMap = registerHttpSecurityAndRateLimit(app);

    app.get('/api/drill-ping', (_req, res) => {
      res.json({ ok: true });
    });
    app.post('/api/drill-validate', validateBody(webhookInboundBodySchema), (_req, res) => {
      res.json({ ok: true });
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const port = (server.address() as { port: number }).port;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Security & CSP headers present
      const healthRes = await fetch(`${baseUrl}/api/drill-ping`);
      assert.equal(healthRes.status, 200);
      assert.ok(healthRes.headers.get('content-security-policy')?.includes("default-src 'self'"));
      assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
      assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.ok(healthRes.headers.get('x-request-id'));

      // 2. Standardized Zod VALIDATION_ERROR on invalid REST body
      const invalidRest = await fetch(`${baseUrl}/api/drill-validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '   ' }),
      });
      assert.equal(invalidRest.status, 400);
      const errJson = (await invalidRest.json()) as {
        ok: boolean;
        code: string;
        error: string;
        details: { fieldErrors?: Record<string, string[]>; formErrors?: string[] };
      };
      assert.equal(errJson.ok, false);
      assert.equal(errJson.code, 'VALIDATION_ERROR');
      assert.ok(errJson.details && typeof errJson.details === 'object' && 'fieldErrors' in errJson.details);

      // 3. Standardized Zod VALIDATION_ERROR on Socket payload
      const captured: { ack: { code?: string; ok?: boolean } | null } = { ack: null };
      const socketParsed = validateSocketPayload(
        authLoginSocketSchema,
        { usernameOrEmail: '', password: '' },
        (res) => {
          captured.ack = res as { code?: string; ok?: boolean };
        }
      );
      assert.equal(socketParsed, null);
      assert.equal(captured.ack?.ok, false);
      assert.equal(captured.ack?.code, 'VALIDATION_ERROR');

      // 4. Rate limit returns 429 once limit exceeded
      for (const [k, entry] of limitsMap.entries()) {
        entry.count = 301;
        limitsMap.set(k, entry);
      }
      const rateLimited = await fetch(`${baseUrl}/api/drill-ping`);
      assert.equal(rateLimited.status, 429);
    } finally {
      if (prevRateLimit === undefined) delete process.env.API_RATE_LIMIT_MAX;
      else process.env.API_RATE_LIMIT_MAX = prevRateLimit;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
