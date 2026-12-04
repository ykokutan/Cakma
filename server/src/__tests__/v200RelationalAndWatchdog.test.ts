import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { SqliteStore } from '../sqliteStore.js';
import { ServerHealthWatchdog, reconcileGhostVoiceMembers } from '../features/healthWatchdog.js';

describe('v2.0.0 relational SQLite index & health watchdog', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {}
    }
  });

  it('syncs servers, channels, and members into relational SQLite tables', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-rel-'));
    tempDirs.push(tmpDir);
    const store = new SqliteStore(tmpDir);
    const active = await store.init();
    assert.equal(active, true);

    const res = store.syncServersRelational([
      {
        id: 'srv-1',
        name: 'Klan Alpha',
        owner: 'yusuf',
        category: 'gaming',
        isDiscoverable: true,
        channels: [
          { id: 'ch-1', name: 'sohbet', type: 'text' },
          { id: 'ch-2', name: 'ses-odasi', type: 'voice' },
        ],
        members: [
          { username: 'yusuf', roleIds: ['owner'] },
          { username: 'ali', roleIds: ['member'] },
        ],
      },
    ]);

    assert.deepEqual(res, { servers: 1, channels: 2, members: 2 });
    const stats = store.getRelationalStats();
    assert.equal(stats.servers, 1);
    assert.equal(stats.channels, 2);
    assert.equal(stats.members, 2);

    const view = store.getServersRelational();
    assert.equal(view.channelsCount, 2);
    assert.equal(view.membersCount, 2);
    assert.equal(view.servers[0]?.name, 'Klan Alpha');

    const ck = store.runWalPassiveCheckpoint();
    assert.ok(ck.busy >= 0);
    store.close();
  });

  it('reconciles ghost voice members while keeping connected sockets', () => {
    const rooms = new Map<string, Map<string, unknown>>([
      [
        'voice-1',
        new Map<string, unknown>([
          ['sock-live', { username: 'ali' }],
          ['sock-ghost', { username: 'veli' }],
        ]),
      ],
      [
        'voice-2',
        new Map<string, unknown>([['sock-stale-only', { username: 'can' }]]),
      ],
    ]);

    const res = reconcileGhostVoiceMembers(rooms, new Set(['sock-live']));
    assert.deepEqual(res, { removedCount: 2, roomsCleaned: 2 });
    assert.equal(rooms.has('voice-2'), false);
    assert.equal(rooms.get('voice-1')?.has('sock-live'), true);
    assert.equal(rooms.get('voice-1')?.has('sock-ghost'), false);
  });

  it('triggers passive WAL checkpoint above threshold and flags high lag/heap alerts', () => {
    let checkpointTriggered = 0;
    let sweptCalled = 0;
    const wd = new ServerHealthWatchdog({
      walThresholdBytes: 32 * 1024 * 1024,
      eventLoopLagWarnMs: 250,
      heapWarnMb: 1024,
      getWalBytes: () => 40 * 1024 * 1024,
      runWalCheckpoint: () => {
        checkpointTriggered++;
        return { busy: 0, log: 100, checkpointed: 100, walBytesAfter: 1024 * 1024 };
      },
      sweepGhostVoiceMembers: () => {
        sweptCalled++;
        return 2;
      },
      getHeapUsedMb: () => 1200,
    });

    const snap = wd.runCheckNow(300);
    assert.equal(checkpointTriggered, 1);
    assert.equal(sweptCalled, 1);
    assert.equal(snap.status, 'degraded');
    assert.equal(snap.walCheckpointsRun, 1);
    assert.equal(snap.ghostVoiceSweptTotal, 2);
    assert.deepEqual(
      snap.alerts.map((a) => a.code),
      ['EVENT_LOOP_LAG', 'HIGH_HEAP', 'WAL_CHECKPOINT', 'GHOST_VOICE_SWEEP']
    );
  });
});
