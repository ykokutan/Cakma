import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GiveawayStore, pickGiveawayWinners } from '../features/giveawayAndTeamHandlers.js';

describe('v2.3.0 Timed Giveaways Persistence & Draw', () => {
  it('draws unique winners deterministically and handles empty entries safely', () => {
    assert.deepEqual(pickGiveawayWinners([], 2), []);
    const winners = pickGiveawayWinners(['ali', 'veli', 'ali', 'ayse'], 2, () => 0.1);
    assert.equal(winners.length, 2);
    assert.equal(new Set(winners).size, 2);
  });

  it('persists giveaways, toggles entries, draws winners when due, and supports reroll', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-gw-'));
    const storeFile = path.join(tmpDir, 'giveaways.json');
    try {
      const store = new GiveawayStore(storeFile);
      const gw = store.create({
        serverId: 'srv-1',
        channelId: 'ch-1',
        messageId: 'msg-1',
        prize: 'Nitro Boost',
        hostUsername: 'admin',
        durationMs: 10_000,
        winnerCount: 1,
        now: 1000,
      });

      const afterJoin1 = store.toggleEntry(gw.id, 'ali', 2000);
      assert.deepEqual(afterJoin1?.entries, ['ali']);
      const afterJoin2 = store.toggleEntry(gw.id, 'veli', 2500);
      assert.deepEqual(afterJoin2?.entries, ['ali', 'veli']);
      // Toggle ali out
      const afterLeave = store.toggleEntry(gw.id, 'ali', 3000);
      assert.deepEqual(afterLeave?.entries, ['veli']);

      const due = store.collectDueAndFinalize(15_000, () => 0);
      assert.equal(due.length, 1);
      assert.equal(due[0].ended, true);
      assert.deepEqual(due[0].winners, ['veli']);

      // Reload from disk to confirm persistence
      const reloaded = new GiveawayStore(storeFile);
      const saved = reloaded.get(gw.id);
      assert.equal(saved?.ended, true);
      assert.deepEqual(saved?.winners, ['veli']);

      const rerolled = reloaded.reroll(gw.id, () => 0);
      assert.deepEqual(rerolled?.winners, ['veli']);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
