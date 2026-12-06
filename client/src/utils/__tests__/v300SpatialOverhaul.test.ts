import { describe, expect, it } from 'vitest';
import type { Server } from '../../types';
import {
  computeServerOverviewDiff,
  extractServerBaselineSnapshot,
} from '../serverSettingsDiff';

function makeServer(): Server {
  return {
    id: 'srv-test',
    name: 'Deneme Sunucusu',
    icon: '🎮',
    ownerId: 'usr-1',
    roles: [],
    members: [],
    channels: [{ id: 'ch-1', name: 'genel', type: 'text', serverId: 'srv-test' }],
    category: 'gaming',
    tags: ['fps'],
    bitrateKbps: 128,
    sfuMode: 'auto',
    isPublic: true,
    verificationLevel: 'low',
    autoModEnabled: true,
  };
}

describe('v3.0.0 Spatial Glass 2.0 Helpers', () => {
  it('computes clean field-level server overview diffs and masks data-url images', () => {
    const srv = makeServer();
    const base = extractServerBaselineSnapshot(srv, 'from-blue-600 via-indigo-600 to-purple-600');
    expect(computeServerOverviewDiff(base, base)).toEqual([]);

    const updated = {
      ...base,
      name: 'Yeni Sunucu',
      bitrateKbps: 256,
      tags: ['fps', 'valorant'],
      bannerImage: 'data:image/png;base64,AAA',
    };
    const diffs = computeServerOverviewDiff(base, updated);
    expect(diffs.map((d) => d.key)).toEqual(['name', 'bannerImage', 'tags', 'bitrateKbps']);
    expect(diffs.find((d) => d.key === 'bannerImage')?.after).toBe('(özel görsel)');
  });
});
