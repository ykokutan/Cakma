import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCollabPadUpdate,
  clampCollabPadContent,
  COLLAB_PAD_MAX_BYTES,
  getOrCreateCollabPad,
  sanitizeCollabPadLanguage,
  type CollabPadState,
} from '../features/collabPadHandlers.js';

describe('v2.3.0 Live Collaborative Code & Markdown Pad', () => {
  it('enforces language allowlist and clamps oversized payloads to 32 KB', () => {
    assert.equal(sanitizeCollabPadLanguage('typescript'), 'typescript');
    assert.equal(sanitizeCollabPadLanguage('bash'), 'markdown');

    const big = 'A'.repeat(COLLAB_PAD_MAX_BYTES + 2048);
    const clamped = clampCollabPadContent(big);
    assert.ok(Buffer.byteLength(clamped, 'utf-8') <= COLLAB_PAD_MAX_BYTES);
  });

  it('tracks incremental revisions and authors per channel cleanly', () => {
    const store = new Map<string, CollabPadState>();
    const initial = getOrCreateCollabPad(store, 'ch-1');
    assert.equal(initial.revision, 0);

    const rev1 = applyCollabPadUpdate(initial, { content: '# Plan', language: 'markdown' }, 'ali', '2026-01-01T00:00:00Z');
    assert.equal(rev1.revision, 1);
    assert.equal(rev1.updatedBy, 'ali');
    assert.equal(rev1.content, '# Plan');

    const rev2 = applyCollabPadUpdate(rev1, { language: 'python' }, 'veli', '2026-01-01T00:01:00Z');
    assert.equal(rev2.revision, 2);
    assert.equal(rev2.language, 'python');
    assert.equal(rev2.content, '# Plan');
  });
});
