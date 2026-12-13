import type { Message } from '../types.js';

export interface FtsSearchHit {
  id: string;
  channelId: string;
  author: string;
  content: string;
}

export interface SqliteKvBackend {
  isActive(): boolean;
  get<T = unknown>(key: string): T | null;
  set(key: string, value: unknown): boolean;
  importLegacy?<T = unknown>(key: string, legacyFilePath: string): T | null;
}

export interface SqliteRunResult {
  changes?: number | bigint;
  lastInsertRowid?: number | bigint;
}

export interface SqliteStatementLike {
  run(...params: unknown[]): SqliteRunResult;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
}

export interface SqliteDatabaseLike {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatementLike;
  close(): void;
}

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    const msg = (err as { message: string }).message.trim();
    if (msg) return msg;
  }
  return fallback;
}

export const SQLITE_INIT_SCHEMA_SQL = `
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS kv_store (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    payload TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_messages_channel_seq ON messages(channel_id, seq);
  CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
    id UNINDEXED,
    channel_id UNINDEXED,
    author,
    content
  );
  CREATE TABLE IF NOT EXISTS read_cursors (
    username TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    last_message_id TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (username, channel_id)
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    type TEXT NOT NULL,
    timestamp TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS accounts_index (
    username_lower TEXT PRIMARY KEY,
    id TEXT NOT NULL,
    username TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL,
    is_banned INTEGER NOT NULL DEFAULT 0,
    wallet_balance REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS content_reports (
    id TEXT PRIMARY KEY,
    reporter_username TEXT NOT NULL,
    target_username TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    payload TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_content_reports_status ON content_reports(status, created_at DESC);
  CREATE TABLE IF NOT EXISTS payment_webhook_events (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    username TEXT NOT NULL,
    summary TEXT NOT NULL,
    processed_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_payment_webhooks_processed ON payment_webhook_events(processed_at DESC);
  CREATE TABLE IF NOT EXISTS servers_index (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner TEXT NOT NULL,
    category TEXT,
    is_discoverable INTEGER NOT NULL DEFAULT 0,
    member_count INTEGER NOT NULL DEFAULT 0,
    channel_count INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS channels_index (
    id TEXT PRIMARY KEY,
    server_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    category_id TEXT,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_channels_index_server ON channels_index(server_id);
  CREATE TABLE IF NOT EXISTS server_members_index (
    server_id TEXT NOT NULL,
    username TEXT NOT NULL,
    role_ids_json TEXT,
    joined_at TEXT,
    PRIMARY KEY (server_id, username)
  );
  CREATE INDEX IF NOT EXISTS idx_server_members_user ON server_members_index(username);
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS social_posts (
    id TEXT PRIMARY KEY,
    author_username TEXT NOT NULL,
    visibility TEXT NOT NULL,
    server_id TEXT,
    created_at TEXT NOT NULL,
    payload TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_social_posts_created ON social_posts(created_at DESC);
  CREATE VIRTUAL TABLE IF NOT EXISTS social_posts_fts USING fts5(
    id UNINDEXED,
    author,
    content,
    hashtags
  );
  CREATE TABLE IF NOT EXISTS social_comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    author_username TEXT NOT NULL,
    created_at TEXT NOT NULL,
    payload TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_social_comments_post ON social_comments(post_id, created_at ASC);
  CREATE TABLE IF NOT EXISTS social_follows (
    follower TEXT NOT NULL,
    following TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (follower, following)
  );
  CREATE INDEX IF NOT EXISTS idx_social_follows_following ON social_follows(following, status);
  CREATE TABLE IF NOT EXISTS social_stories (
    id TEXT PRIMARY KEY,
    author_username TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    payload TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_social_stories_expires ON social_stories(expires_at DESC);
  CREATE TABLE IF NOT EXISTS social_tips (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    from_username TEXT NOT NULL,
    to_username TEXT NOT NULL,
    amount_try REAL NOT NULL,
    created_at TEXT NOT NULL
  );
`;

const CODE_LANG_ALIASES: Record<string, string[]> = {
  ts: ['ts', 'typescript'],
  typescript: ['ts', 'typescript'],
  js: ['js', 'javascript'],
  javascript: ['js', 'javascript'],
  py: ['py', 'python'],
  python: ['py', 'python'],
  cs: ['cs', 'csharp'],
  csharp: ['cs', 'csharp'],
  sh: ['sh', 'bash', 'shell'],
  bash: ['sh', 'bash', 'shell'],
  cpp: ['cpp', 'c++'],
  yml: ['yml', 'yaml'],
  yaml: ['yml', 'yaml'],
};

/**
 * Builds the searchable FTS5 document combining message body, attachment names/extensions,
 * media flags (has_video / has_audio / has_image), LFG/forum metadata, and fenced code languages.
 */
export function buildMessageFtsDocument(
  msg: Partial<Pick<Message, 'content' | 'attachments' | 'forumPost' | 'lfg' | 'transcript'>>
): string {
  const parts: string[] = [];
  const rawContent = String(msg.content || '');
  if (rawContent.trim()) parts.push(rawContent);
  if (typeof msg.transcript === 'string' && msg.transcript.trim()) parts.push(msg.transcript.trim());

  const codeBlockRe = /```([a-zA-Z0-9_+-]*)\s*[\r\n][\s\S]*?```/g;
  let hasCode = false;
  let match: RegExpExecArray | null;
  while ((match = codeBlockRe.exec(rawContent)) !== null) {
    hasCode = true;
    const rawLang = (match[1] || '').trim().toLowerCase().replace(/[^a-z0-9_+-]/g, '');
    if (rawLang) {
      const variants = CODE_LANG_ALIASES[rawLang] || [rawLang];
      for (const v of variants) {
        parts.push(`lang_${v.replace(/[^a-z0-9_]/g, '')}`);
      }
    }
  }
  if (hasCode) parts.push('has_code');

  if (Array.isArray(msg.attachments)) {
    for (const att of msg.attachments) {
      if (!att) continue;
      const name = String(att.e2ee?.origName || att.name || '').trim();
      if (name) {
        parts.push(name);
        const dotIdx = name.lastIndexOf('.');
        if (dotIdx > 0 && dotIdx < name.length - 1) {
          const ext = name.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
          if (ext) parts.push(`ext_${ext}`);
        }
      }
      const mime = String(att.e2ee?.origType || att.type || '').toLowerCase();
      if (mime.startsWith('image/')) parts.push('has_image');
      if (mime.startsWith('video/')) parts.push('has_video');
      if (mime.startsWith('audio/')) parts.push('has_audio');
    }
  }

  if (msg.forumPost?.title) {
    parts.push(msg.forumPost.title);
    if (Array.isArray(msg.forumPost.tags) && msg.forumPost.tags.length > 0) {
      parts.push(msg.forumPost.tags.join(' '));
    }
  }

  if (msg.lfg) {
    parts.push(msg.lfg.game, msg.lfg.title);
    if (msg.lfg.rankOrNote) parts.push(msg.lfg.rankOrNote);
  }

  return parts.join(' ').trim();
}
