import { describe, expect, it } from 'vitest';
import {
  clearDraft,
  getDraft,
  getDraftsSnapshot,
  mergeSyncedDrafts,
  resetAllDrafts,
  setDraft,
} from '../channelDrafts';

describe('v2.2.0 Cross-Device Channel Draft Sync', () => {
  it('merges remote drafts without overwriting non-empty local active drafts', () => {
    resetAllDrafts();
    setDraft('ch-local', 'Yerel aktif taslak');
    const merged = mergeSyncedDrafts({
      'ch-local': 'Uzak cihaz taslağı (ezmemeli)',
      'ch-remote': 'Diğer cihazdan gelen taslak',
      'ch-empty': '   ',
    });

    expect(merged).toBe(1);
    expect(getDraft('ch-local')).toBe('Yerel aktif taslak');
    expect(getDraft('ch-remote')).toBe('Diğer cihazdan gelen taslak');
    expect(getDraft('ch-empty')).toBe('');

    const snap = getDraftsSnapshot();
    expect(Object.keys(snap).sort()).toEqual(['ch-local', 'ch-remote']);

    clearDraft('ch-local');
    expect(getDraft('ch-local')).toBe('');
    resetAllDrafts();
  });
});
