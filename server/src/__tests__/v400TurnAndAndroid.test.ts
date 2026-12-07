import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  buildIceServersResponse,
  generateCoturnHmacCredentials,
  registerRtcTurnRoutes,
} from '../features/rtcTurnService.js';
import {
  DEFAULT_ANDROID_APP_LINK_SHA256,
  FcmTokenStore,
  buildAssetLinksStatement,
  createGoogleOAuthJwtAssertion,
  registerAndroidPushAndLinksRoutes,
} from '../features/androidPushAndLinksService.js';
import { computeSystemReadiness } from '../features/adminOperationsService.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import type { SystemConfig } from '../storage.js';
import type { RegisteredAccount } from '../types.js';

describe('v4.0.0 Time-Limited HMAC TURN & Android FCM / App Links', () => {
  it('generates RFC 5389 / coturn use-auth-secret HMAC-SHA1 TURN credentials accurately', () => {
    const res = generateCoturnHmacCredentials({
      turnUrl: 'turn:turn.example.com:3478',
      sharedSecret: 'super-coturn-secret',
      username: 'ahmet test!',
      ttlSeconds: 3600,
      nowSec: 1_796_560_000,
    });
    assert.equal(res.username, '1796563600:ahmet_test_');
    const expectedCred = crypto
      .createHmac('sha1', 'super-coturn-secret')
      .update('1796563600:ahmet_test_')
      .digest('base64');
    assert.equal(res.credential, expectedCred);

    const icePayload = buildIceServersResponse(
      { turnUrl: 'turn:turn.example.com:3478', turnSecret: 'super-coturn-secret', turnCredentialTtlSeconds: 1800 },
      {},
      'alice',
      1_796_560_000
    );
    assert.equal(icePayload.mode, 'hmac-turn');
    assert.equal(icePayload.ttlSeconds, 1800);
    assert.equal(icePayload.iceServers.length, 3);
    assert.equal(icePayload.iceServers[2].username, '1796561800:alice');
  });

  it('reports HMAC TURN readiness pass when turnUrl and turnSecret are configured', () => {
    const report = computeSystemReadiness(
      {
        registrationEnabled: true,
        maintenanceMode: false,
        maxMessageLength: 2000,
        defaultSlowmodeSeconds: 0,
        maxUploadSizeMb: 5,
        requireStrongPasswords: false,
        sfuEnabled: false,
        turnUrl: 'turn:turn.example.com:3478',
        turnSecret: 'secret123',
      } as SystemConfig,
      { storageEngine: 'sqlite-wal', adminsWithout2faCount: 0 }
    );
    const turnCheck = report.checks.find((c) => c.id === 'turn');
    assert.equal(turnCheck?.status, 'pass');
    assert.match(turnCheck?.detail || '', /HMAC-SHA1/);
  });

  it('signs valid RS256 Google OAuth JWT assertions for FCM HTTP v1 and builds assetlinks.json', () => {
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const jwt = createGoogleOAuthJwtAssertion({
      clientEmail: 'fcm@cakma.iam.gserviceaccount.com',
      privateKeyPem: String(privateKey),
      nowSec: 1_796_560_000,
    });
    const parts = jwt.split('.');
    assert.equal(parts.length, 3);
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as {
      iss: string;
      scope: string;
    };
    assert.equal(payload.iss, 'fcm@cakma.iam.gserviceaccount.com');
    assert.match(payload.scope, /firebase\.messaging/);

    const links = buildAssetLinksStatement();
    assert.equal(links[0].target.package_name, 'com.cakma.app');
    assert.equal(links[0].target.sha256_cert_fingerprints[0], DEFAULT_ANDROID_APP_LINK_SHA256);
  });

  it('serves /api/rtc/ice-servers, /.well-known/assetlinks.json, and FCM token registration lifecycle', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-turn-fcm-test-'));
    const fcmStore = new FcmTokenStore(path.join(tmpDir, 'fcm_tokens.json'));
    const accounts = new Map<string, RegisteredAccount>([
      ['alice', { id: 'u1', username: 'alice', role: 'user' } as RegisteredAccount],
    ]);

    const cfg: SystemConfig = {
      registrationEnabled: true,
      maintenanceMode: false,
      maxMessageLength: 2000,
      defaultSlowmodeSeconds: 0,
      maxUploadSizeMb: 5,
      requireStrongPasswords: false,
      turnUrl: 'turn:turn.example.com:3478',
      turnSecret: 'secret-key-xyz',
      turnCredentialTtlSeconds: 900,
    };

    const app = express();
    app.use(express.json());
    const auth = createAuthMiddlewares({
      verifySessionTokenWithMeta: (tok) => (tok === 'alice-tok' ? { username: 'alice', iat: Date.now() } : null),
      getAccount: (u) => accounts.get(u),
    });

    registerRtcTurnRoutes(app, {
      requireAuth: auth.requireAuth,
      getSystemConfig: () => cfg,
    });
    registerAndroidPushAndLinksRoutes(app, {
      store: fcmStore,
      requireAuth: auth.requireAuth,
      requireAdminPermission: auth.requireAdminPermission,
      getSystemConfig: () => cfg,
      addAuditLog: () => {},
    });

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Port bind failed');
      const base = `http://127.0.0.1:${addr.port}`;

      const linksRes = await fetch(`${base}/.well-known/assetlinks.json`);
      assert.equal(linksRes.status, 200);
      const links = (await linksRes.json()) as Array<{ target: { package_name: string } }>;
      assert.equal(links[0].target.package_name, 'com.cakma.app');

      const iceRes = await fetch(`${base}/api/rtc/ice-servers`, {
        headers: { Authorization: 'Bearer alice-tok' },
      });
      assert.equal(iceRes.status, 200);
      const iceJson = (await iceRes.json()) as { mode: string; ttlSeconds: number };
      assert.equal(iceJson.mode, 'hmac-turn');
      assert.equal(iceJson.ttlSeconds, 900);

      const regRes = await fetch(`${base}/api/push/fcm/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer alice-tok',
        },
        body: JSON.stringify({ token: 'fcm-token-android-device-123456', platform: 'android' }),
      });
      assert.equal(regRes.status, 201);
      assert.equal(fcmStore.getTokensForUser('alice').length, 1);

      const delRes = await fetch(`${base}/api/push/fcm/register`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer alice-tok',
        },
        body: JSON.stringify({ token: 'fcm-token-android-device-123456' }),
      });
      assert.equal(delRes.status, 200);
      assert.equal(fcmStore.getTokensForUser('alice').length, 0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
