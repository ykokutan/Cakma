import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  VoiceStreamMetadataStore,
  pruneAndListChannelThumbnails,
  STREAM_THUMBNAIL_TTL_MS,
} from '../features/voiceStreamThumbnails.js';
import { buildDeterministicMeetingNotes } from '../features/summaryRoutes.js';
import { findDueEventAutoStarts } from '../features/cloudSyncAndEvents.js';
import { validateZeroKnowledgeVaultEnvelope } from '../features/e2eePairingRoutes.js';
import {
  evaluateAutomationRules,
  doesRuleMatchConditions,
  isSafeAutomationRegex,
} from '../features/botsAndAutomationRoutes.js';
import {
  TelemetryHistoryStore,
  formatPrometheusMetrics,
} from '../utils/telemetryHistory.js';
import type { Server, ServerAutomationRule } from '../types.js';

function makeTestServer(overrides?: Partial<Server>): Server {
  return {
    id: 'srv-1',
    name: 'Test Sunucusu',
    ownerId: 'ownerUser',
    members: [
      { userId: 'u1', username: 'alice', avatar: '👩', roleIds: ['r-verified'], joinedAt: '2026-01-01T00:00:00Z' },
      { userId: 'u2', username: 'bob', avatar: '👨', roleIds: [], joinedAt: '2026-11-28T00:00:00Z' },
    ],
    roles: [
      { id: 'r-default', name: 'Üye', color: '#999', permissions: ['send_messages'], isDefault: true, position: 0 },
      { id: 'r-verified', name: 'Doğrulanmış', color: '#0af', permissions: ['send_messages'], position: 1 },
      { id: 'r-admin', name: 'Yönetici', color: '#f00', permissions: ['manage_server', 'ban_members'], position: 99 },
    ],
    channels: [
      { id: 'ch-genel', serverId: 'srv-1', name: 'genel', type: 'text' },
      { id: 'ch-destek', serverId: 'srv-1', name: 'destek', type: 'text' },
      { id: 'ch-ses', serverId: 'srv-1', name: 'Genel Ses', type: 'voice' },
    ],
    ...overrides,
  };
}

test('VoiceStreamMetadataStore & pruneAndListChannelThumbnails enforce TTL and channel scoping', () => {
  const store = new VoiceStreamMetadataStore();
  const now = 1_000_000;
  store.thumbnails.set('s1', {
    userId: 's1',
    username: 'alice',
    channelId: 'ch-ses',
    dataUrl: 'data:image/jpeg;base64,abc',
    updatedAt: now - 1000,
  });
  store.thumbnails.set('s2', {
    userId: 's2',
    username: 'bob',
    channelId: 'ch-ses',
    dataUrl: 'data:image/jpeg;base64,old',
    updatedAt: now - STREAM_THUMBNAIL_TTL_MS - 500,
  });
  store.thumbnails.set('s3', {
    userId: 's3',
    username: 'charlie',
    channelId: 'ch-other',
    dataUrl: 'data:image/jpeg;base64,other',
    updatedAt: now,
  });

  const active = pruneAndListChannelThumbnails(store.thumbnails, 'ch-ses', now);
  assert.equal(active.length, 1);
  assert.equal(active[0].username, 'alice');
  assert.equal(store.thumbnails.has('s2'), false);
  store.clearUser('s1');
  assert.equal(pruneAndListChannelThumbnails(store.thumbnails, 'ch-ses', now).length, 0);
});

test('buildDeterministicMeetingNotes extracts action items and highlights cleanly', () => {
  const md = buildDeterministicMeetingNotes(
    'Bugün yeni sürüm planlandı. Ahmet testleri hazırlamalı. Yarın deploy kararı verildi.',
    'Geliştirme Odası',
    ['ahmet', 'mehmet']
  );
  assert.ok(md.includes('Geliştirme Odası'));
  assert.ok(md.includes('ahmet, mehmet'));
  assert.ok(md.includes('Aksiyon Maddeleri'));
  assert.ok(md.includes('Önemli Noktalar'));
  assert.ok(md.includes('- [ ] '));
});

test('findDueEventAutoStarts selects only unstarted linked events within active start window', () => {
  const now = Date.parse('2026-11-29T12:00:00.000Z');
  const due = findDueEventAutoStarts(
    {
      'srv-1': [
        {
          id: 'e1',
          serverId: 'srv-1',
          title: 'Turnuva',
          description: '',
          scheduledAt: '2026-11-29T11:58:00.000Z',
          createdBy: 'ownerUser',
          attendees: [],
          createdAt: '2026-11-28T10:00:00.000Z',
          channelId: 'ch-ses',
          autoStartStage: true,
        },
        {
          id: 'e2',
          serverId: 'srv-1',
          title: 'Zaten Başladı',
          description: '',
          scheduledAt: '2026-11-29T11:58:00.000Z',
          startedAt: '2026-11-29T11:58:05.000Z',
          createdBy: 'ownerUser',
          attendees: [],
          createdAt: '2026-11-28T10:00:00.000Z',
          channelId: 'ch-ses',
          autoStartStage: true,
        },
        {
          id: 'e3',
          serverId: 'srv-1',
          title: 'Gelecek',
          description: '',
          scheduledAt: '2026-11-29T12:30:00.000Z',
          createdBy: 'ownerUser',
          attendees: [],
          createdAt: '2026-11-28T10:00:00.000Z',
          channelId: 'ch-ses',
          autoStartStage: true,
        },
      ],
    },
    now
  );
  assert.deepEqual(
    due.map((e) => e.id),
    ['e1']
  );
});

test('validateZeroKnowledgeVaultEnvelope accepts PBKDF2-AES-GCM envelope and rejects plaintext secrets', () => {
  const valid = JSON.stringify({
    format: 'cakma-e2ee-backup-v2',
    kdf: 'PBKDF2-SHA256',
    cipher: 'AES-256-GCM',
    salt: 'c2FsdA==',
    iv: 'aXY=',
    ciphertext: 'Y2lwaGVy',
  });
  assert.equal(validateZeroKnowledgeVaultEnvelope(valid).ok, true);

  const leaked = JSON.stringify({
    format: 'cakma-e2ee-backup-v2',
    kdf: 'PBKDF2-SHA256',
    cipher: 'AES-256-GCM',
    salt: 'c2FsdA==',
    iv: 'aXY=',
    ciphertext: 'Y2lwaGVy',
    privateKeyJwk: { d: 'secret' },
  });
  assert.equal(validateZeroKnowledgeVaultEnvelope(leaked).ok, false);
  assert.equal(validateZeroKnowledgeVaultEnvelope('{"format":"legacy"}').ok, false);
});

test('automation v2 evaluates conditions, ReDoS protection, new triggers, and multi-step chains', () => {
  assert.equal(isSafeAutomationRegex('^(reklam|spam)$'), true);
  assert.equal(isSafeAutomationRegex('(a+)+b'), false);

  const srv = makeTestServer();
  const now = Date.parse('2026-11-29T12:00:00.000Z');
  const rule: ServerAutomationRule = {
    id: 'rule-1',
    serverId: srv.id,
    name: 'Takviye Teşekkürü',
    enabled: true,
    triggerType: 'server_boosted',
    conditions: {
      requiredRoleId: 'r-verified',
      minAccountAgeDays: 7,
    },
    actionType: 'send_dm',
    actions: [
      { actionType: 'send_dm', noticeTemplate: 'Teşekkürler {user}!' },
      { actionType: 'send_channel_notice', noticeChannelId: 'ch-genel', noticeTemplate: '{user} boost yaptı!' },
      { actionType: 'trigger_webhook', webhookUrl: 'https://hooks.example.com/boost' },
    ],
    createdBy: 'ownerUser',
    createdAt: '2026-11-20T00:00:00Z',
  };

  const aliceMatches = doesRuleMatchConditions(
    rule,
    {
      type: 'server_boosted',
      server: srv,
      username: 'alice',
      accountCreatedAtIso: '2026-10-01T00:00:00.000Z',
    },
    now
  );
  assert.equal(aliceMatches, true);

  const bobMatches = doesRuleMatchConditions(
    rule,
    {
      type: 'server_boosted',
      server: srv,
      username: 'bob',
      accountCreatedAtIso: '2026-11-28T00:00:00.000Z',
    },
    now
  );
  assert.equal(bobMatches, false);

  const evalRes = evaluateAutomationRules(
    {
      type: 'server_boosted',
      server: srv,
      username: 'alice',
      accountCreatedAtIso: '2026-10-01T00:00:00.000Z',
      nowMs: now,
    },
    [rule],
    new Map()
  );
  assert.equal(evalRes.matchedRules.length, 1);
  assert.equal(evalRes.dmNotices.length, 1);
  assert.equal(evalRes.dmNotices[0].content, 'Teşekkürler alice!');
  assert.equal(evalRes.notices.length, 1);
  assert.equal(evalRes.webhookDispatches.length, 1);
});

test('TelemetryHistoryStore persists samples, slices ranges cleanly, and formats Prometheus metrics', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-telemetry-'));
  const filePath = path.join(tmpDir, 'telemetry.json');
  try {
    const store = new TelemetryHistoryStore(filePath);
    const now = Date.now();
    store.append({
      ts: now - 10 * 3600_000,
      memoryRssMb: 120,
      memoryHeapUsedMb: 60,
      cpuPercent: 12,
      onlineUsers: 5,
      activeVoiceRooms: 1,
      voiceParticipantsCount: 3,
      messagesPerMin: 8,
      eventLoopLagMs: 1.5,
      pendingStorageWrites: 0,
    });
    store.append({
      ts: now - 15 * 60_000,
      memoryRssMb: 130,
      memoryHeapUsedMb: 65,
      cpuPercent: 18,
      onlineUsers: 12,
      activeVoiceRooms: 2,
      voiceParticipantsCount: 6,
      messagesPerMin: 24,
      eventLoopLagMs: 2.1,
      pendingStorageWrites: 1,
    });

    assert.equal(store.queryRange('1h', now).length, 1);
    assert.equal(store.queryRange('24h', now).length, 2);

    const reloaded = new TelemetryHistoryStore(filePath);
    assert.equal(reloaded.size(), 2);

    const prom = formatPrometheusMetrics({
      uptimeSeconds: 3600,
      onlineUsers: 12,
      serverCount: 3,
      activeVoiceRooms: 2,
      voiceParticipantsCount: 6,
      memoryRssMb: 130,
      memoryHeapUsedMb: 65,
      pendingStorageWrites: 0,
      pushSubscriptionCount: 4,
      messagesPerMin: 24,
      eventLoopLagMs: 2.1,
    });
    assert.ok(prom.includes('# TYPE cakma_uptime_seconds gauge'));
    assert.ok(prom.includes('cakma_voice_participants 6'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
