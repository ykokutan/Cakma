import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FileCode2,
  Globe,
  Megaphone,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { authFetch, getStoredServerHost, resolveBackendBaseUrl } from '../../utils/authFetch';
import {
  type AdAccentColor,
  type AdBadgeLabel,
  type AdPlatformTarget,
  type AdSlotId,
  invalidatePublicAdsCache,
} from '../../utils/adEngine';
import { NativeSponsorCard } from '../ads/AdSlot';
import {
  WorkspaceCard,
  WorkspaceSectionHeader,
  WorkspaceSegmentedTabs,
  WorkspaceStatusBadge,
} from '../ui/WorkspaceShell';

interface AdminAdCampaign {
  id: string;
  title: string;
  description: string;
  ctaLabel: string;
  targetUrl: string;
  imageUrl?: string;
  accentColor: AdAccentColor;
  badgeLabel: AdBadgeLabel;
  slots: AdSlotId[];
  platforms: AdPlatformTarget[];
  weight: number;
  enabled: boolean;
  startsAt?: string;
  endsAt?: string;
  impressions: number;
  clicks: number;
  createdAt: string;
  updatedAt: string;
}

interface AdminAdSettings {
  nativeEnabled: boolean;
  adFreeForAdmins: boolean;
  adFreeForLicensedUsers: boolean;
  allowSessionDismiss: boolean;
  adsense: {
    enabled: boolean;
    publisherId: string;
    slots: Record<AdSlotId, string>;
    customAdsTxt: string;
  };
  admob: {
    enabled: boolean;
    appId: string;
    bannerUnitId: string;
    nativeUnitId: string;
    interstitialUnitId: string;
    testMode: boolean;
    customAppAdsTxt: string;
  };
}

interface AdminAdsResponse {
  ok: boolean;
  settings: AdminAdSettings;
  campaigns: AdminAdCampaign[];
  totals: {
    totalCampaigns: number;
    activeCampaigns: number;
    totalImpressions: number;
    totalClicks: number;
    overallCtr: number;
  };
  adsTxtPreview: string;
  appAdsTxtPreview: string;
}

interface AdminAdsTabProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const SLOT_LABELS: { id: AdSlotId; label: string }[] = [
  { id: 'discover_spotlight', label: 'Keşfet Spotlight' },
  { id: 'friends_sidebar', label: 'Arkadaşlar Sağ Panel' },
  { id: 'auth_showcase', label: 'Giriş Vitrini' },
];

const PLATFORM_LABELS: { id: AdPlatformTarget; label: string }[] = [
  { id: 'web', label: 'Web' },
  { id: 'desktop', label: 'Masaüstü (Tauri)' },
  { id: 'android', label: 'Android (APK)' },
];

const ACCENT_OPTIONS: { id: AdAccentColor; label: string }[] = [
  { id: 'indigo', label: 'İndigo' },
  { id: 'emerald', label: 'Zümrüt' },
  { id: 'amber', label: 'Kehribar' },
  { id: 'rose', label: 'Gül' },
  { id: 'cyan', label: 'Camgöbeği' },
];

interface CampaignFormState {
  id: string | null;
  title: string;
  description: string;
  ctaLabel: string;
  targetUrl: string;
  imageUrl: string;
  badgeLabel: AdBadgeLabel;
  accentColor: AdAccentColor;
  slots: AdSlotId[];
  platforms: AdPlatformTarget[];
  weight: number;
  enabled: boolean;
  startsAt: string;
  endsAt: string;
}

const EMPTY_FORM: CampaignFormState = {
  id: null,
  title: '',
  description: '',
  ctaLabel: 'İncele',
  targetUrl: 'https://',
  imageUrl: '',
  badgeLabel: 'Sponsorlu',
  accentColor: 'indigo',
  slots: ['discover_spotlight', 'friends_sidebar', 'auth_showcase'],
  platforms: ['web', 'desktop', 'android'],
  weight: 7,
  enabled: true,
  startsAt: '',
  endsAt: '',
};

export const AdminAdsTab: React.FC<AdminAdsTabProps> = ({ onNotify }) => {
  const [subView, setSubView] = useState<'campaigns' | 'providers' | 'compliance'>('campaigns');
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [data, setData] = useState<AdminAdsResponse | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<AdminAdSettings | null>(null);
  const [form, setForm] = useState<CampaignFormState>(EMPTY_FORM);

  const apiBase = useMemo(() => resolveBackendBaseUrl(getStoredServerHost()) || '', []);

  const fetchAdminAds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`${apiBase}/api/admin/ads`);
      const json = (await res.json()) as AdminAdsResponse;
      if (res.ok && json.ok) {
        setData(json);
        setSettingsDraft(json.settings);
      }
    } catch {
      onNotify('error', 'Reklam ayarları yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [apiBase, onNotify]);

  useEffect(() => {
    void fetchAdminAds();
  }, [fetchAdminAds]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    setSavingSettings(true);
    try {
      const res = await authFetch(`${apiBase}/api/admin/ads/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsDraft),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        settings?: AdminAdSettings;
        adsTxtPreview?: string;
        appAdsTxtPreview?: string;
      };
      if (!res.ok || !json.ok) {
        onNotify('error', json.error || 'Reklam ayarları kaydedilemedi.');
        return;
      }
      if (json.settings) setSettingsDraft(json.settings);
      invalidatePublicAdsCache();
      onNotify('success', 'Reklam & sağlayıcı ayarları kaydedildi.');
      await fetchAdminAds();
    } catch {
      onNotify('error', 'Bağlantı hatası nedeniyle ayarlar kaydedilemedi.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCampaign(true);
    try {
      const payload = {
        title: form.title,
        description: form.description,
        ctaLabel: form.ctaLabel,
        targetUrl: form.targetUrl,
        imageUrl: form.imageUrl.trim() || undefined,
        badgeLabel: form.badgeLabel,
        accentColor: form.accentColor,
        slots: form.slots,
        platforms: form.platforms,
        weight: form.weight,
        enabled: form.enabled,
        startsAt: form.startsAt.trim() || '',
        endsAt: form.endsAt.trim() || '',
      };
      const isEdit = Boolean(form.id);
      const url = isEdit
        ? `${apiBase}/api/admin/ads/campaigns/${form.id}`
        : `${apiBase}/api/admin/ads/campaigns`;
      const res = await authFetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotify('error', json.error || 'Kampanya kaydedilemedi.');
        return;
      }
      setForm(EMPTY_FORM);
      invalidatePublicAdsCache();
      onNotify('success', isEdit ? 'Kampanya güncellendi.' : 'Yeni sponsorlu kampanya yayınlandı.');
      await fetchAdminAds();
    } catch {
      onNotify('error', 'Kampanya kaydedilirken hata oluştu.');
    } finally {
      setSavingCampaign(false);
    }
  };

  const handleToggleCampaign = async (camp: AdminAdCampaign) => {
    try {
      const res = await authFetch(`${apiBase}/api/admin/ads/campaigns/${camp.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !camp.enabled }),
      });
      if (res.ok) {
        invalidatePublicAdsCache();
        onNotify('success', !camp.enabled ? 'Kampanya aktifleştirildi.' : 'Kampanya duraklatıldı.');
        await fetchAdminAds();
      }
    } catch {
      onNotify('error', 'Durum güncellenemedi.');
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    try {
      const res = await authFetch(`${apiBase}/api/admin/ads/campaigns/${id}`, { method: 'DELETE' });
      if (res.ok) {
        if (form.id === id) setForm(EMPTY_FORM);
        invalidatePublicAdsCache();
        onNotify('success', 'Kampanya silindi.');
        await fetchAdminAds();
      }
    } catch {
      onNotify('error', 'Kampanya silinemedi.');
    }
  };

  const handleResetStats = async (id: string) => {
    try {
      const res = await authFetch(`${apiBase}/api/admin/ads/campaigns/${id}/reset-stats`, {
        method: 'POST',
      });
      if (res.ok) {
        onNotify('success', 'Kampanya sayaçları sıfırlandı.');
        await fetchAdminAds();
      }
    } catch {
      onNotify('error', 'Sayaçlar sıfırlanamadı.');
    }
  };

  const startEditCampaign = (c: AdminAdCampaign) => {
    setForm({
      id: c.id,
      title: c.title,
      description: c.description,
      ctaLabel: c.ctaLabel,
      targetUrl: c.targetUrl,
      imageUrl: c.imageUrl || '',
      badgeLabel: c.badgeLabel,
      accentColor: c.accentColor,
      slots: c.slots,
      platforms: c.platforms,
      weight: c.weight,
      enabled: c.enabled,
      startsAt: c.startsAt ? c.startsAt.slice(0, 16) : '',
      endsAt: c.endsAt ? c.endsAt.slice(0, 16) : '',
    });
    setSubView('campaigns');
  };

  const toggleSlot = (slot: AdSlotId) => {
    setForm((prev) => {
      const exists = prev.slots.includes(slot);
      const next = exists ? prev.slots.filter((s) => s !== slot) : [...prev.slots, slot];
      return { ...prev, slots: next.length > 0 ? next : [slot] };
    });
  };

  const togglePlatform = (plat: AdPlatformTarget) => {
    setForm((prev) => {
      const exists = prev.platforms.includes(plat);
      const next = exists ? prev.platforms.filter((p) => p !== plat) : [...prev.platforms, plat];
      return { ...prev, platforms: next.length > 0 ? next : [plat] };
    });
  };

  const previewCampaign = useMemo(
    () => ({
      id: form.id || 'preview',
      title: form.title.trim() || 'Örnek Sponsorlu Topluluk / Hizmet',
      description:
        form.description.trim() ||
        'Canlı kart önizlemesi: Başlık, açıklama ve aksiyon butonu Keşfet ve Arkadaşlar alanında böyle görünür.',
      ctaLabel: form.ctaLabel.trim() || 'İncele',
      targetUrl: form.targetUrl.trim() || 'https://example.com',
      imageUrl: form.imageUrl.trim() || undefined,
      accentColor: form.accentColor,
      badgeLabel: form.badgeLabel,
      slots: form.slots,
      platforms: form.platforms,
      weight: form.weight,
    }),
    [form]
  );

  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="Reklam & Sponsorluk Stüdyosu"
        description="Yerli sponsorlu kampanyaları yönetin ve Web (AdSense) ile Android (AdMob) sağlayıcılarını tek merkezden hazırlayın."
        rightSlot={
          <button
            type="button"
            onClick={() => void fetchAdminAds()}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Yenile</span>
          </button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
          <div className="text-[11px] text-white/50 font-semibold uppercase tracking-wider">Aktif Kampanya</div>
          <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
            {data?.totals.activeCampaigns ?? 0}
            <span className="text-xs text-white/45 font-medium ml-1">/ {data?.totals.totalCampaigns ?? 0}</span>
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
          <div className="text-[11px] text-white/50 font-semibold uppercase tracking-wider">Toplam Gösterim</div>
          <div className="text-xl font-extrabold text-indigo-300 mt-1 tabular-nums">
            {(data?.totals.totalImpressions ?? 0).toLocaleString('tr-TR')}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
          <div className="text-[11px] text-white/50 font-semibold uppercase tracking-wider">Toplam Tıklama</div>
          <div className="text-xl font-extrabold text-emerald-300 mt-1 tabular-nums">
            {(data?.totals.totalClicks ?? 0).toLocaleString('tr-TR')}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
          <div className="text-[11px] text-white/50 font-semibold uppercase tracking-wider">Ortalama CTR</div>
          <div className="text-xl font-extrabold text-amber-300 mt-1 tabular-nums">
            %{data?.totals.overallCtr ?? 0}
          </div>
        </div>
      </div>

      <WorkspaceSegmentedTabs
        accent="amber"
        activeTab={subView}
        onChange={(id) => setSubView(id as 'campaigns' | 'providers' | 'compliance')}
        tabs={[
          {
            id: 'campaigns',
            label: 'Yerli Kampanyalar',
            icon: Megaphone,
            badge: String(data?.campaigns.length ?? 0),
          },
          { id: 'providers', label: 'AdSense & AdMob Altyapısı', icon: Globe },
          { id: 'compliance', label: 'Yasal Uyum & ads.txt', icon: ShieldCheck },
        ]}
      />

      {subView === 'campaigns' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left: Form + Live Preview */}
          <div className="xl:col-span-5 space-y-4">
            <WorkspaceCard
              title={form.id ? 'Kampanyayı Düzenle' : 'Yeni Yerli Sponsorluk Oluştur'}
              icon={<Plus className="w-4 h-4 text-amber-400" />}
              headerRight={
                form.id ? (
                  <button
                    type="button"
                    onClick={() => setForm(EMPTY_FORM)}
                    className="text-[11px] text-white/60 hover:text-white underline"
                  >
                    Yeniye Dön
                  </button>
                ) : null
              }
            >
              <form onSubmit={handleSaveCampaign} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-white/55 mb-1">Kampanya Başlığı</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={80}
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Örn: Düşük Pingli Türkiye Oyun Sunucuları"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white/55 mb-1">Açıklama</label>
                  <textarea
                    required
                    minLength={4}
                    maxLength={220}
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Kısa, şeffaf sponsor mesajı..."
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white outline-none focus:border-amber-400 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-white/55 mb-1">Buton Metni</label>
                    <input
                      type="text"
                      maxLength={32}
                      value={form.ctaLabel}
                      onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                      placeholder="İncele"
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-white/55 mb-1">Yasal Etiket</label>
                    <select
                      value={form.badgeLabel}
                      onChange={(e) => setForm((p) => ({ ...p, badgeLabel: e.target.value as AdBadgeLabel }))}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white outline-none focus:border-amber-400"
                    >
                      <option value="Sponsorlu">Sponsorlu</option>
                      <option value="Reklam">Reklam</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white/55 mb-1">Hedef URL (https://)</label>
                  <input
                    type="url"
                    required
                    value={form.targetUrl}
                    onChange={(e) => setForm((p) => ({ ...p, targetUrl: e.target.value }))}
                    placeholder="https://partner.ornek.com"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white font-mono outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-white/55 mb-1">Görsel URL (Opsiyonel)</label>
                    <input
                      type="text"
                      value={form.imageUrl}
                      onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder="https://... veya /uploads/..."
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-white/55 mb-1">Vurgu Rengi & Öncelik</label>
                    <div className="flex gap-1.5">
                      <select
                        value={form.accentColor}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, accentColor: e.target.value as AdAccentColor }))
                        }
                        className="flex-1 px-2.5 py-2 rounded-xl bg-black/40 border border-white/10 text-white outline-none"
                      >
                        {ACCENT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={form.weight}
                        onChange={(e) => setForm((p) => ({ ...p, weight: Number(e.target.value) || 5 }))}
                        title="Öncelik ağırlığı (1-10)"
                        className="w-14 px-2 py-2 rounded-xl bg-black/40 border border-white/10 text-white text-center outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-white/55 mb-1">Gösterim Alanları (Slotlar)</div>
                  <div className="flex flex-wrap gap-1.5">
                    {SLOT_LABELS.map((sl) => {
                      const active = form.slots.includes(sl.id);
                      return (
                        <button
                          key={sl.id}
                          type="button"
                          onClick={() => toggleSlot(sl.id)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                            active
                              ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                              : 'bg-white/[0.04] border-white/10 text-white/55 hover:text-white'
                          }`}
                        >
                          {sl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-white/55 mb-1">Hedef Platformlar</div>
                  <div className="flex flex-wrap gap-1.5">
                    {PLATFORM_LABELS.map((pl) => {
                      const active = form.platforms.includes(pl.id);
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => togglePlatform(pl.id)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-white/[0.04] border-white/10 text-white/55 hover:text-white'
                          }`}
                        >
                          {pl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
                  <span className="text-white/80 font-semibold">Kampanya Aktif</span>
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <button
                  type="submit"
                  disabled={savingCampaign}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-50 text-slate-950 font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingCampaign ? 'Kaydediliyor...' : form.id ? 'Kampanyayı Güncelle' : 'Kampanyayı Yayınla'}</span>
                </button>
              </form>
            </WorkspaceCard>

            <WorkspaceCard title="Canlı Kart Önizlemesi" icon={<Eye className="w-4 h-4 text-cyan-300" />}>
              <NativeSponsorCard campaign={previewCampaign} variant="sidebar" previewOnly />
            </WorkspaceCard>
          </div>

          {/* Right: Campaign List */}
          <div className="xl:col-span-7">
            <WorkspaceCard
              title="Kayıtlı Sponsorluk Kampanyaları"
              icon={<Sparkles className="w-4 h-4 text-indigo-300" />}
              headerRight={
                <WorkspaceStatusBadge
                  text={data?.settings.nativeEnabled ? 'Yerli Reklam Açık' : 'Yerli Reklam Kapalı'}
                  tone={data?.settings.nativeEnabled ? 'emerald' : 'neutral'}
                />
              }
            >
              {!data || data.campaigns.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Megaphone className="w-8 h-8 text-white/25 mx-auto" />
                  <div className="text-sm font-semibold text-white/75">Henüz sponsorlu kampanya eklenmedi</div>
                  <p className="text-xs text-white/45 max-w-md mx-auto">
                    Soldaki formdan yeni bir sponsor kartı oluşturduğunuzda ücretsiz kullanıcıların Keşfet, Arkadaşlar veya Giriş ekranında otomatik gösterilir.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.campaigns.map((camp) => {
                    const ctr =
                      camp.impressions > 0 ? Math.round((camp.clicks / camp.impressions) * 10000) / 100 : 0;
                    return (
                      <div
                        key={camp.id}
                        className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  camp.enabled
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-white/10 text-white/50 border border-white/15'
                                }`}
                              >
                                {camp.enabled ? 'Aktif' : 'Duraklatıldı'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 text-[10px] font-bold">
                                {camp.badgeLabel}
                              </span>
                              <span className="text-sm font-bold text-white truncate">{camp.title}</span>
                            </div>
                            <p className="text-xs text-white/60 mt-1 line-clamp-2">{camp.description}</p>
                            <a
                              href={camp.targetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-300/80 hover:text-cyan-200 mt-1"
                            >
                              <span className="truncate max-w-xs">{camp.targetUrl}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleCampaign(camp)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-semibold text-white transition"
                            >
                              {camp.enabled ? 'Duraklat' : 'Aktifleştir'}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditCampaign(camp)}
                              className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-indigo-500/25 text-white/75 hover:text-white transition"
                              title="Düzenle"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleResetStats(camp.id)}
                              className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-amber-500/25 text-white/75 hover:text-amber-200 transition"
                              title="Gösterim/Tıklama Sayaçlarını Sıfırla"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCampaign(camp.id)}
                              className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-rose-500/25 text-white/75 hover:text-rose-200 transition"
                              title="Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px] text-white/55">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {camp.slots.map((s) => (
                              <span key={s} className="px-2 py-0.5 rounded bg-black/35 border border-white/10">
                                {SLOT_LABELS.find((x) => x.id === s)?.label || s}
                              </span>
                            ))}
                          </div>
                          <div className="font-mono text-white/75 flex items-center gap-3">
                            <span>Gösterim: {camp.impressions}</span>
                            <span>Tıklama: {camp.clicks}</span>
                            <span className="text-emerald-300 font-bold">CTR: %{ctr}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </WorkspaceCard>
          </div>
        </div>
      )}

      {subView === 'providers' && settingsDraft && (
        <form onSubmit={handleSaveSettings} className="space-y-5">
          {/* General Rules Card */}
          <WorkspaceCard
            title="Genel Gösterim & Reklamsız Deneyim Kuralları"
            icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {[
                {
                  key: 'nativeEnabled' as const,
                  label: 'Yerli Sponsorluk Kartlarını Etkinleştir',
                  desc: 'Admin panelinden yönetilen sponsorlu kartları tüm platformlarda gösterir.',
                },
                {
                  key: 'adFreeForAdmins' as const,
                  label: 'Adminler Otomatik Reklamsız',
                  desc: 'Yönetici hesaplarında canlı reklam kartları gizlenir (önizleme burada kalır).',
                },
                {
                  key: 'adFreeForLicensedUsers' as const,
                  label: 'Aktif Lisanslı Kullanıcılar Reklamsız',
                  desc: 'Dedicated / VIP lisans sahibi kullanıcılar reklamsız deneyim alır.',
                },
                {
                  key: 'allowSessionDismiss' as const,
                  label: 'Oturum İçi Reklam Kapatmaya İzin Ver',
                  desc: 'Normal kullanıcılar X butonuna basarak bir reklamı oturum boyunca kapatabilir.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-white">{item.label}</div>
                    <div className="text-[11px] text-white/50 mt-0.5">{item.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft[item.key])}
                    onChange={(e) =>
                      setSettingsDraft((p) => (p ? { ...p, [item.key]: e.target.checked } : p))
                    }
                    className="accent-emerald-500 w-4 h-4 mt-1 shrink-0"
                  />
                </label>
              ))}
            </div>
          </WorkspaceCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Web Google AdSense */}
            <WorkspaceCard
              title="Google AdSense (Yalnızca Web Tarayıcı)"
              icon={<Globe className="w-4 h-4 text-blue-400" />}
              headerRight={
                <WorkspaceStatusBadge
                  text={settingsDraft.adsense.enabled ? 'Aktif' : 'Hazır / Kapalı'}
                  tone={settingsDraft.adsense.enabled ? 'emerald' : 'neutral'}
                />
              }
            >
              <div className="space-y-3 text-xs">
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
                  <span className="font-semibold text-white">Web İstemcide AdSense Sağlayıcısını Etkinleştir</span>
                  <input
                    type="checkbox"
                    checked={settingsDraft.adsense.enabled}
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, adsense: { ...p.adsense, enabled: e.target.checked } } : p
                      )
                    }
                    className="accent-blue-500 w-4 h-4"
                  />
                </label>

                <div>
                  <label className="block text-[11px] font-semibold text-white/55 mb-1">
                    Publisher ID (ca-pub-XXXXXXXXXXXXXXXX)
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.adsense.publisherId}
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, adsense: { ...p.adsense, publisherId: e.target.value } } : p
                      )
                    }
                    placeholder="ca-pub-1234567890123456"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white font-mono outline-none focus:border-blue-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SLOT_LABELS.map((sl) => (
                    <div key={sl.id}>
                      <label className="block text-[10px] font-semibold text-white/50 mb-1 truncate">
                        {sl.label} Unit ID
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.adsense.slots[sl.id]}
                        onChange={(e) =>
                          setSettingsDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  adsense: {
                                    ...p.adsense,
                                    slots: { ...p.adsense.slots, [sl.id]: e.target.value },
                                  },
                                }
                              : p
                          )
                        }
                        placeholder="data-ad-slot"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white font-mono text-[11px] outline-none"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white/55 mb-1">
                    Ek /ads.txt Satırları (Opsiyonel)
                  </label>
                  <textarea
                    rows={2}
                    value={settingsDraft.adsense.customAdsTxt}
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, adsense: { ...p.adsense, customAdsTxt: e.target.value } } : p
                      )
                    }
                    placeholder="Her satıra bir ads.txt kaydı..."
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white font-mono text-[11px] outline-none resize-none"
                  />
                </div>
              </div>
            </WorkspaceCard>

            {/* Android Google AdMob */}
            <WorkspaceCard
              title="Google AdMob (Yalnızca Android APK / Capacitor)"
              icon={<Smartphone className="w-4 h-4 text-emerald-400" />}
              headerRight={
                <WorkspaceStatusBadge
                  text={settingsDraft.admob.enabled ? 'Aktif' : 'Hazır / Kapalı'}
                  tone={settingsDraft.admob.enabled ? 'emerald' : 'neutral'}
                />
              }
            >
              <div className="space-y-3 text-xs">
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
                  <span className="font-semibold text-white">Android'de AdMob Köprüsünü Etkinleştir</span>
                  <input
                    type="checkbox"
                    checked={settingsDraft.admob.enabled}
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, admob: { ...p.admob, enabled: e.target.checked } } : p
                      )
                    }
                    className="accent-emerald-500 w-4 h-4"
                  />
                </label>

                <div>
                  <label className="block text-[11px] font-semibold text-white/55 mb-1">AdMob App ID</label>
                  <input
                    type="text"
                    value={settingsDraft.admob.appId}
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, admob: { ...p.admob, appId: e.target.value } } : p
                      )
                    }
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
                      onChange={(e) =>
                        setSettingsDraft((p) =>
                          p ? { ...p, admob: { ...p.admob, bannerUnitId: e.target.value } } : p
                        )
                      }
                      placeholder="ca-app-pub-.../..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-white font-mono text-[11px] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-white/50 mb-1">Native Unit ID</label>
                    <input
                      type="text"
                      value={settingsDraft.admob.nativeUnitId}
                      onChange={(e) =>
                        setSettingsDraft((p) =>
                          p ? { ...p, admob: { ...p.admob, nativeUnitId: e.target.value } } : p
                        )
                      }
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
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, admob: { ...p.admob, testMode: e.target.checked } } : p
                      )
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <div>
                  <label className="block text-[11px] font-semibold text-white/55 mb-1">
                    Ek /app-ads.txt Satırları (Opsiyonel)
                  </label>
                  <textarea
                    rows={2}
                    value={settingsDraft.admob.customAppAdsTxt}
                    onChange={(e) =>
                      setSettingsDraft((p) =>
                        p ? { ...p, admob: { ...p.admob, customAppAdsTxt: e.target.value } } : p
                      )
                    }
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
            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-lg shadow-emerald-500/25 transition"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Kaydediliyor...' : 'Sağlayıcı Ayarlarını Kaydet'}</span>
            </button>
          </div>
        </form>
      )}

      {subView === 'compliance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <WorkspaceCard title="Otomatik /ads.txt Çıktısı" icon={<FileCode2 className="w-4 h-4 text-blue-300" />}>
            <pre className="p-3 rounded-xl bg-black/50 border border-white/10 font-mono text-[11px] text-emerald-300 overflow-x-auto whitespace-pre-wrap">
              {data?.adsTxtPreview || '# Yükleniyor...'}
            </pre>
            <p className="text-[11px] text-white/50 mt-2">
              Tarayıcı erişimi: <code className="text-white/80">/ads.txt</code>
            </p>
          </WorkspaceCard>

          <WorkspaceCard title="Otomatik /app-ads.txt Çıktısı" icon={<FileCode2 className="w-4 h-4 text-emerald-300" />}>
            <pre className="p-3 rounded-xl bg-black/50 border border-white/10 font-mono text-[11px] text-cyan-300 overflow-x-auto whitespace-pre-wrap">
              {data?.appAdsTxtPreview || '# Yükleniyor...'}
            </pre>
            <p className="text-[11px] text-white/50 mt-2">
              Tarayıcı erişimi: <code className="text-white/80">/app-ads.txt</code>
            </p>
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
      )}
    </div>
  );
};
