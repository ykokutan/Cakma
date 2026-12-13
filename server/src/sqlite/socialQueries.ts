import type { SocialPostRecord } from '../types.js';
import type { SqliteDatabaseLike } from './ftsUtils.js';

export function sqlSyncSocialPostsFts(db: SqliteDatabaseLike, posts: SocialPostRecord[]): void {
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('DELETE FROM social_posts_fts');
    db.exec('DELETE FROM social_posts');
    const insertPost = db.prepare(
      'INSERT OR REPLACE INTO social_posts (id, author_username, visibility, server_id, created_at, payload) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const insertFts = db.prepare(
      'INSERT INTO social_posts_fts (id, author, content, hashtags) VALUES (?, ?, ?, ?)'
    );
    for (const p of posts) {
      insertPost.run(
        p.id,
        p.authorUsername.toLowerCase(),
        p.visibility,
        p.serverId || null,
        p.createdAt,
        JSON.stringify(p)
      );
      insertFts.run(p.id, p.authorUsername, p.content, p.hashtags.join(' '));
    }
    db.exec('COMMIT');
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
  }
}

export function sqlSearchSocialPostsFts(db: SqliteDatabaseLike, rawQuery: string, limit = 80): string[] {
  const tokens = rawQuery
    .trim()
    .split(/\s+/)
    .map((tok) => tok.replace(/[^\p{L}\p{N}_#]/gu, '').replace(/^#/, ''))
    .filter(Boolean)
    .slice(0, 6);
  if (tokens.length === 0) return [];
  const ftsQuery = tokens.map((tok) => `"${tok}"*`).join(' AND ');
  try {
    const rows = db
      .prepare('SELECT id FROM social_posts_fts WHERE social_posts_fts MATCH ? LIMIT ?')
      .all(ftsQuery, Math.max(1, Math.min(200, limit))) as Array<{ id?: unknown }>;
    return rows.map((r) => String(r.id || '')).filter(Boolean);
  } catch {
    return [];
  }
}
