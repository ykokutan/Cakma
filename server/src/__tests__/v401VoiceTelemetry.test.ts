import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {
  VoiceTelemetryStore,
  computeVoiceMos,
  registerVoiceTelemetryRoutes,
} from '../features/voiceTelemetryService.js';
import { formatPrometheusMetrics } from '../utils/telemetryHistory.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import type { RegisteredAccount } from '../types.js';

describe('v4.0.1 Voice MOS Telemetry & Prometheus Export', () => {
  it('computes ITU-T E-model MOS cleanly across healthy and degraded network inputs', () => {
    const pristine = computeVoiceMos({ rttMs: 18, jitterMs: 2, packetLossPct: 0 });
    assert.ok(pristine.mos >= 4.2);
    assert.equal(pristine.grade, 'excellent');

    const degraded = computeVoiceMos({ rttMs: 420, jitterMs: 45, packetLossPct: 12 });
    assert.ok(degraded.mos < 2.8);
    assert.equal(degraded.grade, 'poor');
  });

  it('records samples over HTTP, computes rolling summary, and exports Prometheus MOS gauges', async () => {
    const store = new VoiceTelemetryStore(50);
    const adminAcc: RegisteredAccount = {
      id: 'acc-admin',
      username: 'admin',
      email: 'admin@example.com',
      avatar: 'A',
      role: 'admin',
      adminTier: 'super_admin',
      password: 'x',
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
    registerVoiceTelemetryRoutes(app, {
      store,
      requireAuth: auth.requireAuth,
      requireAdminPermission: auth.requireAdminPermission,
    });

    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      const postRes = await fetch(`http://127.0.0.1:${port}/api/telemetry/voice-mos`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok-admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ rttMs: 24, jitterMs: 3, packetLossPct: 0.2, transport: 'sfu', channelId: 'voice-1' }),
      });
      assert.equal(postRes.status, 201);
      const postJson = (await postRes.json()) as { ok: boolean; mos: number; grade: string };
      assert.equal(postJson.ok, true);
      assert.ok(postJson.mos >= 4.0);

      const adminRes = await fetch(`http://127.0.0.1:${port}/api/admin/telemetry/voice-mos`, {
        headers: { Authorization: 'Bearer tok-admin' },
      });
      assert.equal(adminRes.status, 200);
      const adminJson = (await adminRes.json()) as {
        summary: { sampleCount: number; avgMos: number };
        recentSamples: Array<{ transport: string }>;
      };
      assert.equal(adminJson.summary.sampleCount, 1);
      assert.equal(adminJson.recentSamples[0].transport, 'sfu');

      const prom = formatPrometheusMetrics({
        uptimeSeconds: 100,
        onlineUsers: 5,
        serverCount: 1,
        activeVoiceRooms: 1,
        memoryRssMb: 120,
        memoryHeapUsedMb: 45,
        pendingStorageWrites: 0,
        pushSubscriptionCount: 0,
        voiceMosAverage: adminJson.summary.avgMos,
        voiceMosSamplesTotal: adminJson.summary.sampleCount,
      });
      assert.ok(prom.includes('cakma_voice_mos_average'));
      assert.ok(prom.includes('cakma_voice_mos_samples_total 1'));
    } finally {
      server.close();
    }
  });
});
