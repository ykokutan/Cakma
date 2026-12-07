import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { authFetch, getStoredServerHost, isTauriRuntime, resolveBackendBaseUrl } from '../../utils/authFetch';
import { useFocusTrap } from '../../hooks/useFocusTrap';

export type PaymentProviderId = 'iyzico' | 'paytr' | 'shopier' | 'stripe';

interface EnabledPaymentProvider {
  id: PaymentProviderId;
  label: string;
  description: string;
  sandbox: boolean;
  minAmountTry: number;
  maxAmountTry: number;
}

interface UserPaymentOrder {
  id: string;
  provider: PaymentProviderId;
  purpose: 'wallet_topup' | 'license_purchase';
  username: string;
  amount: number;
  currency: 'TRY';
  status: 'pending' | 'paid' | 'failed';
  sandbox: boolean;
  createdAt: string;
  paidAt?: string;
}

interface WalletTopUpModalProps {
  isOpen: boolean;
  currentBalance: number;
  onClose: () => void;
  onBalanceCredited?: (newBalance: number) => void;
}

const PRESET_AMOUNTS = [50, 100, 250, 500];

export const WalletTopUpModal: React.FC<WalletTopUpModalProps> = ({
  isOpen,
  currentBalance,
  onClose,
  onBalanceCredited,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, isOpen, onClose);

  const [providers, setProviders] = useState<EnabledPaymentProvider[]>([]);
  const [orders, setOrders] = useState<UserPaymentOrder[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProviderId | ''>('');
  const [amountInput, setAmountInput] = useState<number>(100);
  const [couponCodeInput, setCouponCodeInput] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    finalAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    order: UserPaymentOrder;
    checkoutUrl: string;
    mode: 'sandbox' | 'live';
    sandboxConfirmToken?: string;
  } | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const apiBase = useMemo(() => resolveBackendBaseUrl(getStoredServerHost()) || '', []);

  const loadPaymentData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [provRes, ordRes] = await Promise.all([
        authFetch(`${apiBase}/api/payments/providers`),
        authFetch(`${apiBase}/api/payments/orders`),
      ]);
      const provJson = (await provRes.json()) as { ok?: boolean; providers?: EnabledPaymentProvider[] };
      const ordJson = (await ordRes.json()) as { ok?: boolean; orders?: UserPaymentOrder[] };
      const list = provJson.providers || [];
      setProviders(list);
      if (list.length > 0) {
        setSelectedProvider((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : list[0].id
        );
      }
      setOrders(ordJson.orders || []);
    } catch {
      setErrorMsg('Ödeme sağlayıcıları yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    if (isOpen) {
      void loadPaymentData();
    }
  }, [isOpen, loadPaymentData]);

  if (!isOpen) return null;

  const handleApplyCoupon = async () => {
    const clean = couponCodeInput.trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon(null);
      setCouponError(null);
      return;
    }
    setCouponError(null);
    try {
      const res = await authFetch(`${apiBase}/api/payments/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean, amount: amountInput }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        coupon?: { code: string };
        discountAmount?: number;
        finalAmount?: number;
      };
      if (!res.ok || !json.ok || !json.coupon) {
        setAppliedCoupon(null);
        setCouponError(json.error || 'Kupon doğrulanamadı.');
        return;
      }
      setAppliedCoupon({
        code: json.coupon.code,
        discountAmount: Number(json.discountAmount || 0),
        finalAmount: Number(json.finalAmount ?? amountInput),
      });
    } catch {
      setCouponError('Kupon kontrol edilirken ağ hatası oluştu.');
    }
  };

  const handleStartCheckout = async () => {
    if (!selectedProvider) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await authFetch(`${apiBase}/api/payments/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider,
          amount: amountInput,
          purpose: 'wallet_topup',
          ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        mode?: 'sandbox' | 'live';
        checkoutUrl?: string;
        order?: UserPaymentOrder;
        sandboxConfirmToken?: string;
      };
      if (!res.ok || !json.ok || !json.order) {
        setErrorMsg(json.error || 'Ödeme oturumu başlatılamadı.');
        return;
      }
      setPendingCheckout({
        order: json.order,
        checkoutUrl: json.checkoutUrl || '',
        mode: json.mode || 'sandbox',
        sandboxConfirmToken: json.sandboxConfirmToken,
      });
      await loadPaymentData();
    } catch {
      setErrorMsg('Ödeme isteği gönderilirken ağ hatası oluştu.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSandbox = async () => {
    if (!pendingCheckout?.sandboxConfirmToken) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`${apiBase}/api/payments/sandbox/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: pendingCheckout.order.id,
          sandboxConfirmToken: pendingCheckout.sandboxConfirmToken,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        walletBalance?: number;
      };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'Sandbox ödemesi tamamlanamadı.');
        return;
      }
      if (typeof json.walletBalance === 'number') {
        onBalanceCredited?.(json.walletBalance);
      }
      setSuccessMsg(`₺${pendingCheckout.order.amount} cüzdanınıza başarıyla yüklendi!`);
      setPendingCheckout(null);
      await loadPaymentData();
    } catch {
      setErrorMsg('Sandbox ödeme onayı sırasında hata oluştu.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenReceipt = async (orderId: string) => {
    try {
      const res = await authFetch(`${apiBase}/api/payments/orders/${encodeURIComponent(orderId)}/receipt`);
      if (!res.ok) return;
      const html = await res.text();
      const win = window.open('', '_blank', 'noopener,noreferrer');
      if (win) {
        win.document.write(html);
        win.document.close();
      }
    } catch {
      // ignore popup blocked
    }
  };

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${
        isTauriRuntime() ? 'top-9' : 'top-0'
      } z-[70] flex items-center justify-center bg-black/75 backdrop-blur-xl p-4 animate-fade-in`}
      onClick={onClose}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Cüzdan Bakiye Yükleme"
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-[28px] border border-white/15 bg-[#090e1a]/95 shadow-2xl overflow-hidden text-white animate-spring-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">Cüzdana Bakiye Yükle</h3>
              <p className="text-[11px] text-white/55">
                Mevcut bakiye: <span className="font-mono text-emerald-300 font-bold">₺{currentBalance}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 flex items-center justify-center text-white/75 hover:text-white transition"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-200 font-medium">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-white/55 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Ödeme sağlayıcıları yükleniyor...</span>
            </div>
          ) : providers.length === 0 ? (
            <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 text-center space-y-2">
              <CreditCard className="w-8 h-8 text-white/30 mx-auto" />
              <div className="text-sm font-bold text-white/80">Henüz aktif ödeme sağlayıcısı yok</div>
              <p className="text-white/50">
                Sistem yöneticisi Admin Paneli → Altyapı &amp; Ticaret → Mağaza &amp; Fiyatlandırma bölümünden
                iyzico, PayTR, Shopier veya Stripe entegrasyonunu aktif ettiğinde burada görünür.
              </p>
            </div>
          ) : (
            <>
              {/* Amount Selector */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-white/55">
                  Yüklenecek Tutar (TRY)
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {PRESET_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountInput(amt)}
                      className={`py-2.5 rounded-xl border font-mono font-bold transition ${
                        amountInput === amt
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow'
                          : 'bg-white/[0.04] border-white/10 text-white/75 hover:bg-white/[0.08]'
                      }`}
                    >
                      ₺{amt}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={10}
                    max={50000}
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(Math.max(1, Number(e.target.value) || 0));
                      setAppliedCoupon(null);
                    }}
                    className="px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-center font-mono font-bold text-white outline-none focus:border-emerald-400"
                    aria-label="Özel tutar"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={couponCodeInput}
                    onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                    placeholder="İndirim / Kupon Kodu"
                    aria-label="Kupon Kodu"
                    className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-xs font-mono uppercase text-white outline-none focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    onClick={() => void handleApplyCoupon()}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-white transition"
                  >
                    Kupon Uygula
                  </button>
                  {appliedCoupon && (
                    <span className="text-[11px] font-semibold text-emerald-300">
                      -{`₺${appliedCoupon.discountAmount}`} → Net ₺{appliedCoupon.finalAmount}
                    </span>
                  )}
                  {couponError && (
                    <span className="text-[11px] text-rose-300">{couponError}</span>
                  )}
                </div>
              </div>

              {/* Providers Grid */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-white/55">
                  Ödeme Yöntemi Seçin
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {providers.map((prov) => {
                    const active = selectedProvider === prov.id;
                    return (
                      <button
                        key={prov.id}
                        type="button"
                        onClick={() => setSelectedProvider(prov.id)}
                        className={`p-3.5 rounded-2xl border text-left transition space-y-1 ${
                          active
                            ? 'bg-indigo-500/20 border-indigo-400 shadow-lg shadow-indigo-500/15'
                            : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{prov.label}</span>
                          {prov.sandbox && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[10px] font-bold">
                              Sandbox Test
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-white/55 leading-snug">{prov.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pending Sandbox/Live Checkout Card */}
              {pendingCheckout && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/35 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-200 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      Ödeme Oturumu Hazır ({pendingCheckout.order.id})
                    </span>
                    <span className="font-mono font-extrabold text-emerald-300">
                      ₺{pendingCheckout.order.amount}
                    </span>
                  </div>
                  {pendingCheckout.mode === 'sandbox' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-white/70">
                        Test modunda 3DS simülasyonunu tek tıkla onaylayarak bakiyeyi anında test edebilirsiniz.
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfirmSandbox()}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold transition shadow-lg shadow-emerald-500/20"
                      >
                        {busy ? 'İşleniyor...' : 'Sandbox Ödemeyi Onayla'}
                      </button>
                    </div>
                  ) : (
                    <a
                      href={pendingCheckout.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold"
                    >
                      <span>Güvenli Ödeme Sayfasına Git</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={busy || !selectedProvider}
                onClick={() => void handleStartCheckout()}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {busy
                    ? 'Hazırlanıyor...'
                    : `₺${appliedCoupon ? appliedCoupon.finalAmount : amountInput} Ödeme Başlat`}
                </span>
              </button>
            </>
          )}

          {/* Order History */}
          {orders.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                Son Ödeme İşlemleri
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">
                        {ord.provider.toUpperCase()} · ₺{ord.amount}{' '}
                        <span className="text-[10px] text-white/45 font-mono">({ord.id})</span>
                      </div>
                      <div className="text-[10px] text-white/45">
                        {new Date(ord.paidAt || ord.createdAt).toLocaleString('tr-TR')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ord.status === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {ord.status === 'paid' ? 'Ödendi' : 'Bekliyor'}
                      </span>
                      {ord.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => void handleOpenReceipt(ord.id)}
                          className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-white/75 hover:text-white transition"
                          title="Makbuz Yazdır"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
