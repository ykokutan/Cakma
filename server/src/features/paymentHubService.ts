import type { Express, RequestHandler } from 'express';
import { z } from 'zod';
import type { RegisteredAccount } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import { validateBody } from '../validation/index.js';
import {
  VALID_PAYMENT_PROVIDERS,
  buildPaymentCheckoutDescriptor,
  buildPaymentReceiptHtml,
  createDefaultPaymentProviders,
  initializeLiveProviderCheckout,
  signPaytrToken,
  validateCouponCode,
  verifyIyzicoWebhookSignature,
  verifyPaytrCallbackSignature,
  verifyShopierSignature,
  verifyStripeWebhookSignature,
  type CouponCode,
  type PaymentOrder,
  type PaymentOrderPurpose,
  type PaymentOrderStatus,
  type PaymentProviderConfig,
  type PaymentProviderId,
  type PersistedPaymentHubState,
} from './paymentProvidersAndCrypto.js';
import { PaymentHubStore } from './paymentHubStore.js';

export {
  VALID_PAYMENT_PROVIDERS,
  createDefaultPaymentProviders,
  signPaytrToken,
  verifyPaytrCallbackSignature,
  verifyShopierSignature,
  verifyIyzicoWebhookSignature,
  verifyStripeWebhookSignature,
  buildPaymentCheckoutDescriptor,
  validateCouponCode,
  initializeLiveProviderCheckout,
  buildPaymentReceiptHtml,
  PaymentHubStore,
  type PaymentProviderId,
  type PaymentOrderStatus,
  type PaymentOrderPurpose,
  type CouponCode,
  type PaymentProviderConfig,
  type PaymentOrder,
  type PersistedPaymentHubState,
};

const couponValidateSchema = z.object({
  code: z.string().trim().min(1, 'Kupon kodu boş olamaz.').max(32),
  amount: z.coerce.number().finite().positive('Geçerli bir tutar girin.'),
});

const sandboxCompleteSchema = z.object({
  orderId: z.string().trim().min(1).max(128),
  sandboxConfirmToken: z.string().trim().min(1).max(128),
});

const adminCouponCreateSchema = z.object({
  code: z.string().trim().min(3, 'Kupon kodu en az 3 karakter olmalıdır.').max(32),
  type: z.enum(['percent', 'fixed']).optional(),
  value: z.coerce.number().optional(),
  maxUses: z.coerce.number().optional(),
  minAmountTry: z.coerce.number().optional(),
  expiresAt: z.string().trim().optional(),
  active: z.boolean().optional(),
});

export function registerPaymentHubRoutes(
  app: Express,
  deps: {
    store: PaymentHubStore;
    requireAuth: RequestHandler;
    requireAdminPermission: (permission: AdminPermission) => RequestHandler;
    registeredAccounts: Map<string, RegisteredAccount>;
    saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
    emitToUserSockets: (username: string, event: string, payload: unknown) => void;
    recordPaymentWebhookEvent?: (ev: {
      eventId: string;
      eventType: 'wallet_topup' | 'license_purchase';
      username: string;
      summary: string;
    }) => void;
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
    fetchImpl?: typeof fetch;
    verifyStepUpIfRequired?: RequestHandler;
  }
): void {
  const creditOrderAccount = (order: PaymentOrder, eventSource: string): number | null => {
    const acc = deps.registeredAccounts.get(order.username.toLowerCase());
    if (!acc) return null;
    const creditAmt = order.walletCreditAmount ?? order.amount;
    acc.walletBalance = Math.round(((acc.walletBalance || 0) + creditAmt) * 100) / 100;
    deps.saveAccounts(deps.registeredAccounts);
    deps.emitToUserSockets(acc.username, 'wallet_balance_updated', {
      walletBalance: acc.walletBalance,
      delta: creditAmt,
      orderId: order.id,
      provider: order.provider,
    });
    deps.recordPaymentWebhookEvent?.({
      eventId: `${eventSource}_${order.id}`,
      eventType: order.purpose,
      username: acc.username,
      summary: `${order.provider.toUpperCase()} +₺${creditAmt} (${order.id})`,
    });
    deps.addAuditLog(
      'ODEME_CUZDAN_YUKLEME',
      `${acc.username} hesabına ${order.provider.toUpperCase()} ile +₺${creditAmt} yüklendi (${order.id})`,
      'info'
    );
    return acc.walletBalance;
  };

  app.get('/api/payments/providers', deps.requireAuth, (_req, res) => {
    const all = deps.store.getProviders();
    const enabledProviders = VALID_PAYMENT_PROVIDERS.map((id) => all[id])
      .filter((p) => p.enabled)
      .map((p) => ({
        id: p.id,
        label: p.label,
        description: p.description,
        sandbox: p.sandbox,
        minAmountTry: p.minAmountTry,
        maxAmountTry: p.maxAmountTry,
      }));
    res.json({ ok: true, providers: enabledProviders });
  });

  app.post('/api/payments/coupons/validate', deps.requireAuth, validateBody(couponValidateSchema), (req, res) => {
    const { code, amount } = req.body as z.infer<typeof couponValidateSchema>;
    const result = validateCouponCode(deps.store.listCoupons(), code, amount);
    if (!result.valid) return res.status(400).json({ ok: false, error: result.error });
    return res.json({
      ok: true,
      coupon: result.coupon,
      discountAmount: result.discountAmount,
      finalAmount: result.finalAmount,
    });
  });

  app.post('/api/payments/checkout', deps.requireAuth, async (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const providerId = String(body.provider || '').trim() as PaymentProviderId;
    if (!VALID_PAYMENT_PROVIDERS.includes(providerId)) {
      return res.status(400).json({ ok: false, error: 'Geçersiz ödeme sağlayıcısı.' });
    }
    const providerCfg = deps.store.getProviders()[providerId];
    if (!providerCfg?.enabled) {
      return res.status(400).json({ ok: false, error: `${providerCfg?.label || providerId} şu anda aktif değil.` });
    }
    const baseAmount = Number(body.amount);
    if (!Number.isFinite(baseAmount) || baseAmount < providerCfg.minAmountTry || baseAmount > providerCfg.maxAmountTry) {
      return res.status(400).json({
        ok: false,
        error: `Tutar ₺${providerCfg.minAmountTry} ile ₺${providerCfg.maxAmountTry} arasında olmalıdır.`,
      });
    }

    let finalAmount = baseAmount;
    let couponCode: string | undefined;
    let discountAmount = 0;
    const requestedCoupon = String(body.couponCode || '').trim();
    if (requestedCoupon) {
      const check = validateCouponCode(deps.store.listCoupons(), requestedCoupon, baseAmount);
      if (!check.valid) return res.status(400).json({ ok: false, error: check.error });
      finalAmount = check.finalAmount;
      discountAmount = check.discountAmount;
      couponCode = check.coupon?.code;
    }

    const isSandbox = providerCfg.sandbox || !providerCfg.apiKey || !providerCfg.secretKey;
    const order = deps.store.createOrder({
      provider: providerId,
      purpose: body.purpose === 'license_purchase' ? 'license_purchase' : 'wallet_topup',
      username: authUser.username,
      amount: finalAmount,
      walletCreditAmount: baseAmount,
      couponCode,
      discountAmount,
      sandbox: isSandbox,
    });

    const descriptor = await initializeLiveProviderCheckout({
      provider: providerCfg,
      order,
      email: authUser.account.email || `${authUser.username}@cakma.local`,
      userIp: req.ip || '127.0.0.1',
      fetchImpl: deps.fetchImpl,
    });

    if (!descriptor.ok) {
      return res.status(502).json({ ok: false, error: descriptor.error || 'Canlı ödeme sağlayıcısı oturum açamadı.' });
    }

    return res.status(201).json({
      ok: true,
      mode: descriptor.mode,
      checkoutUrl: descriptor.checkoutUrl,
      order: {
        id: order.id,
        provider: order.provider,
        amount: order.amount,
        walletCreditAmount: order.walletCreditAmount,
        couponCode: order.couponCode,
        discountAmount: order.discountAmount,
        currency: order.currency,
        status: order.status,
        sandbox: order.sandbox,
        createdAt: order.createdAt,
      },
      sandboxConfirmToken: order.sandboxConfirmToken,
    });
  });

  app.post('/api/payments/sandbox/complete', deps.requireAuth, validateBody(sandboxCompleteSchema), (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const { orderId, sandboxConfirmToken: token } = req.body as z.infer<typeof sandboxCompleteSchema>;
    const order = deps.store.getOrder(orderId);
    if (!order || order.username.toLowerCase() !== authUser.username.toLowerCase()) {
      return res.status(404).json({ ok: false, error: 'Ödeme siparişi bulunamadı.' });
    }
    if (!order.sandbox) return res.status(400).json({ ok: false, error: 'Bu sipariş canlı ödeme modundadır.' });
    if (order.status === 'paid') {
      return res.json({
        ok: true,
        duplicate: true,
        order: { ...order, sandboxConfirmToken: undefined },
        walletBalance: authUser.account.walletBalance ?? 0,
      });
    }
    if (!order.sandboxConfirmToken || order.sandboxConfirmToken !== token) {
      return res.status(403).json({ ok: false, error: 'Geçersiz Sandbox onay belirteci.' });
    }

    const marked = deps.store.markOrderPaid(order.id, `sandbox_${Date.now()}`);
    if (!marked.changed || !marked.order) return res.status(409).json({ ok: false, error: 'Sipariş durumu güncellenemedi.' });
    const newBalance = creditOrderAccount(marked.order, 'sandbox');
    return res.json({
      ok: true,
      order: { ...marked.order, sandboxConfirmToken: undefined },
      walletBalance: newBalance ?? authUser.account.walletBalance ?? 0,
    });
  });

  app.post('/api/payments/webhook/:provider', (req, res) => {
    const providerId = String(req.params.provider || '').trim() as PaymentProviderId;
    if (!VALID_PAYMENT_PROVIDERS.includes(providerId)) {
      return res.status(404).json({ ok: false, error: 'Bilinmeyen ödeme sağlayıcısı.' });
    }
    const cfg = deps.store.getProviders()[providerId];
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const payloadStr = JSON.stringify(body);

    let verified = false;
    if (providerId === 'stripe') {
      verified = verifyStripeWebhookSignature({
        webhookSecret: cfg.webhookSecret || cfg.secretKey,
        stripeSignatureHeader: String(req.headers['stripe-signature'] || ''),
        payloadString: payloadStr,
      });
    } else if (providerId === 'iyzico') {
      verified = verifyIyzicoWebhookSignature({
        secretKey: cfg.webhookSecret || cfg.secretKey,
        payloadString: payloadStr,
        receivedSignature: String(req.headers['x-iyz-signature-v3'] || req.headers['x-iyz-signature'] || ''),
      });
    } else if (providerId === 'paytr') {
      verified = verifyPaytrCallbackSignature({
        merchantOid: String(body.merchant_oid || body.orderId || ''),
        merchantSalt: cfg.merchantSalt,
        status: String(body.status || 'success'),
        totalAmount: String(body.total_amount ?? body.amount ?? ''),
        merchantKey: cfg.secretKey || cfg.webhookSecret,
        receivedHash: String(body.hash || req.headers['x-paytr-signature'] || ''),
      });
    } else if (providerId === 'shopier') {
      verified = verifyShopierSignature({
        randomNr: String(body.random_nr || ''),
        platformOrderId: String(body.platform_order_id || body.orderId || ''),
        totalOrderValue: String(body.total_order_value ?? body.amount ?? ''),
        currency: String(body.currency ?? 0),
        apiSecret: cfg.webhookSecret || cfg.secretKey,
        receivedSignature: String(body.signature || req.headers['x-shopier-signature'] || ''),
      });
    }

    if (!verified) return res.status(401).json({ ok: false, error: 'Ödeme webhook imzası doğrulanamadı.' });

    const orderId = String(body.orderId || body.merchant_oid || body.platform_order_id || body.conversationId || '').trim();
    const order = deps.store.getOrder(orderId);
    if (!order) return res.status(404).json({ ok: false, error: 'Sipariş bulunamadı.' });
    if (order.status === 'paid') return res.json({ ok: true, duplicate: true, orderId: order.id });

    const marked = deps.store.markOrderPaid(order.id, String(body.paymentId || body.id || `${providerId}_live`));
    if (marked.changed && marked.order) {
      const walletBalance = creditOrderAccount(marked.order, providerId);
      return res.json({ ok: true, orderId: order.id, walletBalance });
    }
    return res.json({ ok: true, duplicate: true, orderId: order.id });
  });

  app.get('/api/payments/orders', deps.requireAuth, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    res.json({ ok: true, orders: deps.store.listOrdersForUser(authUser.username) });
  });

  app.get('/api/payments/orders/:id/receipt', deps.requireAuth, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const order = deps.store.getOrder(req.params.id);
    if (!order || (order.username.toLowerCase() !== authUser.username.toLowerCase() && authUser.role !== 'admin')) {
      return res.status(404).send('Makbuz bulunamadı.');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(buildPaymentReceiptHtml(order));
  });

  app.get('/api/admin/payments/config', deps.requireAdminPermission('manage_store'), (_req, res) => {
    res.json({ ok: true, providers: deps.store.getMaskedProviders(), orders: deps.store.listRecentOrders(40) });
  });

  app.put('/api/admin/payments/config', deps.requireAdminPermission('manage_store'), (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawList = Array.isArray(body.providers) ? body.providers : [];
    const updated = deps.store.updateProviders(rawList as Array<Partial<PaymentProviderConfig> & { id: PaymentProviderId }>);
    deps.addAuditLog(
      'ODEME_SAGLAYICI_GUNCELLE',
      `Aktif sağlayıcılar: ${updated.filter((p) => p.enabled).map((p) => p.id).join(', ') || 'yok'}`,
      'info'
    );
    res.json({ ok: true, providers: updated });
  });

  app.get('/api/admin/payments/coupons', deps.requireAdminPermission('manage_store'), (_req, res) => {
    res.json({ ok: true, coupons: deps.store.listCoupons() });
  });

  app.post(
    '/api/admin/payments/coupons',
    deps.requireAdminPermission('manage_store'),
    validateBody(adminCouponCreateSchema),
    (req, res) => {
      const body = req.body as z.infer<typeof adminCouponCreateSchema>;
      const coupon = deps.store.upsertCoupon({
        code: body.code,
        type: body.type === 'fixed' ? 'fixed' : 'percent',
        value: Number(body.value) || 10,
        maxUses: Number(body.maxUses) || 0,
        minAmountTry: Number(body.minAmountTry) || 0,
        expiresAt: body.expiresAt && body.expiresAt.trim() ? body.expiresAt.trim() : undefined,
        active: typeof body.active === 'boolean' ? body.active : true,
      });
      deps.addAuditLog('KUPON_OLUSTUR', `${coupon.code} (${coupon.type}:${coupon.value})`, 'info');
      return res.status(201).json({ ok: true, coupon, coupons: deps.store.listCoupons() });
    }
  );

  app.delete('/api/admin/payments/coupons/:code', deps.requireAdminPermission('manage_store'), (req, res) => {
    const ok = deps.store.deleteCoupon(String(req.params.code || ''));
    if (!ok) return res.status(404).json({ ok: false, error: 'Kupon bulunamadı.' });
    return res.json({ ok: true, coupons: deps.store.listCoupons() });
  });

  const stepUpMw: RequestHandler = deps.verifyStepUpIfRequired || ((_req, _res, next) => next());
  app.post('/api/admin/payments/orders/:orderId/refund', deps.requireAdminPermission('manage_store'), stepUpMw, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { reason?: string };
    const orderId = String(req.params.orderId || '').trim();
    const refunded = deps.store.refundOrder(orderId, authUser.username, body.reason);
    if (!refunded.changed || !refunded.order) {
      return res.status(400).json({ ok: false, error: 'Sipariş bulunamadı veya yalnızca ödenmiş siparişler iade edilebilir.' });
    }
    const order = refunded.order;
    const creditDeduct = order.walletCreditAmount ?? order.amount;
    const acc = deps.registeredAccounts.get(order.username.toLowerCase());
    if (acc) {
      acc.walletBalance = Math.max(0, Math.round(((acc.walletBalance || 0) - creditDeduct) * 100) / 100);
      deps.saveAccounts(deps.registeredAccounts);
      deps.emitToUserSockets(acc.username, 'wallet_balance_updated', {
        walletBalance: acc.walletBalance,
        delta: -creditDeduct,
        orderId: order.id,
        provider: `${order.provider}_refund`,
      });
    }
    deps.addAuditLog('ODEME_IADE', `${authUser.username}, ${order.id} (${order.username} · -₺${creditDeduct}) siparişini iade etti.`, 'warn');
    return res.json({
      ok: true,
      order: { ...order, sandboxConfirmToken: undefined },
      walletBalance: acc?.walletBalance ?? 0,
    });
  });
}
