import type { Express, RequestHandler, Response } from 'express';
import type { IssuedLicense, RegisteredAccount, StoreSettings } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';

export const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function resolveLicenseRenewalPrice(lic: IssuedLicense, storeSettings: StoreSettings): number {
  if (typeof lic.price === 'number' && lic.price > 0) {
    return Math.max(1, Math.round(lic.price));
  }
  const tier = lic.tier;
  if (tier === 'Enterprise') return storeSettings.packages?.enterprise?.price || 799;
  if (tier === 'Pro') return storeSettings.packages?.pro?.price || 249;
  return storeSettings.packages?.starter?.price || 99;
}

export function processSubscriptionLifecycleTick(params: {
  licenses: Map<string, IssuedLicense>;
  accounts: Map<string, RegisteredAccount>;
  storeSettings: StoreSettings;
  nowMs?: number;
  saveLicenses: (licenses: Map<string, IssuedLicense>) => void;
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  sendWebPushToUsername?: (username: string, payload: { title: string; body: string; url?: string }) => Promise<unknown>;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
}): { remindersSent: number; autoRenewed: number } {
  const nowMs = params.nowMs ?? Date.now();
  let licensesChanged = false;
  let accountsChanged = false;
  let remindersSent = 0;
  let autoRenewed = 0;

  for (const lic of params.licenses.values()) {
    if (lic.status === 'revoked' || lic.status === 'pending_payment') continue;
    if (!lic.expiresAt || lic.expiresAt === 'lifetime') continue;

    const expMs = Date.parse(lic.expiresAt);
    if (!Number.isFinite(expMs)) continue;

    const ownerUsername = (lic.assignedUsername || '').trim();
    const ownerAcc = ownerUsername ? params.accounts.get(ownerUsername.toLowerCase()) : undefined;
    const remainingMs = expMs - nowMs;

    if (lic.status === 'active' && remainingMs > 0 && remainingMs <= THREE_DAYS_MS && !lic.expiryReminderSentAt) {
      lic.expiryReminderSentAt = new Date(nowMs).toISOString();
      licensesChanged = true;
      remindersSent += 1;

      const daysLeft = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
      if (ownerUsername) {
        params.emitToUserSockets(ownerUsername, 'license_expiry_reminder', {
          licenseKey: lic.licenseKey,
          tier: lic.tier,
          expiresAt: lic.expiresAt,
          daysLeft,
          autoRenew: Boolean(lic.autoRenew),
        });
        if (params.sendWebPushToUsername) {
          void params.sendWebPushToUsername(ownerUsername, {
            title: 'Lisans Süresi Yaklaşıyor',
            body: `${lic.tier} lisansınızın süresinin dolmasına ${daysLeft} gün kaldı.`,
          }).catch(() => {});
        }
      }
      params.addAuditLog(
        'LISANS_HATIRLATMA',
        `${lic.licenseKey} (${ownerUsername || lic.licensee}) için ${daysLeft} gün kala süre hatırlatması gönderildi.`,
        'info'
      );
      continue;
    }

    if (expMs <= nowMs && lic.autoRenew && ownerAcc) {
      const renewalPrice = resolveLicenseRenewalPrice(lic, params.storeSettings);
      const currentBalance = Number(ownerAcc.walletBalance || 0);
      if (currentBalance >= renewalPrice) {
        ownerAcc.walletBalance = Math.round((currentBalance - renewalPrice) * 100) / 100;
        lic.expiresAt = new Date(nowMs + THIRTY_DAYS_MS).toISOString();
        lic.status = 'active';
        lic.expiryReminderSentAt = undefined;
        lic.renewedCount = (lic.renewedCount || 0) + 1;

        licensesChanged = true;
        accountsChanged = true;
        autoRenewed += 1;

        params.emitToUserSockets(ownerAcc.username, 'wallet_balance_updated', {
          walletBalance: ownerAcc.walletBalance,
          delta: -renewalPrice,
          provider: 'wallet_auto_renew',
        });
        params.emitToUserSockets(ownerAcc.username, 'license_auto_renewed', {
          licenseKey: lic.licenseKey,
          tier: lic.tier,
          expiresAt: lic.expiresAt,
          pricePaid: renewalPrice,
          renewedCount: lic.renewedCount,
        });
        params.addAuditLog(
          'LISANS_OTO_YENILEME',
          `${ownerAcc.username} hesabı cüzdanından ₺${renewalPrice} düşülerek ${lic.licenseKey} (+30 gün) yenilendi.`,
          'info'
        );
      } else if (lic.status === 'active') {
        lic.status = 'expired';
        licensesChanged = true;
      }
    }
  }

  if (licensesChanged) params.saveLicenses(params.licenses);
  if (accountsChanged) params.saveAccounts(params.accounts);
  return { remindersSent, autoRenewed };
}

export function registerSubscriptionLifecycleRoutes(
  app: Express,
  deps: {
    issuedLicenses: Map<string, IssuedLicense>;
    saveLicenses: (licenses: Map<string, IssuedLicense>) => void;
    requireAuth: RequestHandler;
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  }
): void {
  app.post('/api/licenses/:key/auto-renew', deps.requireAuth, (req, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    }
    const cleanKey = String(req.params.key || '').trim();
    let target: IssuedLicense | undefined;
    for (const lic of deps.issuedLicenses.values()) {
      if (lic.licenseKey === cleanKey || lic.id === cleanKey) {
        target = lic;
        break;
      }
    }
    if (!target) {
      return res.status(404).json({ ok: false, error: 'Lisans bulunamadı.' });
    }
    const isOwner =
      target.assignedUsername.toLowerCase() === authUser.username.toLowerCase() ||
      (target.assignedUserId && authUser.account.id && target.assignedUserId === authUser.account.id);
    if (!isOwner && authUser.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'Bu lisans için yetkiniz yok.' });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { enabled?: unknown };
    const nextEnabled = typeof body.enabled === 'boolean' ? body.enabled : !target.autoRenew;
    target.autoRenew = nextEnabled;
    deps.saveLicenses(deps.issuedLicenses);
    deps.addAuditLog(
      'LISANS_OTO_YENILEME_AYARI',
      `${authUser.username}, ${target.licenseKey} için otomatik yenilemeyi ${nextEnabled ? 'açtı' : 'kapattı'}.`,
      'info'
    );
    return res.json({
      ok: true,
      licenseKey: target.licenseKey,
      autoRenew: target.autoRenew,
    });
  });
}

export function startSubscriptionLifecyclePoller(
  deps: Parameters<typeof processSubscriptionLifecycleTick>[0],
  intervalMs = 60 * 60 * 1000
): NodeJS.Timeout {
  const timer = setInterval(() => {
    try {
      processSubscriptionLifecycleTick(deps);
    } catch {
      // keep background poller non-fatal
    }
  }, intervalMs);
  timer.unref?.();
  return timer;
}
