import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {
  appendBoundedEditHistory,
  canExchangeReadReceipt,
  clampTtlSeconds,
  evaluateMemberScreeningGate,
  parseFlexibleTimestampMs,
} from '../utils/chatPrivacyAndScreening.js';
import { ScheduledMessagesService } from '../features/scheduledMessagesService.js';
import { registerHealthAndPushRoutes } from '../features/healthAndPushRoutes.js';
import type { SystemConfig } from '../storage.js';
import type { VapidKeys } from '../utils/webPush.js';
import type { Message, ServerOnboardingConfig, SystemStats } from '../types.js';

test('canExchangeReadReceipt enforces strict mutual reciprocity', () => {
  assert.equal(canExchangeReadReceipt(undefined, undefined), true);
  assert.equal(canExchangeReadReceipt(true, true), true);
  assert.equal(canExchangeReadReceipt(false, true), false);
  assert.equal(canExchangeReadReceipt(true, false), false);
  assert.equal(canExchangeReadReceipt(false, false), false);
});

test('evaluateMemberScreeningGate enforces rules acceptance, minAccountAge, link guard, and Turkish dates', () => {
  const onboarding: ServerOnboardingConfig = {
    enabled: true,
    requireRulesAccept: true,
    minAccountAgeMinutes: 60,
    blockLinksForNewMembersMinutes: 1440,
    selfAssignableRoleIds: [],
  };
  const nowMs = Date.UTC(2026, 10, 29, 12, 0, 0);

  // Admin / owner bypasses gate
  assert.equal(
    evaluateMemberScreeningGate({
      isOwnerOrAdmin: true,
      onboarding,
      rulesAccepted: false,
      content: 'https://example.com',
      nowMs,
    }).allowed,
    true
  );

  // Rules acceptance required
  const rulesRes = evaluateMemberScreeningGate({
    isOwnerOrAdmin: false,
    onboarding,
    rulesAccepted: false,
    content: 'merhaba',
    nowMs,
  });
  assert.equal(rulesRes.allowed, false);
  assert.equal(rulesRes.code, 'RULES_REQUIRED');

  // Account too young (15 min old < 60 min)
  const ageRes = evaluateMemberScreeningGate({
    isOwnerOrAdmin: false,
    onboarding,
    rulesAccepted: true,
    accountCreatedAtIso: new Date(nowMs - 15 * 60_000).toISOString(),
    memberJoinedAtIso: new Date(nowMs - 30 * 60_000).toISOString(),
    content: 'merhaba',
    nowMs,
  });
  assert.equal(ageRes.allowed, false);
  assert.equal(ageRes.code, 'ACCOUNT_AGE');

  // New member blocked from posting links
  const linkBlocked = evaluateMemberScreeningGate({
    isOwnerOrAdmin: false,
    onboarding,
    rulesAccepted: true,
    accountCreatedAtIso: new Date(nowMs - 120 * 60_000).toISOString(),
    memberJoinedAtIso: new Date(nowMs - 10 * 60_000).toISOString(),
    content: 'check https://spam.example.com',
    nowMs,
  });
  assert.equal(linkBlocked.allowed, false);
  assert.equal(linkBlocked.code, 'NEW_MEMBER_LINKS');

  // Turkish locale dd.mm.yyyy veteran member date (e.g. "01.10.2026") parses cleanly & allows links
  assert.ok(parseFlexibleTimestampMs('01.10.2026') !== null);
  const veteranLink = evaluateMemberScreeningGate({
    isOwnerOrAdmin: false,
    onboarding,
    rulesAccepted: true,
    accountCreatedAtIso: '2026-09-01T10:00:00.000Z',
    memberJoinedAtIso: '01.10.2026',
    content: 'check https://docs.example.com',
    nowMs,
  });
  assert.equal(veteranLink.allowed, true);
});

test('clampTtlSeconds clamps to [30, 604800] and appendBoundedEditHistory caps at 5 entries', () => {
  assert.equal(clampTtlSeconds(0), null);
  assert.equal(clampTtlSeconds(null), null);
  assert.equal(clampTtlSeconds(5), 30);
  assert.equal(clampTtlSeconds(999_999), 604_800);
  assert.equal(clampTtlSeconds(300), 300);

  let history = appendBoundedEditHistory(undefined, 'v1', '2026-11-29T01:00:00.000Z', 5);
  for (let i = 2; i <= 7; i++) {
    history = appendBoundedEditHistory(history, `v${i}`, `2026-11-29T0${i}:00:00.000Z`, 5);
  }
  assert.equal(history.length, 5);
  assert.deepEqual(
    history.map((h) => h.content),
    ['v3', 'v4', 'v5', 'v6', 'v7']
  );
});

test('ScheduledMessagesService.sweepExpiredMessages purges expired messages, chunks bulk delete by 100, and emits events', () => {
  const nowMs = Date.UTC(2026, 10, 29, 12, 0, 0);
  const expiredMsgs: Message[] = Array.from({ length: 105 }, (_, i) => ({
    id: `exp-${i}`,
    serverId: 'srv-1',
    channelId: 'ch-1',
    author: { id: 'u1', username: 'alice', avatar: '🎮' },
    content: `old-${i}`,
    timestamp: '11:55',
    expiresAt: new Date(nowMs - 5_000).toISOString(),
  }));
  const liveMsg: Message = {
    id: 'live-1',
    serverId: 'srv-1',
    channelId: 'ch-1',
    author: { id: 'u1', username: 'alice', avatar: '🎮' },
    content: 'still here',
    timestamp: '12:00',
    expiresAt: new Date(nowMs + 60_000).toISOString(),
  };

  const messagesMap: Record<string, Message[]> = {
    'ch-1': [...expiredMsgs, liveMsg],
  };
  const bulkChunks: string[][] = [];
  const emitted: Array<{ event: string; payload: unknown }> = [];

  const service = new ScheduledMessagesService({
    scheduledMessages: [],
    servers: [],
    messages: messagesMap,
    saveScheduledMessages: () => {},
    saveChannelMessageUpsert: () => {},
    saveChannelMessagesBulkDelete: (_ch, _kept, ids) => bulkChunks.push(ids),
    emitToChannelAudience: (_ch, _srv, event, payload) => emitted.push({ event, payload }),
  });

  const purged = service.sweepExpiredMessages(nowMs);
  assert.equal(purged, 105);
  assert.equal(messagesMap['ch-1'].length, 1);
  assert.equal(messagesMap['ch-1'][0].id, 'live-1');
  assert.deepEqual(
    bulkChunks.map((c) => c.length),
    [100, 5]
  );
  assert.equal(emitted.filter((e) => e.event === 'message_deleted').length, 105);
});

test('POST /api/client-errors redacts PII/tokens and logs sanitized summary', async () => {
  const app = express();
  app.use(express.json());
  const auditEntries: Array<{ action: string; details: string }> = [];

  registerHealthAndPushRoutes(app, {
    systemConfig: {} as unknown as SystemConfig,
    buildRuntimeMetrics: () => ({
      uptimeSeconds: 10,
      onlineUsers: 1,
      serverCount: 1,
      activeVoiceRooms: 0,
      memoryRssMb: 10,
      memoryHeapUsedMb: 5,
      pendingStorageWrites: 0,
      storageEngine: 'memory',
      livekitEnabled: false,
      pushSubscriptionCount: 0,
    }),
    getSystemStats: () => ({} as unknown as SystemStats),
    getPushSubscriptions: () => [],
    setPushSubscriptions: () => {},
    savePushSubscriptions: () => {},
    getVapidKeys: () => ({ publicKey: '', privateKeyPem: '', subject: '' } as VapidKeys),
    verifySessionTokenWithMeta: () => null,
    getAccount: () => undefined,
    isMasterRequest: () => false,
    addAuditLog: (action, details) => auditEntries.push({ action, details }),
  });

  const server = app.listen(0);
  try {
    const addr = server.address() as { port: number };
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/client-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Failure for user@example.com with Bearer secretToken12345678',
        stack: 'Error at foo\n  at bar.ts:10:2',
        component: 'ChatArea',
        version: '1.7.0',
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as { ok: boolean };
    assert.equal(json.ok, true);
    assert.equal(auditEntries.length, 1);
    assert.equal(auditEntries[0].action, 'ISTEMCI_HATA_RAPORU');
    assert.ok(!auditEntries[0].details.includes('user@example.com'));
    assert.ok(!auditEntries[0].details.includes('secretToken12345678'));
    assert.ok(auditEntries[0].details.includes('[REDACTED]'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
