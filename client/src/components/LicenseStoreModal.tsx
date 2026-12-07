import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { CreditCard, HelpCircle, Key, ShoppingBag, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { IssuedLicense } from '../types';
import { authFetch, getStoredServerHost, isTauriRuntime } from '../utils/authFetch';
import { computeLicenseStorePrice, type LicenseTierName } from '../utils/licenseStoreHelpers';
import { WorkspaceShell, WorkspaceStatusBadge, type WorkspaceNavGroup } from './ui/WorkspaceShell';
import { LicenseStoreCatalogAndCheckout, type ServerVipOfferItem } from './store/LicenseStoreCatalogAndCheckout';
import {
  LicenseExtendModal,
  LicenseGuideTab,
  LicenseMyLicensesTab,
  LicensePurchasedSuccessView,
} from './store/LicenseMyLicensesAndExtendModal';

const WalletTopUpModal = lazy(() =>
  import('./store/WalletTopUpModal').then((m) => ({ default: m.WalletTopUpModal }))
);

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
  const [serverVipOffers, setServerVipOffers] = useState<ServerVipOfferItem[]>([]);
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
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'wallet' | 'credit_card' | 'bank_transfer' | 'crypto'>('wallet');
  const [cardNumber, setCardNumber] = useState<string>('4543 •••• •••• 9821');
  const [cardExpiry, setCardExpiry] = useState<string>('12/28');
  const [cardCvc, setCardCvc] = useState<string>('842');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [purchasedLicense, setPurchasedLicense] = useState<IssuedLicense | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [extendingLicense, setExtendingLicense] = useState<IssuedLicense | null>(null);
  const [extendDays, setExtendDays] = useState<number>(30);
  const [extendPaymentMethod, setExtendPaymentMethod] = useState<'wallet' | 'credit_card' | 'bank_transfer' | 'crypto'>('wallet');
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
        if (extendingLicense) setExtendingLicense(null);
        else onClose();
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
    : [{ id: 'wallet', name: 'Cüzdan Bakiyesi', enabled: true, icon: 'Wallet', description: 'Hesap bakiyesinden anında onay.' }];

  const isStarterEnabled = storeSettings?.packages?.starter?.enabled ?? true;
  const isProEnabled = storeSettings?.packages?.pro?.enabled ?? true;
  const isEnterpriseEnabled = storeSettings?.packages?.enterprise?.enabled ?? true;

  useEffect(() => {
    if (availablePaymentMethods.length > 0) {
      if (!availablePaymentMethods.some((m) => m.id === selectedPaymentMethod)) {
        setSelectedPaymentMethod(availablePaymentMethods[0].id as 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto');
      }
      if (!availablePaymentMethods.some((m) => m.id === extendPaymentMethod)) {
        setExtendPaymentMethod(availablePaymentMethods[0].id as 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto');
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

  const pricing = computeLicenseStorePrice({ slots, durationDays, tier: selectedTier, storeSettings });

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
    try { void navigator.clipboard?.writeText(value)?.catch(() => {}); } catch { /* ignore */ }
    setCopiedKey(id);
    window.setTimeout(() => setCopiedKey((curr) => (curr === id ? null : curr)), 2000);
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
        setExtendSuccess(`Lisans süresi başarıyla ${extendDays === -1 ? 'Ömür Boyu yapıldı' : `${extendDays} gün uzatıldı`}!`);
        fetchMyLicenses();
        window.setTimeout(() => { setExtendingLicense(null); setExtendSuccess(''); }, 1500);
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
        { id: 'my_licenses', label: 'Lisanslarım', icon: Key, badge: { text: String(myLicenses.length), tone: myLicenses.length > 0 ? 'emerald' : 'neutral' } },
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
            <div className="text-lg font-black font-mono text-emerald-300">{currencySymbol}{optimisticBalance ?? currentUser?.walletBalance ?? 1000}</div>
            <button type="button" onClick={() => setIsTopUpOpen(true)} className="w-full py-1.5 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition">
              <CreditCard className="w-3.5 h-3.5" />
              <span>Bakiye Yükle</span>
            </button>
          </div>
        }
        breadcrumbs={['Mağaza & Lisans Merkezi', TAB_LABELS[activeTab]]}
        headerActionsSlot={
          <div className="flex items-center gap-2">
            <WorkspaceStatusBadge tone={isStoreOpen ? 'emerald' : 'rose'} text={isStoreOpen ? 'Mağaza Açık' : 'Bakımda'} />
            {pricing.discountPct > 0 && isStoreOpen && <WorkspaceStatusBadge tone="amber" text={`%${pricing.discountPct} İndirim`} />}
          </div>
        }
        onClose={onClose}
      >
        {activeTab === 'store' && !purchasedLicense && (
          <LicenseStoreCatalogAndCheckout
            storeSettings={storeSettings}
            isStoreOpen={isStoreOpen}
            currencySymbol={currencySymbol}
            pricing={pricing}
            errorMessage={errorMessage}
            selectedTier={selectedTier}
            isStarterEnabled={isStarterEnabled}
            isProEnabled={isProEnabled}
            isEnterpriseEnabled={isEnterpriseEnabled}
            onSelectPackage={handleSelectPackage}
            activeServer={activeServer}
            serverVipOffers={serverVipOffers}
            vipNotice={vipNotice}
            setVipNotice={setVipNotice}
            vipBusyId={vipBusyId}
            setVipBusyId={setVipBusyId}
            serverName={serverName}
            setServerName={setServerName}
            slots={slots}
            setSlots={setSlots}
            durationDays={durationDays}
            setDurationDays={setDurationDays}
            availablePaymentMethods={availablePaymentMethods}
            selectedPaymentMethod={selectedPaymentMethod}
            setSelectedPaymentMethod={setSelectedPaymentMethod}
            cardNumber={cardNumber}
            setCardNumber={setCardNumber}
            cardExpiry={cardExpiry}
            setCardExpiry={setCardExpiry}
            cardCvc={cardCvc}
            setCardCvc={setCardCvc}
            currentUsername={currentUser?.username}
            loading={loading}
            onPurchase={handlePurchase}
            onGoToLicenses={() => setActiveTab('my_licenses')}
            onGoToGuide={() => setActiveTab('guide')}
          />
        )}

        {activeTab === 'store' && purchasedLicense && (
          <LicensePurchasedSuccessView
            license={purchasedLicense}
            copiedKey={copiedKey}
            onCopy={handleCopy}
            onGoToLicenses={() => setActiveTab('my_licenses')}
            onBuyAnother={() => setPurchasedLicense(null)}
          />
        )}

        {activeTab === 'my_licenses' && (
          <LicenseMyLicensesTab
            myLicenses={myLicenses}
            currentServerHost={currentServerHost}
            currentUsername={currentUser?.username}
            currencySymbol={currencySymbol}
            copiedKey={copiedKey}
            onCopy={handleCopy}
            onGoToStore={() => setActiveTab('store')}
            onOpenExtend={(lic) => {
              setExtendingLicense(lic);
              setExtendDays(30);
              setExtendError('');
              setExtendSuccess('');
            }}
          />
        )}

        {activeTab === 'guide' && <LicenseGuideTab copiedKey={copiedKey} onCopy={handleCopy} />}
      </WorkspaceShell>

      {extendingLicense && (
        <LicenseExtendModal
          extendingLicense={extendingLicense}
          isTauri={isTauri}
          extendDays={extendDays}
          setExtendDays={setExtendDays}
          storeSettings={storeSettings}
          currencySymbol={currencySymbol}
          availablePaymentMethods={availablePaymentMethods}
          extendPaymentMethod={extendPaymentMethod}
          setExtendPaymentMethod={setExtendPaymentMethod}
          walletBalance={currentUser?.walletBalance}
          extendError={extendError}
          extendSuccess={extendSuccess}
          extendLoading={extendLoading}
          onClose={() => setExtendingLicense(null)}
          onSubmit={handleExtendSubmit}
        />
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
