import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collectProtectedMediaUrls, collectReferencedMediaUrls } from '../utils/uploadCleaner.js';
import { SqliteStore } from '../sqliteStore.js';
import { ScheduledMessagesService } from '../features/scheduledMessagesService.js';
import type { Message, RegisteredAccount, Server } from '../types.js';

function makeMsg(id: string, channelId: string, text: string, extra?: Partial<Message>): Message {
  return {
    id,
    channelId,
    serverId: 'srv-1',
    author: { id: 'u-1', username: 'Ali', avatar: '😎' },
    content: text,
    timestamp: '10:00',
    reactions: {},
    isPinned: false,
    ...extra,
  };
}

test('collectReferencedMediaUrls and collectProtectedMediaUrls protect wiki/kanban, avatars, icons, emojis, and pinned attachments', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-v182-media-'));
  try {
    fs.writeFileSync(
      path.join(tmpDir, 'events.json'),
      JSON.stringify([{ id: 'ev-1', cover: '/uploads/event-banner.png' }]),
      'utf-8'
    );

    const accounts = new Map<string, RegisteredAccount>([
      [
        'ali',
        {
          id: 'u-1',
          username: 'Ali',
          email: 'ali@example.com',
          password: 'x',
          role: 'user',
          avatar: '/uploads/avatar-ali.png',
          bannerImage: '/uploads/banner-ali.jpg',
          walletBalance: 0,
          friends: [],
          createdAt: new Date().toISOString(),
        },
      ],
    ]);

    const servers: Server[] = [
      {
        id: 'srv-1',
        name: 'Test',
        icon: '/uploads/srv-icon.png',
        bannerImage: '/uploads/srv-banner.png',
        ownerId: 'u-1',
        members: [],
        roles: [],
        customEmojis: [{ id: 'e1', name: 'clap', url: '/uploads/emoji-clap.webp' }],
        channels: [
          {
            id: 'ch-wiki',
            name: 'wiki',
            type: 'wiki',
            serverId: 'srv-1',
            wikiPages: [
              {
                id: 'wp-1',
                title: 'Docs',
                slug: 'docs',
                content: '![diagram](/uploads/wiki-diagram.png)',
                updatedAt: '2026-11-29T00:00:00Z',
                updatedBy: 'Ali',
                revisions: [],
              },
            ],
          },
          {
            id: 'ch-kanban',
            name: 'board',
            type: 'kanban',
            serverId: 'srv-1',
            kanbanCards: [
              {
                id: 'kc-1',
                title: 'Task ![img](/uploads/kanban-card.png)',
                description: 'Details https://example.com/uploads/kanban-desc.jpg',
                columnId: 'todo',
                position: 0,
                createdBy: 'Ali',
                updatedAt: '2026-11-29T00:00:00Z',
              },
            ],
          },
        ],
      },
    ];

    const messagesMap: Record<string, Message[]> = {
      'ch-text': [
        makeMsg('m-pinned', 'ch-text', 'look', {
          isPinned: true,
          attachments: [{ id: 'a1', name: 'pinned.pdf', size: 10, type: 'application/pdf', url: '/uploads/pinned-doc.pdf' }],
        }),
        makeMsg('m-regular', 'ch-text', 'temp', {
          isPinned: false,
          attachments: [{ id: 'a2', name: 'temp.png', size: 10, type: 'image/png', url: '/uploads/temp-chat.png' }],
        }),
      ],
    };

    const refs = collectReferencedMediaUrls({ dataDir: tmpDir, messagesMap, accounts, servers });
    assert.ok(refs.has('wiki-diagram.png'));
    assert.ok(refs.has('kanban-card.png'));
    assert.ok(refs.has('kanban-desc.jpg'));
    assert.ok(refs.has('event-banner.png'));
    assert.ok(refs.has('temp-chat.png'));

    const protectedSet = collectProtectedMediaUrls({
      accounts,
      servers,
      messagesMap,
      extraProtectedUrls: ['/uploads/sql-pinned.mp3'],
    });
    assert.ok(protectedSet.has('avatar-ali.png'));
    assert.ok(protectedSet.has('banner-ali.jpg'));
    assert.ok(protectedSet.has('srv-icon.png'));
    assert.ok(protectedSet.has('srv-banner.png'));
    assert.ok(protectedSet.has('emoji-clap.webp'));
    assert.ok(protectedSet.has('wiki-diagram.png'));
    assert.ok(protectedSet.has('kanban-card.png'));
    assert.ok(protectedSet.has('pinned-doc.pdf'));
    assert.ok(protectedSet.has('sql-pinned.mp3'));
    assert.equal(protectedSet.has('temp-chat.png'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SqliteStore preserves messages beyond recent window on deleteLastNChannelMessages, counts accurately, finds pinned URLs, and sweeps expired rows', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-v182-sql-'));
  const store = new SqliteStore(tmpDir);
  const ok = await store.init();
  assert.equal(ok, true);

  try {
    const channelId = 'ch-big';
    const pastIso = new Date(Date.now() - 120_000).toISOString();
    for (let i = 1; i <= 10; i++) {
      const msg = makeMsg(`m-${i}`, channelId, `Mesaj ${i}`, {
        isPinned: i === 2,
        expiresAt: i === 1 ? pastIso : undefined,
        attachments:
          i === 2
            ? [{ id: 'att-pin', name: 'keep.png', size: 12, type: 'image/png', url: '/uploads/pin-sql-2.png' }]
            : undefined,
      });
      store.upsertMessage(channelId, msg);
    }

    assert.equal(store.getChannelMessageCount(channelId), 10);
    assert.ok(store.getPinnedAttachmentUrls().includes('/uploads/pin-sql-2.png'));

    // Simulate RAM holding only last 4 messages (recentLimit = 4) while purging last 2
    const purgeRes = store.deleteLastNChannelMessages(channelId, 2, 4);
    assert.deepEqual(purgeRes.deletedIds, ['m-10', 'm-9']);
    assert.equal(purgeRes.remainingRecent.map((m) => m.id).join(','), 'm-5,m-6,m-7,m-8');
    // Older messages (m-1..m-4) MUST still exist in SQLite!
    assert.equal(store.getChannelMessageCount(channelId), 8);
    assert.equal(store.getMessageById('m-2')?.message.isPinned, true);

    // Sweep expired messages even when RAM map doesn't have m-1 loaded
    const messagesMap: Record<string, Message[]> = {
      [channelId]: purgeRes.remainingRecent,
    };
    const deletedEvents: string[] = [];
    const svc = new ScheduledMessagesService({
      scheduledMessages: [],
      servers: [],
      messages: messagesMap,
      saveScheduledMessages: () => {},
      saveChannelMessageUpsert: () => {},
      sweepExpiredSqliteMessages: (nowMs) => store.sweepExpiredMessages(nowMs),
      emitToChannelAudience: (_chId, _srvId, event, payload: unknown) => {
        if (event === 'message_deleted') {
          const msgId = (payload as { messageId?: string } | undefined)?.messageId;
          if (msgId) deletedEvents.push(msgId);
        }
      },
    });
    const purgedCount = svc.sweepExpiredMessages(Date.now());
    assert.equal(purgedCount, 1);
    assert.deepEqual(deletedEvents, ['m-1']);
    assert.equal(store.getChannelMessageCount(channelId), 7);
    assert.equal(store.getMessageById('m-1'), null);
  } finally {
    store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
