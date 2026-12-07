import crypto from 'crypto';
import type { Express, RequestHandler, Response } from 'express';
import type { SqliteKvBackend } from '../sqliteStore.js';
import type { RegisteredAccount, Server, User } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import { isServerOwner } from '../utils/serverIdentity.js';

export interface ServerVipRoleOffer {
  id: string;
  serverId: string;
  roleId: string;
  roleName: string;
  priceTry: number;
  durationDays: number;
  description: string;
  enabled: boolean;
  createdBy: string;
  createdAt: string;
}

export interface VipRolePurchaseRecord {
  id: string;
  serverId: string;
  offerId: string;
  roleId: string;
  roleName: string;
  buyerUsername: string;
  ownerUsername: string;
  grossTry: number;
  platformFeeTry: number;
  netTry: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface CreatorPayoutRequest {
  id: string;
  ownerUsername: string;
  amountTry: number;
  ibanOrNote: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

interface CreatorEconomySnapshot {
  platformFeePercent: number;
  offers: ServerVipRoleOffer[];
  creatorBalances: Record<string, number>;
  purchases: VipRolePurchaseRecord[];
  payoutRequests: CreatorPayoutRequest[];
}

const KV_KEY = 'creator_economy_v1';

export function roundTry(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export class CreatorEconomyStore {
  private kvBackend: SqliteKvBackend | null = null;
  private platformFeePercent = 10;
  private offers: ServerVipRoleOffer[] = [];
  private creatorBalances: Record<string, number> = {};
  private purchases: VipRolePurchaseRecord[] = [];
  private payoutRequests: CreatorPayoutRequest[] = [];

  attachKvBackend(backend: SqliteKvBackend): void {
    this.kvBackend = backend;
    if (!backend.isActive()) return;
    const saved = backend.get<CreatorEconomySnapshot>(KV_KEY);
    if (saved && typeof saved === 'object') {
      if (typeof saved.platformFeePercent === 'number') {
        this.platformFeePercent = Math.min(50, Math.max(0, saved.platformFeePercent));
      }
      if (Array.isArray(saved.offers)) this.offers = saved.offers;
      if (saved.creatorBalances && typeof saved.creatorBalances === 'object') {
        this.creatorBalances = { ...saved.creatorBalances };
      }
      if (Array.isArray(saved.purchases)) this.purchases = saved.purchases.slice(0, 500);
      if (Array.isArray(saved.payoutRequests)) this.payoutRequests = saved.payoutRequests.slice(0, 300);
    } else {
      this.persist();
    }
  }

  private persist(): void {
    if (!this.kvBackend?.isActive()) return;
    this.kvBackend.set(KV_KEY, {
      platformFeePercent: this.platformFeePercent,
      offers: this.offers,
      creatorBalances: this.creatorBalances,
      purchases: this.purchases.slice(0, 500),
      payoutRequests: this.payoutRequests.slice(0, 300),
    });
  }

  getPlatformFeePercent(): number {
    return this.platformFeePercent;
  }

  setPlatformFeePercent(pct: number): number {
    const clamped = Math.round(Math.min(50, Math.max(0, Number(pct) || 0)) * 10) / 10;
    this.platformFeePercent = clamped;
    this.persist();
    return clamped;
  }

  listOffersForServer(serverId: string): ServerVipRoleOffer[] {
    return this.offers.filter((o) => o.serverId === serverId);
  }

  upsertOffer(input: {
    serverId: string;
    roleId: string;
    roleName: string;
    priceTry: number;
    durationDays: number;
    description?: string;
    createdBy: string;
  }): ServerVipRoleOffer {
    const cleanPrice = roundTry(Math.min(50_000, Math.max(1, input.priceTry)));
    const cleanDays = Math.min(365, Math.max(0, Math.floor(input.durationDays || 30)));
    const offer: ServerVipRoleOffer = {
      id: `vip-${crypto.randomUUID().slice(0, 10)}`,
      serverId: input.serverId,
      roleId: input.roleId,
      roleName: String(input.roleName || 'VIP').slice(0, 48),
      priceTry: cleanPrice,
      durationDays: cleanDays,
      description: String(input.description || '').trim().slice(0, 200),
      enabled: true,
      createdBy: input.createdBy,
      createdAt: new Date().toISOString(),
    };
    this.offers.unshift(offer);
    if (this.offers.length > 500) this.offers.length = 500;
    this.persist();
    return offer;
  }

  deleteOffer(serverId: string, offerId: string): boolean {
    const before = this.offers.length;
    this.offers = this.offers.filter((o) => !(o.serverId === serverId && o.id === offerId));
    if (this.offers.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  getBalance(username: string): number {
    return roundTry(this.creatorBalances[username.toLowerCase()] || 0);
  }

  purchaseOffer(opts: {
    server: Server;
    offerId: string;
    buyerAccount: RegisteredAccount;
    saveAccounts: () => void;
    saveServers: () => void;
  }):
    | { ok: true; purchase: VipRolePurchaseRecord; buyerWalletBalance: number; creatorBalance: number }
    | { ok: false; error: string; status: number } {
    const offer = this.offers.find((o) => o.serverId === opts.server.id && o.id === opts.offerId && o.enabled);
    if (!offer) {
      return { ok: false, error: 'VIP rol teklifi bulunamadı.', status: 404 };
    }
    const roleExists = (opts.server.roles || []).some((r) => r.id === offer.roleId);
    if (!roleExists) {
      return { ok: false, error: 'Teklife bağlı rol sunucuda artık mevcut değil.', status: 400 };
    }
    const buyerWallet = roundTry(opts.buyerAccount.walletBalance || 0);
    if (buyerWallet < offer.priceTry) {
      return {
        ok: false,
        error: `Yetersiz cüzdan bakiyesi (Gerekli: ₺${offer.priceTry}, Bakiye: ₺${buyerWallet}).`,
        status: 400,
      };
    }

    const ownerUsername = offer.createdBy || opts.server.ownerId || 'admin';
    const ownerLower = ownerUsername.toLowerCase();
    const feePct = this.platformFeePercent;
    const platformFeeTry = roundTry((offer.priceTry * feePct) / 100);
    const netTry = roundTry(offer.priceTry - platformFeeTry);

    // Debit buyer wallet
    opts.buyerAccount.walletBalance = roundTry(buyerWallet - offer.priceTry);
    opts.saveAccounts();

    // Credit server owner creator balance
    this.creatorBalances[ownerLower] = roundTry((this.creatorBalances[ownerLower] || 0) + netTry);

    // Assign VIP role on server
    if (!Array.isArray(opts.server.members)) opts.server.members = [];
    const existingMember = opts.server.members.find(
      (m) => m.username.toLowerCase() === opts.buyerAccount.username.toLowerCase()
    );
    if (existingMember) {
      if (!Array.isArray(existingMember.roleIds)) existingMember.roleIds = [];
      if (!existingMember.roleIds.includes(offer.roleId)) {
        existingMember.roleIds.push(offer.roleId);
      }
    } else {
      opts.server.members.push({
        userId: opts.buyerAccount.id || opts.buyerAccount.username.toLowerCase(),
        username: opts.buyerAccount.username,
        avatar: opts.buyerAccount.avatar || '👤',
        roleIds: [offer.roleId],
        joinedAt: new Date().toISOString(),
      });
    }
    opts.saveServers();

    const expiresAt =
      offer.durationDays > 0
        ? new Date(Date.now() + offer.durationDays * 24 * 60 * 60 * 1000).toISOString()
        : null;
    const purchase: VipRolePurchaseRecord = {
      id: `vipp-${crypto.randomUUID().slice(0, 10)}`,
      serverId: opts.server.id,
      offerId: offer.id,
      roleId: offer.roleId,
      roleName: offer.roleName,
      buyerUsername: opts.buyerAccount.username,
      ownerUsername,
      grossTry: offer.priceTry,
      platformFeeTry,
      netTry,
      expiresAt,
      createdAt: new Date().toISOString(),
    };
    this.purchases.unshift(purchase);
    if (this.purchases.length > 500) this.purchases.length = 500;
    this.persist();

    return {
      ok: true,
      purchase,
      buyerWalletBalance: opts.buyerAccount.walletBalance,
      creatorBalance: this.creatorBalances[ownerLower],
    };
  }

  requestPayout(opts: {
    ownerUsername: string;
    amountTry: number;
    ibanOrNote: string;
  }):
    | { ok: true; request: CreatorPayoutRequest; remainingBalance: number }
    | { ok: false; error: string; status: number } {
    const ownerLower = opts.ownerUsername.toLowerCase();
    const available = this.getBalance(ownerLower);
    const amount = roundTry(opts.amountTry);
    if (!Number.isFinite(amount) || amount < 10) {
      return { ok: false, error: 'Minimum çekim tutarı ₺10 olmalıdır.', status: 400 };
    }
    if (amount > available) {
      return { ok: false, error: `Yetersiz hak ediş bakiyesi (Mevcut: ₺${available}).`, status: 400 };
    }
    const cleanNote = String(opts.ibanOrNote || '').trim().slice(0, 180);
    if (cleanNote.length < 6) {
      return { ok: false, error: 'Geçerli bir IBAN veya ödeme açıklaması girin.', status: 400 };
    }

    this.creatorBalances[ownerLower] = roundTry(available - amount);
    const req: CreatorPayoutRequest = {
      id: `pay-${crypto.randomUUID().slice(0, 10)}`,
      ownerUsername: opts.ownerUsername,
      amountTry: amount,
      ibanOrNote: cleanNote,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.payoutRequests.unshift(req);
    if (this.payoutRequests.length > 300) this.payoutRequests.length = 300;
    this.persist();
    return {
      ok: true,
      request: req,
      remainingBalance: this.creatorBalances[ownerLower],
    };
  }

  reviewPayout(opts: {
    id: string;
    decision: 'approve' | 'reject';
    reviewerUsername: string;
    note?: string;
  }):
    | { ok: true; request: CreatorPayoutRequest }
    | { ok: false; error: string; status: number } {
    const target = this.payoutRequests.find((r) => r.id === opts.id);
    if (!target) {
      return { ok: false, error: 'Çekim talebi bulunamadı.', status: 404 };
    }
    if (target.status !== 'pending') {
      return { ok: false, error: 'Bu çekim talebi zaten sonuçlandırılmış.', status: 400 };
    }
    target.status = opts.decision === 'approve' ? 'approved' : 'rejected';
    target.reviewedBy = opts.reviewerUsername;
    target.reviewedAt = new Date().toISOString();
    if (opts.note) target.reviewNote = String(opts.note).trim().slice(0, 160);

    if (opts.decision === 'reject') {
      const ownerLower = target.ownerUsername.toLowerCase();
      this.creatorBalances[ownerLower] = roundTry((this.creatorBalances[ownerLower] || 0) + target.amountTry);
    }
    this.persist();
    return { ok: true, request: target };
  }

  getCreatorSummary(ownerUsername: string) {
    const lower = ownerUsername.toLowerCase();
    return {
      balanceTry: this.getBalance(lower),
      platformFeePercent: this.platformFeePercent,
      purchases: this.purchases.filter((p) => p.ownerUsername.toLowerCase() === lower).slice(0, 50),
      payoutRequests: this.payoutRequests.filter((r) => r.ownerUsername.toLowerCase() === lower).slice(0, 50),
    };
  }

  getAdminOverview() {
    return {
      platformFeePercent: this.platformFeePercent,
      payoutRequests: this.payoutRequests.slice(0, 100),
      purchases: this.purchases.slice(0, 100),
      creatorBalances: { ...this.creatorBalances },
    };
  }
}

export function registerCreatorEconomyRoutes(
  app: Express,
  deps: {
    store: CreatorEconomyStore;
    requireAuth: RequestHandler;
    requireAdminPermission: (permission: AdminPermission) => RequestHandler;
    verifyStepUpIfRequired?: RequestHandler;
    servers: Server[];
    registeredAccounts: Map<string, RegisteredAccount>;
    saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
    saveServers: (servers: Server[]) => void;
    emitToUserSockets: (username: string, event: string, payload: unknown) => void;
    emitServerUpdated: (srv: Server) => void;
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  }
): void {
  const canManageServerRoles = (username: string, role: string | undefined, srv: Server): boolean => {
    if (role === 'admin') return true;
    return isServerOwner({ username } as User, srv);
  };

  app.get('/api/servers/:serverId/vip-offers', deps.requireAuth, (req, res: Response) => {
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    return res.json({
      ok: true,
      platformFeePercent: deps.store.getPlatformFeePercent(),
      offers: deps.store.listOffersForServer(srv.id),
    });
  });

  app.post('/api/servers/:serverId/vip-offers', deps.requireAuth, (req, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManageServerRoles(authUser.username, authUser.account.role, srv)) {
      return res.status(403).json({ ok: false, error: 'Yalnızca sunucu sahibi veya yönetici VIP rol teklifi ekleyebilir.' });
    }
    const roleId = String(req.body?.roleId || '').trim();
    const targetRole = (srv.roles || []).find((r) => r.id === roleId);
    if (!targetRole) {
      return res.status(400).json({ ok: false, error: 'Geçerli bir sunucu rolü seçin.' });
    }
    const priceTry = Number(req.body?.priceTry ?? 0);
    if (!Number.isFinite(priceTry) || priceTry < 1) {
      return res.status(400).json({ ok: false, error: 'Fiyat en az ₺1 olmalıdır.' });
    }
    const durationDays = Number(req.body?.durationDays ?? 30);
    const description = typeof req.body?.description === 'string' ? req.body.description : '';
    const offer = deps.store.upsertOffer({
      serverId: srv.id,
      roleId: targetRole.id,
      roleName: targetRole.name,
      priceTry,
      durationDays,
      description,
      createdBy: authUser.username,
    });
    deps.addAuditLog('VIP_ROL_TEKLIFI', `${authUser.username} ${srv.name} için VIP rol teklifi oluşturdu: ${targetRole.name} (₺${offer.priceTry})`, 'info');
    return res.json({ ok: true, offer, offers: deps.store.listOffersForServer(srv.id) });
  });

  app.delete('/api/servers/:serverId/vip-offers/:offerId', deps.requireAuth, (req, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManageServerRoles(authUser.username, authUser.account.role, srv)) {
      return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    }
    const deleted = deps.store.deleteOffer(srv.id, req.params.offerId || '');
    if (!deleted) return res.status(404).json({ ok: false, error: 'Teklif bulunamadı.' });
    return res.json({ ok: true, offers: deps.store.listOffersForServer(srv.id) });
  });

  app.post('/api/servers/:serverId/vip-offers/:offerId/purchase', deps.requireAuth, (req, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });

    const outcome = deps.store.purchaseOffer({
      server: srv,
      offerId: req.params.offerId || '',
      buyerAccount: authUser.account,
      saveAccounts: () => deps.saveAccounts(deps.registeredAccounts),
      saveServers: () => deps.saveServers(deps.servers),
    });
    if (!outcome.ok) {
      return res.status(outcome.status).json({ ok: false, error: outcome.error });
    }

    deps.emitToUserSockets(authUser.username, 'wallet_balance_updated', {
      walletBalance: outcome.buyerWalletBalance,
      delta: -outcome.purchase.grossTry,
    });
    deps.emitServerUpdated(srv);
    deps.addAuditLog(
      'VIP_ROL_SATISI',
      `${authUser.username}, ${srv.name} -> ${outcome.purchase.roleName} rolünü ₺${outcome.purchase.grossTry} karşılığında satın aldı (Komisyon: ₺${outcome.purchase.platformFeeTry}).`,
      'info'
    );
    return res.json({
      ok: true,
      purchase: outcome.purchase,
      walletBalance: outcome.buyerWalletBalance,
    });
  });

  app.get('/api/creator/summary', deps.requireAuth, (req, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    return res.json({
      ok: true,
      ...deps.store.getCreatorSummary(authUser.username),
    });
  });

  app.post('/api/creator/payouts', deps.requireAuth, (req, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const amountTry = Number(req.body?.amountTry ?? 0);
    const ibanOrNote = typeof req.body?.ibanOrNote === 'string' ? req.body.ibanOrNote : '';
    const outcome = deps.store.requestPayout({
      ownerUsername: authUser.username,
      amountTry,
      ibanOrNote,
    });
    if (!outcome.ok) {
      return res.status(outcome.status).json({ ok: false, error: outcome.error });
    }
    deps.addAuditLog(
      'CREATOR_CEKIM_TALEBI',
      `${authUser.username} ₺${outcome.request.amountTry} tutarında hak ediş çekim talebi oluşturdu.`,
      'info'
    );
    return res.json({
      ok: true,
      request: outcome.request,
      balanceTry: outcome.remainingBalance,
    });
  });

  app.get(
    '/api/admin/creator/payouts',
    deps.requireAdminPermission('manage_system_config'),
    (_req, res: Response) => {
      return res.json({ ok: true, ...deps.store.getAdminOverview() });
    }
  );

  app.patch(
    '/api/admin/creator/config',
    deps.requireAdminPermission('manage_system_config'),
    (req, res: Response) => {
      const fee = Number(req.body?.platformFeePercent);
      if (!Number.isFinite(fee) || fee < 0 || fee > 50) {
        return res.status(400).json({ ok: false, error: 'Komisyon oranı %0 ile %50 arasında olmalıdır.' });
      }
      const next = deps.store.setPlatformFeePercent(fee);
      deps.addAuditLog('PLATFORM_KOMISYON_GUNCELLENDI', `VIP rol platform komisyonu %${next} olarak ayarlandı.`, 'info');
      return res.json({ ok: true, platformFeePercent: next });
    }
  );

  const stepUp = deps.verifyStepUpIfRequired || ((_req, _res, next) => next());
  app.post(
    '/api/admin/creator/payouts/:id/review',
    deps.requireAdminPermission('manage_system_config'),
    stepUp,
    (req, res: Response) => {
      const authUser = (req as AuthenticatedRequest).authUser!;
      const decision = req.body?.decision === 'reject' ? 'reject' : req.body?.decision === 'approve' ? 'approve' : null;
      if (!decision) {
        return res.status(400).json({ ok: false, error: 'Geçersiz karar (approve/reject).' });
      }
      const outcome = deps.store.reviewPayout({
        id: req.params.id || '',
        decision,
        reviewerUsername: authUser.username,
        note: typeof req.body?.note === 'string' ? req.body.note : undefined,
      });
      if (!outcome.ok) {
        return res.status(outcome.status).json({ ok: false, error: outcome.error });
      }
      deps.addAuditLog(
        decision === 'approve' ? 'CREATOR_CEKIM_ONAYLANDI' : 'CREATOR_CEKIM_REDDEDILDI',
        `${authUser.username}, ${outcome.request.ownerUsername} çekim talebini (${outcome.request.id} · ₺${outcome.request.amountTry}) ${decision} olarak güncelledi.`,
        'info'
      );
      return res.json({ ok: true, request: outcome.request });
    }
  );
}
