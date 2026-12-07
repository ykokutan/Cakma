import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CreditCard, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { authFetch, getStoredServerHost, resolveBackendBaseUrl } from '../../utils/authFetch';

type ProviderId = 'iyzico' | 'paytr' | 'shopier' | 'stripe';

interface AdminProviderCfg {
  id: ProviderId;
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

interface AdminOrderRow {
  id: string;
  provider: ProviderId;
  username: string;
  amount: number;
  status: string;
  sandbox: boolean;
  createdAt: string;
}

interface CouponRow {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  uses: number;
  maxUses: number;
  active: boolean;
}

interface CreatorPayoutRow {
  id: string;
  ownerUsername: string;
  amountTry: number;
  ibanOrNote: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export const AdminPaymentHubCard: React.FC = () => {
  const [providers, setProviders] = useState<AdminProviderCfg[]>([]);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [platformFeePercent, setPlatformFeePercent] = useState<number>(10);
  const [creatorPayouts, setCreatorPayouts] = useState<CreatorPayoutRow[]>([]);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponValue, setNewCouponValue] = useState(20);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const apiBase = useMemo(() => resolveBackendBaseUrl(getStoredServerHost()) || '', []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, coupRes, creatorRes] = await Promise.all([
        authFetch(`${apiBase}/api/admin/payments/config`),
        authFetch(`${apiBase}/api/admin/payments/coupons`),
        authFetch(`${apiBase}/api/admin/creator/payouts`),
      ]);
      const json = (await cfgRes.json()) as {
        ok?: boolean;
        providers?: AdminProviderCfg[];
        orders?: AdminOrderRow[];
      };
      if (cfgRes.ok && json.ok) {
        setProviders(json.providers || []);
        setOrders(json.orders || []);
      }
      if (coupRes.ok) {
        const coupJson = (await coupRes.json()) as { ok?: boolean; coupons?: CouponRow[] };
        if (coupJson.ok && Array.isArray(coupJson.coupons)) {
          setCoupons(coupJson.coupons);
        }
      }
      if (creatorRes.ok) {
        const crJson = (await creatorRes.json()) as {
          ok?: boolean;
          platformFeePercent?: number;
          payoutRequests?: CreatorPayoutRow[];
        };
        if (crJson.ok) {
          if (typeof crJson.platformFeePercent === 'number') setPlatformFeePercent(crJson.platformFeePercent);
          if (Array.isArray(crJson.payoutRequests)) setCreatorPayouts(crJson.payoutRequests);
        }
      }
    } catch {
      setErrorMsg('Ödeme sağlayıcı ayarları yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const updateProviderField = <K extends keyof AdminProviderCfg>(
    id: ProviderId,
    key: K,
    value: AdminProviderCfg[K]
  ) => {
    setProviders((prev) => prev.map((p) => (p.id === id ? { ...p, [key]: value } : p)));
  };

  const handleSaveProviders = async () => {
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const res = await authFetch(`${apiBase}/api/admin/payments/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providers }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; providers?: AdminProviderCfg[] };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'Ödeme ayarları kaydedilemedi.');
        return;
      }
      if (json.providers) setProviders(json.providers);
      setSavedMsg('Ödeme sağlayıcıları kaydedildi!');
      window.setTimeout(() => setSavedMsg(null), 3500);
    } catch {
      setErrorMsg('Ağ hatası oluştu.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCoupon = async () => {
    const clean = newCouponCode.trim().toUpperCase();
    if (clean.length < 3) return;
    setErrorMsg(null);
    try {
      const res = await authFetch(`${apiBase}/api/admin/payments/coupons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean, type: 'percent', value: newCouponValue }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; coupons?: CouponRow[] };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'Kupon eklenemedi.');
        return;
      }
      setNewCouponCode('');
      if (json.coupons) setCoupons(json.coupons);
    } catch {
      setErrorMsg('Kupon oluşturulamadı.');
    }
  };

  const handleRefundOrder = async (orderId: string) => {
    setErrorMsg(null);
    try {
      const res = await authFetch(`${apiBase}/api/admin/payments/orders/${encodeURIComponent(orderId)}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Admin paneli iade işlemi' }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'İade başarısız oldu.');
        return;
      }
      await loadConfig();
    } catch {
      setErrorMsg('İade isteği başarısız.');
    }
  };

  return (
    <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-400" />
            <span>Ödeme Sağlayıcıları &amp; Sanal POS (iyzico / PayTR / Shopier / Stripe)</span>
          </h4>
          <p className="text-[11px] text-white/50 mt-0.5">
            Kullanıcıların Cüzdan Bakiye Yüklemesi için sanal POS &amp; webhook anahtarlarını yönetin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {savedMsg && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold flex items-center gap-1">
              <Check className="w-3 h-3" />
              {savedMsg}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadConfig()}
            className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/15 border border-white/10 text-white/75 transition"
            title="Yenile"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {providers.map((prov) => (
          <div
            key={prov.id}
            className={`p-3.5 rounded-2xl border space-y-2.5 transition ${
              prov.enabled
                ? 'bg-emerald-500/[0.06] border-emerald-400/30'
                : 'bg-black/25 border-white/10'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-white">{prov.label}</div>
                <div className="text-[10px] text-white/45">{prov.description}</div>
              </div>
              <label className="flex items-center gap-1.5 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={prov.enabled}
                  onChange={(e) => updateProviderField(prov.id, 'enabled', e.target.checked)}
                  className="accent-emerald-500 w-4 h-4"
                  aria-label={`${prov.id} aktif`}
                />
                <span className="text-[11px] font-bold text-white/80">Aktif</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={prov.merchantId}
                onChange={(e) => updateProviderField(prov.id, 'merchantId', e.target.value)}
                placeholder="Merchant ID"
                className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white text-[11px] font-mono outline-none"
              />
              <input
                type="text"
                value={prov.apiKey}
                onChange={(e) => updateProviderField(prov.id, 'apiKey', e.target.value)}
                placeholder="API Key"
                className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white text-[11px] font-mono outline-none"
              />
              <input
                type="password"
                value={prov.secretKey}
                onChange={(e) => updateProviderField(prov.id, 'secretKey', e.target.value)}
                placeholder="Secret Key"
                className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white text-[11px] font-mono outline-none"
              />
              <input
                type="password"
                value={prov.webhookSecret}
                onChange={(e) => updateProviderField(prov.id, 'webhookSecret', e.target.value)}
                placeholder="Webhook Secret"
                className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white text-[11px] font-mono outline-none"
              />
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <label className="flex items-center gap-1.5 text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prov.sandbox}
                  onChange={(e) => updateProviderField(prov.id, 'sandbox', e.target.checked)}
                  className="accent-amber-500 w-3.5 h-3.5"
                />
                <span>Sandbox Test Modu</span>
              </label>
              <span className="font-mono text-[10px] text-white/40">
                /api/payments/webhook/{prov.id}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="p-3 rounded-2xl bg-black/25 border border-white/10 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-white/85">Kupon / İndirim Kodları ({coupons.length})</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={newCouponCode}
              onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
              placeholder="Örn: CAKMA20"
              aria-label="Yeni Kupon Kodu"
              className="px-2.5 py-1 rounded-lg bg-black/45 border border-white/10 text-white font-mono text-[11px] uppercase outline-none"
            />
            <input
              type="number"
              min={1}
              max={90}
              value={newCouponValue}
              onChange={(e) => setNewCouponValue(Math.max(1, Math.min(90, Number(e.target.value) || 10)))}
              aria-label="Kupon İndirim Yüzdesi"
              className="w-16 px-2 py-1 rounded-lg bg-black/45 border border-white/10 text-white font-mono text-[11px] text-center outline-none"
            />
            <button
              type="button"
              onClick={() => void handleCreateCoupon()}
              className="px-2.5 py-1 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-400/35 text-indigo-200 font-bold text-[11px]"
            >
              Kupon Ekle
            </button>
          </div>
        </div>
        {coupons.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {coupons.map((c) => (
              <span
                key={c.code}
                className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 font-mono text-[10px] text-emerald-200"
              >
                {c.code} (-%{c.value} · {c.uses} kullanım)
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="p-3 rounded-2xl bg-black/25 border border-white/10 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-white/85">Creator VIP Ekonomisi &amp; Çekim Talepleri ({creatorPayouts.length})</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-white/55">Komisyon %</span>
            <input
              type="number"
              min={0}
              max={50}
              value={platformFeePercent}
              onChange={(e) => setPlatformFeePercent(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
              className="w-16 px-2 py-1 rounded-lg bg-black/45 border border-white/10 text-white font-mono text-[11px] text-center outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                setErrorMsg(null);
                setSavedMsg(null);
                const r = await authFetch(`${apiBase}/api/admin/creator/config`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ platformFeePercent }),
                });
                const j = await r.json();
                if (r.ok && j?.ok) setSavedMsg(`Creator platform komisyonu %${j.platformFeePercent} kaydedildi.`);
                else setErrorMsg(j?.error || 'Komisyon güncellenemedi.');
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-200 font-bold text-[11px]"
            >
              Oranı Kaydet
            </button>
          </div>
        </div>
        {creatorPayouts.length > 0 && (
          <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
            {creatorPayouts.slice(0, 8).map((pr) => (
              <div key={pr.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <span className="truncate text-[11px] text-white/85">
                  @{pr.ownerUsername} · ₺{pr.amountTry} · {pr.ibanOrNote} ({pr.status})
                </span>
                {pr.status === 'pending' && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await authFetch(`${apiBase}/api/admin/creator/payouts/${encodeURIComponent(pr.id)}/review`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ decision: 'approve' }),
                        });
                        if (r.ok) void loadConfig();
                      }}
                      className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 font-bold text-[10px]"
                    >
                      Onayla
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await authFetch(`${apiBase}/api/admin/creator/payouts/${encodeURIComponent(pr.id)}/review`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ decision: 'reject' }),
                        });
                        if (r.ok) void loadConfig();
                      }}
                      className="px-2 py-0.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 font-bold text-[10px]"
                    >
                      Reddet
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {orders.length > 0 && (
        <div className="p-3 rounded-2xl bg-black/25 border border-white/10 space-y-1.5 text-xs">
          <div className="font-bold text-white/80">Son Ödeme Siparişleri &amp; İadeler</div>
          <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
            {orders.slice(0, 8).map((ord) => (
              <div
                key={ord.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
              >
                <span className="truncate text-[11px] text-white/85">
                  @{ord.username} · {ord.provider.toUpperCase()} · ₺{ord.amount} ({ord.status})
                </span>
                {ord.status === 'paid' && (
                  <button
                    type="button"
                    onClick={() => void handleRefundOrder(ord.id)}
                    className="px-2 py-0.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 font-bold text-[10px] shrink-0"
                  >
                    İade Et
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-[11px] text-white/50 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          Son ödeme siparişleri: {orders.length} adet
        </span>
        <button
          type="button"
          disabled={saving || providers.length === 0}
          onClick={() => void handleSaveProviders()}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow transition"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Kaydediliyor...' : 'Ödeme Sağlayıcılarını Kaydet'}</span>
        </button>
      </div>
    </div>
  );
};
