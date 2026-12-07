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

export const AdminPaymentHubCard: React.FC = () => {
  const [providers, setProviders] = useState<AdminProviderCfg[]>([]);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const apiBase = useMemo(() => resolveBackendBaseUrl(getStoredServerHost()) || '', []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`${apiBase}/api/admin/payments/config`);
      const json = (await res.json()) as {
        ok?: boolean;
        providers?: AdminProviderCfg[];
        orders?: AdminOrderRow[];
      };
      if (res.ok && json.ok) {
        setProviders(json.providers || []);
        setOrders(json.orders || []);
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
