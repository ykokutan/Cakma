import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Coins, Crown, Plus, Trash2, Wallet } from 'lucide-react';
import type { Server } from '../types';
import { authFetch, getStoredServerHost } from '../utils/authFetch';

interface VipOffer {
  id: string;
  serverId: string;
  roleId: string;
  roleName: string;
  priceTry: number;
  durationDays: number;
  description: string;
  enabled: boolean;
}

interface CreatorSummary {
  balanceTry: number;
  platformFeePercent: number;
  payoutRequests: Array<{
    id: string;
    amountTry: number;
    ibanOrNote: string;
    status: 'pending' | 'approved' | 'rejected';
    createdAt: string;
  }>;
  purchases: Array<{
    id: string;
    buyerUsername: string;
    roleName: string;
    grossTry: number;
    netTry: number;
    createdAt: string;
  }>;
}

export const ServerVipStorePanel: React.FC<{ server: Server; canManage: boolean }> = ({
  server,
  canManage,
}) => {
  const [offers, setOffers] = useState<VipOffer[]>([]);
  const [summary, setSummary] = useState<CreatorSummary | null>(null);
  const [roleId, setRoleId] = useState<string>(() => server.roles?.[0]?.id || '');
  const [priceTry, setPriceTry] = useState<number>(49);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [description, setDescription] = useState<string>('');
  const [payoutAmount, setPayoutAmount] = useState<number>(50);
  const [ibanOrNote, setIbanOrNote] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    const host = getStoredServerHost();
    try {
      const [offersRes, sumRes] = await Promise.all([
        authFetch(host, `/api/servers/${encodeURIComponent(server.id)}/vip-offers`),
        canManage ? authFetch(host, '/api/creator/summary') : Promise.resolve(null),
      ]);
      if (offersRes.ok) {
        const j = await offersRes.json();
        if (j?.ok) setOffers(Array.isArray(j.offers) ? j.offers : []);
      }
      if (sumRes && sumRes.ok) {
        const sj = await sumRes.json();
        if (sj?.ok) setSummary(sj);
      }
    } catch {}
  }, [server.id, canManage]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateOffer = async () => {
    if (!roleId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(getStoredServerHost(), `/api/servers/${encodeURIComponent(server.id)}/vip-offers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleId, priceTry, durationDays, description }),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setOffers(data.offers || []);
        setDescription('');
        setFeedback('VIP rol paketi yayınlandı.');
      } else {
        setFeedback(data?.error || 'VIP rol eklenemedi.');
      }
    } catch {
      setFeedback('Ağ hatası oluştu.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOffer = async (offerId: string) => {
    setBusy(true);
    try {
      const res = await authFetch(
        getStoredServerHost(),
        `/api/servers/${encodeURIComponent(server.id)}/vip-offers/${encodeURIComponent(offerId)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (res.ok && data?.ok) setOffers(data.offers || []);
    } catch {}
    setBusy(false);
  };

  const handlePurchaseOffer = async (offerId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(
        getStoredServerHost(),
        `/api/servers/${encodeURIComponent(server.id)}/vip-offers/${encodeURIComponent(offerId)}/purchase`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (res.ok && data?.ok) {
        setFeedback(`Rol satın alındı ve atandı! Kalan cüzdan: ₺${data.walletBalance}`);
        void loadData();
      } else {
        setFeedback(data?.error || 'Satın alma tamamlanamadı.');
      }
    } catch {
      setFeedback('Ağ hatası oluştu.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestPayout = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(getStoredServerHost(), '/api/creator/payouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountTry: payoutAmount, ibanOrNote }),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setIbanOrNote('');
        setFeedback('Hak ediş çekim talebiniz yönetici onayına gönderildi.');
        void loadData();
      } else {
        setFeedback(data?.error || 'Çekim talebi gönderilemedi.');
      }
    } catch {
      setFeedback('Ağ hatası oluştu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Crown className="w-5 h-5 text-amber-400" />
          <span>Ücretli VIP Roller &amp; Sunucu Geliri</span>
        </h2>
        <p className="text-xs text-white/50 mt-1">
          Üyeler cüzdan bakiyesiyle sunucu VIP rolleri satın alabilir; platform komisyonu (%
          {summary?.platformFeePercent ?? 10}) düşülerek net geliriniz creator hesabınıza işlenir.
        </p>
      </div>

      {feedback && (
        <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/30 text-xs text-amber-200">
          {feedback}
        </div>
      )}

      {canManage && (
        <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
          <div className="text-xs font-bold text-white/90 uppercase tracking-wider">Yeni VIP Rol Teklifi Oluştur</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs text-white outline-none"
            >
              {(server.roles || []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={priceTry}
              onChange={(e) => setPriceTry(Math.max(1, Number(e.target.value) || 1))}
              placeholder="Fiyat (₺)"
              className="px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs text-white outline-none"
            />
            <input
              type="number"
              min={0}
              max={365}
              value={durationDays}
              onChange={(e) => setDurationDays(Math.max(0, Number(e.target.value) || 0))}
              placeholder="Süre (gün, 0=kalıcı)"
              className="px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs text-white outline-none"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Rol avantajı açıklaması (opsiyonel)"
              className="flex-1 px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs text-white outline-none"
            />
            <button
              type="button"
              disabled={busy || !roleId}
              onClick={() => void handleCreateOffer()}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Ekle
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="text-xs font-bold text-white/75 uppercase tracking-wider">Aktif VIP Rol Paketleri ({offers.length})</div>
        {offers.length === 0 ? (
          <div className="p-4 rounded-2xl bg-black/30 border border-white/10 text-xs text-white/45">
            Bu sunucuda henüz satışa sunulan VIP rol bulunmuyor.
          </div>
        ) : (
          offers.map((offer) => (
            <div
              key={offer.id}
              className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <span>{offer.roleName}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-mono">
                    ₺{offer.priceTry}
                  </span>
                  <span className="text-[11px] text-white/50">
                    {offer.durationDays > 0 ? `${offer.durationDays} gün` : 'Kalıcı'}
                  </span>
                </div>
                {offer.description && <p className="text-[11px] text-white/55 mt-0.5">{offer.description}</p>}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePurchaseOffer(offer.id)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-xs font-bold flex items-center gap-1"
                >
                  <Coins className="w-3.5 h-3.5" />
                  Cüzdanla Al
                </button>
                {canManage && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteOffer(offer.id)}
                    className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/25"
                    title="Teklifi Kaldır"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {canManage && summary && (
        <div className="p-4 rounded-2xl bg-emerald-500/[0.06] border border-emerald-400/20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
              <Wallet className="w-4 h-4" />
              <span>Creator Hak Ediş Bakiyesi</span>
            </div>
            <span className="text-lg font-extrabold font-mono text-white">₺{summary.balanceTry.toFixed(2)}</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="number"
              min={10}
              value={payoutAmount}
              onChange={(e) => setPayoutAmount(Math.max(10, Number(e.target.value) || 10))}
              className="w-28 px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs text-white outline-none"
              placeholder="Tutar ₺"
            />
            <input
              type="text"
              value={ibanOrNote}
              onChange={(e) => setIbanOrNote(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs text-white outline-none"
              placeholder="IBAN / Hesap Sahibi veya Cüzdan Aktarım Notu"
            />
            <button
              type="button"
              disabled={busy || summary.balanceTry < 10}
              onClick={() => void handleRequestPayout()}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-40"
            >
              <Banknote className="w-3.5 h-3.5" />
              Çekim Talep Et
            </button>
          </div>

          {summary.payoutRequests.length > 0 && (
            <div className="space-y-1 max-h-32 overflow-y-auto pt-1">
              {summary.payoutRequests.map((pr) => (
                <div key={pr.id} className="text-[11px] flex justify-between px-2.5 py-1 rounded-lg bg-black/30 text-white/75">
                  <span>₺{pr.amountTry} · {pr.ibanOrNote}</span>
                  <span className="font-mono uppercase">{pr.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
