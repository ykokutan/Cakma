import crypto from 'crypto';
import express, { type Express, type Request, type Response } from 'express';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { RegisteredAccount } from '../types.js';

export interface QrChallengeRecord {
  challengeId: string;
  code: string;
  qrUri: string;
  createdAt: number;
  expiresAt: number;
  approved: boolean;
  approvedUsername?: string;
  token?: string;
  mediaToken?: string;
}

const QR_TTL_MS = 2 * 60 * 1000;
const MAX_QR_CHALLENGES = 500;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generatePairingCode(length = 8): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export class QrLoginStore {
  private readonly challenges = new Map<string, QrChallengeRecord>();

  pruneExpired(nowMs = Date.now()): void {
    for (const [id, rec] of this.challenges.entries()) {
      if (rec.expiresAt <= nowMs) {
        this.challenges.delete(id);
      }
    }
    while (this.challenges.size > MAX_QR_CHALLENGES) {
      const oldest = this.challenges.keys().next().value;
      if (!oldest) break;
      this.challenges.delete(oldest);
    }
  }

  createChallenge(nowMs = Date.now()): {
    challengeId: string;
    code: string;
    expiresAt: number;
    qrUri: string;
  } {
    this.pruneExpired(nowMs);
    const challengeId = crypto.randomBytes(16).toString('hex');
    const code = generatePairingCode(8);
    const expiresAt = nowMs + QR_TTL_MS;
    const qrUri = `cakma://qr-login?id=${challengeId}&code=${code}`;
    this.challenges.set(challengeId, {
      challengeId,
      code,
      qrUri,
      createdAt: nowMs,
      expiresAt,
      approved: false,
    });
    return { challengeId, code, expiresAt, qrUri };
  }

  approveChallenge(params: {
    code: string;
    challengeId?: string;
    username: string;
    generateSessionToken: (username: string) => string;
    generateMediaToken: (username: string) => string;
    nowMs?: number;
  }): { ok: boolean; error?: string; username?: string } {
    const nowMs = params.nowMs ?? Date.now();
    this.pruneExpired(nowMs);
    const cleanCode = String(params.code || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!cleanCode) {
      return { ok: false, error: 'Geçersiz eşleştirme kodu.' };
    }

    let target: QrChallengeRecord | undefined;
    if (params.challengeId) {
      const candidate = this.challenges.get(params.challengeId.trim());
      if (candidate && candidate.code === cleanCode) {
        target = candidate;
      }
    } else {
      for (const rec of this.challenges.values()) {
        if (!rec.approved && rec.code === cleanCode) {
          target = rec;
          break;
        }
      }
    }

    if (!target || target.expiresAt <= nowMs) {
      return { ok: false, error: 'QR kodu bulunamadı veya süresi doldu.' };
    }
    if (target.approved) {
      return { ok: false, error: 'Bu QR oturumu zaten onaylandı.' };
    }

    target.approved = true;
    target.approvedUsername = params.username;
    target.token = params.generateSessionToken(params.username);
    target.mediaToken = params.generateMediaToken(params.username);
    return { ok: true, username: params.username };
  }

  pollChallenge(
    challengeId: string,
    nowMs = Date.now()
  ):
    | { status: 'pending'; expiresAt: number }
    | { status: 'approved'; token: string; mediaToken: string; username: string }
    | { status: 'expired' } {
    this.pruneExpired(nowMs);
    const rec = this.challenges.get(challengeId);
    if (!rec || rec.expiresAt <= nowMs) {
      this.challenges.delete(challengeId);
      return { status: 'expired' };
    }
    if (rec.approved && rec.token && rec.mediaToken && rec.approvedUsername) {
      const payload = {
        status: 'approved' as const,
        token: rec.token,
        mediaToken: rec.mediaToken,
        username: rec.approvedUsername,
      };
      // Consume immediately so a challenge token can only be claimed once
      this.challenges.delete(challengeId);
      return payload;
    }
    return { status: 'pending', expiresAt: rec.expiresAt };
  }
}

export interface QrLoginRoutesDeps {
  requireAuth: express.RequestHandler;
  registeredAccounts: Map<string, RegisteredAccount>;
  generateSessionToken: (username: string) => string;
  generateMediaToken: (username: string) => string;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
}

export function registerQrLoginRoutes(app: Express, deps: QrLoginRoutesDeps): QrLoginStore {
  const store = new QrLoginStore();
  const initLimiter = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/auth/qr/init', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const bucket = initLimiter.get(ip);
    if (bucket && now < bucket.resetAt && bucket.count >= 25) {
      return res.status(429).json({ ok: false, error: 'Çok fazla QR kod talebi. Lütfen biraz bekleyin.' });
    }
    if (!bucket || now >= bucket.resetAt) {
      initLimiter.set(ip, { count: 1, resetAt: now + 60_000 });
    } else {
      bucket.count += 1;
    }

    const challenge = store.createChallenge(now);
    return res.json({ ok: true, ...challenge });
  });

  app.get('/api/auth/qr/status/:challengeId', (req: Request, res: Response) => {
    const challengeId = String(req.params.challengeId || '').trim();
    if (!challengeId) {
      return res.status(400).json({ ok: false, status: 'expired' });
    }
    const result = store.pollChallenge(challengeId);
    return res.json({ ok: true, ...result });
  });

  app.post(
    '/api/auth/qr/approve',
    deps.requireAuth,
    express.json({ limit: '16kb' }),
    (req: Request, res: Response) => {
      const authUser = (req as AuthenticatedRequest).authUser;
      if (!authUser) {
        return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
      }
      const acc = deps.registeredAccounts.get(authUser.username.toLowerCase());
      const canonicalUsername = acc?.username || authUser.username;

      let rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      let rawChallengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : undefined;

      // Support pasting full cakma://qr-login?id=...&code=... URI directly
      if (rawCode.startsWith('cakma://')) {
        try {
          const parsed = new URL(rawCode);
          rawChallengeId = parsed.searchParams.get('id') || rawChallengeId;
          rawCode = parsed.searchParams.get('code') || rawCode;
        } catch {
          // fall back to rawCode
        }
      }

      const outcome = store.approveChallenge({
        code: rawCode,
        challengeId: rawChallengeId,
        username: canonicalUsername,
        generateSessionToken: deps.generateSessionToken,
        generateMediaToken: deps.generateMediaToken,
      });

      if (!outcome.ok) {
        return res.status(400).json({ ok: false, error: outcome.error || 'QR onayı başarısız.' });
      }

      deps.addAuditLog(
        'QR_CIHAZ_ONAYI',
        `${canonicalUsername} yeni bir cihazda QR kod girişini onayladı`,
        'auth'
      );
      return res.json({ ok: true, username: canonicalUsername });
    }
  );

  return store;
}
