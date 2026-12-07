import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '../sqliteStore.js';
import { DistributedRateLimiter } from '../utils/distributedRateLimiter.js';
import { WebhookDlqStore, dispatchWebhookWithRetry } from '../features/webhookDlqService.js';
import {
  encryptBackupPayload,
  decryptBackupPayload,
  verifyEncryptedBackup,
} from '../utils/encryptedBackup.js';

test('v4.0.2 Infrastructure: SQLite schema v2, DistributedRateLimiter, Webhook DLQ, and Encrypted Backups', async (t) => {
  await t.test('SqliteStore runs v2_complete_kv_and_dlq migration and persists KV + legacy import', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-v402-sqlite-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'webhooks.json'), JSON.stringify([{ id: 'wh-1', name: 'Legacy' }]));
      const store = new SqliteStore(tmpDir);
      const ok = await store.init();
      assert.equal(ok, true);
      assert.ok(store.getSchemaVersion() >= 2);

      const imported = store.importLegacyJsonIfAbsent<Array<{ id: string }>>(
        'webhooks.json',
        path.join(tmpDir, 'webhooks.json')
      );
      assert.equal(imported?.[0]?.id, 'wh-1');
      store.close();
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {}
    }
  });

  await t.test('DistributedRateLimiter persists active lockouts across reloads via SqliteKvBackend', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-v402-rl-'));
    try {
      const store = new SqliteStore(tmpDir);
      await store.init();
      const kv = store.asKvBackend();

      const now = Date.now();
      const rl1 = new DistributedRateLimiter({ namespace: 'login_test' });
      rl1.attachKvBackend(kv);
      rl1.recordFailure('203.0.113.10', 2, 60_000, now);
      rl1.recordFailure('203.0.113.10', 2, 60_000, now + 100);
      assert.equal(rl1.check('203.0.113.10', now + 500).allowed, false);

      // Re-attach fresh instance against same SQLite backend (simulating server restart)
      const rl2 = new DistributedRateLimiter({ namespace: 'login_test' });
      rl2.attachKvBackend(kv);
      assert.equal(rl2.check('203.0.113.10', now + 500).allowed, false);

      rl2.clear('203.0.113.10');
      assert.equal(rl2.check('203.0.113.10', now + 500).allowed, true);
      store.close();
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {}
    }
  });

  await t.test('dispatchWebhookWithRetry retries transient errors and enqueues permanent failures into WebhookDlqStore', async () => {
    const dlq = new WebhookDlqStore();
    let calls = 0;

    // Succeeds on 2nd attempt -> should not enter DLQ
    const retryOk = await dispatchWebhookWithRetry({
      source: 'bot:alpha',
      url: 'https://example.com/hook',
      payload: { ping: true },
      maxAttempts: 3,
      baseDelayMs: 1,
      skipDnsCheck: true,
      dlqStore: dlq,
      fetchImpl: (async () => {
        calls += 1;
        return new Response('err', { status: calls === 1 ? 503 : 200 });
      }) as typeof fetch,
    });
    assert.equal(retryOk.ok, true);
    assert.equal(retryOk.attempts, 2);
    assert.equal(dlq.list().length, 0);

    // Fails all 3 attempts -> lands in DLQ
    const failRes = await dispatchWebhookWithRetry({
      source: 'alert:watchdog',
      url: 'https://example.com/down',
      payload: { level: 'warn' },
      maxAttempts: 3,
      baseDelayMs: 1,
      skipDnsCheck: true,
      dlqStore: dlq,
      fetchImpl: (async () => new Response('down', { status: 500 })) as typeof fetch,
    });
    assert.equal(failRes.ok, false);
    assert.equal(failRes.attempts, 3);
    assert.equal(dlq.list().length, 1);
    assert.equal(dlq.list()[0].lastStatus, 500);
  });

  await t.test('encryptedBackup encrypts, verifies SHA-256 integrity, and rejects tampered ciphertext or wrong password', () => {
    const env = encryptBackupPayload('{"users":["ali"],"version":"4.0.2"}', 'SuperSecret#402');
    const verified = verifyEncryptedBackup(env, 'SuperSecret#402');
    assert.equal(verified.valid, true);
    assert.ok(verified.byteLength && verified.byteLength > 10);

    const decoded = decryptBackupPayload(env, 'SuperSecret#402').toString('utf-8');
    assert.equal(decoded, '{"users":["ali"],"version":"4.0.2"}');

    const badPass = verifyEncryptedBackup(env, 'WrongPass#123');
    assert.equal(badPass.valid, false);

    const tampered = { ...env, sha256: '0'.repeat(64) };
    const badHash = verifyEncryptedBackup(tampered, 'SuperSecret#402');
    assert.equal(badHash.valid, false);
  });
});
