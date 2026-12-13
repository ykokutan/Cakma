import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import {
  createDedicatedCorsMiddleware,
  registerDedicatedHttpMiddleware,
  registerDedicatedHttpRoutes,
} from '../app/httpRoutes.js';
import { DedicatedAntiRaidTracker, DEFAULT_DEDICATED_ANTI_RAID } from '../parityHelpers.js';
import type { DedicatedServerContext } from '../types.js';
import { createLogger, redactSensitive } from '../utils/logger.js';

function makeTestContext(io: SocketIOServer): DedicatedServerContext {
  const registeredAccounts = new Map();
  const pendingDedicatedFriendRequests = new Map();
  const connectedUsers = new Map();
  let antiRaid = { ...DEFAULT_DEDICATED_ANTI_RAID };
  let lockdownUntil: number | null = null;

  return {
    io,
    config: {
      serverId: 'ded-test-1',
      serverName: 'Test Dedicated',
      licenseKey: 'TEST-LICENSE-KEY-0001',
    },
    license: {
      licensee: 'Test Owner',
      maxSlots: 25,
      tier: 'Pro',
      expiresAt: 'lifetime',
      issuedAt: '2026-01-01T00:00:00Z',
    },
    port: 0,
    startTime: Date.now(),
    dedicatedServerId: 'ded-test-1',
    masterServerUrl: 'http://127.0.0.1:4000',
    uploadsDir: path.join(os.tmpdir(), 'cakma-ded-test-uploads'),
    dedicatedSessionSecret: 'test-secret',
    registeredAccounts,
    pendingDedicatedFriendRequests,
    serverChannels: [{ id: 'ch-1', name: 'genel', type: 'text', serverId: 'dedicated-server-root' }],
    serverCategories: [],
    dedicatedWebhooks: [],
    dedicatedScheduledMessages: [],
    serverNicknames: {},
    messages: { 'ch-1': [{ id: 'm-1', content: 'merhaba' }] },
    connectedUsers,
    antiRaidTracker: new DedicatedAntiRaidTracker(),
    getAntiRaidConfig: () => antiRaid,
    setAntiRaidConfig: (cfg) => {
      antiRaid = cfg;
    },
    getRaidLockdownUntil: () => lockdownUntil,
    setRaidLockdownUntil: (until) => {
      lockdownUntil = until;
    },
    isLicenseRevoked: () => false,
    isShuttingDown: () => false,
    shutdownDueToLicenseRevocation: () => {},
    persistDedicatedState: () => {},
    buildDedicatedServerPayload: () => ({ id: 'dedicated-server-root', name: 'Test Dedicated' }),
    getActiveDedicatedMessagesSnapshot: () => ({}),
    getDedicatedFriendsData: () => ({ friends: [], incomingRequests: [], outgoingRequests: [] }),
    generateDedicatedToken: () => 'tok',
    verifyDedicatedToken: () => null,
    extractDedicatedToken: () => null,
    dedicatedWatchRooms: new Map(),
    dedicatedStreamThumbnails: new Map(),
    dedicatedMiniGames: new Map(),
    dedicatedDrawGuessRooms: new Map(),
    dedicatedTriviaRooms: new Map(),
    dedicatedWordChainRooms: new Map(),
    dedicatedTournaments: new Map(),
  };
}

describe('dedicated-server structured logger & HTTP routes', () => {
  it('emits structured JSON logs, enforces LOG_LEVEL, and redacts secrets & circular refs', () => {
    const lines: Array<{ level: string; line: string }> = [];
    const log = createLogger({
      format: 'json',
      level: 'warn',
      sink: (level, line) => lines.push({ level, line }),
    });

    log.debug('ignored-debug');
    log.info('ignored-info');
    log.warn('rate-limit-warning', { password: 'secret-value', nested: { token: 'abc' } });

    assert.equal(lines.length, 1);
    const parsed = JSON.parse(lines[0].line) as {
      level: string;
      msg: string;
      password: string;
      nested: { token: string };
    };
    assert.equal(parsed.level, 'warn');
    assert.equal(parsed.msg, 'rate-limit-warning');
    assert.equal(parsed.password, '[REDACTED]');
    assert.equal(parsed.nested.token, '[REDACTED]');

    const cyclic: Record<string, unknown> = { secret: '123' };
    cyclic.self = cyclic;
    const redacted = redactSensitive(cyclic) as Record<string, unknown>;
    assert.equal(redacted.secret, '[REDACTED]');
    assert.equal(redacted.self, '[Circular]');
  });

  it('serves security headers, telemetry endpoint, and standardized Zod VALIDATION_ERROR', async () => {
    const app = express();
    const server = http.createServer(app);
    const io = new SocketIOServer(server);
    const ctx = makeTestContext(io);
    const corsDelegate = createDedicatedCorsMiddleware(ctx.config, ctx.masterServerUrl);
    registerDedicatedHttpMiddleware(app, corsDelegate);
    registerDedicatedHttpRoutes(app, ctx);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const telRes = await fetch(`${baseUrl}/api/dedicated/telemetry`);
      assert.equal(telRes.status, 200);
      assert.equal(telRes.headers.get('x-frame-options'), 'DENY');
      const telBody = (await telRes.json()) as {
        ok: boolean;
        version: string;
        totalChannels: number;
        totalMessages: number;
      };
      assert.equal(telBody.ok, true);
      assert.match(telBody.version, /^\d+\.\d+\.\d+$/);
      assert.equal(telBody.totalChannels, 1);
      assert.equal(telBody.totalMessages, 1);

      const badTranslate = await fetch(`${baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: '' }),
      });
      assert.equal(badTranslate.status, 400);
      const errBody = (await badTranslate.json()) as { ok: boolean; code: string };
      assert.equal(errBody.ok, false);
      assert.equal(errBody.code, 'VALIDATION_ERROR');
    } finally {
      await new Promise<void>((resolve) => io.close(() => resolve()));
    }
  });
});
