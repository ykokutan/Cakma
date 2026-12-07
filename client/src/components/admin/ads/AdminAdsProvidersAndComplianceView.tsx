import React from 'react';
import { CheckCircle2, FileCode2, Globe, Monitor, Save, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { WorkspaceCard, WorkspaceStatusBadge } from '../../ui/WorkspaceShell';
import { SLOT_LABELS, type AdminAdSettings, type AdminAdsResponse } from './AdminAdsTypes';

export const AdminAdsProvidersView: React.FC<{
  settingsDraft: AdminAdSettings;
  setSettingsDraft: React.Dispatch<React.SetStateAction<AdminAdSettings | null>>;
  savingSettings: boolean;
  onSaveSettings: (e: React.FormEvent) => void;
}> = ({ settingsDraft, setSettingsDraft, savingSettings, onSaveSettings }) => (
  <form onSubmit={onSaveSettings} className="space-y-5">
    <WorkspaceCard title="Genel Gösterim & Reklamsız Deneyim Kuralları" icon={<Sparkles className="w-4 h-4 text-emerald-400" />}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {[
          { key: 'nativeEnabled' as const, label: 'Yerli Sponsorluk Kartlarını Etkinleştir', desc: 'Admin panelinden yönetilen sponsorlu kartları tüm platformlarda gösterir.' },
          { key: 'adFreeForAdmins' as const, label: 'Adminler Otomatik Reklamsız', desc: 'Yönetici hesaplarında canlı reklam kartları gizlenir (önizleme burada kalır).' },
          { key: 'adFreeForLicensedUsers' as const, label: 'Aktif Lisanslı Kullanıcılar Reklamsız', desc: 'Dedicated / VIP lisans sahibi kullanıcılar reklamsız deneyim alır.' },
          { key: 'allowSessionDismiss' as const, label: 'Oturum İçi Reklam Kapatmaya İzin Ver', desc: 'Normal kullanıcılar X butonuna basarak bir reklamı oturum boyunca kapatabilir.' },
        ].map((item) => (
          <label key={item.key} className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 flex items-start justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-bold text-white">{item.label}</div>
              <div className="text-[11px] text-white/50 mt-0.5">{item.desc}</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settingsDraft[item.key])}
              onChange={(e) => setSettingsDraft((p) => (p ? { ...p, [item.key]: e.target.checked } : p))}
              className="accent-emerald-500 w-4 h-4 mt-1 shrink-0"
            />
          </label>
        ))}
      </div>
    </WorkspaceCard>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <WorkspaceCard
        title="Google AdSense (Yalnızca Web Tarayıcı)"
        icon={<Globe className="w-4 h-4 text-blue-400" />}
        headerRight={<WorkspaceStatusBadge text={settingsDraft.adsense.enabled ? 'Aktif' : 'Hazır / Kapalı'} tone={settingsDraft.adsense.enabled ? 'emerald' : 'neutral'} />}
      >
        <div className="space-y-3 text-xs">
          <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
            <span className="font-semibold text-white">Web İstemcide AdSense Sağlayıcısını Etkinleştir</span>
            <input
              type="checkbox"
              checked={settingsDraft.adsense.enabled}
              onChange={(e) => setSettingsDraft((p) => (p ? { ...p, adsense: { ...p.adsense, enabled: e.target.checked } } : p))}
              className="accent-blue-500 w-4 h-4"
            />
          </label>
          <div>
            <label className="block text-[11px] font-semibold text-white/55 mb-1">Publisher ID (ca-pub-XXXXXXXXXXXXXXXX)</label>
            <input
              type="text"
              value={settingsDraft.adsense.publisherId}
              onChange={(e) => setSettingsDraft((p) => (p ? { ...p, adsense: { ...p.adsense, publisherId: e.target.value } } : p))}
              placeholder="ca-pub-1234567890123456"
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white font-mono outline-none focus:border-blue-400"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SLOT_LABELS.map((sl) => (
              <div key={sl.id}>
                <label className="block text-[10px] font-semibold text-white/50 mb-1 truncate">{sl.label} Unit ID</label>
                <input
                  type="text"
                  value={settingsDraft.adsense.slots[sl.id]}
                  onChange={(e) =>
                    setSettingsDraft((p) =>
                      p ? { ...p, adsense: { ...p.adsense, slots: { ...p.adsense.slots, [sl.id]: e.target.value } } } : p
                    )
                  }
                  placeholder="data-ad-slot"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white font-mono text-[11px] outline-none"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/55 mb-1">Ek /ads.txt Satırları (Opsiyonel)</label>
            <textarea
              rows={2}
              value={settingsDraft.adsense.customAdsTxt}
              onChange={(e) => setSettingsDraft((p) => (p ? { ...p, adsense: { ...p.adsense, customAdsTxt: e.target.value } } : p))}
              placeholder="Her satıra bir ads.txt kaydı..."
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white font-mono text-[11px] outline-none resize-none"
            />
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        title="Google AdMob (Yalnızca Android APK / Capacitor)"
        icon={<Smartphone className="w-4 h-4 text-emerald-400" />}
        headerRight={<WorkspaceStatusBadge text={settingsDraft.admob.enabled ? 'Aktif' : 'Hazır / Kapalı'} tone={settingsDraft.admob.enabled ? 'emerald' : 'neutral'} />}
      >
        <div className="space-y-3 text-xs">
          <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
            <span className="font-semibold text-white">Android&apos;de AdMob Köprüsünü Etkinleştir</span>
            <input
              type="checkbox"
              checked={settingsDraft.admob.enabled}
              onChange={(e) => setSettingsDraft((p) => (p ? { ...p, admob: { ...p.admob, enabled: e.target.checked } } : p))}
              className="accent-emerald-500 w-4 h-4"
            />
          </label>
          <div>
            <label className="block text-[11px] font-semibold text-white/55 mb-1">AdMob App ID</label>
            <input
              type="text"
              value={settingsDraft.admob.appId}
              onChange={(e) => setSettingsDraft((p) => (p ? { ...p, admob: { ...p.admob, appId: e.target.value } } : p))}
              placeholder="ca-app-pub-1234567890123456~1234567890"
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white font-mono outline-none focus:border-emerald-400"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-white/50 mb-1">Banner Unit ID</label>
              <input
                type="text"
                value={settingsDraft.admob.bannerUnitId}
                onChange={(e) => setSettingsDraft((p) => (p ? { ...p, admob: { ...p.admob, bannerUnitId: e.target.value } } : p))}
                placeholder="ca-app-pub-.../..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white font-mono text-[11px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-white/50 mb-1">Native Unit ID</label>
              <input
                type="text"
                value={settingsDraft.admob.nativeUnitId}
                onChange={(e) => setSettingsDraft((p) => (p ? { ...p, admob: { ...p.admob, nativeUnitId: e.target.value } } : p))}
                placeholder="ca-app-pub-.../..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white font-mono text-[11px] outline-none"
              />
            </div>
          </div>
          <label className="flex items-center justify-between p-2 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
            <span className="text-white/80">Test Modu (isTesting: true — Geliştirme için önerilir)</span>
            <input
              type="checkbox"
              checked={settingsDraft.admob.testMode}
              onChange={(e) => setSettingsDraft((p) => (p ? { ...p, admob: { ...p.admob, testMode: e.target.checked } } : p))}
              className="accent-amber-500 w-4 h-4"
            />
          </label>
          <div>
            <label className="block text-[11px] font-semibold text-white/55 mb-1">Ek /app-ads.txt Satırları (Opsiyonel)</label>
            <textarea
              rows={2}
              value={settingsDraft.admob.customAppAdsTxt}
              onChange={(e) => setSettingsDraft((p) => (p ? { ...p, admob: { ...p.admob, customAppAdsTxt: e.target.value } } : p))}
              placeholder="Her satıra bir app-ads.txt kaydı..."
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white font-mono text-[11px] outline-none resize-none"
            />
          </div>
        </div>
      </WorkspaceCard>
    </div>

    <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-400/25 flex items-start gap-3 text-xs text-indigo-100">
      <Monitor className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
      <div>
        <strong>Platform Politikası Güvenliği:</strong> Windows Masaüstü (<code className="text-indigo-200">tauri://</code>) uygulamasında 3. parti AdSense veya AdMob betikleri politikaya uyum gereği hiçbir zaman yüklenmez; masaüstü kullanıcıları yalnızca yerli sponsor kartlarını görür. Web (AdSense) ve Android (AdMob) sağlayıcıları da yalnızca kullanıcının Ayarlar → Güvenlik içindeki <strong>KVKK Reklam Onayı</strong> açık olduğunda çalışır; aksi durumda otomatik olarak yerli sponsorlara geri düşer.
      </div>
    </div>

    <div className="flex justify-end">
      <button type="submit" disabled={savingSettings} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-lg shadow-emerald-500/25 transition">
        <Save className="w-4 h-4" />
        <span>{savingSettings ? 'Kaydediliyor...' : 'Sağlayıcı Ayarlarını Kaydet'}</span>
      </button>
    </div>
  </form>
);

export const AdminAdsComplianceView: React.FC<{ data: AdminAdsResponse | null }> = ({ data }) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
    <WorkspaceCard title="Otomatik /ads.txt Çıktısı" icon={<FileCode2 className="w-4 h-4 text-blue-300" />}>
      <pre className="p-3 rounded-xl bg-black/50 border border-white/10 font-mono text-[11px] text-emerald-300 overflow-x-auto whitespace-pre-wrap">
        {data?.adsTxtPreview || '# Yükleniyor...'}
      </pre>
      <p className="text-[11px] text-white/50 mt-2">Tarayıcı erişimi: <code className="text-white/80">/ads.txt</code></p>
    </WorkspaceCard>

    <WorkspaceCard title="Otomatik /app-ads.txt Çıktısı" icon={<FileCode2 className="w-4 h-4 text-emerald-300" />}>
      <pre className="p-3 rounded-xl bg-black/50 border border-white/10 font-mono text-[11px] text-cyan-300 overflow-x-auto whitespace-pre-wrap">
        {data?.appAdsTxtPreview || '# Yükleniyor...'}
      </pre>
      <p className="text-[11px] text-white/50 mt-2">Tarayıcı erişimi: <code className="text-white/80">/app-ads.txt</code></p>
    </WorkspaceCard>

    <WorkspaceCard title="6502 TKHK & KVKK Reklam Uyum Kontrolü" icon={<ShieldCheck className="w-4 h-4 text-amber-300" />} className="lg:col-span-2">
      <ul className="space-y-2 text-white/75">
        <li className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Her yerli kampanya kartında zorunlu <strong className="text-white">Sponsorlu / Reklam</strong> etiketi basılır (örtülü reklam yasağı uyumu).</span>
        </li>
        <li className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Yerli kampanyalar kullanıcı profili veya kişisel veri takibi yapmaz; yalnızca anonim kampanya gösterim/tıklama sayısı tutulur.</span>
        </li>
        <li className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Üçüncü parti AdSense / AdMob betikleri varsayılan olarak kapalıdır ve kullanıcının Ayarlar içindeki KVKK açık rızası olmadan asla yüklenmez.</span>
        </li>
      </ul>
    </WorkspaceCard>
  </div>
);
