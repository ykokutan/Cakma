import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import {
  authLoginSocketSchema,
  authRegisterSocketSchema,
  formatZodError,
  licenseRevokedWebhookSchema,
  parseWithZod,
  paymentCheckoutHttpSchema,
  sendMessageSocketSchema,
  validateBody,
  validateSocketPayload,
  webhookInboundBodySchema,
} from '../validation';

test('Zod REST validateBody middleware passes valid payload and normalizes req.body', () => {
  const middleware = validateBody(paymentCheckoutHttpSchema);
  const req = {
    body: {
      packageId: '  pro_monthly  ',
      provider: 'iyzico',
      durationDays: 30,
      customerEmail: 'buyer@example.com',
    },
  } as unknown as Request;

  let statusCode = 200;
  let jsonPayload: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: unknown) {
      jsonPayload = body;
      return this;
    },
  } as unknown as Response;

  let nextCalled = false;
  const next: NextFunction = () => {
    nextCalled = true;
  };

  middleware(req, res, next);
  assert.equal(nextCalled, true);
  assert.equal(statusCode, 200);
  assert.equal(jsonPayload, null);
  assert.equal((req.body as { packageId: string }).packageId, 'pro_monthly');
});

test('Zod REST validateBody returns standardized HTTP 400 VALIDATION_ERROR on invalid body', () => {
  const middleware = validateBody(webhookInboundBodySchema);
  const req = { body: { content: '   ' } } as unknown as Request;

  let statusCode = 200;
  let jsonPayload: { ok?: boolean; code?: string; error?: string; details?: unknown } = {};
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: unknown) {
      jsonPayload = body as typeof jsonPayload;
      return this;
    },
  } as unknown as Response;

  let nextCalled = false;
  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(statusCode, 400);
  assert.equal(jsonPayload.ok, false);
  assert.equal(jsonPayload.code, 'VALIDATION_ERROR');
  assert.equal(typeof jsonPayload.error, 'string');
  assert.ok(jsonPayload.details);
});

test('Zod Socket payload validation rejects oversized or invalid payloads with VALIDATION_ERROR', () => {
  const captured: {
    ack: Record<string, unknown> | null;
    err: Record<string, unknown> | null;
  } = { ack: null, err: null };

  const invalidRegister = validateSocketPayload(
    authRegisterSocketSchema,
    { username: 'a', email: 'not-an-email', password: '123' },
    (res) => {
      captured.ack = res as Record<string, unknown>;
    },
    (err) => {
      captured.err = err as unknown as Record<string, unknown>;
    }
  );

  assert.equal(invalidRegister, null);
  assert.equal(captured.ack?.ok, false);
  assert.equal(captured.ack?.success, false);
  assert.equal(captured.ack?.code, 'VALIDATION_ERROR');
  assert.equal(captured.err?.code, 'VALIDATION_ERROR');

  const validMsg = validateSocketPayload(sendMessageSocketSchema, {
    channelId: 'ch-1',
    content: 'Merhaba dünya',
    expiresInSeconds: 60,
  });
  assert.deepEqual(validMsg, {
    channelId: 'ch-1',
    content: 'Merhaba dünya',
    expiresInSeconds: 60,
  });

  const invalidLogin = parseWithZod(authLoginSocketSchema, { usernameOrEmail: '', password: '' });
  assert.equal(invalidLogin.ok, false);

  const validLicenseHook = parseWithZod(licenseRevokedWebhookSchema, {
    licenseKey: 'CAKMA-1234-5678',
  });
  assert.equal(validLicenseHook.ok, true);

  const errResult = authLoginSocketSchema.safeParse({});
  assert.equal(errResult.success, false);
  if (!errResult.success) {
    const formatted = formatZodError(errResult.error);
    assert.equal(formatted.code, 'VALIDATION_ERROR');
  }
});
