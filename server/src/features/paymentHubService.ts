import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, RequestHandler } from 'express';
import type { RegisteredAccount } from '../types.js';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import type { SqliteKvBackend } from '../sqliteStore.js';

export type PaymentProviderId = 'iyzico' | 'paytr' | 'shopier' | 'stripe';
export type PaymentOrderStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type PaymentOrderPurpose = 'wallet_topup' | 'license_purchase';

export interface CouponCode {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  maxUses: number;
  uses: number;
  minAmountTry: number;
  expiresAt?: string;
  active: boolean;
  createdAt: string;
}

export interface PaymentProviderConfig {
  id: PaymentProviderId;
  label: string;
  description: string;
  enabled: boolean;
  sandbox: boolean;
  merchantId: string;
  merchantSalt: string;
  apiKey: string;
  secretKey: string;
  webhookSecret: string;
  checkoutBaseUrl: string;
  minAmountTry: number;
  maxAmountTry: number;
}

export interface PaymentOrder {
  id: string;
  provider: PaymentProviderId;
  purpose: PaymentOrderPurpose;
  username: string;
  amount: number;
  walletCreditAmount?: number;
  couponCode?: string;
  discountAmount?: number;
  currency: 'TRY';
  status: PaymentOrderStatus;
  sandbox: boolean;
  sandboxConfirmToken?: string;
  externalRef?: string;
  createdAt: string;
  paidAt?: string;
  refundedAt?: string;
  refundReason?: string;
  refundedBy?: string;
}

export interface PersistedPaymentHubState {
  providers: Record<PaymentProviderId, PaymentProviderConfig>;
  orders: PaymentOrder[];
  coupons?: CouponCode[];
}

export const VALID_PAYMENT_PROVIDERS: PaymentProviderId[] = ['iyzico', 'paytr', 'shopier', 'stripe'];

export function createDefaultPaymentProviders(): Record<PaymentProviderId, PaymentProviderConfig> {
  return {
    iyzico: {
      id: 'iyzico',
      label: 'iyzico (3D Secure)',
      description: 'Türkiye yerli banka/kredi kartları, 3DS ve taksit desteği.',
      enabled: false,
      sandbox: true,
      merchantId: '',
      merchantSalt: '',
      apiKey: '',
      secretKey: '',
      webhookSecret: '',
      checkoutBaseUrl: 'https://sandbox-api.iyzipay.com',
      minAmountTry: 20,
      maxAmountTry: 25000,
    },
    paytr: {
      id: 'paytr',
      label: 'PayTR Sanal POS',
      description: 'Anında 3D kart tahsilatı, Havale/EFT ve düşük komisyon.',
      enabled: false,
      sandbox: true,
      merchantId: '',
      merchantSalt: '',
      apiKey: '',
      secretKey: '',
      webhookSecret: '',
      checkoutBaseUrl: 'https://www.paytr.com/odeme/api/get-token',
      minAmountTry: 20,
      maxAmountTry: 25000,
    },
    shopier: {
      id: 'shopier',
      label: 'Shopier',
      description: 'Bireysel veya şirket hesabı için hızlı ödeme linki ve webhook.',
      enabled: false,
      sandbox: true,
      merchantId: '',
      merchantSalt: '',
      apiKey: '',
      secretKey: '',
      webhookSecret: '',
      checkoutBaseUrl: 'https://www.shopier.com/ShowProduct/api_pay4.php',
      minAmountTry: 20,
      maxAmountTry: 20000,
    },
    stripe: {
      id: 'stripe',
      label: 'Stripe Checkout',
      description: 'Uluslararası Visa / Mastercard / Apple Pay / Google Pay ödemeleri.',
      enabled: false,
      sandbox: true,
      merchantId: '',
      merchantSalt: '',
      apiKey: '',
      secretKey: '',
      webhookSecret: '',
      checkoutBaseUrl: 'https://api.stripe.com/v1/checkout/sessions',
      minAmountTry: 25,
      maxAmountTry: 50000,
    },
  };
}

function constantTimeHexEqual(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf-8'), Buffer.from(cleanB, 'utf-8'));
}

function constantTimeBase64Equal(a: string, b: string): boolean {
  const cleanA = a.trim();
  const cleanB = b.trim();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf-8'), Buffer.from(cleanB, 'utf-8'));
}

export function signPaytrToken(params: {
  merchantId: string;
  userIp: string;
  merchantOid: string;
  email: string;
  paymentAmountKurus: number;
  merchantSalt: string;
  merchantKey: string;
}): string {
  const hashStr = `${params.merchantId}${params.userIp}${params.merchantOid}${params.email}${params.paymentAmountKurus}${params.merchantSalt}`;
  return crypto.createHmac('sha256', params.merchantKey).update(hashStr).digest('base64');
}

export function verifyPaytrCallbackSignature(params: {
  merchantOid: string;
  merchantSalt: string;
  status: string;
  totalAmount: string | number;
  merchantKey: string;
  receivedHash: string;
}): boolean {
  if (!params.merchantKey || !params.merchantSalt || !params.receivedHash) return false;
  const raw = `${params.merchantOid}${params.merchantSalt}${params.status}${params.totalAmount}`;
  const expected = crypto.createHmac('sha256', params.merchantKey).update(raw).digest('base64');
  return constantTimeBase64Equal(params.receivedHash, expected);
}

export function verifyShopierSignature(params: {
  randomNr: string;
  platformOrderId: string;
  totalOrderValue: string | number;
  currency: string | number;
  apiSecret: string;
  receivedSignature: string;
}): boolean {
  if (!params.apiSecret || !params.receivedSignature) return false;
  const raw = `${params.randomNr}${params.platformOrderId}${params.totalOrderValue}${params.currency}`;
  const expectedB64 = crypto.createHmac('sha256', params.apiSecret).update(raw).digest('base64');
  const expectedHex = crypto.createHmac('sha256', params.apiSecret).update(raw).digest('hex');
  return (
    constantTimeBase64Equal(params.receivedSignature, expectedB64) ||
    constantTimeHexEqual(params.receivedSignature, expectedHex)
  );
}

export function verifyIyzicoWebhookSignature(params: {
  secretKey: string;
  payloadString: string;
  receivedSignature: string;
}): boolean {
  if (!params.secretKey || !params.receivedSignature) return false;
  const expectedHex = crypto.createHmac('sha256', params.secretKey).update(params.payloadString).digest('hex');
  const expectedB64 = crypto
    .createHmac('sha256', params.secretKey)
    .update(params.payloadString)
    .digest('base64');
  const clean = params.receivedSignature.replace(/^sha256=/i, '');
  return constantTimeHexEqual(clean, expectedHex) || constantTimeBase64Equal(clean, expectedB64);
}

export function verifyStripeWebhookSignature(params: {
  webhookSecret: string;
  stripeSignatureHeader: string;
  payloadString: string;
  nowSec?: number;
  toleranceSec?: number;
}): boolean {
  if (!params.webhookSecret || !params.stripeSignatureHeader) return false;
  const parts = params.stripeSignatureHeader.split(',').map((p) => p.trim());
  let timestamp = '';
  const signatures: string[] = [];
  for (const part of parts) {
    if (part.startsWith('t=')) timestamp = part.slice(2);
    if (part.startsWith('v1=')) signatures.push(part.slice(3));
  }
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || signatures.length === 0) return false;
  const now = params.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = params.toleranceSec ?? 300;
  if (Math.abs(now - tsNum) > tolerance) return false;

  const signedPayload = `${timestamp}.${params.payloadString}`;
  const expected = crypto.createHmac('sha256', params.webhookSecret).update(signedPayload).digest('hex');
  return signatures.some((sig) => constantTimeHexEqual(sig, expected));
}

export function buildPaymentCheckoutDescriptor(params: {
  provider: PaymentProviderConfig;
  order: PaymentOrder;
  email: string;
  userIp?: string;
}): { checkoutUrl: string; mode: 'sandbox' | 'live' } {
  const { provider, order, email, userIp = '127.0.0.1' } = params;
  if (provider.sandbox || !provider.apiKey || !provider.secretKey) {
    return {
      mode: 'sandbox',
      checkoutUrl: `/api/payments/sandbox/checkout/${order.id}`,
    };
  }

  if (provider.id === 'paytr') {
    const token = signPaytrToken({
      merchantId: provider.merchantId,
      userIp,
      merchantOid: order.id,
      email,
      paymentAmountKurus: Math.round(order.amount * 100),
      merchantSalt: provider.merchantSalt,
      merchantKey: provider.secretKey,
    });
    const base = (provider.checkoutBaseUrl || 'https://www.paytr.com/odeme/api/get-token').trim();
    return {
      mode: 'live',
      checkoutUrl: `${base}?merchant_oid=${encodeURIComponent(order.id)}&paytr_token=${encodeURIComponent(token)}`,
    };
  }

  const base = (provider.checkoutBaseUrl || '').trim() || 'https://checkout.cakma.local';
  const sep = base.includes('?') ? '&' : '?';
  return {
    mode: 'live',
    checkoutUrl: `${base}${sep}order_id=${encodeURIComponent(order.id)}&amount=${order.amount}`,
  };
}

export function validateCouponCode(
  coupons: CouponCode[],
  rawCode: string,
  baseAmount: number,
  nowMs: number = Date.now()
): {
  valid: boolean;
  coupon?: CouponCode;
  discountAmount: number;
  finalAmount: number;
  error?: string;
} {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'Kupon kodu boş olamaz.' };
  }
  const coupon = coupons.find((c) => c.code.toUpperCase() === code);
  if (!coupon || !coupon.active) {
    return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'Geçersiz veya pasif kupon kodu.' };
  }
  if (coupon.expiresAt) {
    const exp = Date.parse(coupon.expiresAt);
    if (Number.isFinite(exp) && exp <= nowMs) {
      return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'Kupon kodunun süresi dolmuş.' };
    }
  }
  if (coupon.maxUses > 0 && coupon.uses >= coupon.maxUses) {
    return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'Kupon kullanım limiti dolmuş.' };
  }
  if (baseAmount < (coupon.minAmountTry || 0)) {
    return {
      valid: false,
      discountAmount: 0,
      finalAmount: baseAmount,
      error: `Bu kupon en az ₺${coupon.minAmountTry} yüklemelerde geçerlidir.`,
    };
  }
  const rawDiscount =
    coupon.type === 'percent'
      ? Math.round(baseAmount * Math.min(90, Math.max(1, coupon.value))) / 100
      : Math.max(0, coupon.value);
  const discountAmount = Math.min(Math.max(0, baseAmount - 1), Math.round(rawDiscount * 100) / 100);
  const finalAmount = Math.max(1, Math.round((baseAmount - discountAmount) * 100) / 100);
  return { valid: true, coupon, discountAmount, finalAmount };
}

export async function initializeLiveProviderCheckout(params: {
  provider: PaymentProviderConfig;
  order: PaymentOrder;
  email: string;
  userIp?: string;
  publicBaseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; mode: 'sandbox' | 'live'; checkoutUrl: string; externalRef?: string; error?: string }> {
  const { provider, order, email, userIp = '127.0.0.1', publicBaseUrl = 'https://ses.yahyakemalokutan.com' } = params;
  if (provider.sandbox || !provider.apiKey || !provider.secretKey) {
    const fallback = buildPaymentCheckoutDescriptor({ provider, order, email, userIp });
    return { ok: true, mode: fallback.mode, checkoutUrl: fallback.checkoutUrl };
  }

  const doFetch = params.fetchImpl || fetch;
  try {
    if (provider.id === 'stripe') {
      const form = new URLSearchParams();
      form.set('mode', 'payment');
      form.set('success_url', `${publicBaseUrl}/?payment=success&order=${encodeURIComponent(order.id)}`);
      form.set('cancel_url', `${publicBaseUrl}/?payment=cancelled&order=${encodeURIComponent(order.id)}`);
      form.set('client_reference_id', order.id);
      form.set('customer_email', email);
      form.set('line_items[0][quantity]', '1');
      form.set('line_items[0][price_data][currency]', 'try');
      form.set('line_items[0][price_data][unit_amount]', String(Math.round(order.amount * 100)));
      form.set('line_items[0][price_data][product_data][name]', `Çakma Cüzdan Yükleme (${order.id})`);
      const res = await doFetch(provider.checkoutBaseUrl || 'https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${provider.secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      const json = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!res.ok || !json.url) {
        return {
          ok: false,
          mode: 'live',
          checkoutUrl: '',
          error: json.error?.message || `Stripe Checkout hatası (HTTP ${res.status})`,
        };
      }
      return { ok: true, mode: 'live', checkoutUrl: json.url, externalRef: json.id };
    }

    if (provider.id === 'paytr') {
      const paymentAmountKurus = Math.round(order.amount * 100);
      const userBasket = Buffer.from(JSON.stringify([[`Çakma Bakiye (${order.id})`, order.amount.toFixed(2), 1]])).toString(
        'base64'
      );
      const hashStr = `${provider.merchantId}${userIp}${order.id}${email}${paymentAmountKurus}${userBasket}00TL0${provider.merchantSalt}`;
      const paytrToken = crypto.createHmac('sha256', provider.secretKey).update(hashStr).digest('base64');
      const form = new URLSearchParams({
        merchant_id: provider.merchantId,
        user_ip: userIp,
        merchant_oid: order.id,
        email,
        payment_amount: String(paymentAmountKurus),
        paytr_token: paytrToken,
        user_basket: userBasket,
        no_installment: '0',
        max_installment: '0',
        currency: 'TL',
        test_mode: '0',
        merchant_ok_url: `${publicBaseUrl}/?payment=success&order=${encodeURIComponent(order.id)}`,
        merchant_fail_url: `${publicBaseUrl}/?payment=cancelled&order=${encodeURIComponent(order.id)}`,
      });
      const res = await doFetch(provider.checkoutBaseUrl || 'https://www.paytr.com/odeme/api/get-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      const json = (await res.json()) as { status?: string; token?: string; reason?: string };
      if (!res.ok || json.status !== 'success' || !json.token) {
        return {
          ok: false,
          mode: 'live',
          checkoutUrl: '',
          error: json.reason || `PayTR token hatası (HTTP ${res.status})`,
        };
      }
      return {
        ok: true,
        mode: 'live',
        checkoutUrl: `https://www.paytr.com/odeme/guvenli/${encodeURIComponent(json.token)}`,
        externalRef: json.token,
      };
    }

    if (provider.id === 'iyzico') {
      const uriPath = '/payment/iyzipos/checkoutform/initialize/auth/ecom';
      const payloadObj = {
        locale: 'tr',
        conversationId: order.id,
        price: order.amount.toFixed(2),
        paidPrice: order.amount.toFixed(2),
        currency: 'TRY',
        basketId: order.id,
        callbackUrl: `${publicBaseUrl}/api/payments/webhook/iyzico`,
      };
      const payloadStr = JSON.stringify(payloadObj);
      const randomKey = crypto.randomBytes(8).toString('hex');
      const signature = crypto
        .createHmac('sha256', provider.secretKey)
        .update(`${randomKey}${uriPath}${payloadStr}`)
        .digest('hex');
      const authParams = Buffer.from(
        `apiKey:${provider.apiKey}&randomKey:${randomKey}&signature:${signature}`
      ).toString('base64');
      const endpoint = `${(provider.checkoutBaseUrl || 'https://api.iyzipay.com').replace(/\/+$/, '')}${uriPath}`;
      const res = await doFetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `IYZWSv2 ${authParams}`,
          'Content-Type': 'application/json',
        },
        body: payloadStr,
      });
      const json = (await res.json()) as {
        status?: string;
        paymentPageUrl?: string;
        token?: string;
        errorMessage?: string;
      };
      if (!res.ok || json.status === 'failure' || !json.paymentPageUrl) {
        return {
          ok: false,
          mode: 'live',
          checkoutUrl: '',
          error: json.errorMessage || `iyzico Checkout hatası (HTTP ${res.status})`,
        };
      }
      return { ok: true, mode: 'live', checkoutUrl: json.paymentPageUrl, externalRef: json.token };
    }

    const fallback = buildPaymentCheckoutDescriptor({ provider, order, email, userIp });
    return { ok: true, mode: 'live', checkoutUrl: fallback.checkoutUrl };
  } catch (err) {
    return {
      ok: false,
      mode: 'live',
      checkoutUrl: '',
      error: err instanceof Error ? err.message : 'Canlı ödeme sağlayıcısına bağlanılamadı.',
    };
  }
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPaymentReceiptHtml(order: PaymentOrder): string {
  return `<!DOCTYPE html>
<html lang="tr">
<head><meta charset="utf-8"><title>Çakma Ödeme Makbuzu - ${escapeHtml(order.id)}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:#090d16;color:#f8fafc;padding:32px;}
.card{max-width:520px;margin:0 auto;background:#111827;border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:24px;}
.row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:14px;}
.muted{color:#94a3b8;}.amt{font-size:24px;font-weight:800;color:#34d399;margin:12px 0;}</style></head>
<body><div class="card">
<h2>Çakma Elektronik Ödeme Makbuzu</h2>
<div class="amt">₺${order.amount.toFixed(2)}</div>
<div class="row"><span class="muted">Sipariş No</span><span>${escapeHtml(order.id)}</span></div>
<div class="row"><span class="muted">Kullanıcı</span><span>@${escapeHtml(order.username)}</span></div>
<div class="row"><span class="muted">Sağlayıcı</span><span>${escapeHtml(order.provider.toUpperCase())} ${order.sandbox ? '(Sandbox)' : ''}</span></div>
<div class="row"><span class="muted">Durum</span><span>${order.status === 'paid' ? 'Ödendi' : escapeHtml(order.status)}</span></div>
<div class="row"><span class="muted">Tarih</span><span>${escapeHtml(order.paidAt || order.createdAt)}</span></div>
</div></body></html>`;
}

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
    if (fromSql) {
      this.state = this.hydrateState(fromSql);
    } else {
      kvBackend.set(PAYMENT_HUB_KV_KEY, this.state);
    }
  }

  private hydrateState(parsed: Partial<PersistedPaymentHubState>): PersistedPaymentHubState {
    const defaults = createDefaultPaymentProviders();
    for (const id of VALID_PAYMENT_PROVIDERS) {
      if (parsed.providers?.[id]) {
        defaults[id] = { ...defaults[id], ...parsed.providers[id], id };
      }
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
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Partial<PersistedPaymentHubState>;
        return this.hydrateState(parsed);
      }
    } catch {
      // ignore corrupted file
    }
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
    } catch {
      // ignore ephemeral disk errors
    }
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
        merchantId:
          patch.merchantId !== undefined ? String(patch.merchantId).trim().slice(0, 128) : cur.merchantId,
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
          patch.checkoutBaseUrl !== undefined
            ? String(patch.checkoutBaseUrl).trim().slice(0, 300)
            : cur.checkoutBaseUrl,
        minAmountTry:
          patch.minAmountTry !== undefined
            ? Math.max(1, Math.min(10000, Number(patch.minAmountTry) || 20))
            : cur.minAmountTry,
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
    if (this.state.orders.length > 500) {
      this.state.orders = this.state.orders.slice(0, 500);
    }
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
      const coupon = (this.state.coupons || []).find(
        (c) => c.code.toUpperCase() === order.couponCode!.toUpperCase()
      );
      if (coupon) {
        coupon.uses += 1;
      }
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

  app.post('/api/payments/coupons/validate', deps.requireAuth, (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ ok: false, error: 'Geçerli bir tutar girin.' });
    }
    const result = validateCouponCode(deps.store.listCoupons(), String(body.code || ''), amount);
    if (!result.valid) {
      return res.status(400).json({ ok: false, error: result.error });
    }
    return res.json({
      ok: true,
      coupon: result.coupon,
      discountAmount: result.discountAmount,
      finalAmount: result.finalAmount,
    });
  });

  app.post('/api/payments/checkout', deps.requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const authUser = authReq.authUser!;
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
    if (
      !Number.isFinite(baseAmount) ||
      baseAmount < providerCfg.minAmountTry ||
      baseAmount > providerCfg.maxAmountTry
    ) {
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
      if (!check.valid) {
        return res.status(400).json({ ok: false, error: check.error });
      }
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
      return res.status(502).json({
        ok: false,
        error: descriptor.error || 'Canlı ödeme sağlayıcısı oturum açamadı.',
      });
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

  app.post('/api/payments/sandbox/complete', deps.requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const authUser = authReq.authUser!;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const orderId = String(body.orderId || '').trim();
    const token = String(body.sandboxConfirmToken || '').trim();

    const order = deps.store.getOrder(orderId);
    if (!order || order.username.toLowerCase() !== authUser.username.toLowerCase()) {
      return res.status(404).json({ ok: false, error: 'Ödeme siparişi bulunamadı.' });
    }
    if (!order.sandbox) {
      return res.status(400).json({ ok: false, error: 'Bu sipariş canlı ödeme modundadır.' });
    }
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
    if (!marked.changed || !marked.order) {
      return res.status(409).json({ ok: false, error: 'Sipariş durumu güncellenemedi.' });
    }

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

    if (!verified) {
      return res.status(401).json({ ok: false, error: 'Ödeme webhook imzası doğrulanamadı.' });
    }

    const orderId = String(
      body.orderId || body.merchant_oid || body.platform_order_id || body.conversationId || ''
    ).trim();
    const order = deps.store.getOrder(orderId);
    if (!order) {
      return res.status(404).json({ ok: false, error: 'Sipariş bulunamadı.' });
    }
    if (order.status === 'paid') {
      return res.json({ ok: true, duplicate: true, orderId: order.id });
    }

    const marked = deps.store.markOrderPaid(order.id, String(body.paymentId || body.id || `${providerId}_live`));
    if (marked.changed && marked.order) {
      const walletBalance = creditOrderAccount(marked.order, providerId);
      return res.json({ ok: true, orderId: order.id, walletBalance });
    }
    return res.json({ ok: true, duplicate: true, orderId: order.id });
  });

  app.get('/api/payments/orders', deps.requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const orders = deps.store.listOrdersForUser(authReq.authUser!.username);
    res.json({ ok: true, orders });
  });

  app.get('/api/payments/orders/:id/receipt', deps.requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const order = deps.store.getOrder(req.params.id);
    if (
      !order ||
      (order.username.toLowerCase() !== authReq.authUser!.username.toLowerCase() &&
        authReq.authUser!.role !== 'admin')
    ) {
      return res.status(404).send('Makbuz bulunamadı.');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(buildPaymentReceiptHtml(order));
  });

  app.get('/api/admin/payments/config', deps.requireAdminPermission('manage_store'), (_req, res) => {
    res.json({
      ok: true,
      providers: deps.store.getMaskedProviders(),
      orders: deps.store.listRecentOrders(40),
    });
  });

  app.put('/api/admin/payments/config', deps.requireAdminPermission('manage_store'), (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawList = Array.isArray(body.providers) ? body.providers : [];
    const updated = deps.store.updateProviders(
      rawList as Array<Partial<PaymentProviderConfig> & { id: PaymentProviderId }>
    );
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

  app.post('/api/admin/payments/coupons', deps.requireAdminPermission('manage_store'), (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawCode = String(body.code || '').trim();
    if (rawCode.length < 3) {
      return res.status(400).json({ ok: false, error: 'Kupon kodu en az 3 karakter olmalıdır.' });
    }
    const coupon = deps.store.upsertCoupon({
      code: rawCode,
      type: body.type === 'fixed' ? 'fixed' : 'percent',
      value: Number(body.value) || 10,
      maxUses: Number(body.maxUses) || 0,
      minAmountTry: Number(body.minAmountTry) || 0,
      expiresAt: typeof body.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt.trim() : undefined,
      active: typeof body.active === 'boolean' ? body.active : true,
    });
    deps.addAuditLog('KUPON_OLUSTUR', `${coupon.code} (${coupon.type}:${coupon.value})`, 'info');
    return res.status(201).json({ ok: true, coupon, coupons: deps.store.listCoupons() });
  });

  app.delete('/api/admin/payments/coupons/:code', deps.requireAdminPermission('manage_store'), (req, res) => {
    const ok = deps.store.deleteCoupon(String(req.params.code || ''));
    if (!ok) return res.status(404).json({ ok: false, error: 'Kupon bulunamadı.' });
    return res.json({ ok: true, coupons: deps.store.listCoupons() });
  });

  const stepUpMw: RequestHandler = deps.verifyStepUpIfRequired || ((_req, _res, next) => next());
  app.post(
    '/api/admin/payments/orders/:orderId/refund',
    deps.requireAdminPermission('manage_store'),
    stepUpMw,
    (req, res) => {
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
      deps.addAuditLog(
        'ODEME_IADE',
        `${authUser.username}, ${order.id} (${order.username} · -₺${creditDeduct}) siparişini iade etti.`,
        'warn'
      );
      return res.json({
        ok: true,
        order: { ...order, sandboxConfirmToken: undefined },
        walletBalance: acc?.walletBalance ?? 0,
      });
    }
  );
}
