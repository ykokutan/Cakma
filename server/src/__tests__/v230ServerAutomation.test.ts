import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSanitizedServerSnapshot,
  createServerFromSnapshot,
} from '../features/serverAutomationRoutes.js';
import { parseFeedXml, pollSingleFeedSubscription } from '../features/feedSubscriptionsService.js';
import { isHourWithinWindow, shouldAutoArchiveChannel } from '../features/channelScheduleService.js';
import type { Server } from '../types.js';

describe('v2.3.0 Server Snapshots, RSS Feeds & Channel Schedules', () => {
  it('sanitizes server snapshot export and imports a clean new server copy', () => {
    const mockSrv: Server = {
      id: 'srv-1',
      name: 'E-Spor Merkezi',
      icon: '🎮',
      ownerId: 'old-owner',
      bitrateKbps: 256,
      categories: [{ id: 'cat-1', name: 'Sohbet', position: 0 }],
      channels: [
        { id: 'ch-1', serverId: 'srv-1', name: 'genel', type: 'text', categoryId: 'cat-1', slowmodeSeconds: 5 },
        { id: 'ch-temp', serverId: 'srv-1', name: 'gecici', type: 'voice', isTemporary: true },
      ],
      roles: [
        { id: 'role-owner', name: 'Kurucu', color: '#f59e0b', position: 0, permissions: ['manage_server'] },
      ],
      members: [{ userId: 'old-owner', username: 'kurucu', avatar: '🎮', roleIds: ['role-owner'], joinedAt: '2026-01-01' }],
    };

    const snap = buildSanitizedServerSnapshot(mockSrv, '2026-12-04T00:00:00Z');
    assert.equal(snap.channels.length, 1); // temporary excluded
    assert.equal(snap.serverName, 'E-Spor Merkezi');

    const imported = createServerFromSnapshot(snap, { id: 'new-u1', username: 'yeni_sahip' });
    assert.ok(imported.server);
    assert.equal(imported.server?.ownerId, 'new-u1');
    assert.equal(imported.server?.channels[0].name, 'genel');
    assert.equal(imported.server?.channels[0].categoryId, imported.server?.categories?.[0].id);
  });

  it('parses RSS 2.0 and Atom XML and rejects localhost SSRF targets before fetching', async () => {
    const atom = `<?xml version="1.0"?><feed><entry><id>tag:gh:1</id><title>v2.3.0 Released</title><link href="https://github.com/org/repo/releases/tag/v2.3.0"/><updated>2026-12-04</updated></entry></feed>`;
    const atomItems = parseFeedXml(atom);
    assert.equal(atomItems.length, 1);
    assert.equal(atomItems[0].title, 'v2.3.0 Released');
    assert.equal(atomItems[0].link, 'https://github.com/org/repo/releases/tag/v2.3.0');

    const rss = `<rss><channel><item><guid>g1</guid><title>Haber 1</title><link>https://example.com/1</link></item></channel></rss>`;
    assert.equal(parseFeedXml(rss)[0].title, 'Haber 1');

    const blocked = await pollSingleFeedSubscription({
      id: 'f1',
      serverId: 's1',
      channelId: 'c1',
      url: 'http://127.0.0.1:8080/internal-rss',
      label: 'Local',
      createdBy: 'admin',
      createdAt: '2026-12-04',
    });
    assert.equal(blocked.ok, false);
  });

  it('evaluates overnight slowmode windows and auto-archive thresholds accurately', () => {
    assert.equal(isHourWithinWindow(23, 22, 6), true);
    assert.equal(isHourWithinWindow(3, 22, 6), true);
    assert.equal(isHourWithinWindow(12, 22, 6), false);

    const twoHoursMs = 2 * 3600 * 1000;
    assert.equal(shouldAutoArchiveChannel(1000, 1, 1000 + twoHoursMs), true);
    assert.equal(shouldAutoArchiveChannel(1000, 5, 1000 + twoHoursMs), false);
  });
});
