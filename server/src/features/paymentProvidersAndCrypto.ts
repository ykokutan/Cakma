import crypto from 'node:crypto';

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
  const expectedB64 = crypto.createHmac('sha256', params.secretKey).update(params.payloadString).digest('base64');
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
    return { mode: 'sandbox', checkoutUrl: `/api/payments/sandbox/checkout/${order.id}` };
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
    return { mode: 'live', checkoutUrl: `${base}?merchant_oid=${encodeURIComponent(order.id)}&paytr_token=${encodeURIComponent(token)}` };
  }
  const base = (provider.checkoutBaseUrl || '').trim() || 'https://checkout.cakma.local';
  const sep = base.includes('?') ? '&' : '?';
  return { mode: 'live', checkoutUrl: `${base}${sep}order_id=${encodeURIComponent(order.id)}&amount=${order.amount}` };
}

export function validateCouponCode(
  coupons: CouponCode[],
  rawCode: string,
  baseAmount: number,
  nowMs: number = Date.now()
): { valid: boolean; coupon?: CouponCode; discountAmount: number; finalAmount: number; error?: string } {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { valid: false, discountAmount: 0, finalAmount: baseAmount, error: 'Kupon kodu boş olamaz.' };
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
        headers: { Authorization: `Bearer ${provider.secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      const json = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!res.ok || !json.url) {
        return { ok: false, mode: 'live', checkoutUrl: '', error: json.error?.message || `Stripe Checkout hatası (HTTP ${res.status})` };
      }
      return { ok: true, mode: 'live', checkoutUrl: json.url, externalRef: json.id };
    }

    if (provider.id === 'paytr') {
      const paymentAmountKurus = Math.round(order.amount * 100);
      const userBasket = Buffer.from(JSON.stringify([[`Çakma Bakiye (${order.id})`, order.amount.toFixed(2), 1]])).toString('base64');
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
        return { ok: false, mode: 'live', checkoutUrl: '', error: json.reason || `PayTR token hatası (HTTP ${res.status})` };
      }
      return { ok: true, mode: 'live', checkoutUrl: `https://www.paytr.com/odeme/guvenli/${encodeURIComponent(json.token)}`, externalRef: json.token };
    }

    if (provider.id === 'iyzico') {
      const uriPath = '/payment/iyzipos/checkoutform/initialize/auth/ecom';
      const payloadStr = JSON.stringify({
        locale: 'tr',
        conversationId: order.id,
        price: order.amount.toFixed(2),
        paidPrice: order.amount.toFixed(2),
        currency: 'TRY',
        basketId: order.id,
        callbackUrl: `${publicBaseUrl}/api/payments/webhook/iyzico`,
      });
      const randomKey = crypto.randomBytes(8).toString('hex');
      const signature = crypto.createHmac('sha256', provider.secretKey).update(`${randomKey}${uriPath}${payloadStr}`).digest('hex');
      const authParams = Buffer.from(`apiKey:${provider.apiKey}&randomKey:${randomKey}&signature:${signature}`).toString('base64');
      const endpoint = `${(provider.checkoutBaseUrl || 'https://api.iyzipay.com').replace(/\/+$/, '')}${uriPath}`;
      const res = await doFetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `IYZWSv2 ${authParams}`, 'Content-Type': 'application/json' },
        body: payloadStr,
      });
      const json = (await res.json()) as { status?: string; paymentPageUrl?: string; token?: string; errorMessage?: string };
      if (!res.ok || json.status === 'failure' || !json.paymentPageUrl) {
        return { ok: false, mode: 'live', checkoutUrl: '', error: json.errorMessage || `iyzico Checkout hatası (HTTP ${res.status})` };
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
