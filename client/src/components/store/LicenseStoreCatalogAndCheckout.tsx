import React from 'react';
import { AlertCircle, Ban, Building2, Check, Coins, CreditCard, ShieldCheck, Sparkles, Wallet, Zap } from 'lucide-react';
import { authFetch, getStoredServerHost } from '../../utils/authFetch';
import { LICENSE_TIER_FEATURES, type LicenseTierName } from '../../utils/licenseStoreHelpers';
import type { Server, StoreSettings } from '../../types';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';

export interface ServerVipOfferItem {
  id: string;
  roleName: string;
  priceTry: number;
  durationDays: number;
  description: string;
}

export interface StorePaymentMethodItem {
  id: string;
  name: string;
  enabled: boolean;
  icon?: string;
  description?: string;
}

export interface LicenseStoreCatalogAndCheckoutProps {
  storeSettings: StoreSettings | null | undefined;
  isStoreOpen: boolean;
  currencySymbol: string;
  pricing: { finalPrice: number; discountPct: number };
  errorMessage: string;
  selectedTier: LicenseTierName;
  isStarterEnabled: boolean;
  isProEnabled: boolean;
  isEnterpriseEnabled: boolean;
  onSelectPackage: (tier: LicenseTierName, defaultSlots: number) => void;
  activeServer: Server | null;
  serverVipOffers: ServerVipOfferItem[];
  vipNotice: string;
  setVipNotice: (v: string) => void;
  vipBusyId: string | null;
  setVipBusyId: (id: string | null) => void;
  serverName: string;
  setServerName: (v: string) => void;
  slots: number;
  setSlots: (v: number) => void;
  durationDays: number;
  setDurationDays: (v: number) => void;
  availablePaymentMethods: StorePaymentMethodItem[];
  selectedPaymentMethod: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  setSelectedPaymentMethod: (m: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto') => void;
  cardNumber: string;
  setCardNumber: (v: string) => void;
  cardExpiry: string;
  setCardExpiry: (v: string) => void;
  cardCvc: string;
  setCardCvc: (v: string) => void;
  currentUsername: string | undefined;
  loading: boolean;
  onPurchase: (e: React.FormEvent) => void;
  onGoToLicenses: () => void;
  onGoToGuide: () => void;
}

export const LicenseStoreCatalogAndCheckout: React.FC<LicenseStoreCatalogAndCheckoutProps> = ({
  storeSettings,
  isStoreOpen,
  currencySymbol,
  pricing,
  errorMessage,
  selectedTier,
  isStarterEnabled,
  isProEnabled,
  isEnterpriseEnabled,
  onSelectPackage,
  activeServer,
  serverVipOffers,
  vipNotice,
  setVipNotice,
  vipBusyId,
  setVipBusyId,
  serverName,
  setServerName,
  slots,
  setSlots,
  durationDays,
  setDurationDays,
  availablePaymentMethods,
  selectedPaymentMethod,
  setSelectedPaymentMethod,
  cardNumber,
  setCardNumber,
  cardExpiry,
  setCardExpiry,
  cardCvc,
  setCardCvc,
  currentUsername,
  loading,
  onPurchase,
  onGoToLicenses,
  onGoToGuide,
}) => (
  <div className="space-y-6">
    <WorkspaceSectionHeader
      title="Dedicated Sunucu Paketleri"
      description="Kendi VPS/VDS sunucunuzda kriptografik Ed25519 lisans ile bağımsız HD ses ve ekran yayını sunucusu başlatın."
    />

    {storeSettings?.campaignBanner && isStoreOpen && (
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-emerald-500/15 border border-amber-500/40 text-white flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
          <span className="text-xs font-bold text-amber-200">{storeSettings.campaignBanner}</span>
        </div>
        {pricing.discountPct > 0 && (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-black font-extrabold text-[10px]">
            %{pricing.discountPct} İNDİRİM
          </span>
        )}
      </div>
    )}

    {!isStoreOpen ? (
      <WorkspaceCard className="text-center py-10 max-w-lg mx-auto" tone="rose">
        <div className="space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
            <Ban className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-white">Mağazamız Geçici Olarak Kapalıdır</h3>
          <p className="text-xs text-white/60 leading-relaxed">
            {storeSettings?.closedReason || 'Planlı bakım veya güncelleme nedeniyle yeni lisans satışları geçici olarak durdurulmuştur.'}
          </p>
          <div className="pt-2 flex justify-center gap-2.5">
            <button type="button" onClick={onGoToLicenses} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition">
              Mevcut Lisanslarımı Gör
            </button>
            <button type="button" onClick={onGoToGuide} className="px-4 py-2 rounded-xl bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 border border-amber-400/35 text-xs font-semibold transition">
              Kurulum Rehberi
            </button>
          </div>
        </div>
      </WorkspaceCard>
    ) : (
      <>
        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center gap-2.5 text-rose-200 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              tier: 'Starter' as LicenseTierName,
              enabled: isStarterEnabled,
              badge: 'BAŞLANGIÇ',
              badgeCls: 'bg-sky-500/20 text-sky-300',
              slotsDefault: storeSettings?.packages?.starter?.slots || 16,
              price: storeSettings?.packages?.starter?.price || 99,
              name: storeSettings?.packages?.starter?.name || 'Starter Topluluk',
              desc: storeSettings?.packages?.starter?.description || 'Küçük arkadaş grupları & oyun ekipleri için ideal.',
              bullets: ['Düşük Gecikmeli WebRTC Ses', 'Sınırsız Metin & Ses Kanalı', 'Ed25519 Lisans Anahtarı'],
            },
            {
              tier: 'Pro' as LicenseTierName,
              enabled: isProEnabled,
              badge: 'PRO KLAN',
              popular: true,
              badgeCls: 'bg-amber-500/20 text-amber-300',
              slotsDefault: storeSettings?.packages?.pro?.slots || 64,
              price: storeSettings?.packages?.pro?.price || 249,
              name: storeSettings?.packages?.pro?.name || 'Klan Pro',
              desc: storeSettings?.packages?.pro?.description || 'E-Spor takımları, klanlar ve aktif topluluklar.',
              bullets: ['1080p / 60 FPS Yayın & WASAPI', '48 kHz AudioWorklet DSP & Spatial', '7/24 Kesintisiz VPS Uyumlu'],
            },
            {
              tier: 'Enterprise' as LicenseTierName,
              enabled: isEnterpriseEnabled,
              badge: 'ENTERPRISE',
              badgeCls: 'bg-purple-500/20 text-purple-300',
              slotsDefault: storeSettings?.packages?.enterprise?.slots || 256,
              price: storeSettings?.packages?.enterprise?.price || 799,
              name: storeSettings?.packages?.enterprise?.name || 'Mega Enterprise',
              desc: storeSettings?.packages?.enterprise?.description || 'Büyük yayıncılar & binlerce üyeli dev topluluklar.',
              bullets: ['1440p RAW + HDR Ekran Yayını', 'Maksimum WebRTC & SFU Kapasitesi', 'Özel Sunucu Rozeti & SLA'],
            },
          ].map((pkg) => {
            const isSel = selectedTier === pkg.tier;
            return (
              <div
                key={pkg.tier}
                onClick={() => pkg.enabled && onSelectPackage(pkg.tier, pkg.slotsDefault)}
                className={`p-5 rounded-2xl border transition flex flex-col justify-between relative ${
                  !pkg.enabled
                    ? 'border-white/5 bg-black/30 opacity-50 cursor-not-allowed'
                    : isSel
                    ? 'border-amber-400 bg-amber-500/15 shadow-xl shadow-amber-500/15 cursor-pointer'
                    : 'border-white/10 bg-black/35 hover:border-white/25 cursor-pointer'
                }`}
              >
                {pkg.popular && pkg.enabled && (
                  <div className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-extrabold text-[10px] shadow">
                    ÖNERİLEN
                  </div>
                )}
                {!pkg.enabled && (
                  <div className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-rose-500 text-white font-extrabold text-[10px]">
                    SATIŞA KAPALI
                  </div>
                )}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-white/10 text-white flex items-center justify-center text-xs font-extrabold font-mono">
                      {pkg.slotsDefault}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${pkg.badgeCls}`}>{pkg.badge}</span>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">{pkg.name}</h3>
                    <p className="text-xs text-white/55 mt-0.5">{pkg.desc}</p>
                  </div>
                  <div className="text-2xl font-black text-amber-300 font-mono flex items-baseline gap-1">
                    {currencySymbol}
                    {pkg.price}
                    <span className="text-xs font-normal text-white/40">/ ay</span>
                  </div>
                  <ul className="text-xs text-white/75 space-y-1.5 pt-2 border-t border-white/[0.06]">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span><b>{pkg.slotsDefault} Kişilik</b> Slot Kapasitesi</span>
                    </li>
                    {pkg.bullets.map((b) => (
                      <li key={b} className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>

        <WorkspaceCard title="Paket Karşılaştırma Matrisi">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-white/50 uppercase">
                  <th className="py-2 pr-3 font-semibold">Özellik</th>
                  <th className="py-2 px-3 font-semibold">Starter</th>
                  <th className="py-2 px-3 font-semibold text-amber-300">Pro</th>
                  <th className="py-2 pl-3 font-semibold text-purple-300">Enterprise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {LICENSE_TIER_FEATURES.map((row) => (
                  <tr key={row.label}>
                    <td className="py-2 pr-3 font-medium text-white/80">{row.label}</td>
                    <td className="py-2 px-3 text-white/60">{row.starter}</td>
                    <td className="py-2 px-3 text-white/90 font-semibold">{row.pro}</td>
                    <td className="py-2 pl-3 text-white/90 font-semibold">{row.enterprise}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </WorkspaceCard>

        {activeServer && serverVipOffers.length > 0 && (
          <WorkspaceCard title={`${activeServer.name} — Sunucu VIP Rolleri`} tone="emerald">
            {vipNotice && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200">{vipNotice}</div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {serverVipOffers.map((offer) => (
                <div key={offer.id} className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">{offer.roleName}</div>
                    <div className="text-[11px] text-white/55">
                      ₺{offer.priceTry} · {offer.durationDays > 0 ? `${offer.durationDays} gün` : 'Kalıcı'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={vipBusyId === offer.id}
                    onClick={async () => {
                      setVipBusyId(offer.id);
                      setVipNotice('');
                      try {
                        const res = await authFetch(
                          getStoredServerHost(),
                          `/api/servers/${encodeURIComponent(activeServer.id)}/vip-offers/${encodeURIComponent(offer.id)}/purchase`,
                          { method: 'POST' }
                        );
                        const data = await res.json();
                        if (res.ok && data?.ok) setVipNotice(`${offer.roleName} rolü tanımlandı! Kalan bakiye: ₺${data.walletBalance}`);
                        else setVipNotice(data?.error || 'Satın alma başarısız.');
                      } catch {
                        setVipNotice('Bağlantı hatası.');
                      } finally {
                        setVipBusyId(null);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold shrink-0"
                  >
                    Cüzdanla Al
                  </button>
                </div>
              ))}
            </div>
          </WorkspaceCard>
        )}

        <WorkspaceCard title="Sipariş Yapılandırma & Ödeme" tone="amber">
          <form onSubmit={onPurchase} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">Sunucu / Topluluk Adı</label>
                <input
                  type="text"
                  required
                  value={serverName}
                  onChange={(e) => setServerName(e.target.value)}
                  placeholder="Örn: Anadolu Valorant Topluluğu"
                  className="w-full bg-black/35 border border-white/10 text-white text-xs rounded-xl px-3 py-2.5 outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">Slot Kapasitesi</label>
                <select value={slots} onChange={(e) => setSlots(Number(e.target.value))} className="w-full bg-black/45 border border-white/10 text-white text-xs rounded-xl px-3 py-2.5 outline-none focus:border-amber-400">
                  <option value="16">16 Kişilik Slot</option>
                  <option value="32">32 Kişilik Slot</option>
                  <option value="64">64 Kişilik Slot (Pro)</option>
                  <option value="128">128 Kişilik Slot</option>
                  <option value="256">256 Kişilik Slot (Enterprise)</option>
                  <option value="512">512 Kişilik Slot (Mega)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">Kullanım Süresi</label>
                <select value={durationDays} onChange={(e) => setDurationDays(Number(e.target.value))} className="w-full bg-black/45 border border-white/10 text-white text-xs rounded-xl px-3 py-2.5 outline-none focus:border-amber-400">
                  <option value="30">1 Ay (Standart)</option>
                  <option value="90">3 Ay (%15 İndirimli)</option>
                  <option value="180">6 Ay (%25 İndirimli)</option>
                  <option value="365">1 Yıl (En Avantajlı)</option>
                  {(storeSettings?.allowLifetimePurchase ?? true) && <option value="-1">Ömür Boyu (Lifetime)</option>}
                </select>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-white/[0.06]">
              <label className="block text-[11px] font-semibold text-white/50 uppercase">Ödeme Yöntemi Seçin</label>
              {availablePaymentMethods.length === 0 ? (
                <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
                  Şu anda aktif bir ödeme yöntemi bulunmuyor. Lütfen yönetici ile iletişime geçin.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {availablePaymentMethods.map((method) => {
                      const isSelected = selectedPaymentMethod === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setSelectedPaymentMethod(method.id as 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto')}
                          className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between gap-1.5 ${
                            isSelected ? 'border-amber-400 bg-amber-500/20 text-white shadow-md' : 'border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.07]'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            {method.id === 'wallet' && <Wallet className="w-4 h-4 text-emerald-400" />}
                            {method.id === 'credit_card' && <CreditCard className="w-4 h-4 text-sky-400" />}
                            {method.id === 'bank_transfer' && <Building2 className="w-4 h-4 text-purple-400" />}
                            {method.id === 'crypto' && <Coins className="w-4 h-4 text-amber-400" />}
                            {isSelected && <Check className="w-3.5 h-3.5 text-amber-300" />}
                          </div>
                          <span className="text-xs font-bold block">{method.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  {(() => {
                    const activeM = availablePaymentMethods.find((m) => m.id === selectedPaymentMethod);
                    if (!activeM?.description) return null;
                    return <div className="text-[11px] text-white/60 bg-black/30 border border-white/10 rounded-xl px-3 py-2">{activeM.description}</div>;
                  })()}
                </>
              )}

              {selectedPaymentMethod === 'credit_card' && (
                <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-white/70">
                    <span className="font-semibold flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      256-Bit SSL 3D Secure Kart Ödemesi
                    </span>
                    <span className="text-[10px] text-white/40 font-mono">Simülasyon Aktif</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input type="text" value={cardNumber} onChange={(e) => setCardNumber(e.target.value)} placeholder="Kart Numarası" className="col-span-2 bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none" />
                    <div className="flex gap-1.5">
                      <input type="text" value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} placeholder="AA/YY" className="w-1/2 bg-white/5 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-mono text-center outline-none" />
                      <input type="text" value={cardCvc} onChange={(e) => setCardCvc(e.target.value)} placeholder="CVC" className="w-1/2 bg-white/5 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-mono text-center outline-none" />
                    </div>
                  </div>
                </div>
              )}

              {selectedPaymentMethod === 'bank_transfer' && (
                <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-1.5 text-xs">
                  <div className="text-white/60">Banka: <b>Garanti BBVA / FAST</b></div>
                  <div className="font-mono text-amber-300 select-all">IBAN: TR56 0006 2000 0001 2345 6789 01</div>
                  <div className="text-[11px] text-white/40">Açıklama: <code className="text-emerald-400 font-mono">{currentUsername}_LISANS</code></div>
                </div>
              )}

              {selectedPaymentMethod === 'crypto' && (
                <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-1.5 text-xs">
                  <div className="text-white/60">Ağ: <b>USDT (TRC-20)</b></div>
                  <div className="font-mono text-amber-300 text-[11px] select-all break-all">TXYZ9876543210AntigravityNodeNetwork777</div>
                  <div className="text-[11px] text-white/40">Ödeme 1 onay sonrasında lisansınızı anında onaylar.</div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-white/55">Ödenecek Tutar:</span>
                <span className="text-2xl font-black text-amber-300 font-mono">{currencySymbol}{pricing.finalPrice}</span>
                {pricing.discountPct > 0 && (
                  <span className="text-[11px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-md font-bold">%{pricing.discountPct} İndirimli</span>
                )}
              </div>

              <button type="submit" disabled={loading} className="px-6 py-2.5 bg-gradient-to-r from-amber-500 to-emerald-500 hover:brightness-110 text-slate-950 font-extrabold text-xs rounded-xl transition shadow-lg shadow-amber-500/20 flex items-center gap-2 disabled:opacity-40">
                <Zap className="w-4 h-4 fill-current" />
                <span>{loading ? 'İşleniyor...' : 'Lisansı Hemen Satın Al'}</span>
              </button>
            </div>
          </form>
        </WorkspaceCard>
      </>
    )}
  </div>
);
