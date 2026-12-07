import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Building2,
  Check,
  Coins,
  Copy,
  CreditCard,
  HelpCircle,
  Key,
  Printer,
  RotateCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { IssuedLicense } from '../types';
import { getStoredServerHost } from '../utils/authFetch';
import {
  LICENSE_TIER_FEATURES,
  type LicenseTierName,
  computeLicenseExtendPrice,
  computeLicenseStorePrice,
} from '../utils/licenseStoreHelpers';
import { printLicenseReceipt } from '../utils/licenseReceipt';
import { authFetch, isTauriRuntime } from '../utils/authFetch';

const WalletTopUpModal = lazy(() =>
  import('./store/WalletTopUpModal').then((m) => ({ default: m.WalletTopUpModal }))
);
import {
  WorkspaceCard,
  WorkspaceSectionHeader,
  WorkspaceShell,
  WorkspaceStatusBadge,
  type WorkspaceNavGroup,
} from './ui/WorkspaceShell';

interface LicenseStoreModalProps {
  onClose: () => void;
}

type StoreTabId = 'store' | 'my_licenses' | 'guide';

const TAB_LABELS: Record<StoreTabId, string> = {
  store: 'Dedicated Paketler',
  my_licenses: 'Lisanslarım',
  guide: 'Kurulum Rehberi',
};

export const LicenseStoreModal: React.FC<LicenseStoreModalProps> = ({ onClose }) => {
  const { currentUser, currentServerHost } = useAuth();
  const { activeServer } = useChat();
  const { myLicenses, fetchMyLicenses, storePurchaseLicense, storeExtendLicense, storeSettings } = useWorkspace();
  const [serverVipOffers, setServerVipOffers] = useState<
    Array<{ id: string; roleName: string; priceTry: number; durationDays: number; description: string }>
  >([]);
  const [vipBusyId, setVipBusyId] = useState<string | null>(null);
  const [vipNotice, setVipNotice] = useState<string>('');

  useEffect(() => {
    if (!activeServer?.id) {
      setServerVipOffers([]);
      return;
    }
    void authFetch(getStoredServerHost(), `/api/servers/${encodeURIComponent(activeServer.id)}/vip-offers`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.ok && Array.isArray(j.offers)) setServerVipOffers(j.offers);
      })
      .catch(() => {});
  }, [activeServer?.id]);

  const [activeTab, setActiveTab] = useState<StoreTabId>('store');
  const [selectedTier, setSelectedTier] = useState<LicenseTierName>('Pro');
  const [slots, setSlots] = useState<number>(64);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [serverName, setServerName] = useState<string>('');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<
    'wallet' | 'credit_card' | 'bank_transfer' | 'crypto'
  >('wallet');
  const [cardNumber, setCardNumber] = useState<string>('4543 •••• •••• 9821');
  const [cardExpiry, setCardExpiry] = useState<string>('12/28');
  const [cardCvc, setCardCvc] = useState<string>('842');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [purchasedLicense, setPurchasedLicense] = useState<IssuedLicense | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [extendingLicense, setExtendingLicense] = useState<IssuedLicense | null>(null);
  const [extendDays, setExtendDays] = useState<number>(30);
  const [extendPaymentMethod, setExtendPaymentMethod] = useState<
    'wallet' | 'credit_card' | 'bank_transfer' | 'crypto'
  >('wallet');
  const [extendLoading, setExtendLoading] = useState<boolean>(false);
  const [extendError, setExtendError] = useState<string>('');
  const [extendSuccess, setExtendSuccess] = useState<string>('');
  const [isTopUpOpen, setIsTopUpOpen] = useState<boolean>(false);
  const [optimisticBalance, setOptimisticBalance] = useState<number | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const isTauri = isTauriRuntime();
  const currencySymbol = storeSettings?.currencySymbol || '₺';

  useEffect(() => {
    fetchMyLicenses();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (extendingLicense) {
          setExtendingLicense(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [extendingLicense, onClose]);

  useEffect(() => {
    if (storeSettings?.packages) {
      if (selectedTier === 'Starter') setSlots(storeSettings.packages.starter.slots || 16);
      else if (selectedTier === 'Pro') setSlots(storeSettings.packages.pro.slots || 64);
      else if (selectedTier === 'Enterprise') setSlots(storeSettings.packages.enterprise.slots || 256);
    }
  }, [selectedTier, storeSettings]);

  const isStoreOpen = storeSettings?.isOpen ?? true;
  const availablePaymentMethods = storeSettings?.paymentMethods
    ? storeSettings.paymentMethods.filter((m) => m.enabled)
    : [
        {
          id: 'wallet',
          name: 'Cüzdan Bakiyesi',
          enabled: true,
          icon: 'Wallet',
          description: 'Hesap bakiyesinden anında onay.',
        },
      ];

  const isStarterEnabled = storeSettings?.packages?.starter?.enabled ?? true;
  const isProEnabled = storeSettings?.packages?.pro?.enabled ?? true;
  const isEnterpriseEnabled = storeSettings?.packages?.enterprise?.enabled ?? true;

  useEffect(() => {
    if (availablePaymentMethods.length > 0) {
      if (!availablePaymentMethods.some((m) => m.id === selectedPaymentMethod)) {
        setSelectedPaymentMethod(
          availablePaymentMethods[0].id as 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto'
        );
      }
      if (!availablePaymentMethods.some((m) => m.id === extendPaymentMethod)) {
        setExtendPaymentMethod(
          availablePaymentMethods[0].id as 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto'
        );
      }
    }
  }, [storeSettings]);

  useEffect(() => {
    if (selectedTier === 'Starter' && !isStarterEnabled) {
      if (isProEnabled) setSelectedTier('Pro');
      else if (isEnterpriseEnabled) setSelectedTier('Enterprise');
    } else if (selectedTier === 'Pro' && !isProEnabled) {
      if (isStarterEnabled) setSelectedTier('Starter');
      else if (isEnterpriseEnabled) setSelectedTier('Enterprise');
    } else if (selectedTier === 'Enterprise' && !isEnterpriseEnabled) {
      if (isProEnabled) setSelectedTier('Pro');
      else if (isStarterEnabled) setSelectedTier('Starter');
    }
  }, [isStarterEnabled, isProEnabled, isEnterpriseEnabled, selectedTier]);

  const pricing = computeLicenseStorePrice({
    slots,
    durationDays,
    tier: selectedTier,
    storeSettings,
  });

  const handleSelectPackage = (tier: LicenseTierName, defaultSlots: number) => {
    setSelectedTier(tier);
    setSlots(defaultSlots);
  };

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);
    try {
      const res = await storePurchaseLicense({
        serverName: serverName.trim() || `${currentUser?.username || 'Topluluk'} Ses Sunucusu`,
        maxSlots: slots,
        expireDays: durationDays,
        tier: selectedTier,
        paymentMethod: selectedPaymentMethod,
      });
      if (res.success && res.license) {
        setPurchasedLicense(res.license);
        fetchMyLicenses();
      } else {
        setErrorMessage(res.error || 'Satın alma işlemi tamamlanamadı.');
      }
    } catch {
      setErrorMessage('Sunucuya bağlanırken bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (value: string, id: string) => {
    try {
      void navigator.clipboard?.writeText(value)?.catch(() => {});
    } catch {}
    setCopiedKey(id);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === id ? null : curr));
    }, 2000);
  };

  const handleExtendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendingLicense) return;
    setExtendError('');
    setExtendSuccess('');
    setExtendLoading(true);
    try {
      const res = await storeExtendLicense({
        licenseId: extendingLicense.id,
        addDays: extendDays,
        paymentMethod: extendPaymentMethod,
      });
      if (res.success && res.license) {
        setExtendSuccess(
          `Lisans süresi başarıyla ${extendDays === -1 ? 'Ömür Boyu yapıldı' : `${extendDays} gün uzatıldı`}!`
        );
        fetchMyLicenses();
        window.setTimeout(() => {
          setExtendingLicense(null);
          setExtendSuccess('');
        }, 1500);
      } else {
        setExtendError(res.error || 'Süre uzatma işlemi başarısız oldu.');
      }
    } catch {
      setExtendError('Sunucu bağlantısı sırasında bir hata oluştu.');
    } finally {
      setExtendLoading(false);
    }
  };

  const navGroups: WorkspaceNavGroup[] = [
    {
      title: 'Mağaza & Lisans',
      items: [
        { id: 'store', label: 'Dedicated Paketler', icon: ShoppingBag },
        {
          id: 'my_licenses',
          label: 'Lisanslarım',
          icon: Key,
          badge: { text: String(myLicenses.length), tone: myLicenses.length > 0 ? 'emerald' : 'neutral' },
        },
        { id: 'guide', label: 'Kurulum Rehberi', icon: HelpCircle },
      ],
    },
  ];

  return (
    <>
      <WorkspaceShell
        modalRef={modalRef}
        ariaLabel="Mağaza & Lisans Merkezi"
        accent="amber"
        brandTitle="Mağaza & Lisans"
        brandSubtitle="Dedicated Sunucu Marketi"
        brandIcon={
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-amber-500 via-orange-500 to-emerald-500 flex items-center justify-center text-white shadow-lg shadow-amber-500/25 shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
        }
        navGroups={navGroups}
        activeNavId={activeTab}
        onSelectNav={(id) => {
          setActiveTab(id as StoreTabId);
          if (id === 'store') setPurchasedLicense(null);
        }}
        sidebarFooterSlot={
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-white/65">
              <span className="flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Cüzdan Bakiyesi</span>
              </span>
            </div>
            <div className="text-lg font-black font-mono text-emerald-300">
              {currencySymbol}
              {optimisticBalance ?? currentUser?.walletBalance ?? 1000}
            </div>
            <button
              type="button"
              onClick={() => setIsTopUpOpen(true)}
              className="w-full py-1.5 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Bakiye Yükle</span>
            </button>
          </div>
        }
        breadcrumbs={['Mağaza & Lisans Merkezi', TAB_LABELS[activeTab]]}
        headerActionsSlot={
          <div className="flex items-center gap-2">
            <WorkspaceStatusBadge
              tone={isStoreOpen ? 'emerald' : 'rose'}
              text={isStoreOpen ? 'Mağaza Açık' : 'Bakımda'}
            />
            {pricing.discountPct > 0 && isStoreOpen && (
              <WorkspaceStatusBadge tone="amber" text={`%${pricing.discountPct} İndirim`} />
            )}
          </div>
        }
        onClose={onClose}
      >
        {activeTab === 'store' && !purchasedLicense && (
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
                    {storeSettings?.closedReason ||
                      'Planlı bakım veya güncelleme nedeniyle yeni lisans satışları geçici olarak durdurulmuştur.'}
                  </p>
                  <div className="pt-2 flex justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('my_licenses')}
                      className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
                    >
                      Mevcut Lisanslarımı Gör
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('guide')}
                      className="px-4 py-2 rounded-xl bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 border border-amber-400/35 text-xs font-semibold transition"
                    >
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

                {/* 3-Tier Cards */}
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
                      desc:
                        storeSettings?.packages?.starter?.description ||
                        'Küçük arkadaş grupları & oyun ekipleri için ideal.',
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
                      desc:
                        storeSettings?.packages?.pro?.description ||
                        'E-Spor takımları, klanlar ve aktif topluluklar.',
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
                      desc:
                        storeSettings?.packages?.enterprise?.description ||
                        'Büyük yayıncılar & binlerce üyeli dev topluluklar.',
                      bullets: ['1440p RAW + HDR Ekran Yayını', 'Maksimum WebRTC & SFU Kapasitesi', 'Özel Sunucu Rozeti & SLA'],
                    },
                  ].map((pkg) => {
                    const isSel = selectedTier === pkg.tier;
                    return (
                      <div
                        key={pkg.tier}
                        onClick={() => pkg.enabled && handleSelectPackage(pkg.tier, pkg.slotsDefault)}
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
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${pkg.badgeCls}`}>
                              {pkg.badge}
                            </span>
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
                              <span>
                                <b>{pkg.slotsDefault} Kişilik</b> Slot Kapasitesi
                              </span>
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

                {/* Comparison Matrix */}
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

                {/* Order & Checkout Form */}
                {activeServer && serverVipOffers.length > 0 && (
                  <WorkspaceCard title={`${activeServer.name} — Sunucu VIP Rolleri`} tone="emerald">
                    {vipNotice && (
                      <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200">
                        {vipNotice}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {serverVipOffers.map((offer) => (
                        <div
                          key={offer.id}
                          className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2"
                        >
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
                                if (res.ok && data?.ok) {
                                  setVipNotice(`${offer.roleName} rolü tanımlandı! Kalan bakiye: ₺${data.walletBalance}`);
                                } else {
                                  setVipNotice(data?.error || 'Satın alma başarısız.');
                                }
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
                  <form onSubmit={handlePurchase} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">
                          Sunucu / Topluluk Adı
                        </label>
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
                        <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">
                          Slot Kapasitesi
                        </label>
                        <select
                          value={slots}
                          onChange={(e) => setSlots(Number(e.target.value))}
                          className="w-full bg-black/45 border border-white/10 text-white text-xs rounded-xl px-3 py-2.5 outline-none focus:border-amber-400"
                        >
                          <option value="16">16 Kişilik Slot</option>
                          <option value="32">32 Kişilik Slot</option>
                          <option value="64">64 Kişilik Slot (Pro)</option>
                          <option value="128">128 Kişilik Slot</option>
                          <option value="256">256 Kişilik Slot (Enterprise)</option>
                          <option value="512">512 Kişilik Slot (Mega)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">
                          Kullanım Süresi
                        </label>
                        <select
                          value={durationDays}
                          onChange={(e) => setDurationDays(Number(e.target.value))}
                          className="w-full bg-black/45 border border-white/10 text-white text-xs rounded-xl px-3 py-2.5 outline-none focus:border-amber-400"
                        >
                          <option value="30">1 Ay (Standart)</option>
                          <option value="90">3 Ay (%15 İndirimli)</option>
                          <option value="180">6 Ay (%25 İndirimli)</option>
                          <option value="365">1 Yıl (En Avantajlı)</option>
                          {(storeSettings?.allowLifetimePurchase ?? true) && (
                            <option value="-1">Ömür Boyu (Lifetime)</option>
                          )}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                      <label className="block text-[11px] font-semibold text-white/50 uppercase">
                        Ödeme Yöntemi Seçin
                      </label>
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
                                  onClick={() =>
                                    setSelectedPaymentMethod(
                                      method.id as 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto'
                                    )
                                  }
                                  className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between gap-1.5 ${
                                    isSelected
                                      ? 'border-amber-400 bg-amber-500/20 text-white shadow-md'
                                      : 'border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.07]'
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
                            return (
                              <div className="text-[11px] text-white/60 bg-black/30 border border-white/10 rounded-xl px-3 py-2">
                                {activeM.description}
                              </div>
                            );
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
                            <input
                              type="text"
                              value={cardNumber}
                              onChange={(e) => setCardNumber(e.target.value)}
                              placeholder="Kart Numarası"
                              className="col-span-2 bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
                            />
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={cardExpiry}
                                onChange={(e) => setCardExpiry(e.target.value)}
                                placeholder="AA/YY"
                                className="w-1/2 bg-white/5 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-mono text-center outline-none"
                              />
                              <input
                                type="text"
                                value={cardCvc}
                                onChange={(e) => setCardCvc(e.target.value)}
                                placeholder="CVC"
                                className="w-1/2 bg-white/5 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-mono text-center outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {selectedPaymentMethod === 'bank_transfer' && (
                        <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-1.5 text-xs">
                          <div className="text-white/60">
                            Banka: <b>Garanti BBVA / FAST</b>
                          </div>
                          <div className="font-mono text-amber-300 select-all">
                            IBAN: TR56 0006 2000 0001 2345 6789 01
                          </div>
                          <div className="text-[11px] text-white/40">
                            Açıklama: <code className="text-emerald-400 font-mono">{currentUser?.username}_LISANS</code>
                          </div>
                        </div>
                      )}

                      {selectedPaymentMethod === 'crypto' && (
                        <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-1.5 text-xs">
                          <div className="text-white/60">
                            Ağ: <b>USDT (TRC-20)</b>
                          </div>
                          <div className="font-mono text-amber-300 text-[11px] select-all break-all">
                            TXYZ9876543210AntigravityNodeNetwork777
                          </div>
                          <div className="text-[11px] text-white/40">
                            Ödeme 1 onay sonrasında lisansınızı anında onaylar.
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-white/55">Ödenecek Tutar:</span>
                        <span className="text-2xl font-black text-amber-300 font-mono">
                          {currencySymbol}
                          {pricing.finalPrice}
                        </span>
                        {pricing.discountPct > 0 && (
                          <span className="text-[11px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-md font-bold">
                            %{pricing.discountPct} İndirimli
                          </span>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="px-6 py-2.5 bg-gradient-to-r from-amber-500 to-emerald-500 hover:brightness-110 text-slate-950 font-extrabold text-xs rounded-xl transition shadow-lg shadow-amber-500/20 flex items-center gap-2 disabled:opacity-40"
                      >
                        <Zap className="w-4 h-4 fill-current" />
                        <span>{loading ? 'İşleniyor...' : 'Lisansı Hemen Satın Al'}</span>
                      </button>
                    </div>
                  </form>
                </WorkspaceCard>
              </>
            )}
          </div>
        )}

        {activeTab === 'store' && purchasedLicense && (
          <div className="max-w-xl mx-auto space-y-5 text-center pt-4 animate-fade-in">
            <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-white mx-auto shadow-2xl shadow-emerald-500/40">
              <Check className="w-8 h-8 stroke-[3]" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-extrabold text-white">Lisansınız Başarıyla Oluşturuldu!</h3>
              <p className="text-xs text-white/55">
                Satın aldığınız lisans hesabınıza kaydedildi. Anahtarı kopyalayarak dedicated sunucunuzu başlatabilirsiniz.
              </p>
            </div>

            <WorkspaceCard tone="emerald" className="text-left">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">{purchasedLicense.licensee}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    {purchasedLicense.maxSlots} SLOT ({purchasedLicense.tier})
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">
                    Kriptografik Lisans Anahtarınız
                  </label>
                  <div className="p-3 bg-black/55 rounded-xl border border-white/10 font-mono text-[11px] text-emerald-400 break-all select-all flex items-center justify-between gap-3">
                    <span>{purchasedLicense.licenseKey}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(purchasedLicense.licenseKey, purchasedLicense.id)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-sans text-xs flex items-center gap-1.5 shrink-0 transition"
                    >
                      {copiedKey === purchasedLicense.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === purchasedLicense.id ? 'Kopyalandı' : 'Kopyala'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </WorkspaceCard>

            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('my_licenses')}
                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition"
              >
                Lisanslarım Sekmesine Git
              </button>
              <button
                type="button"
                onClick={() => setPurchasedLicense(null)}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
              >
                Yeni Lisans Al
              </button>
            </div>
          </div>
        )}

        {activeTab === 'my_licenses' && (
          <div className="space-y-5">
            <WorkspaceSectionHeader
              title={`Satın Aldığım Lisanslar (${myLicenses.length})`}
              description="Hesabınıza kayıtlı veya adınıza atanan tüm Ed25519 dedicated sunucu lisansları."
            />

            {myLicenses.length === 0 ? (
              <WorkspaceCard className="text-center py-10">
                <div className="space-y-3">
                  <Key className="w-10 h-10 text-white/30 mx-auto" />
                  <div className="text-sm font-semibold text-white">Henüz Bir Lisansınız Bulunmuyor</div>
                  <p className="text-xs text-white/50 max-w-sm mx-auto">
                    Dedicated Paketler sekmesinden sunucunuz için paket seçebilir veya yöneticiden lisans talep edebilirsiniz.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('store')}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition"
                  >
                    Mağazaya Git
                  </button>
                </div>
              </WorkspaceCard>
            ) : (
              <div className="space-y-3">
                {myLicenses.map((lic) => {
                  const isRevoked = lic.status === 'revoked';
                  return (
                    <WorkspaceCard
                      key={lic.id}
                      tone={isRevoked ? 'rose' : 'default'}
                      className={isRevoked ? 'opacity-75' : ''}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-white">{lic.licensee}</span>
                            {isRevoked ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold border border-rose-500/30">
                                İPTAL EDİLDİ
                              </span>
                            ) : lic.status === 'pending_payment' ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30">
                                ÖDEME BEKLİYOR
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                                AKTİF
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-semibold border border-purple-500/30">
                              {lic.tier} TIER
                            </span>
                          </div>

                          <div className="text-xs text-white/60 flex flex-wrap items-center gap-2.5">
                            <span>
                              Kapasite: <b className="text-white/90">{lic.maxSlots} Slot</b>
                            </span>
                            <span>•</span>
                            <span>
                              Veriliş: <b>{new Date(lic.issuedAt).toLocaleDateString('tr-TR')}</b>
                            </span>
                            <span>•</span>
                            <span>
                              Süre:{' '}
                              <b>
                                {lic.expiresAt === 'lifetime'
                                  ? 'Ömür Boyu (Lifetime)'
                                  : new Date(lic.expiresAt).toLocaleDateString('tr-TR')}
                              </b>
                            </span>
                          </div>

                          {lic.activeServerHost && (
                            <div className="text-[11px] text-emerald-400 font-mono pt-0.5">
                              Çalıştığı Sunucu: <b>{lic.activeServerHost}</b>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {lic.expiresAt !== 'lifetime' && !isRevoked && (
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.06] border border-white/10 text-[11px] font-semibold text-white/80 cursor-pointer">
                              <input
                                type="checkbox"
                                defaultChecked={Boolean(lic.autoRenew)}
                                onChange={async (e) => {
                                  const nextVal = e.target.checked;
                                  try {
                                    await authFetch(
                                      currentServerHost,
                                      `/api/licenses/${encodeURIComponent(lic.licenseKey)}/auto-renew`,
                                      {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ enabled: nextVal }),
                                      }
                                    );
                                  } catch {
                                    // ignore transient error
                                  }
                                }}
                                className="accent-emerald-500 w-3.5 h-3.5"
                              />
                              <span>Otomatik Yenileme (Cüzdan)</span>
                            </label>
                          )}

                          <button
                            type="button"
                            disabled={isRevoked}
                            onClick={() => {
                              setExtendingLicense(lic);
                              setExtendDays(30);
                              setExtendError('');
                              setExtendSuccess('');
                            }}
                            className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold text-xs transition flex items-center gap-1.5 border border-emerald-500/30 disabled:opacity-30"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Süreyi Uzat</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => printLicenseReceipt(lic, currentUser?.username, currencySymbol)}
                            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition flex items-center gap-1.5"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Makbuz</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopy(lic.licenseKey, lic.id)}
                            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition flex items-center gap-1.5"
                          >
                            {copiedKey === lic.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedKey === lic.id ? 'Kopyalandı' : 'Anahtarı Kopyala'}</span>
                          </button>
                        </div>
                      </div>
                    </WorkspaceCard>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'guide' && (
          <div className="max-w-2xl space-y-5">
            <WorkspaceSectionHeader
              title="Dedicated Ses Sunucusu Kurulum Rehberi"
              description="Lisansınızı kullanarak kendi sunucunuzu 3 adımda nasıl ayağa kaldıracağınızı öğrenin."
            />

            {[
              {
                step: '1',
                title: 'Sunucu Dosyalarını Hazırlayın',
                text: 'Proje içerisindeki dedicated-server/ klasörü bağımsız, taşınabilir bir sunucu paketidir. Bu klasörü dilediğiniz Windows veya Linux VPS sunucuya kopyalayabilirsiniz.',
                cmd: 'npm --prefix dedicated-server run build',
              },
              {
                step: '2',
                title: 'Lisans Anahtarını Yapıştırın',
                text: 'dedicated-server/server.config.json dosyasını açın. Satın aldığınız licenseKey değerini yapıştırın ve sunucu adını belirleyin.',
                cmd: 'server.config.json',
              },
              {
                step: '3',
                title: 'Sunucuyu Başlatın & Bağlanın',
                text: 'start-dedicated-server.bat veya node dist/index.js ile sunucuyu başlatın. Kriptografik Ed25519 lisans doğrulandığı anda sunucunuz aktifleşir.',
                cmd: 'start-dedicated-server.bat',
              },
            ].map((item) => (
              <WorkspaceCard key={item.step} title={`${item.step}. ${item.title}`}>
                <div className="space-y-2.5">
                  <p className="text-xs text-white/75 leading-relaxed">{item.text}</p>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/40 border border-white/10 font-mono text-[11px] text-amber-200">
                    <span className="truncate">{item.cmd}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.cmd, `guide-${item.step}`)}
                      className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-sans text-[10px] font-semibold flex items-center gap-1 shrink-0"
                    >
                      {copiedKey === `guide-${item.step}` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === `guide-${item.step}` ? 'Kopyalandı' : 'Kopyala'}</span>
                    </button>
                  </div>
                </div>
              </WorkspaceCard>
            ))}
          </div>
        )}
      </WorkspaceShell>

      {extendingLicense && (
        <div
          className={`fixed inset-x-0 bottom-0 ${
            isTauri ? 'top-9' : 'top-0'
          } z-[70] bg-black/85 backdrop-blur-md flex items-center justify-center p-4`}
          onClick={() => setExtendingLicense(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg p-6 rounded-3xl bg-[#0d1220]/95 border border-emerald-500/40 shadow-2xl space-y-5 animate-fade-in relative max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setExtendingLicense(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-white/10 text-white/50 hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-500 flex items-center justify-center text-white shadow-lg">
                <RotateCw className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Lisans Süresini Uzat</h3>
                <p className="text-xs text-white/50">
                  {extendingLicense.licensee} ({extendingLicense.maxSlots} Slot - {extendingLicense.tier})
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-white/60 uppercase">Eklemek İstediğiniz Süre:</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { days: 30, label: '+30 Gün (1 Ay)' },
                  { days: 90, label: '+90 Gün (3 Ay)' },
                  { days: 180, label: '+180 Gün (6 Ay)' },
                  { days: 365, label: '+365 Gün (1 Yıl)' },
                  { days: -1, label: '♾️ Ömür Boyu' },
                ].map((opt) => {
                  const price = computeLicenseExtendPrice(extendingLicense, opt.days, storeSettings);
                  return (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => setExtendDays(opt.days)}
                      className={`p-3 rounded-2xl border text-left transition ${
                        extendDays === opt.days
                          ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-lg'
                          : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">{opt.label}</div>
                      <div className="text-[11px] text-emerald-400 font-extrabold mt-1">
                        {price} {currencySymbol}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-white/60 uppercase">Ödeme Yöntemi:</label>
              <div className="grid grid-cols-2 gap-2">
                {availablePaymentMethods.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setExtendPaymentMethod(m.id as 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto')
                    }
                    className={`p-2.5 rounded-xl border text-left text-xs transition flex items-center gap-2 ${
                      extendPaymentMethod === m.id
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'
                    }`}
                  >
                    {m.id === 'wallet' && <Wallet className="w-4 h-4 text-emerald-400" />}
                    {m.id === 'credit_card' && <CreditCard className="w-4 h-4 text-blue-400" />}
                    {m.id === 'bank_transfer' && <Building2 className="w-4 h-4 text-amber-400" />}
                    {m.id === 'crypto' && <Coins className="w-4 h-4 text-purple-400" />}
                    <div>
                      <div className="font-bold text-white">{m.name}</div>
                      {m.id === 'wallet' && currentUser && (
                        <div className="text-[10px] text-emerald-400/80">
                          Bakiye: {currencySymbol}
                          {currentUser.walletBalance ?? 0}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {extendError && (
              <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{extendError}</span>
              </div>
            )}

            {extendSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-200 text-xs font-bold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{extendSuccess}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExtendingLicense(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white/50 hover:text-white transition"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={extendLoading}
                onClick={handleExtendSubmit}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 text-xs font-extrabold transition shadow-lg flex items-center gap-2 disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>{extendLoading ? 'İşleniyor...' : 'Ödemeyi Yap ve Süreyi Uzat'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isTopUpOpen && (
        <Suspense fallback={null}>
          <WalletTopUpModal
            isOpen={isTopUpOpen}
            currentBalance={optimisticBalance ?? currentUser?.walletBalance ?? 1000}
            onClose={() => setIsTopUpOpen(false)}
            onBalanceCredited={(bal) => setOptimisticBalance(bal)}
          />
        </Suspense>
      )}
    </>
  );
};
