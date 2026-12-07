import crypto from 'node:crypto';
import type { Express, RequestHandler, Response } from 'express';
import type { SystemConfig } from '../storage.js';
import type { RegisteredAccount } from '../types.js';
import { verifyTotpCode } from '../totp.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import { verifyPasswordAsync } from '../utils/authCrypto.js';

export const DEFAULT_STEP_UP_TTL_SEC = 600;

export function signStepUpToken(
  username: string,
  secret: string,
  ttlSeconds = DEFAULT_STEP_UP_TTL_SEC,
  nowMs = Date.now()
): string {
  const payload = Buffer.from(
    JSON.stringify({
      u: username.trim().toLowerCase(),
      purpose: 'admin_step_up',
      exp: nowMs + Math.max(30, ttlSeconds) * 1000,
    }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyStepUpToken(
  token: string | undefined | null,
  expectedUsername: string,
  secret: string,
  nowMs = Date.now()
): boolean {
  if (!token || typeof token !== 'string' || !token.includes('.') || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  try {
    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    const a = Buffer.from(sig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      u?: string;
      purpose?: string;
      exp?: number;
    };
    if (decoded.purpose !== 'admin_step_up') return false;
    if (!decoded.exp || decoded.exp <= nowMs) return false;
    return decoded.u === expectedUsername.trim().toLowerCase();
  } catch {
    return false;
  }
}

export function createRequireStepUpMiddleware(deps: {
  getSessionSecret: () => string;
  getSystemConfig: () => Pick<SystemConfig, 'requireAdminStepUp'>;
}): RequestHandler {
  return (req, res: Response, next) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    }
    const headerVal = req.headers['x-step-up-token'];
    const token = typeof headerVal === 'string' ? headerVal.trim() : '';
    const enforceStrict = Boolean(deps.getSystemConfig()?.requireAdminStepUp);
    if (!enforceStrict && !token) {
      return next();
    }
    if (!verifyStepUpToken(token, authUser.username, deps.getSessionSecret())) {
      return res.status(403).json({
        ok: false,
        stepUpRequired: true,
        error: 'Bu kritik işlem için Step-Up kimlik doğrulaması gerekli.',
      });
    }
    return next();
  };
}

export function registerStepUpAuthRoutes(
  app: Express,
  deps: {
    requireAdmin: RequestHandler;
    getSessionSecret: () => string;
    getAccount: (usernameLower: string) => RegisteredAccount | undefined;
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  }
): void {
  app.post('/api/admin/step-up/verify', deps.requireAdmin, async (req, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    }
    const account = deps.getAccount(authUser.username.toLowerCase()) || authUser.account;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      password?: string;
      totpCode?: string;
    };

    const rawPassword = typeof body.password === 'string' ? body.password : '';
    const rawTotp = typeof body.totpCode === 'string' ? body.totpCode.trim() : '';

    let verified = false;
    if (rawPassword && account.password) {
      verified = await verifyPasswordAsync(rawPassword, account.password);
    } else if (rawTotp && account.twoFactorEnabled && account.twoFactorSecret) {
      verified = verifyTotpCode(account.twoFactorSecret, rawTotp);
    }

    if (!verified) {
      deps.addAuditLog(
        'STEP_UP_REDDEDILDI',
        `${authUser.username} için Step-Up admin doğrulaması başarısız.`,
        'warn'
      );
      return res.status(403).json({
        ok: false,
        error: 'Parola veya 2FA kodu doğrulanamadı.',
      });
    }

    const stepUpToken = signStepUpToken(
      authUser.username,
      deps.getSessionSecret(),
      DEFAULT_STEP_UP_TTL_SEC
    );
    deps.addAuditLog('STEP_UP_ONAYLANDI', `${authUser.username} 10 dakikalık Step-Up doğrulama aldı.`, 'auth');
    return res.json({
      ok: true,
      stepUpToken,
      expiresInSeconds: DEFAULT_STEP_UP_TTL_SEC,
    });
  });
}
