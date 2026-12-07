import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { createLogger, createRequestIdMiddleware, redactSensitive } from '../utils/logger.js';

describe('v4.0.5 Structured JSON Logger & Request Correlation', () => {
  it('emits structured JSON when LOG_FORMAT=json and respects LOG_LEVEL filtering', () => {
    const prevFormat = process.env.LOG_FORMAT;
    const prevLevel = process.env.LOG_LEVEL;
    process.env.LOG_FORMAT = 'json';
    process.env.LOG_LEVEL = 'warn';

    const captured: Array<{ level: string; line: string }> = [];
    const log = createLogger({
      sink: (level, line) => captured.push({ level, line }),
    });

    try {
      log.debug('DEBUG_IGNORED', { step: 1 });
      log.info('INFO_IGNORED', { step: 2 });
      log.warn('WARN_EMITTED', { username: 'ali', token: 'secret-tok', password: 'pw' });
      log.error('ERR_EMITTED', { cookie: 'cakma_session=123', code: 'E_TEST' });

      assert.equal(captured.length, 2);
      const warnObj = JSON.parse(captured[0].line) as Record<string, unknown>;
      assert.equal(warnObj.level, 'warn');
      assert.equal(warnObj.msg, 'WARN_EMITTED');
      assert.equal(warnObj.username, 'ali');
      assert.equal(warnObj.token, '[REDACTED]');
      assert.equal(warnObj.password, '[REDACTED]');
      assert.ok(typeof warnObj.ts === 'string');

      const errObj = JSON.parse(captured[1].line) as Record<string, unknown>;
      assert.equal(errObj.level, 'error');
      assert.equal(errObj.cookie, '[REDACTED]');
      assert.equal(errObj.code, 'E_TEST');
    } finally {
      if (prevFormat === undefined) delete process.env.LOG_FORMAT;
      else process.env.LOG_FORMAT = prevFormat;
      if (prevLevel === undefined) delete process.env.LOG_LEVEL;
      else process.env.LOG_LEVEL = prevLevel;
    }
  });

  it('redacts nested secrets & handles circular references safely', () => {
    const nested: Record<string, unknown> = { okField: 'visible', authorization: 'Bearer abc' };
    nested.self = nested;
    const clean = redactSensitive(nested) as Record<string, unknown>;
    assert.equal(clean.okField, 'visible');
    assert.equal(clean.authorization, '[REDACTED]');
    assert.equal(clean.self, '[Circular]');
  });

  it('createRequestIdMiddleware preserves valid incoming X-Request-Id or generates UUID', () => {
    const mw = createRequestIdMiddleware();
    const headersMap = new Map<string, string>();
    const reqValid = { headers: { 'x-request-id': 'req-trace-1234' } } as unknown as Request & {
      requestId?: string;
    };
    const resValid = {
      setHeader(name: string, val: string) {
        headersMap.set(name.toLowerCase(), val);
      },
    } as unknown as Response;

    let next1 = false;
    mw(reqValid, resValid, () => {
      next1 = true;
    });
    assert.equal(next1, true);
    assert.equal(reqValid.requestId, 'req-trace-1234');
    assert.equal(headersMap.get('x-request-id'), 'req-trace-1234');

    const reqInvalid = { headers: { 'x-request-id': 'bad\nvalue' } } as unknown as Request & {
      requestId?: string;
    };
    headersMap.clear();
    let next2 = false;
    mw(reqInvalid, resValid, () => {
      next2 = true;
    });
    assert.equal(next2, true);
    assert.ok(reqInvalid.requestId && reqInvalid.requestId.length >= 16);
    assert.equal(headersMap.get('x-request-id'), reqInvalid.requestId);
  });
});
