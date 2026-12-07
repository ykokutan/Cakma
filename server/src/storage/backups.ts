import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Message } from '../types.js';
import { DATA_DIR, ensureDataDir, safeWriteJson, sqliteStore } from './engine.js';
import { saveMessages } from './entities.js';

const BACKUP_FILENAMES = [
  'users.json',
  'servers.json',
  'messages.json',
  'licenses.json',
  'store.json',
  'audit.json',
  'friend_requests.json',
  'connection_logs.json',
  'server_levels.json',
  'system_config.json',
  'banned_ips.json',
  'channel_bridges.json',
  'tickets_and_forms.json',
] as const;

function sumDirectoryBytes(dirPath: string): { bytes: number; count: number } {
  let bytes = 0;
  let count = 0;
  try {
    if (!fs.existsSync(dirPath)) return { bytes: 0, count: 0 };
    for (const name of fs.readdirSync(dirPath)) {
      try {
        const st = fs.statSync(path.join(dirPath, name));
        if (st.isFile()) {
          bytes += st.size;
          count += 1;
        }
      } catch {}
    }
  } catch {}
  return { bytes, count };
}

export function getStorageStats(): {
  dataDir: string;
  totalBytes: number;
  engine: string;
  files: { name: string; bytes: number }[];
} {
  ensureDataDir();
  const files: { name: string; bytes: number }[] = [];
  let totalBytes = 0;
  try {
    for (const name of fs.readdirSync(DATA_DIR)) {
      if (
        !name.endsWith('.json') &&
        !name.endsWith('.sqlite') &&
        !name.endsWith('.sqlite-wal') &&
        !name.endsWith('.sqlite-shm')
      ) {
        continue;
      }
      try {
        const st = fs.statSync(path.join(DATA_DIR, name));
        if (st.isFile()) {
          files.push({ name, bytes: st.size });
          totalBytes += st.size;
        }
      } catch {}
    }
    const shardStats = sumDirectoryBytes(path.join(DATA_DIR, 'messages'));
    if (shardStats.bytes > 0) {
      files.push({ name: `messages/ (${shardStats.count} kanal)`, bytes: shardStats.bytes });
      totalBytes += shardStats.bytes;
    }
    const uploadStats = sumDirectoryBytes(path.join(DATA_DIR, 'uploads'));
    if (uploadStats.bytes > 0) {
      files.push({ name: `uploads/ (${uploadStats.count} dosya)`, bytes: uploadStats.bytes });
      totalBytes += uploadStats.bytes;
    }
  } catch {}
  files.sort((a, b) => b.bytes - a.bytes);
  return { dataDir: DATA_DIR, totalBytes, engine: sqliteStore.getEngineName(), files };
}

export function exportAllDataBundle(): {
  version: number;
  exportedAt: string;
  files: Record<string, unknown>;
} {
  ensureDataDir();
  const files: Record<string, unknown> = {};
  for (const filename of BACKUP_FILENAMES) {
    const filePath = path.join(DATA_DIR, filename);
    if (fs.existsSync(filePath)) {
      try {
        files[filename] = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as unknown;
      } catch {}
    }
  }
  if (sqliteStore.isActive()) {
    files['messages.json'] = sqliteStore.exportAllMessagesMap();
  }
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    files,
  };
}

export function importAllDataBundle(bundle: { files?: Record<string, unknown> }): string[] {
  if (!bundle || typeof bundle !== 'object' || !bundle.files || typeof bundle.files !== 'object') {
    throw new Error('Geçersiz yedek dosyası formatı.');
  }
  ensureDataDir();
  const restored: string[] = [];
  for (const filename of BACKUP_FILENAMES) {
    if (Object.prototype.hasOwnProperty.call(bundle.files, filename)) {
      safeWriteJson(filename, bundle.files[filename]);
      if (filename === 'messages.json' && bundle.files[filename] && typeof bundle.files[filename] === 'object') {
        const msgMap = bundle.files[filename] as Record<string, Message[]>;
        if (sqliteStore.isActive()) sqliteStore.importMessagesMap(msgMap, true);
        saveMessages(msgMap);
      }
      restored.push(filename);
    }
  }
  return restored;
}

const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

function ensureBackupsDir() {
  ensureDataDir();
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

export interface ScheduledBackupInfo {
  filename: string;
  bytes: number;
  createdAt: string;
}

function getBackupEncryptionKey(): Buffer {
  const envKey = process.env.BACKUP_ENCRYPTION_KEY?.trim();
  if (envKey) return crypto.createHash('sha256').update(envKey).digest();
  ensureDataDir();
  const keyFile = path.join(DATA_DIR, '.backup.key');
  let hexKey = '';
  try {
    if (fs.existsSync(keyFile)) hexKey = fs.readFileSync(keyFile, 'utf-8').trim();
  } catch {}
  if (!hexKey) {
    hexKey = crypto.randomBytes(32).toString('hex');
    try {
      fs.writeFileSync(keyFile, hexKey, { mode: 0o600 });
    } catch {}
  }
  return crypto.createHash('sha256').update(hexKey).digest();
}

export function createScheduledBackup(maxToKeep = 10): ScheduledBackupInfo {
  ensureBackupsDir();
  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `backup-${stamp}.json`;
  const bundle = exportAllDataBundle();
  const filePath = path.join(BACKUPS_DIR, filename);

  const key = getBackupEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(bundle), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope = {
    encrypted: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
  fs.writeFileSync(filePath, JSON.stringify(envelope, null, 2), 'utf-8');
  const stat = fs.statSync(filePath);

  const limit = Math.min(Math.max(maxToKeep || 10, 1), 50);
  const all = listScheduledBackups();
  if (all.length > limit) {
    for (const old of all.slice(limit)) {
      try {
        fs.unlinkSync(path.join(BACKUPS_DIR, old.filename));
      } catch {}
    }
  }

  return { filename, bytes: stat.size, createdAt: now.toISOString() };
}

export function listScheduledBackups(): ScheduledBackupInfo[] {
  ensureBackupsDir();
  const list: ScheduledBackupInfo[] = [];
  try {
    for (const name of fs.readdirSync(BACKUPS_DIR)) {
      if (!name.endsWith('.json')) continue;
      try {
        const st = fs.statSync(path.join(BACKUPS_DIR, name));
        if (st.isFile()) list.push({ filename: name, bytes: st.size, createdAt: st.mtime.toISOString() });
      } catch {}
    }
  } catch {}
  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return list;
}

interface BackupFileEnvelope {
  encrypted?: string;
  iv?: string;
  tag?: string;
  data?: string;
  files?: Record<string, unknown>;
}

export function readScheduledBackup(filename: string): unknown {
  ensureBackupsDir();
  const safeName = path.basename(filename);
  const filePath = path.join(BACKUPS_DIR, safeName);
  if (!fs.existsSync(filePath)) throw new Error('Yedek dosyası bulunamadı.');
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as BackupFileEnvelope;
  if (parsed?.encrypted === 'aes-256-gcm' && parsed.iv && parsed.tag && parsed.data) {
    const key = getBackupEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(parsed.data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(decrypted) as unknown;
  }
  return parsed;
}

export function deleteScheduledBackup(filename: string): boolean {
  ensureBackupsDir();
  const safeName = path.basename(filename);
  const filePath = path.join(BACKUPS_DIR, safeName);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    return true;
  }
  return false;
}
