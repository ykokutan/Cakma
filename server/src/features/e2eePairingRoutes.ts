import crypto from 'crypto';
import express, { type Express, type Request } from 'express';
import type { RegisteredAccount } from '../types.js';
import { createAuthMiddlewares, type AuthenticatedRequest } from '../utils/adminAuth.js';

interface PairingSession {
  code: string;
  usernameLower: string;
  expiresAt: number;
  status: 'pending' | 'ready';
  encryptedPayload?: string;
  ivBase64?: string;
}

export interface E2eePairingRoutesDeps {
  verifySessionTokenWithMeta: (token: string) => { username: string; iat: number } | null;
  getAccount: (usernameLower: string) => RegisteredAccount | undefined;
  registeredAccounts?: Map<string, RegisteredAccount>;
  saveAccounts?: (accounts: Map<string, RegisteredAccount>) => void;
}

const MAX_VAULT_ENVELOPE_BYTES = 65_536;

/**
 * Validates that a client-uploaded E2EE cloud vault envelope is strictly encrypted
 * client-side with PBKDF2-SHA256 + AES-256-GCM and contains zero plaintext key material.
 */
export function validateZeroKnowledgeVaultEnvelope(envelopeJson: string): {
  ok: boolean;
  error?: string;
} {
  const raw = String(envelopeJson || '').trim();
  if (!raw || Buffer.byteLength(raw, 'utf-8') > MAX_VAULT_ENVELOPE_BYTES) {
    return { ok: false, error: 'Kasa zarfı boş veya 64 KB boyut sınırını aşıyor.' };
  }
  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, error: 'Geçersiz kasa JSON yapısı.' };
    }
    parsed = obj as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'Kasa JSON ayrıştırılamadı.' };
  }

  if (parsed.format !== 'cakma-e2ee-backup-v2') {
    return { ok: false, error: 'Desteklenmeyen kasa formatı.' };
  }
  if (parsed.kdf !== 'PBKDF2-SHA256' || parsed.cipher !== 'AES-256-GCM') {
    return { ok: false, error: 'Zero-Knowledge şifreleme parametreleri eksik veya geçersiz.' };
  }
  if (
    typeof parsed.salt !== 'string' ||
    !parsed.salt.trim() ||
    typeof parsed.iv !== 'string' ||
    !parsed.iv.trim() ||
    typeof parsed.ciphertext !== 'string' ||
    !parsed.ciphertext.trim()
  ) {
    return { ok: false, error: 'Şifreli kasa bileşenleri (salt/iv/ciphertext) eksik.' };
  }
  if ('privateKey' in parsed || 'privateKeyJwk' in parsed || 'passphrase' in parsed || 'jwk' in parsed) {
    return { ok: false, error: 'Ham özel anahtar sunucuya gönderilemez.' };
  }
  return { ok: true };
}

const PAIRING_TTL_MS = 120_000;
const MAX_PAIRING_SESSIONS = 500;
const MAX_BUNDLE_LEN = 16_384;

export function registerE2eePairingRoutes(app: Express, deps: E2eePairingRoutesDeps): void {
  const { requireAuth } = createAuthMiddlewares({
    verifySessionTokenWithMeta: deps.verifySessionTokenWithMeta,
    getAccount: deps.getAccount,
  });

  const sessions = new Map<string, PairingSession>();

  const pruneSessions = () => {
    const now = Date.now();
    for (const [k, s] of sessions.entries()) {
      if (s.expiresAt <= now) sessions.delete(k);
    }
    while (sessions.size >= MAX_PAIRING_SESSIONS) {
      const oldest = sessions.keys().next().value;
      if (!oldest) break;
      sessions.delete(oldest);
    }
  };

  app.post('/api/e2ee/pairing/start', requireAuth, (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const unameLower = authReq.authUser!.username.toLowerCase();
    pruneSessions();

    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    const expiresAt = Date.now() + PAIRING_TTL_MS;
    sessions.set(code, {
      code,
      usernameLower: unameLower,
      expiresAt,
      status: 'pending',
    });

    res.json({ ok: true, code, expiresAt });
  });

  app.post('/api/e2ee/pairing/:code/complete', requireAuth, (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const unameLower = authReq.authUser!.username.toLowerCase();
    const code = String(req.params.code || '').trim().toUpperCase();
    pruneSessions();

    const session = sessions.get(code);
    if (!session) {
      return res.status(404).json({ ok: false, error: 'Eşleştirme oturumu bulunamadı veya süresi doldu.' });
    }
    if (session.usernameLower !== unameLower) {
      return res.status(403).json({ ok: false, error: 'Bu eşleştirme kodu başka bir hesaba ait.' });
    }
    if (session.status !== 'pending') {
      return res.status(409).json({ ok: false, error: 'Bu eşleştirme oturumu zaten tamamlandı.' });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const encryptedPayload = typeof body.encryptedPayload === 'string' ? body.encryptedPayload.trim() : '';
    const ivBase64 = typeof body.ivBase64 === 'string' ? body.ivBase64.trim() : '';

    if (
      !encryptedPayload ||
      !ivBase64 ||
      encryptedPayload.length > MAX_BUNDLE_LEN ||
      ivBase64.length > 256
    ) {
      return res.status(400).json({ ok: false, error: 'Geçersiz E2EE anahtar paketi.' });
    }

    session.encryptedPayload = encryptedPayload;
    session.ivBase64 = ivBase64;
    session.status = 'ready';

    res.json({ ok: true });
  });

  app.get('/api/e2ee/pairing/:code/status', requireAuth, (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const unameLower = authReq.authUser!.username.toLowerCase();
    const code = String(req.params.code || '').trim().toUpperCase();
    pruneSessions();

    const session = sessions.get(code);
    if (!session) {
      return res.status(404).json({ ok: false, error: 'Eşleştirme oturumu bulunamadı veya süresi doldu.' });
    }
    if (session.usernameLower !== unameLower) {
      return res.status(403).json({ ok: false, error: 'Bu eşleştirme kodu başka bir hesaba ait.' });
    }

    if (session.status === 'ready') {
      const payload = {
        ok: true,
        status: 'ready' as const,
        encryptedPayload: session.encryptedPayload,
        ivBase64: session.ivBase64,
      };
      // Single-use zero-persistence relay
      sessions.delete(code);
      return res.json(payload);
    }

    res.json({ ok: true, status: 'pending' as const });
  });

  // Zero-Knowledge E2EE Cloud Vault (client-side PBKDF2-SHA256 + AES-256-GCM envelope only)
  app.get('/api/e2ee/vault', requireAuth, (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const acc = authReq.authUser!.account;
    const vault = acc.e2eeKeyVault;
    if (!vault) {
      return res.json({ ok: true, hasVault: false });
    }
    return res.json({
      ok: true,
      hasVault: true,
      updatedAt: vault.updatedAt,
      ...(vault.hint ? { hint: vault.hint } : {}),
      envelopeJson: vault.envelopeJson,
    });
  });

  app.put('/api/e2ee/vault', requireAuth, express.json({ limit: '96kb' }), (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const acc = authReq.authUser!.account;
    const envelopeJson = String(req.body?.envelopeJson || '').trim();
    const hint =
      typeof req.body?.hint === 'string' && req.body.hint.trim()
        ? req.body.hint.trim().slice(0, 60)
        : undefined;

    const check = validateZeroKnowledgeVaultEnvelope(envelopeJson);
    if (!check.ok) {
      return res.status(400).json({ ok: false, error: check.error || 'Geçersiz kasa paketi.' });
    }

    const updatedAt = new Date().toISOString();
    acc.e2eeKeyVault = {
      envelopeJson,
      updatedAt,
      ...(hint ? { hint } : {}),
    };
    if (deps.registeredAccounts && deps.saveAccounts) {
      deps.saveAccounts(deps.registeredAccounts);
    }
    return res.json({ ok: true, hasVault: true, updatedAt });
  });

  app.delete('/api/e2ee/vault', requireAuth, (req: Request, res) => {
    const authReq = req as AuthenticatedRequest;
    const acc = authReq.authUser!.account;
    delete acc.e2eeKeyVault;
    if (deps.registeredAccounts && deps.saveAccounts) {
      deps.saveAccounts(deps.registeredAccounts);
    }
    return res.json({ ok: true, hasVault: false });
  });
}
