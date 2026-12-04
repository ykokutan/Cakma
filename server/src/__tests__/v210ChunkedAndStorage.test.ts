import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { buildAwsSigV4Headers, resolveEffectiveMediaS3Config } from '../utils/s3BackupUploader.js';

describe('v2.1.0 S3/R2 env config & SigV4 headers', () => {
  const prevEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it('activates S3/R2 offload automatically from environment variables', () => {
    process.env.S3_ENDPOINT = 'https://r2.example.cloudflarestorage.com/';
    process.env.S3_BUCKET = '/cakma-media/';
    process.env.S3_REGION = 'auto';
    process.env.S3_ACCESS_KEY_ID = 'AKIA_TEST_KEY';
    process.env.S3_SECRET_ACCESS_KEY = 'SECRET_TEST_KEY';
    process.env.S3_PUBLIC_URL = 'https://cdn.example.com/';

    const cfg = resolveEffectiveMediaS3Config(null);
    assert.equal(cfg.enabled, true);
    assert.equal(cfg.endpoint, 'https://r2.example.cloudflarestorage.com');
    assert.equal(cfg.bucket, 'cakma-media');
    assert.equal(cfg.region, 'auto');
    assert.equal(cfg.publicBaseUrl, 'https://cdn.example.com');
  });

  it('produces valid AWS4-HMAC-SHA256 authorization headers', () => {
    const hdrs = buildAwsSigV4Headers({
      method: 'PUT',
      url: new URL('https://s3.example.com/bucket/uploads/test.bin'),
      region: 'auto',
      service: 's3',
      accessKeyId: 'AKID',
      secretAccessKey: 'SECRET',
      payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      now: new Date('2026-12-04T10:00:00Z'),
    });
    assert.ok(hdrs.Authorization.startsWith('AWS4-HMAC-SHA256 Credential=AKID/20261204/auto/s3/aws4_request'));
    assert.equal(hdrs['x-amz-date'], '20261204T100000Z');
  });
});
