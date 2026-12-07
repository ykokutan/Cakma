import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SqliteKvBackend } from '../sqliteStore.js';
import {
  createDefaultPaymentProviders,
  VALID_PAYMENT_PROVIDERS,
  type CouponCode,
  type PaymentOrder,
  type PaymentOrderPurpose,
  type PaymentProviderConfig,
  type PaymentProviderId,
  type PersistedPaymentHubState,
} from './paymentProvidersAndCrypto.js';

function maskSecret(val: string): string {
  return val && val.trim() ? '***' : '';
}

function isMaskPlaceholder(val: unknown): boolean {
  return typeof val === 'string' && val.trim() === '***';
}

const PAYMENT_HUB_KV_KEY = 'store:payment_hub';

export class PaymentHubStore {
  private readonly filePath: string;
  private kvBackend?: SqliteKvBackend;
  private state: PersistedPaymentHubState;

  constructor(filePath: string, kvBackend?: SqliteKvBackend) {
    this.filePath = filePath;
    this.kvBackend = kvBackend;
    this.state = this.load();
  }

  attachKvBackend(kvBackend: SqliteKvBackend): void {
    this.kvBackend = kvBackend;
    if (!kvBackend.isActive()) return;
    const fromSql =
      kvBackend.get<Partial<PersistedPaymentHubState>>(PAYMENT_HUB_KV_KEY) ??
      kvBackend.importLegacy?.<Partial<PersistedPaymentHubState>>(PAYMENT_HUB_KV_KEY, this.filePath);
    if (fromSql) this.state = this.hydrateState(fromSql);
    else kvBackend.set(PAYMENT_HUB_KV_KEY, this.state);
  }

  private hydrateState(parsed: Partial<PersistedPaymentHubState>): PersistedPaymentHubState {
    const defaults = createDefaultPaymentProviders();
    for (const id of VALID_PAYMENT_PROVIDERS) {
      if (parsed.providers?.[id]) defaults[id] = { ...defaults[id], ...parsed.providers[id], id };
    }
    return {
      providers: defaults,
      orders: Array.isArray(parsed.orders) ? parsed.orders.slice(0, 500) : [],
      coupons: Array.isArray(parsed.coupons) ? parsed.coupons.slice(0, 100) : [],
    };
  }

  private load(): PersistedPaymentHubState {
    const defaults = createDefaultPaymentProviders();
    if (this.kvBackend?.isActive()) {
      const fromSql =
        this.kvBackend.get<Partial<PersistedPaymentHubState>>(PAYMENT_HUB_KV_KEY) ??
        this.kvBackend.importLegacy?.<Partial<PersistedPaymentHubState>>(PAYMENT_HUB_KV_KEY, this.filePath);
      if (fromSql) return this.hydrateState(fromSql);
    }
    try {
      if (fs.existsSync(this.filePath)) {
        return this.hydrateState(JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Partial<PersistedPaymentHubState>);
      }
    } catch {}
    return { providers: defaults, orders: [], coupons: [] };
  }

  private persist(): void {
    if (this.kvBackend?.isActive()) {
      this.kvBackend.set(PAYMENT_HUB_KV_KEY, this.state);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {}
  }

  getProviders(): Record<PaymentProviderId, PaymentProviderConfig> {
    return this.state.providers;
  }

  getMaskedProviders(): PaymentProviderConfig[] {
    return VALID_PAYMENT_PROVIDERS.map((id) => {
      const p = this.state.providers[id];
      return {
        ...p,
        merchantSalt: maskSecret(p.merchantSalt),
        apiKey: maskSecret(p.apiKey),
        secretKey: maskSecret(p.secretKey),
        webhookSecret: maskSecret(p.webhookSecret),
      };
    });
  }

  updateProviders(patches: Array<Partial<PaymentProviderConfig> & { id: PaymentProviderId }>): PaymentProviderConfig[] {
    for (const patch of patches) {
      if (!VALID_PAYMENT_PROVIDERS.includes(patch.id)) continue;
      const cur = this.state.providers[patch.id];
      const next: PaymentProviderConfig = {
        ...cur,
        enabled: typeof patch.enabled === 'boolean' ? patch.enabled : cur.enabled,
        sandbox: typeof patch.sandbox === 'boolean' ? patch.sandbox : cur.sandbox,
        merchantId: patch.merchantId !== undefined ? String(patch.merchantId).trim().slice(0, 128) : cur.merchantId,
        merchantSalt:
          patch.merchantSalt !== undefined && !isMaskPlaceholder(patch.merchantSalt)
            ? String(patch.merchantSalt).trim().slice(0, 256)
            : cur.merchantSalt,
        apiKey:
          patch.apiKey !== undefined && !isMaskPlaceholder(patch.apiKey)
            ? String(patch.apiKey).trim().slice(0, 256)
            : cur.apiKey,
        secretKey:
          patch.secretKey !== undefined && !isMaskPlaceholder(patch.secretKey)
            ? String(patch.secretKey).trim().slice(0, 256)
            : cur.secretKey,
        webhookSecret:
          patch.webhookSecret !== undefined && !isMaskPlaceholder(patch.webhookSecret)
            ? String(patch.webhookSecret).trim().slice(0, 256)
            : cur.webhookSecret,
        checkoutBaseUrl:
          patch.checkoutBaseUrl !== undefined ? String(patch.checkoutBaseUrl).trim().slice(0, 300) : cur.checkoutBaseUrl,
        minAmountTry:
          patch.minAmountTry !== undefined ? Math.max(1, Math.min(10000, Number(patch.minAmountTry) || 20)) : cur.minAmountTry,
        maxAmountTry:
          patch.maxAmountTry !== undefined
            ? Math.max(50, Math.min(100000, Number(patch.maxAmountTry) || 25000))
            : cur.maxAmountTry,
      };
      this.state.providers[patch.id] = next;
    }
    this.persist();
    return this.getMaskedProviders();
  }

  createOrder(params: {
    provider: PaymentProviderId;
    purpose: PaymentOrderPurpose;
    username: string;
    amount: number;
    walletCreditAmount?: number;
    couponCode?: string;
    discountAmount?: number;
    sandbox: boolean;
  }): PaymentOrder {
    const order: PaymentOrder = {
      id: `ord_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      provider: params.provider,
      purpose: params.purpose,
      username: params.username,
      amount: Math.round(params.amount * 100) / 100,
      ...(params.walletCreditAmount !== undefined
        ? { walletCreditAmount: Math.round(params.walletCreditAmount * 100) / 100 }
        : {}),
      ...(params.couponCode ? { couponCode: params.couponCode } : {}),
      ...(params.discountAmount ? { discountAmount: params.discountAmount } : {}),
      currency: 'TRY',
      status: 'pending',
      sandbox: params.sandbox,
      sandboxConfirmToken: params.sandbox ? crypto.randomBytes(12).toString('hex') : undefined,
      createdAt: new Date().toISOString(),
    };
    this.state.orders.unshift(order);
    if (this.state.orders.length > 500) this.state.orders = this.state.orders.slice(0, 500);
    this.persist();
    return order;
  }

  listCoupons(): CouponCode[] {
    return [...(this.state.coupons || [])];
  }

  upsertCoupon(input: {
    code: string;
    type: 'percent' | 'fixed';
    value: number;
    maxUses?: number;
    minAmountTry?: number;
    expiresAt?: string;
    active?: boolean;
  }): CouponCode {
    const cleanCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
    const list = this.state.coupons || (this.state.coupons = []);
    const existing = list.find((c) => c.code === cleanCode);
    const entry: CouponCode = {
      code: cleanCode,
      type: input.type === 'fixed' ? 'fixed' : 'percent',
      value: Math.max(1, Math.min(input.type === 'fixed' ? 10000 : 90, Number(input.value) || 10)),
      maxUses: Math.max(0, Math.floor(Number(input.maxUses) || 0)),
      uses: existing?.uses || 0,
      minAmountTry: Math.max(0, Number(input.minAmountTry) || 0),
      expiresAt: input.expiresAt,
      active: input.active !== undefined ? input.active : true,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    const idx = list.findIndex((c) => c.code === cleanCode);
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    this.state.coupons = list.slice(0, 100);
    this.persist();
    return entry;
  }

  deleteCoupon(code: string): boolean {
    const target = code.trim().toUpperCase();
    const list = this.state.coupons || [];
    const next = list.filter((c) => c.code.toUpperCase() !== target);
    if (next.length === list.length) return false;
    this.state.coupons = next;
    this.persist();
    return true;
  }

  getOrder(orderId: string): PaymentOrder | undefined {
    return this.state.orders.find((o) => o.id === orderId);
  }

  listOrdersForUser(username: string): PaymentOrder[] {
    const target = username.toLowerCase();
    return this.state.orders
      .filter((o) => o.username.toLowerCase() === target)
      .slice(0, 50)
      .map((o) => ({ ...o, sandboxConfirmToken: undefined }));
  }

  listRecentOrders(limit = 50): PaymentOrder[] {
    return this.state.orders.slice(0, limit).map((o) => ({ ...o, sandboxConfirmToken: undefined }));
  }

  markOrderPaid(orderId: string, externalRef?: string): { changed: boolean; order?: PaymentOrder } {
    const order = this.getOrder(orderId);
    if (!order) return { changed: false };
    if (order.status === 'paid' || order.status === 'refunded') return { changed: false, order };
    order.status = 'paid';
    order.paidAt = new Date().toISOString();
    order.sandboxConfirmToken = undefined;
    if (externalRef) order.externalRef = externalRef.slice(0, 128);
    if (order.couponCode) {
      const coupon = (this.state.coupons || []).find((c) => c.code.toUpperCase() === order.couponCode!.toUpperCase());
      if (coupon) coupon.uses += 1;
    }
    this.persist();
    return { changed: true, order };
  }

  refundOrder(orderId: string, actorUsername: string, reason = 'Yönetici iadesi'): { changed: boolean; order?: PaymentOrder } {
    const order = this.getOrder(orderId);
    if (!order || order.status !== 'paid') return { changed: false, order };
    order.status = 'refunded';
    order.refundedAt = new Date().toISOString();
    order.refundReason = reason.trim().slice(0, 140) || 'Yönetici iadesi';
    order.refundedBy = actorUsername;
    this.persist();
    return { changed: true, order };
  }
}
