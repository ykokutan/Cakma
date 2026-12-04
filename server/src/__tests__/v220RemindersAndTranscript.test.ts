import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectDueReminders,
  loadRemindersFromDisk,
  saveRemindersToDisk,
  type ReminderRecord,
} from '../features/remindersService.js';
import { buildMessageFtsDocument } from '../sqliteStore.js';
import { matchesServerSearchQuery, parseServerSearchQuery } from '../messageStore.js';
import type { Message } from '../types.js';

describe('v2.2.0 Server Reminders & Voice Transcript Search', () => {
  it('persists reminders to disk and partitions due reminders accurately', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-rem-'));
    try {
      const filePath = path.join(tmpDir, 'reminders.json');
      const items: ReminderRecord[] = [
        { id: 'r1', username: 'ali', text: 'Toplantı', triggerAt: 1_000, createdAt: 500 },
        { id: 'r2', username: 'ali', text: 'Kod review', triggerAt: 5_000, createdAt: 500 },
        { id: 'r3', username: 'veli', text: 'Eski', triggerAt: 200, createdAt: 100, delivered: true },
      ];
      saveRemindersToDisk(filePath, items);
      const loaded = loadRemindersFromDisk(filePath);
      assert.equal(loaded.length, 3);

      const { due, remaining } = collectDueReminders(loaded, 2_000);
      assert.equal(due.length, 1);
      assert.equal(due[0].id, 'r1');
      assert.equal(due[0].delivered, true);
      assert.equal(remaining.length, 1);
      assert.equal(remaining[0].id, 'r2');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('includes voice message transcript in both SQLite FTS document and fallback search', () => {
    const voiceMsg: Message = {
      id: 'm-voice-1',
      serverId: 'srv-1',
      channelId: 'ch-1',
      author: { id: 'u1', username: 'ayse', avatar: '🎙️' },
      content: '🎤 Sesli Mesaj',
      timestamp: '14:20',
      transcript: 'Yarın akşam saat sekizde turnuva antrenmanı var.',
    };

    const ftsDoc = buildMessageFtsDocument(voiceMsg);
    assert.ok(ftsDoc.includes('turnuva antrenmanı'));

    const parsedMatch = parseServerSearchQuery('turnuva');
    assert.equal(matchesServerSearchQuery(voiceMsg, parsedMatch), true);

    const parsedMiss = parseServerSearchQuery('alakasizkelime');
    assert.equal(matchesServerSearchQuery(voiceMsg, parsedMiss), false);
  });
});
