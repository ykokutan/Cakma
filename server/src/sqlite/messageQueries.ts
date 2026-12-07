import type { Message } from '../types.js';
import { buildMessageFtsDocument, type FtsSearchHit, type SqliteDatabaseLike } from './ftsUtils.js';

export interface SeqState {
  nextSeq: number;
}

export function sqlUpsertMessage(db: SqliteDatabaseLike, seqState: SeqState, channelId: string, msg: Message): void {
  if (!msg?.id || !channelId) return;
  try {
    const serialized = JSON.stringify(msg);
    const existing = db.prepare('SELECT seq FROM messages WHERE id = ?').get(msg.id);
    if (existing) {
      db.prepare('UPDATE messages SET payload = ?, channel_id = ? WHERE id = ?').run(serialized, channelId, msg.id);
    } else {
      seqState.nextSeq += 1;
      db.prepare('INSERT INTO messages (id, channel_id, seq, payload) VALUES (?, ?, ?, ?)').run(
        msg.id,
        channelId,
        seqState.nextSeq,
        serialized
      );
    }
    sqlIndexMessage(db, channelId, msg);
  } catch {}
}

export function sqlDeleteMessagesBulk(db: SqliteDatabaseLike, ids: string[]): number {
  if (!Array.isArray(ids) || ids.length === 0) return 0;
  const unique = Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)));
  if (unique.length === 0) return 0;
  let deleted = 0;
  try {
    db.exec('BEGIN IMMEDIATE');
    const delMsg = db.prepare('DELETE FROM messages WHERE id = ?');
    const delFts = db.prepare('DELETE FROM messages_fts WHERE id = ?');
    for (const id of unique) {
      const info = delMsg.run(id);
      if (info && Number(info.changes) > 0) deleted += 1;
      delFts.run(id);
    }
    db.exec('COMMIT');
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
    return 0;
  }
  return deleted;
}

export function sqlLoadChannelRecentMessages(db: SqliteDatabaseLike, channelId: string, limit = 300): Message[] {
  if (!channelId) return [];
  const safeLimit = Math.min(Math.max(Number(limit) || 300, 1), 2000);
  try {
    const rows = db
      .prepare('SELECT payload FROM messages WHERE channel_id = ? ORDER BY seq DESC LIMIT ?')
      .all(channelId, safeLimit) as unknown as Array<{ payload: string }>;
    const parsed: Message[] = [];
    for (let i = rows.length - 1; i >= 0; i--) {
      try {
        parsed.push(JSON.parse(rows[i].payload) as Message);
      } catch {}
    }
    return parsed;
  } catch {
    return [];
  }
}

export function sqlDeleteLastNChannelMessages(
  db: SqliteDatabaseLike,
  channelId: string,
  count: number,
  recentLimit = 300
): { deletedIds: string[]; remainingRecent: Message[] } {
  if (!channelId || count <= 0) {
    return { deletedIds: [], remainingRecent: sqlLoadChannelRecentMessages(db, channelId, recentLimit) };
  }
  const safeCount = Math.min(Math.max(Math.floor(count), 1), 1000);
  try {
    const rows = db
      .prepare('SELECT id FROM messages WHERE channel_id = ? ORDER BY seq DESC LIMIT ?')
      .all(channelId, safeCount) as unknown as Array<{ id: string }>;
    const deletedIds = rows.map((r) => r.id).filter(Boolean);
    if (deletedIds.length > 0) {
      sqlDeleteMessagesBulk(db, deletedIds);
    }
    return {
      deletedIds,
      remainingRecent: sqlLoadChannelRecentMessages(db, channelId, recentLimit),
    };
  } catch {
    return { deletedIds: [], remainingRecent: [] };
  }
}

export function sqlSweepExpiredMessages(
  db: SqliteDatabaseLike,
  nowMs = Date.now()
): Array<{ channelId: string; message: Message }> {
  const expired: Array<{ channelId: string; message: Message }> = [];
  try {
    const rows = db
      .prepare('SELECT channel_id as channelId, payload FROM messages WHERE payload LIKE \'%"expiresAt"%\'')
      .all() as unknown as Array<{ channelId: string; payload: string }>;
    for (const row of rows) {
      try {
        const msg = JSON.parse(row.payload) as Message;
        if (!msg?.id || !msg.expiresAt) continue;
        const expMs = Date.parse(msg.expiresAt);
        if (Number.isFinite(expMs) && expMs <= nowMs) {
          expired.push({ channelId: row.channelId, message: msg });
        }
      } catch {}
    }
    if (expired.length > 0) {
      sqlDeleteMessagesBulk(db, expired.map((item) => item.message.id));
    }
  } catch {}
  return expired;
}

export function sqlReplaceChannelMessages(
  db: SqliteDatabaseLike,
  seqState: SeqState,
  channelId: string,
  list: Message[]
): void {
  if (!channelId) return;
  try {
    db.exec('BEGIN');
    db.prepare('DELETE FROM messages WHERE channel_id = ?').run(channelId);
    db.prepare('DELETE FROM messages_fts WHERE channel_id = ?').run(channelId);
    const insMsg = db.prepare('INSERT INTO messages (id, channel_id, seq, payload) VALUES (?, ?, ?, ?)');
    const insFts = db.prepare('INSERT INTO messages_fts (id, channel_id, author, content) VALUES (?, ?, ?, ?)');
    for (const msg of list || []) {
      if (!msg?.id) continue;
      seqState.nextSeq += 1;
      insMsg.run(msg.id, channelId, seqState.nextSeq, JSON.stringify(msg));
      const author = String(msg.author?.username || '');
      const content = buildMessageFtsDocument(msg);
      if (content || author.trim()) {
        insFts.run(msg.id, channelId, author, content);
      }
    }
    db.exec('COMMIT');
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
  }
}

export function sqlImportMessagesMap(
  db: SqliteDatabaseLike,
  seqState: SeqState,
  messagesMap: Record<string, Message[]>,
  clearExisting = false
): number {
  let imported = 0;
  try {
    db.exec('BEGIN');
    if (clearExisting) {
      db.exec('DELETE FROM messages');
      db.exec('DELETE FROM messages_fts');
      seqState.nextSeq = 0;
    }
    const insMsg = db.prepare('INSERT OR IGNORE INTO messages (id, channel_id, seq, payload) VALUES (?, ?, ?, ?)');
    const delFts = db.prepare('DELETE FROM messages_fts WHERE id = ?');
    const insFts = db.prepare('INSERT INTO messages_fts (id, channel_id, author, content) VALUES (?, ?, ?, ?)');
    for (const [channelId, list] of Object.entries(messagesMap || {})) {
      if (!Array.isArray(list)) continue;
      for (const msg of list) {
        if (!msg?.id) continue;
        seqState.nextSeq += 1;
        const info = insMsg.run(msg.id, channelId, seqState.nextSeq, JSON.stringify(msg));
        if (info && Number(info.changes) > 0) {
          imported++;
          const author = String(msg.author?.username || '');
          const content = buildMessageFtsDocument(msg);
          if (content || author.trim()) {
            delFts.run(msg.id);
            insFts.run(msg.id, channelId, author, content);
          }
        }
      }
    }
    db.exec('COMMIT');
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
  }
  return imported;
}

export function sqlLoadRecentMessagesPerChannel(
  db: SqliteDatabaseLike,
  limitPerChannel = 300
): Record<string, Message[]> {
  const limit = Math.min(Math.max(Number(limitPerChannel) || 300, 1), 2000);
  const out: Record<string, Message[]> = {};
  try {
    const channels = db.prepare('SELECT DISTINCT channel_id as channelId FROM messages').all() as unknown as Array<{
      channelId: string;
    }>;
    const selectStmt = db.prepare('SELECT payload FROM messages WHERE channel_id = ? ORDER BY seq DESC LIMIT ?');
    for (const ch of channels) {
      const rows = selectStmt.all(ch.channelId, limit) as unknown as Array<{ payload: string }>;
      const parsed: Message[] = [];
      for (let i = rows.length - 1; i >= 0; i--) {
        try {
          parsed.push(JSON.parse(rows[i].payload) as Message);
        } catch {}
      }
      out[ch.channelId] = parsed;
    }
  } catch {}
  return out;
}

export function sqlExportAllMessagesMap(db: SqliteDatabaseLike): Record<string, Message[]> {
  const out: Record<string, Message[]> = {};
  try {
    const rows = db.prepare('SELECT channel_id as channelId, payload FROM messages ORDER BY seq ASC').all() as unknown as Array<{
      channelId: string;
      payload: string;
    }>;
    for (const row of rows) {
      try {
        const msg = JSON.parse(row.payload) as Message;
        if (!out[row.channelId]) out[row.channelId] = [];
        out[row.channelId].push(msg);
      } catch {}
    }
  } catch {}
  return out;
}

export function sqlGetChannelMessagesPage(
  db: SqliteDatabaseLike,
  channelId: string,
  beforeId?: string,
  limit = 50
): { messages: Message[]; hasMore: boolean } {
  if (!channelId) return { messages: [], hasMore: false };
  const clampedLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  try {
    let rows: Array<{ payload: string }> = [];
    if (beforeId) {
      const anchor = db
        .prepare('SELECT seq FROM messages WHERE channel_id = ? AND id = ?')
        .get(channelId, beforeId) as { seq?: number } | undefined;
      if (!anchor || typeof anchor.seq !== 'number') return { messages: [], hasMore: false };
      rows = db
        .prepare('SELECT payload FROM messages WHERE channel_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?')
        .all(channelId, anchor.seq, clampedLimit + 1) as unknown as Array<{ payload: string }>;
    } else {
      rows = db
        .prepare('SELECT payload FROM messages WHERE channel_id = ? ORDER BY seq DESC LIMIT ?')
        .all(channelId, clampedLimit + 1) as unknown as Array<{ payload: string }>;
    }
    const hasMore = rows.length > clampedLimit;
    const slice = hasMore ? rows.slice(0, clampedLimit) : rows;
    const messages: Message[] = [];
    for (let i = slice.length - 1; i >= 0; i--) {
      try {
        messages.push(JSON.parse(slice[i].payload) as Message);
      } catch {}
    }
    return { messages, hasMore };
  } catch {
    return { messages: [], hasMore: false };
  }
}

export function sqlGetMessagesAround(
  db: SqliteDatabaseLike,
  channelId: string,
  messageId: string,
  radius = 25
): { messages: Message[]; hasMoreBefore: boolean; hasMoreAfter: boolean; found: boolean } {
  if (!channelId || !messageId) return { messages: [], hasMoreBefore: false, hasMoreAfter: false, found: false };
  const clampedRadius = Math.min(Math.max(Number(radius) || 25, 1), 100);
  try {
    const target = db
      .prepare('SELECT seq FROM messages WHERE channel_id = ? AND id = ?')
      .get(channelId, messageId) as { seq?: number } | undefined;
    if (!target || typeof target.seq !== 'number') {
      return { messages: [], hasMoreBefore: false, hasMoreAfter: false, found: false };
    }
    const beforeRows = db
      .prepare('SELECT payload FROM messages WHERE channel_id = ? AND seq <= ? ORDER BY seq DESC LIMIT ?')
      .all(channelId, target.seq, clampedRadius + 2) as unknown as Array<{ payload: string }>;
    const hasMoreBefore = beforeRows.length > clampedRadius + 1;
    const beforeSlice = hasMoreBefore ? beforeRows.slice(0, clampedRadius + 1) : beforeRows;
    const afterRows = db
      .prepare('SELECT payload FROM messages WHERE channel_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?')
      .all(channelId, target.seq, clampedRadius + 1) as unknown as Array<{ payload: string }>;
    const hasMoreAfter = afterRows.length > clampedRadius;
    const afterSlice = hasMoreAfter ? afterRows.slice(0, clampedRadius) : afterRows;
    const result: Message[] = [];
    for (let i = beforeSlice.length - 1; i >= 0; i--) {
      try {
        result.push(JSON.parse(beforeSlice[i].payload) as Message);
      } catch {}
    }
    for (const row of afterSlice) {
      try {
        result.push(JSON.parse(row.payload) as Message);
      } catch {}
    }
    return { messages: result, hasMoreBefore, hasMoreAfter, found: true };
  } catch {
    return { messages: [], hasMoreBefore: false, hasMoreAfter: false, found: false };
  }
}

export function sqlIndexMessage(
  db: SqliteDatabaseLike,
  channelId: string,
  msg: Pick<Message, 'id' | 'content' | 'author'> & Partial<Pick<Message, 'attachments' | 'forumPost' | 'lfg'>>
): void {
  if (!msg?.id) return;
  try {
    db.prepare('DELETE FROM messages_fts WHERE id = ?').run(msg.id);
    const author = String(msg.author?.username || '');
    const content = buildMessageFtsDocument(msg);
    if (content || author.trim()) {
      db.prepare('INSERT INTO messages_fts (id, channel_id, author, content) VALUES (?, ?, ?, ?)').run(
        msg.id,
        channelId,
        author,
        content
      );
    }
  } catch {}
}

export function sqlSyncAllMessages(db: SqliteDatabaseLike, messagesMap: Record<string, Message[]>): number {
  let count = 0;
  try {
    db.exec('BEGIN');
    db.exec('DELETE FROM messages_fts');
    const ins = db.prepare('INSERT INTO messages_fts (id, channel_id, author, content) VALUES (?, ?, ?, ?)');
    for (const [channelId, list] of Object.entries(messagesMap || {})) {
      if (!Array.isArray(list)) continue;
      for (const msg of list) {
        if (!msg?.id) continue;
        const author = String(msg.author?.username || '');
        const content = buildMessageFtsDocument(msg);
        if (content || author.trim()) {
          ins.run(msg.id, channelId, author, content);
          count++;
        }
      }
    }
    db.exec('COMMIT');
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
  }
  return count;
}

export function sqlSearchMessagesFts(db: SqliteDatabaseLike, query: string, limit = 50): FtsSearchHit[] {
  const rawParts = String(query || '').trim().split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (const part of rawParts) {
    const lower = part.toLowerCase();
    if (lower === 'has:code' || lower === 'has:kod') tokens.push('has_code');
    else if (lower === 'has:video') tokens.push('has_video');
    else if (lower === 'has:audio' || lower === 'has:ses' || lower === 'has:voice') tokens.push('has_audio');
    else if (lower === 'has:image' || lower === 'has:resim') tokens.push('has_image');
    else if (lower.startsWith('ext:')) {
      const ext = lower.slice(4).replace(/^\./, '').replace(/[^a-z0-9]/g, '');
      if (ext) tokens.push(`ext_${ext}`);
    } else if (lower.startsWith('lang:')) {
      const lang = lower.slice(5).replace(/[^a-z0-9_+-]/g, '');
      if (lang) tokens.push(`lang_${lang.replace(/[^a-z0-9_]/g, '')}`);
    } else if (lower.startsWith('from:')) {
      const user = lower.slice(5).replace(/^@/, '').replace(/[^\p{L}\p{N}_-]/gu, '');
      if (user) tokens.push(user);
    } else if (lower === 'has:file' || lower === 'has:dosya' || lower === 'has:link' || lower === 'is:pinned' || lower === 'is:sabit') {
      continue;
    } else {
      const clean = part.replace(/[^\p{L}\p{N}_-]/gu, '');
      if (clean) tokens.push(clean);
    }
    if (tokens.length >= 6) break;
  }
  if (tokens.length === 0) return [];
  const matchQuery = tokens.map((t) => `"${t}"*`).join(' AND ');
  try {
    const rows = db
      .prepare('SELECT id, channel_id as channelId, author, content FROM messages_fts WHERE messages_fts MATCH ? LIMIT ?')
      .all(matchQuery, Math.min(Math.max(limit, 1), 200));
    return Array.isArray(rows) ? (rows as unknown as FtsSearchHit[]) : [];
  } catch {
    return [];
  }
}

export function sqlExtractReferencedUrls(db: SqliteDatabaseLike, pinnedOnly: boolean): string[] {
  const out = new Set<string>();
  const urlRegex = /(?:\/api\/sounds\/|\/uploads\/)([a-zA-Z0-9._-]+)/g;
  const query = pinnedOnly
    ? 'SELECT payload FROM messages WHERE payload LIKE \'%"isPinned":true%\' AND (payload LIKE \'%/uploads/%\' OR payload LIKE \'%/api/sounds/%\')'
    : "SELECT payload FROM messages WHERE payload LIKE '%/uploads/%' OR payload LIKE '%/api/sounds/%'";
  try {
    const rows = db.prepare(query).all() as unknown as Array<{ payload?: string }>;
    for (const row of rows) {
      if (!row?.payload) continue;
      try {
        const msg = JSON.parse(row.payload) as Message;
        if (pinnedOnly && !msg?.isPinned) continue;
        if (Array.isArray(msg.attachments)) {
          for (const att of msg.attachments) {
            if (typeof att?.url === 'string' && att.url) out.add(att.url);
          }
        }
        if (typeof msg.content === 'string' && msg.content) {
          urlRegex.lastIndex = 0;
          let m: RegExpExecArray | null;
          while ((m = urlRegex.exec(msg.content)) !== null) {
            if (m[0]) out.add(m[0]);
          }
        }
      } catch {}
    }
  } catch {}
  return Array.from(out);
}
