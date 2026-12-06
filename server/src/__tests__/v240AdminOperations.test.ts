import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  ConfigRevisionStore,
  computeConfigChanges,
  computeSystemReadiness,
  maskSensitiveConfigValue,
  registerAdminOperationsRoutes,
} from '../features/adminOperationsService.js';
import {
  hasAdminPermission,
  resolveAdminTier,
} from '../utils/adminPermissions.js';
import type { SystemConfig } from '../storage.js';
import type { RegisteredAccount } from '../types.js';

function makeBaseSystemConfig(overrides: Partial<SystemConfig> = {}): SystemConfig {
  return {
    registrationEnabled: true,
    inviteOnlyRegistration: false,
    defaultWalletBalance: 100,
    maxAccountsPerIpPerDay: 3,
    maintenanceMode: false,
    maintenanceMessage: 'Bakım',
    maxMessageLength: 2000,
    defaultSlowmodeSeconds: 0,
    maxUploadSizeMb: 5,
    requireStrongPasswords: false,
    requireAdmin2FA: false,
    maxLoginAttempts: 5,
    loginLockoutMinutes: 15,
    globalBlockLinks: false,
    globalBannedWords: [],
    autoBackupEnabled: false,
    autoBackupIntervalHours: 24,
    maxBackupsToKeep: 7,
    smtpHost: '',
    smtpPort: 587,
    smtpPass: 'initial-smtp-secret',
    livekitUrl: '',
    livekitApiKey: '',
    livekitApiSecret: '',
    turnUrl: '',
    sfuEnabled: false,
    ...overrides,
  };
}

describe('v2.4.0 Admin Operations, RBAC & Revisions', () => {
  it('resolves legacy admin accounts to super_admin and enforces 3-tier permissions', () => {
    const legacyAdmin = { role: 'admin' } as RegisteredAccount;
    const superAdmin = { role: 'admin', adminTier: 'super_admin' } as RegisteredAccount;
    const operator = { role: 'admin', adminTier: 'operator' } as RegisteredAccount;
    const moderator = { role: 'admin', adminTier: 'moderator' } as RegisteredAccount;
    const regularUser = { role: 'user', adminTier: 'super_admin' } as RegisteredAccount;

    assert.equal(resolveAdminTier(legacyAdmin), 'super_admin');
    assert.equal(resolveAdminTier(regularUser), null);

    assert.equal(hasAdminPermission(legacyAdmin, 'manage_system_config'), true);
    assert.equal(hasAdminPermission(superAdmin, 'manage_users_roles'), true);

    assert.equal(hasAdminPermission(operator, 'view_overview'), true);
    assert.equal(hasAdminPermission(operator, 'manage_servers'), true);
    assert.equal(hasAdminPermission(operator, 'manage_infrastructure'), true);
    assert.equal(hasAdminPermission(operator, 'manage_system_config'), false);
    assert.equal(hasAdminPermission(operator, 'manage_users_roles'), false);

    assert.equal(hasAdminPermission(moderator, 'manage_users_moderation'), true);
    assert.equal(hasAdminPermission(moderator, 'manage_reports'), true);
    assert.equal(hasAdminPermission(moderator, 'view_audit_logs'), true);
    assert.equal(hasAdminPermission(moderator, 'manage_servers'), false);
    assert.equal(hasAdminPermission(moderator, 'manage_backups'), false);
    assert.equal(hasAdminPermission(regularUser, 'view_overview'), false);
  });

  it('masks sensitive keys in config diffs and revision summaries and supports rollback', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-revs-'));
    try {
      const store = new ConfigRevisionStore(path.join(tmpDir, 'revisions.json'), 15);
      const prev = makeBaseSystemConfig({ maxUploadSizeMb: 5, smtpPass: 'old-secret' });
      const next = makeBaseSystemConfig({ maxUploadSizeMb: 25, smtpPass: 'new-secret-999' });

      assert.equal(maskSensitiveConfigValue('smtpPass', 'new-secret-999'), '***');
      assert.equal(maskSensitiveConfigValue('livekitApiKey', 'LK12345'), '***');
      assert.equal(maskSensitiveConfigValue('maxUploadSizeMb', 25), '25');

      const diff = computeConfigChanges(prev, next);
      assert.equal(diff.length, 2);
      const smtpDiff = diff.find((d) => d.key === 'smtpPass');
      assert.ok(smtpDiff);
      assert.equal(smtpDiff.before, '***');
      assert.equal(smtpDiff.after, '***');

      const rev1 = store.recordRevision({ author: 'root', prevConfig: prev, nextConfig: next });
      assert.ok(rev1);
      assert.equal(rev1.changes.find((c) => c.key === 'smtpPass')?.after, '***');

      const rev1Snapshot = store.getRevisionSnapshot(rev1.id);
      assert.ok(rev1Snapshot);
      assert.equal(rev1Snapshot.maxUploadSizeMb, 25);

      // Record more than maxRevisions (15) to verify capping
      let rolling = next;
      let targetRollbackId = rev1.id;
      for (let i = 0; i < 18; i += 1) {
        const updated = makeBaseSystemConfig({ ...rolling, maxMessageLength: 2000 + i + 1 });
        const recorded = store.recordRevision({ author: 'root', prevConfig: rolling, nextConfig: updated });
        if (i === 5 && recorded) targetRollbackId = recorded.id;
        rolling = updated;
      }
      const listed = store.listRevisions();
      assert.equal(listed.length, 15);
      // Oldest rev1 was evicted when maxRevisions=15 was exceeded
      assert.equal(store.getRevisionSnapshot(rev1.id), null);

      const targetSnap = store.getRevisionSnapshot(targetRollbackId);
      assert.ok(targetSnap);
      assert.equal(targetSnap.maxMessageLength, 2006);

      // Verify Express endpoints for readiness + revisions + rollback
      let currentCfg = makeBaseSystemConfig({ ...rolling });
      const app = express();
      app.use(express.json());
      registerAdminOperationsRoutes(app, {
        requireAdminPermission: () => (req, _res, nextFn) => {
          (req as unknown as { authUser: { username: string } }).authUser = { username: 'e2e_admin' };
          nextFn();
        },
        revisionStore: store,
        getSystemConfig: () => currentCfg,
        setSystemConfig: (c) => {
          currentCfg = c;
        },
        saveSystemConfig: () => {},
        getStorageEngineInfo: () => ({ engine: 'sqlite' }),
        getAdminsWithout2faCount: () => 0,
        getAuditLogs: () => [],
        addAuditLog: () => {},
        emitToAdmins: () => {},
      });

      const server = app.listen(0);
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      try {
        const readyRes = await fetch(`http://127.0.0.1:${port}/api/admin/readiness`);
        assert.equal(readyRes.status, 200);
        const readyData = (await readyRes.json()) as { ok: boolean; report: { score: number; checks: unknown[] } };
        assert.equal(readyData.ok, true);
        assert.ok(readyData.report.checks.length >= 7);

        const rbRes = await fetch(`http://127.0.0.1:${port}/api/admin/config-revisions/${targetRollbackId}/rollback`, {
          method: 'POST',
        });
        assert.equal(rbRes.status, 200);
        assert.equal(currentCfg.maxMessageLength, 2006);
      } finally {
        server.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('computes system readiness warnings and critical failures accurately', () => {
    const brokenSfuCfg = makeBaseSystemConfig({
      sfuEnabled: true,
      livekitUrl: '',
      requireAdmin2FA: true,
      maintenanceMode: true,
    });
    const report = computeSystemReadiness(brokenSfuCfg, {
      storageEngine: 'sqlite',
      adminsWithout2faCount: 1,
    });
    assert.equal(report.status, 'critical');
    const lkCheck = report.checks.find((c) => c.id === 'livekit');
    assert.equal(lkCheck?.status, 'fail');
    assert.equal(lkCheck?.targetSection, 'media');

    const envBackedCfg = makeBaseSystemConfig({
      sfuEnabled: true,
      livekitUrl: '',
      livekitApiKey: 'lk_configured',
      livekitApiSecret: 'sec_configured',
    });
    const defaultUrlReport = computeSystemReadiness(envBackedCfg, {
      storageEngine: 'sqlite',
      adminsWithout2faCount: 0,
    });
    const defaultUrlLk = defaultUrlReport.checks.find((c) => c.id === 'livekit');
    assert.equal(defaultUrlLk?.status, 'pass');
    assert.ok(defaultUrlLk?.detail.includes('http://127.0.0.1:7880'));

    const ctxReport = computeSystemReadiness(makeBaseSystemConfig({ sfuEnabled: true }), {
      storageEngine: 'sqlite',
      adminsWithout2faCount: 0,
      effectiveLiveKit: {
        enabled: true,
        url: 'http://127.0.0.1:7880',
        apiKey: 'lk_env',
        apiSecret: 'sec_env',
      },
      effectiveTurnUrl: 'turn:turn.example.com:3478',
    });
    assert.equal(ctxReport.checks.find((c) => c.id === 'livekit')?.status, 'pass');
    assert.equal(ctxReport.checks.find((c) => c.id === 'turn')?.status, 'pass');
  });
});
