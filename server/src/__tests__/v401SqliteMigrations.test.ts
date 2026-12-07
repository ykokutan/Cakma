import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '../sqliteStore.js';
import { PaymentHubStore } from '../features/paymentHubService.js';
import { AdsStore } from '../features/adsService.js';
import { BookmarksStore, MissedCallsStore } from '../features/userProductivityRoutes.js';
import { FcmTokenStore } from '../features/androidPushAndLinksService.js';
import type { Message } from '../types.js';

describe('v4.0.1 Unified SQLite WAL Migrations & Store Persistence', () => {
  it('applies versioned schema_migrations and migrates legacy JSON files into kv_store with zero data loss', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-sql-mig-'));
    try {
      const legacyBookmarksPath = path.join(tmpDir, 'user_bookmarks.json');
      const legacySampleMsg: Message = {
        id: 'legacy-m-1',
        serverId: 'srv-1',
        channelId: 'ch-1',
        author: { id: 'u1', username: 'alice', avatar: 'A' },
        content: 'Eski JSON yer imi',
        timestamp: '09:00',
        reactions: {},
      };
      fs.writeFileSync(
        legacyBookmarksPath,
        JSON.stringify({ alice: [{ message: legacySampleMsg, note: 'Aktarıldı', savedAt: '2026-01-01T00:00:00.000Z' }] }),
        'utf-8'
      );

      const store = new SqliteStore(tmpDir);
      const ok = await store.init();
      if (!ok) {
        // Fallback check if node:sqlite is unavailable on a given runtime
        assert.equal(store.isActive(), false);
        return;
      }

      assert.equal(store.isActive(), true);
      assert.ok(store.getSchemaVersion() >= 1);

      const kv = store.asKvBackend();
      const bmStore = new BookmarksStore(legacyBookmarksPath, kv);
      assert.equal(bmStore.listForUser('alice').length, 1);
      assert.equal(bmStore.listForUser('alice')[0].message.id, 'legacy-m-1');

      bmStore.upsertForUser('bob', [{ message: { ...legacySampleMsg, id: 'sql-m-2' }, note: 'SQLite kalıcı' }]);

      const mcStore = new MissedCallsStore(path.join(tmpDir, 'missed_calls.json'), kv);
      mcStore.recordMissedCall({ callerUsername: 'bob', targetUsername: 'alice', reason: 'timeout' });

      const adsStore = new AdsStore(path.join(tmpDir, 'ads_config.json'), kv);
      adsStore.updateSettings({ nativeEnabled: false });

      const payStore = new PaymentHubStore(path.join(tmpDir, 'payment_hub.json'), kv);
      payStore.updateProviders([{ id: 'iyzico', enabled: true, sandbox: true }]);

      const fcmStore = new FcmTokenStore(path.join(tmpDir, 'fcm_tokens.json'), kv);
      fcmStore.registerToken({ username: 'alice', token: 'fcm-tok-v401', platform: 'android' });

      store.close();

      // Re-open fresh SQLite instance with NO JSON files for missed_calls / ads / payment_hub / fcm_tokens
      const store2 = new SqliteStore(tmpDir);
      assert.equal(await store2.init(), true);
      const kv2 = store2.asKvBackend();

      const bmStore2 = new BookmarksStore(path.join(tmpDir, 'nonexistent_bm.json'), kv2);
      assert.equal(bmStore2.listForUser('bob')[0].message.id, 'sql-m-2');

      const mcStore2 = new MissedCallsStore(path.join(tmpDir, 'nonexistent_mc.json'), kv2);
      assert.equal(mcStore2.listForUser('alice').length, 1);
      assert.equal(mcStore2.listForUser('alice')[0].callerUsername, 'bob');

      const adsStore2 = new AdsStore(path.join(tmpDir, 'nonexistent_ads.json'), kv2);
      assert.equal(adsStore2.getSettings().nativeEnabled, false);

      const payStore2 = new PaymentHubStore(path.join(tmpDir, 'nonexistent_pay.json'), kv2);
      assert.equal(payStore2.getProviders().iyzico.enabled, true);

      const fcmStore2 = new FcmTokenStore(path.join(tmpDir, 'nonexistent_fcm.json'), kv2);
      assert.equal(fcmStore2.count(), 1);
      assert.equal(fcmStore2.getTokensForUser('alice')[0].token, 'fcm-tok-v401');
      store2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
