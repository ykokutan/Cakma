import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '../sqliteStore.js';
import {
  CreatorEconomyStore,
  registerCreatorEconomyRoutes,
} from '../features/creatorEconomyService.js';
import type { RegisteredAccount, Server } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';

test('v4.0.2 Creator Economy: paid VIP roles, platform fee split, and creator payouts', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-v402-econ-'));
  const sqlite = new SqliteStore(tmpDir);
  await sqlite.init();
  const store = new CreatorEconomyStore();
  store.attachKvBackend(sqlite.asKvBackend());

  const accounts = new Map<string, RegisteredAccount>([
    [
      'owner1',
      {
        id: 'u-owner1',
        username: 'owner1',
        email: 'owner1@example.com',
        password: 'x',
        avatar: '👑',
        role: 'admin',
        createdAt: '2026-01-01T00:00:00.000Z',
        friends: [],
        walletBalance: 0,
      },
    ],
    [
      'buyer1',
      {
        id: 'u-buyer1',
        username: 'buyer1',
        email: 'buyer1@example.com',
        password: 'x',
        avatar: '🧑',
        role: 'user',
        createdAt: '2026-01-01T00:00:00.000Z',
        friends: [],
        walletBalance: 250,
      },
    ],
  ]);

  const servers: Server[] = [
    {
      id: 'srv-vip-1',
      name: 'VIP Klan',
      icon: '⭐',
      ownerId: 'owner1',
      channels: [],
      roles: [
        { id: 'role-vip-gold', name: 'Altın VIP', color: '#f59e0b', permissions: ['send_messages'], position: 1 },
      ],
      members: [
        {
          userId: 'u-owner1',
          username: 'owner1',
          avatar: '👑',
          roleIds: [],
          joinedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    },
  ];

  const app = express();
  app.use(express.json());
  const requireAuth: express.RequestHandler = (req, res, next) => {
    const uname = String(req.headers['x-test-user'] || '').toLowerCase();
    const acc = accounts.get(uname);
    if (!acc) return res.status(401).json({ ok: false });
    (req as AuthenticatedRequest).authUser = {
      username: acc.username,
      role: acc.role,
      adminTier: acc.role === 'admin' ? 'super_admin' : null,
      account: acc,
    };
    next();
  };
  const requireAdminPerm = () => requireAuth;

  registerCreatorEconomyRoutes(app, {
    store,
    requireAuth,
    requireAdminPermission: requireAdminPerm,
    servers,
    registeredAccounts: accounts,
    saveAccounts: () => {},
    saveServers: () => {},
    emitToUserSockets: () => {},
    emitServerUpdated: () => {},
    addAuditLog: () => {},
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Owner creates VIP role offer
    const createRes = await fetch(`${baseUrl}/api/servers/srv-vip-1/vip-offers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': 'owner1' },
      body: JSON.stringify({
        roleId: 'role-vip-gold',
        priceTry: 100,
        durationDays: 30,
        description: 'Özel ses odaları',
      }),
    });
    assert.equal(createRes.status, 200);
    const created = (await createRes.json()) as { offer: { id: string } };
    assert.ok(created.offer.id);

    // 2. Buyer purchases VIP role -> debits ₺100, credits owner ₺90 (10% fee), assigns role
    const buyRes = await fetch(`${baseUrl}/api/servers/srv-vip-1/vip-offers/${created.offer.id}/purchase`, {
      method: 'POST',
      headers: { 'x-test-user': 'buyer1' },
    });
    assert.equal(buyRes.status, 200);
    const buyJson = (await buyRes.json()) as { walletBalance: number; purchase: { platformFeeTry: number; netTry: number } };
    assert.equal(buyJson.walletBalance, 150);
    assert.equal(buyJson.purchase.platformFeeTry, 10);
    assert.equal(buyJson.purchase.netTry, 90);
    const buyerMember = servers[0].members?.find((m) => m.username === 'buyer1');
    assert.ok(buyerMember?.roleIds.includes('role-vip-gold'));

    // 3. Owner requests payout of ₺50 -> balance drops to ₺40, then reject refunds back to ₺90
    const payoutRes = await fetch(`${baseUrl}/api/creator/payouts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': 'owner1' },
      body: JSON.stringify({ amountTry: 50, ibanOrNote: 'TR12 0000 0000 0000 1234' }),
    });
    assert.equal(payoutRes.status, 200);
    const payoutJson = (await payoutRes.json()) as { request: { id: string }; balanceTry: number };
    assert.equal(payoutJson.balanceTry, 40);

    const rejectRes = await fetch(`${baseUrl}/api/admin/creator/payouts/${payoutJson.request.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': 'owner1' },
      body: JSON.stringify({ decision: 'reject' }),
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(store.getBalance('owner1'), 90);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    sqlite.close();
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {}
  }
});
