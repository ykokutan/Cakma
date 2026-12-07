import fs from 'fs';
import path from 'path';
import type { AuditLog, ContentReport, RegisteredAccount } from '../types.js';
import { extractErrorMessage, type SqliteDatabaseLike } from './ftsUtils.js';

export function sqlImportAuditLogs(db: SqliteDatabaseLike, entries: AuditLog[]): number {
  if (!Array.isArray(entries) || entries.length === 0) return 0;
  let inserted = 0;
  try {
    db.exec('BEGIN');
    const stmt = db.prepare(
      'INSERT OR IGNORE INTO audit_logs (id, action, details, type, timestamp) VALUES (?, ?, ?, ?, ?)'
    );
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (!e?.id) continue;
      const info = stmt.run(e.id, e.action, e.details, e.type || 'info', e.timestamp || '');
      if (info && Number(info.changes) > 0) inserted += 1;
    }
    db.exec('COMMIT');
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
  }
  return inserted;
}

export function sqlSyncAccountsIndex(db: SqliteDatabaseLike, accounts: Map<string, RegisteredAccount>): number {
  if (!accounts || accounts.size === 0) return 0;
  const nowIso = new Date().toISOString();
  let count = 0;
  try {
    db.exec('BEGIN');
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO accounts_index
        (username_lower, id, username, email, role, is_banned, wallet_balance, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const [unameLower, acc] of accounts.entries()) {
      stmt.run(
        unameLower,
        acc.id,
        acc.username,
        acc.email || '',
        acc.role || 'user',
        acc.isBanned ? 1 : 0,
        Number(acc.walletBalance) || 0,
        acc.createdAt || nowIso,
        nowIso
      );
      count += 1;
    }
    db.exec('COMMIT');
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
  }
  return count;
}

export function sqlListAccountSummaries(
  db: SqliteDatabaseLike,
  limit = 500
): Array<{
  id: string;
  username: string;
  email: string;
  role: string;
  isBanned: boolean;
  walletBalance: number;
}> {
  try {
    const rows = db
      .prepare(
        'SELECT id, username, email, role, is_banned as isBanned, wallet_balance as walletBalance FROM accounts_index ORDER BY username_lower ASC LIMIT ?'
      )
      .all(Math.min(Math.max(limit, 1), 2000)) as unknown as Array<{
      id: string;
      username: string;
      email: string;
      role: string;
      isBanned: number;
      walletBalance: number;
    }>;
    return (Array.isArray(rows) ? rows : []).map((r) => ({
      id: String(r.id),
      username: String(r.username),
      email: String(r.email || ''),
      role: String(r.role || 'user'),
      isBanned: Boolean(r.isBanned),
      walletBalance: Number(r.walletBalance) || 0,
    }));
  } catch {
    return [];
  }
}

export function sqlSyncContentReports(db: SqliteDatabaseLike, reports: ContentReport[]): number {
  if (!Array.isArray(reports)) return 0;
  let count = 0;
  try {
    db.exec('BEGIN');
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO content_reports
        (id, reporter_username, target_username, reason, status, created_at, payload)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const r of reports) {
      if (!r?.id) continue;
      stmt.run(r.id, r.reporterUsername, r.targetUsername, r.reason, r.status, r.createdAt, JSON.stringify(r));
      count += 1;
    }
    db.exec('COMMIT');
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
  }
  return count;
}

export function sqlSyncServersRelational(
  db: SqliteDatabaseLike,
  serversList: Array<{
    id: string;
    name: string;
    owner?: string;
    category?: string;
    isDiscoverable?: boolean;
    channels?: Array<{ id: string; name: string; type?: string; categoryId?: string | null }>;
    members?: Array<{ username: string; roleIds?: string[]; joinedAt?: string }>;
  }>
): { servers: number; channels: number; members: number } {
  const now = Date.now();
  let totalChannels = 0;
  let totalMembers = 0;
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('DELETE FROM server_members_index; DELETE FROM channels_index; DELETE FROM servers_index;');

    const insertServer = db.prepare(
      `INSERT INTO servers_index
        (id, name, owner, category, is_discoverable, member_count, channel_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertChannel = db.prepare(
      `INSERT INTO channels_index
        (id, server_id, name, type, category_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insertMember = db.prepare(
      `INSERT OR REPLACE INTO server_members_index
        (server_id, username, role_ids_json, joined_at)
       VALUES (?, ?, ?, ?)`
    );

    for (const srv of serversList || []) {
      if (!srv?.id) continue;
      const channels = Array.isArray(srv.channels) ? srv.channels : [];
      const members = Array.isArray(srv.members) ? srv.members : [];
      insertServer.run(
        srv.id,
        srv.name || 'Sunucu',
        srv.owner || '',
        srv.category || null,
        srv.isDiscoverable ? 1 : 0,
        members.length,
        channels.length,
        now
      );
      for (const ch of channels) {
        if (!ch?.id) continue;
        insertChannel.run(ch.id, srv.id, ch.name || 'genel', ch.type || 'text', ch.categoryId || null, now);
        totalChannels++;
      }
      for (const mem of members) {
        if (!mem?.username) continue;
        insertMember.run(
          srv.id,
          mem.username,
          JSON.stringify(Array.isArray(mem.roleIds) ? mem.roleIds : []),
          mem.joinedAt || null
        );
        totalMembers++;
      }
    }
    db.exec('COMMIT');
    return { servers: (serversList || []).length, channels: totalChannels, members: totalMembers };
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {}
    return { servers: 0, channels: 0, members: 0 };
  }
}

export function sqlBackupToFile(
  db: SqliteDatabaseLike,
  destPath: string
): { ok: boolean; bytes?: number; error?: string } {
  try {
    const dir = path.dirname(destPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
    const escaped = destPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
    const st = fs.statSync(destPath);
    return { ok: true, bytes: st.size };
  } catch (err: unknown) {
    return { ok: false, error: extractErrorMessage(err, 'SQLite yedekleme başarısız.') };
  }
}

export function sqlCreateSnapshotBackup(
  db: SqliteDatabaseLike,
  targetFilePath: string
): { ok: boolean; path?: string; sizeBytes?: number; error?: string } {
  try {
    const resolved = path.resolve(targetFilePath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
    const escapedSqlPath = resolved.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedSqlPath}'`);
    const sizeBytes = fs.existsSync(resolved) ? fs.statSync(resolved).size : 0;
    return { ok: true, path: resolved, sizeBytes };
  } catch (err: unknown) {
    return { ok: false, error: extractErrorMessage(err, 'SQLite yedek oluşturulamadı.') };
  }
}
