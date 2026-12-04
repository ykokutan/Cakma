import express, { type Express, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Server as SocketIOServer } from 'socket.io';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { User } from '../types.js';

export interface ReminderRecord {
  id: string;
  username: string;
  text: string;
  triggerAt: number;
  createdAt: number;
  delivered?: boolean;
}

export function loadRemindersFromDisk(filePath: string): ReminderRecord[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is ReminderRecord =>
        Boolean(r && typeof r.id === 'string' && typeof r.username === 'string' && typeof r.text === 'string')
    );
  } catch {
    return [];
  }
}

export function saveRemindersToDisk(filePath: string, reminders: ReminderRecord[]): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(reminders, null, 2), 'utf-8');
    fs.renameSync(tmp, filePath);
  } catch {
    // non-fatal persistence fallback
  }
}

export function collectDueReminders(
  reminders: ReminderRecord[],
  nowMs = Date.now()
): { due: ReminderRecord[]; remaining: ReminderRecord[] } {
  const due: ReminderRecord[] = [];
  const remaining: ReminderRecord[] = [];
  for (const r of reminders) {
    if (r.delivered) continue;
    if (r.triggerAt <= nowMs) {
      due.push({ ...r, delivered: true });
    } else {
      remaining.push(r);
    }
  }
  return { due, remaining };
}

export interface RemindersRouteDeps {
  dataDir: string;
  requireAuth: express.RequestHandler;
  io: Pick<SocketIOServer, 'to'>;
  activeUsers: Map<string, User>;
}

export function registerRemindersRoutes(app: Express, deps: RemindersRouteDeps): () => void {
  const { dataDir, requireAuth, io, activeUsers } = deps;
  const filePath = path.join(dataDir, 'reminders.json');
  let reminders = loadRemindersFromDisk(filePath).filter((r) => !r.delivered);

  const deliverDue = () => {
    const nowMs = Date.now();
    const { due, remaining } = collectDueReminders(reminders, nowMs);
    if (due.length === 0) return;
    reminders = remaining;
    saveRemindersToDisk(filePath, reminders);

    for (const item of due) {
      const targetKey = item.username.toLowerCase();
      for (const [sockId, u] of activeUsers.entries()) {
        if (u.username.toLowerCase() === targetKey) {
          io.to(sockId).emit('reminder_due', item);
        }
      }
    }
  };

  const timer = setInterval(deliverDue, 15_000);
  timer.unref?.();

  app.get('/api/reminders', requireAuth, (req: Request, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    deliverDue();
    const key = authUser.username.toLowerCase();
    const items = reminders
      .filter((r) => r.username.toLowerCase() === key && !r.delivered)
      .sort((a, b) => a.triggerAt - b.triggerAt);
    return res.json({ ok: true, reminders: items });
  });

  app.post('/api/reminders', requireAuth, express.json({ limit: '16kb' }), (req: Request, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });

    const body = (req.body || {}) as { text?: unknown; delayMs?: unknown; triggerAt?: unknown };
    const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    if (!text) {
      return res.status(400).json({ ok: false, error: 'Hatırlatıcı metni boş olamaz.' });
    }

    const nowMs = Date.now();
    let triggerAt = 0;
    if (typeof body.triggerAt === 'number' && Number.isFinite(body.triggerAt)) {
      triggerAt = Math.round(body.triggerAt);
    } else if (typeof body.delayMs === 'number' && Number.isFinite(body.delayMs)) {
      triggerAt = nowMs + Math.round(body.delayMs);
    }
    const delta = triggerAt - nowMs;
    if (delta < 4_000 || delta > 30 * 24 * 3600 * 1000) {
      return res.status(400).json({ ok: false, error: 'Hatırlatma süresi 5 sn ile 30 gün arasında olmalıdır.' });
    }

    const key = authUser.username.toLowerCase();
    const userCount = reminders.filter((r) => r.username.toLowerCase() === key).length;
    if (userCount >= 50) {
      return res.status(400).json({ ok: false, error: 'En fazla 50 aktif hatırlatıcı oluşturabilirsiniz.' });
    }

    const record: ReminderRecord = {
      id: `rem-${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
      username: authUser.username,
      text,
      triggerAt,
      createdAt: nowMs,
      delivered: false,
    };
    reminders.push(record);
    saveRemindersToDisk(filePath, reminders);
    return res.json({ ok: true, reminder: record });
  });

  app.delete('/api/reminders/:id', requireAuth, (req: Request, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });

    const id = String(req.params.id || '');
    const key = authUser.username.toLowerCase();
    const before = reminders.length;
    reminders = reminders.filter((r) => !(r.id === id && r.username.toLowerCase() === key));
    if (reminders.length !== before) {
      saveRemindersToDisk(filePath, reminders);
    }
    return res.json({ ok: true });
  });

  return () => clearInterval(timer);
}
