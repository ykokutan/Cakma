import React from 'react';
import { AlertCircle, Building2, Check, Coins, Copy, CreditCard, Key, Printer, RotateCw, Wallet, X, Zap } from 'lucide-react';
import type { IssuedLicense, StoreSettings } from '../../types';
import { authFetch } from '../../utils/authFetch';
import { computeLicenseExtendPrice } from '../../utils/licenseStoreHelpers';
import { printLicenseReceipt } from '../../utils/licenseReceipt';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';
import type { StorePaymentMethodItem } from './LicenseStoreCatalogAndCheckout';

export const LicensePurchasedSuccessView: React.FC<{
  license: IssuedLicense;
  copiedKey: string | null;
  onCopy: (val: string, id: string) => void;
  onGoToLicenses: () => void;
  onBuyAnother: () => void;
}> = ({ license, copiedKey, onCopy, onGoToLicenses, onBuyAnother }) => (
  <div className="max-w-xl mx-auto space-y-5 text-center pt-4 animate-fade-in">
    <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-white mx-auto shadow-2xl shadow-emerald-500/40">
      <Check className="w-8 h-8 stroke-[3]" />
    </div>
    <div className="space-y-1">
      <h3 className="text-xl font-extrabold text-white">Lisansınız Başarıyla Oluşturuldu!</h3>
      <p className="text-xs text-white/55">Satın aldığınız lisans hesabınıza kaydedildi. Anahtarı kopyalayarak dedicated sunucunuzu başlatabilirsiniz.</p>
    </div>
    <WorkspaceCard tone="emerald" className="text-left">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-white">{license.licensee}</span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
            {license.maxSlots} SLOT ({license.tier})
          </span>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">Kriptografik Lisans Anahtarınız</label>
          <div className="p-3 bg-black/55 rounded-xl border border-white/10 font-mono text-[11px] text-emerald-400 break-all select-all flex items-center justify-between gap-3">
            <span>{license.licenseKey}</span>
            <button type="button" onClick={() => onCopy(license.licenseKey, license.id)} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-sans text-xs flex items-center gap-1.5 shrink-0 transition">
              {copiedKey === license.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === license.id ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          </div>
        </div>
      </div>
    </WorkspaceCard>
    <div className="flex justify-center gap-3 pt-2">
      <button type="button" onClick={onGoToLicenses} className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition">
        Lisanslarım Sekmesine Git
      </button>
      <button type="button" onClick={onBuyAnother} className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition">
        Yeni Lisans Al
      </button>
    </div>
  </div>
);

export const LicenseMyLicensesTab: React.FC<{
  myLicenses: IssuedLicense[];
  currentServerHost: string;
  currentUsername: string | undefined;
  currencySymbol: string;
  copiedKey: string | null;
  onCopy: (val: string, id: string) => void;
  onGoToStore: () => void;
  onOpenExtend: (lic: IssuedLicense) => void;
}> = ({ myLicenses, currentServerHost, currentUsername, currencySymbol, copiedKey, onCopy, onGoToStore, onOpenExtend }) => (
  <div className="space-y-5">
    <WorkspaceSectionHeader title={`Satın Aldığım Lisanslar (${myLicenses.length})`} description="Hesabınıza kayıtlı veya adınıza atanan tüm Ed25519 dedicated sunucu lisansları." />
    {myLicenses.length === 0 ? (
      <WorkspaceCard className="text-center py-10">
        <div className="space-y-3">
          <Key className="w-10 h-10 text-white/30 mx-auto" />
          <div className="text-sm font-semibold text-white">Henüz Bir Lisansınız Bulunmuyor</div>
          <p className="text-xs text-white/50 max-w-sm mx-auto">Dedicated Paketler sekmesinden sunucunuz için paket seçebilir veya yöneticiden lisans talep edebilirsiniz.</p>
          <button type="button" onClick={onGoToStore} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition">
            Mağazaya Git
          </button>
        </div>
      </WorkspaceCard>
    ) : (
      <div className="space-y-3">
        {myLicenses.map((lic) => {
          const isRevoked = lic.status === 'revoked';
          return (
            <WorkspaceCard key={lic.id} tone={isRevoked ? 'rose' : 'default'} className={isRevoked ? 'opacity-75' : ''}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{lic.licensee}</span>
                    {isRevoked ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold border border-rose-500/30">İPTAL EDİLDİ</span>
                    ) : lic.status === 'pending_payment' ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30">ÖDEME BEKLİYOR</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">AKTİF</span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-semibold border border-purple-500/30">{lic.tier} TIER</span>
                  </div>
                  <div className="text-xs text-white/60 flex flex-wrap items-center gap-2.5">
                    <span>Kapasite: <b className="text-white/90">{lic.maxSlots} Slot</b></span>
                    <span>•</span>
                    <span>Veriliş: <b>{new Date(lic.issuedAt).toLocaleDateString('tr-TR')}</b></span>
                    <span>•</span>
                    <span>Süre: <b>{lic.expiresAt === 'lifetime' ? 'Ömür Boyu (Lifetime)' : new Date(lic.expiresAt).toLocaleDateString('tr-TR')}</b></span>
                  </div>
                  {lic.activeServerHost && (
                    <div className="text-[11px] text-emerald-400 font-mono pt-0.5">Çalıştığı Sunucu: <b>{lic.activeServerHost}</b></div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {lic.expiresAt !== 'lifetime' && !isRevoked && (
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.06] border border-white/10 text-[11px] font-semibold text-white/80 cursor-pointer">
                      <input
                        type="checkbox"
                        defaultChecked={Boolean(lic.autoRenew)}
                        onChange={async (e) => {
                          try {
                            await authFetch(currentServerHost, `/api/licenses/${encodeURIComponent(lic.licenseKey)}/auto-renew`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ enabled: e.target.checked }),
                            });
                          } catch { /* ignore */ }
                        }}
                        className="accent-emerald-500 w-3.5 h-3.5"
                      />
                      <span>Otomatik Yenileme (Cüzdan)</span>
                    </label>
                  )}

                  <button type="button" disabled={isRevoked} onClick={() => onOpenExtend(lic)} className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold text-xs transition flex items-center gap-1.5 border border-emerald-500/30 disabled:opacity-30">
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Süreyi Uzat</span>
                  </button>
                  <button type="button" onClick={() => printLicenseReceipt(lic, currentUsername, currencySymbol)} className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition flex items-center gap-1.5">
                    <Printer className="w-3.5 h-3.5" />
                    <span>Makbuz</span>
                  </button>
                  <button type="button" onClick={() => onCopy(lic.licenseKey, lic.id)} className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition flex items-center gap-1.5">
                    {copiedKey === lic.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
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
);

export const LicenseGuideTab: React.FC<{ copiedKey: string | null; onCopy: (v: string, id: string) => void }> = ({ copiedKey, onCopy }) => (
  <div className="max-w-2xl space-y-5">
    <WorkspaceSectionHeader title="Dedicated Ses Sunucusu Kurulum Rehberi" description="Lisansınızı kullanarak kendi sunucunuzu 3 adımda nasıl ayağa kaldıracağınızı öğrenin." />
    {[
      { step: '1', title: 'Sunucu Dosyalarını Hazırlayın', text: 'Proje içerisindeki dedicated-server/ klasörü bağımsız, taşınabilir bir sunucu paketidir. Bu klasörü dilediğiniz Windows veya Linux VPS sunucuya kopyalayabilirsiniz.', cmd: 'npm --prefix dedicated-server run build' },
      { step: '2', title: 'Lisans Anahtarını Yapıştırın', text: 'dedicated-server/server.config.json dosyasını açın. Satın aldığınız licenseKey değerini yapıştırın ve sunucu adını belirleyin.', cmd: 'server.config.json' },
      { step: '3', title: 'Sunucuyu Başlatın & Bağlanın', text: 'start-dedicated-server.bat veya node dist/index.js ile sunucuyu başlatın. Kriptografik Ed25519 lisans doğrulandığı anda sunucunuz aktifleşir.', cmd: 'start-dedicated-server.bat' },
    ].map((item) => (
      <WorkspaceCard key={item.step} title={`${item.step}. ${item.title}`}>
        <div className="space-y-2.5">
          <p className="text-xs text-white/75 leading-relaxed">{item.text}</p>
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/40 border border-white/10 font-mono text-[11px] text-amber-200">
            <span className="truncate">{item.cmd}</span>
            <button type="button" onClick={() => onCopy(item.cmd, `guide-${item.step}`)} className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-sans text-[10px] font-semibold flex items-center gap-1 shrink-0">
              {copiedKey === `guide-${item.step}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === `guide-${item.step}` ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          </div>
        </div>
      </WorkspaceCard>
    ))}
  </div>
);

export const LicenseExtendModal: React.FC<{
  extendingLicense: IssuedLicense;
  isTauri: boolean;
  extendDays: number;
  setExtendDays: (d: number) => void;
  storeSettings: StoreSettings | null | undefined;
  currencySymbol: string;
  availablePaymentMethods: StorePaymentMethodItem[];
  extendPaymentMethod: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  setExtendPaymentMethod: (m: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto') => void;
  walletBalance: number | undefined;
  extendError: string;
  extendSuccess: string;
  extendLoading: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}> = ({ extendingLicense, isTauri, extendDays, setExtendDays, storeSettings, currencySymbol, availablePaymentMethods, extendPaymentMethod, setExtendPaymentMethod, walletBalance, extendError, extendSuccess, extendLoading, onClose, onSubmit }) => (
  <div className={`fixed inset-x-0 bottom-0 ${isTauri ? 'top-9' : 'top-0'} z-[70] bg-black/85 backdrop-blur-md flex items-center justify-center p-4`} onClick={onClose}>
    <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg p-6 rounded-3xl bg-[#0d1220]/95 border border-emerald-500/40 shadow-2xl space-y-5 animate-fade-in relative max-h-[90vh] overflow-y-auto">
      <button type="button" onClick={onClose} className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-white/10 text-white/50 hover:text-white transition"><X className="w-4 h-4" /></button>
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-500 flex items-center justify-center text-white shadow-lg"><RotateCw className="w-6 h-6" /></div>
        <div>
          <h3 className="text-base font-bold text-white">Lisans Süresini Uzat</h3>
          <p className="text-xs text-white/50">{extendingLicense.licensee} ({extendingLicense.maxSlots} Slot - {extendingLicense.tier})</p>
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
              <button key={opt.days} type="button" onClick={() => setExtendDays(opt.days)} className={`p-3 rounded-2xl border text-left transition ${extendDays === opt.days ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-lg' : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'}`}>
                <div className="text-xs font-bold text-white">{opt.label}</div>
                <div className="text-[11px] text-emerald-400 font-extrabold mt-1">{price} {currencySymbol}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-[11px] font-bold text-white/60 uppercase">Ödeme Yöntemi:</label>
        <div className="grid grid-cols-2 gap-2">
          {availablePaymentMethods.map((m) => (
            <button key={m.id} type="button" onClick={() => setExtendPaymentMethod(m.id as 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto')} className={`p-2.5 rounded-xl border text-left text-xs transition flex items-center gap-2 ${extendPaymentMethod === m.id ? 'bg-emerald-500/20 border-emerald-400 text-white' : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'}`}>
              {m.id === 'wallet' && <Wallet className="w-4 h-4 text-emerald-400" />}
              {m.id === 'credit_card' && <CreditCard className="w-4 h-4 text-blue-400" />}
              {m.id === 'bank_transfer' && <Building2 className="w-4 h-4 text-amber-400" />}
              {m.id === 'crypto' && <Coins className="w-4 h-4 text-purple-400" />}
              <div>
                <div className="font-bold text-white">{m.name}</div>
                {m.id === 'wallet' && walletBalance !== undefined && <div className="text-[10px] text-emerald-400/80">Bakiye: {currencySymbol}{walletBalance}</div>}
              </div>
            </button>
          ))}
        </div>
      </div>

      {extendError && <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{extendError}</span></div>}
      {extendSuccess && <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-200 text-xs font-bold flex items-center gap-2"><Check className="w-4 h-4 text-emerald-400 shrink-0" /><span>{extendSuccess}</span></div>}

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-semibold text-white/50 hover:text-white transition">İptal</button>
        <button type="button" disabled={extendLoading} onClick={onSubmit} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 text-xs font-extrabold transition shadow-lg flex items-center gap-2 disabled:opacity-50">
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>{extendLoading ? 'İşleniyor...' : 'Ödemeyi Yap ve Süreyi Uzat'}</span>
        </button>
      </div>
    </div>
  </div>
);
