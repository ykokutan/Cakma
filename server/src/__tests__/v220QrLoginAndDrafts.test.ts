import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { QrLoginStore } from '../features/qrLoginRoutes.js';

describe('v2.2.0 QR Device Login Store', () => {
  it('creates 2-minute challenge, approves with pairing code, and consumes token once', () => {
    const store = new QrLoginStore();
    const now = 1_000_000;
    const ch = store.createChallenge(now);
    assert.equal(ch.code.length, 8);
    assert.ok(ch.qrUri.startsWith(`cakma://qr-login?id=${ch.challengeId}&code=`));
    assert.equal(ch.expiresAt, now + 120_000);

    const pending = store.pollChallenge(ch.challengeId, now + 5_000);
    assert.equal(pending.status, 'pending');

    const badApprove = store.approveChallenge({
      code: 'WRONGCOD',
      username: 'yusuf',
      generateSessionToken: (u) => `tok-${u}`,
      generateMediaToken: (u) => `med-${u}`,
      nowMs: now + 6_000,
    });
    assert.equal(badApprove.ok, false);

    const okApprove = store.approveChallenge({
      code: ch.code,
      username: 'yusuf',
      generateSessionToken: (u) => `tok-${u}`,
      generateMediaToken: (u) => `med-${u}`,
      nowMs: now + 7_000,
    });
    assert.equal(okApprove.ok, true);

    const claimed = store.pollChallenge(ch.challengeId, now + 8_000);
    assert.equal(claimed.status, 'approved');
    if (claimed.status === 'approved') {
      assert.equal(claimed.token, 'tok-yusuf');
      assert.equal(claimed.mediaToken, 'med-yusuf');
    }

    // Subsequent poll cannot replay consumed token
    const replay = store.pollChallenge(ch.challengeId, now + 9_000);
    assert.equal(replay.status, 'expired');
  });

  it('expires challenges strictly after 2 minutes', () => {
    const store = new QrLoginStore();
    const now = 2_000_000;
    const ch = store.createChallenge(now);
    const lateApprove = store.approveChallenge({
      code: ch.code,
      username: 'ali',
      generateSessionToken: () => 't',
      generateMediaToken: () => 'm',
      nowMs: now + 120_001,
    });
    assert.equal(lateApprove.ok, false);
    assert.equal(store.pollChallenge(ch.challengeId, now + 120_001).status, 'expired');
  });
});
