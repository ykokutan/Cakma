import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import { registerOpenApiDocsRoutes } from '../features/openApiDocsRoutes.js';
import { registerBotsAndAutomationRoutes, hashBotToken } from '../features/botsAndAutomationRoutes.js';
import type { Message, RegisteredAccount, Server, ServerBot } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';

test('v4.0.2 Developer API (OpenAPI 3.1 + Interactive Bot Buttons)', async () => {
  const app = express();
  app.use(express.json());

  const servers: Server[] = [
    {
      id: 'srv-bot-1',
      name: 'Bot Sunucusu',
      icon: '🤖',
      ownerId: 'admin',
      channels: [{ id: 'ch-bot-1', name: 'bot-test', type: 'text', serverId: 'srv-bot-1' }],
      roles: [],
      members: [{ userId: 'u-1', username: 'alice', avatar: '👩', roleIds: [], joinedAt: '2026-01-01T00:00:00.000Z' }],
    },
  ];
  const messages: Record<string, Message[]> = {};
  const rawSecret = 'test_bot_secret_402';
  const bots: ServerBot[] = [
    {
      id: 'bot-1',
      serverId: 'srv-bot-1',
      name: 'HelperBot',
      avatar: '🤖',
      tokenHash: hashBotToken(rawSecret),
      tokenPrefix: 'bot-1.test...',
      events: ['message_create'],
      slashCommands: [],
      enabled: true,
      createdBy: 'admin',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const aliceAcc: RegisteredAccount = {
    id: 'u-1',
    username: 'alice',
    email: 'alice@example.com',
    password: 'x',
    avatar: '👩',
    role: 'user',
    createdAt: '2026-01-01T00:00:00.000Z',
    friends: [],
    walletBalance: 0,
  };

  registerOpenApiDocsRoutes(app, { getVersion: () => '4.0.2' });
  registerBotsAndAutomationRoutes(app, {
    servers,
    messages,
    bots,
    automations: [],
    activeUsers: new Map(),
    sanitizeText: (s) => s,
    checkServerPermission: () => true,
    verifySessionTokenWithMeta: (tok) => (tok === 'alice-tok' ? { username: 'alice', iat: Date.now() } : null),
    getAccount: (u) => (u === 'alice' ? aliceAcc : undefined),
    saveBots: () => {},
    saveAutomations: () => {},
    saveChannelMessageUpsert: () => {},
    emitToChannelAudience: () => {},
  });

  // Inject auth middleware fallback test helper for request test clarity
  void ((req: express.Request) => (req as AuthenticatedRequest).authUser);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as { port: number };
  const base = `http://127.0.0.1:${port}`;

  try {
    const specRes = await fetch(`${base}/api/openapi.json`);
    assert.equal(specRes.status, 200);
    const spec = (await specRes.json()) as { openapi: string; paths: Record<string, unknown> };
    assert.equal(spec.openapi, '3.1.0');
    assert.ok(spec.paths['/api/bots/interactions/click']);

    const docsRes = await fetch(`${base}/api/docs`);
    assert.equal(docsRes.status, 200);
    const docsHtml = await docsRes.text();
    assert.ok(docsHtml.includes('OpenAPI 3.1.0'));
    assert.ok(!docsHtml.includes('<script'));

    const botMsgRes = await fetch(`${base}/api/bot/v1/channels/ch-bot-1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bot bot-1.${rawSecret}`,
      },
      body: JSON.stringify({
        content: 'Onaylıyor musunuz?',
        components: [
          { customId: 'approve_ticket', label: 'Onayla', style: 'success' },
          { customId: 'deny_ticket', label: 'Reddet', style: 'danger' },
        ],
      }),
    });
    assert.equal(botMsgRes.status, 200);
    const botMsgJson = (await botMsgRes.json()) as { message: Message };
    assert.equal(botMsgJson.message.components?.length, 2);

    const clickRes = await fetch(`${base}/api/bots/interactions/click`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer alice-tok',
      },
      body: JSON.stringify({
        channelId: 'ch-bot-1',
        messageId: botMsgJson.message.id,
        customId: 'approve_ticket',
      }),
    });
    assert.equal(clickRes.status, 200);
    const clickJson = (await clickRes.json()) as { ok: boolean; acknowledged: boolean; customId: string };
    assert.equal(clickJson.ok, true);
    assert.equal(clickJson.acknowledged, true);
    assert.equal(clickJson.customId, 'approve_ticket');
    void crypto.randomBytes(1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
