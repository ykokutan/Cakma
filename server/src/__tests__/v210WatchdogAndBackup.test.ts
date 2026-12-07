import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { SqliteStore } from '../sqliteStore.js';

describe('v2.1.0 SQLite VACUUM INTO snapshot backup', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {}
    }
  });

  it('creates an atomic readable SQLite snapshot via VACUUM INTO', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-bak-'));
    tempDirs.push(tmpDir);
    const store = new SqliteStore(tmpDir);
    const active = await store.init();
    assert.equal(active, true);

    store.syncServersRelational([
      {
        id: 'srv-bak',
        name: 'Yedek Sunucusu',
        owner: 'admin',
        channels: [{ id: 'ch-bak', name: 'genel', type: 'text' }],
        members: [{ username: 'admin' }],
      },
    ]);

    const snapshotPath = path.join(tmpDir, 'snapshot-test.sqlite');
    const res = store.createSnapshotBackup(snapshotPath);
    assert.equal(res.ok, true);
    assert.ok((res.sizeBytes || 0) > 0);
    assert.equal(fs.existsSync(snapshotPath), true);

    const sqliteMod = (await import('node:sqlite')) as unknown as {
      DatabaseSync: new (path: string) => {
        prepare: (sql: string) => { get: () => { cnt?: number } | undefined };
        close: () => void;
      };
    };
    const verifyDb = new sqliteMod.DatabaseSync(snapshotPath);
    const row = verifyDb.prepare('SELECT COUNT(*) AS cnt FROM servers_index').get();
    verifyDb.close();
    assert.equal(row?.cnt, 1);

    store.close();
  });
});
