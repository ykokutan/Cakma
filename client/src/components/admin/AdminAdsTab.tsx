import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Globe, Megaphone, RefreshCw, ShieldCheck } from 'lucide-react';
import { authFetch, getStoredServerHost, resolveBackendBaseUrl } from '../../utils/authFetch';
import { type AdPlatformTarget, type AdSlotId, invalidatePublicAdsCache } from '../../utils/adEngine';
import { WorkspaceSectionHeader, WorkspaceSegmentedTabs } from '../ui/WorkspaceShell';
import { AdminAdsCampaignsView } from './ads/AdminAdsCampaignsView';
import { AdminAdsComplianceView, AdminAdsProvidersView } from './ads/AdminAdsProvidersAndComplianceView';
import {
  EMPTY_AD_FORM,
  type AdminAdCampaign,
  type AdminAdSettings,
  type AdminAdsResponse,
  type CampaignFormState,
} from './ads/AdminAdsTypes';

interface AdminAdsTabProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const AdminAdsTab: React.FC<AdminAdsTabProps> = ({ onNotify }) => {
  const [subView, setSubView] = useState<'campaigns' | 'providers' | 'compliance'>('campaigns');
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [data, setData] = useState<AdminAdsResponse | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<AdminAdSettings | null>(null);
  const [form, setForm] = useState<CampaignFormState>(EMPTY_AD_FORM);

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
      const json = (await res.json()) as { ok?: boolean; error?: string; settings?: AdminAdSettings };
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
      const url = isEdit ? `${apiBase}/api/admin/ads/campaigns/${form.id}` : `${apiBase}/api/admin/ads/campaigns`;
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
      setForm(EMPTY_AD_FORM);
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
        if (form.id === id) setForm(EMPTY_AD_FORM);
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
      const res = await authFetch(`${apiBase}/api/admin/ads/campaigns/${id}/reset-stats`, { method: 'POST' });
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
      description: form.description.trim() || 'Canlı kart önizlemesi: Başlık, açıklama ve aksiyon butonu Keşfet ve Arkadaşlar alanında böyle görünür.',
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
          <button type="button" onClick={() => void fetchAdminAds()} className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Yenile</span>
          </button>
        }
      />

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
          <div className="text-xl font-extrabold text-indigo-300 mt-1 tabular-nums">{(data?.totals.totalImpressions ?? 0).toLocaleString('tr-TR')}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
          <div className="text-[11px] text-white/50 font-semibold uppercase tracking-wider">Toplam Tıklama</div>
          <div className="text-xl font-extrabold text-emerald-300 mt-1 tabular-nums">{(data?.totals.totalClicks ?? 0).toLocaleString('tr-TR')}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
          <div className="text-[11px] text-white/50 font-semibold uppercase tracking-wider">Ortalama CTR</div>
          <div className="text-xl font-extrabold text-amber-300 mt-1 tabular-nums">%{data?.totals.overallCtr ?? 0}</div>
        </div>
      </div>

      <WorkspaceSegmentedTabs
        accent="amber"
        activeTab={subView}
        onChange={(id) => setSubView(id as 'campaigns' | 'providers' | 'compliance')}
        tabs={[
          { id: 'campaigns', label: 'Yerli Kampanyalar', icon: Megaphone, badge: String(data?.campaigns.length ?? 0) },
          { id: 'providers', label: 'AdSense & AdMob Altyapısı', icon: Globe },
          { id: 'compliance', label: 'Yasal Uyum & ads.txt', icon: ShieldCheck },
        ]}
      />

      {subView === 'campaigns' && (
        <AdminAdsCampaignsView
          data={data}
          form={form}
          setForm={setForm}
          savingCampaign={savingCampaign}
          onSaveCampaign={handleSaveCampaign}
          onToggleCampaign={handleToggleCampaign}
          onEditCampaign={startEditCampaign}
          onResetStats={handleResetStats}
          onDeleteCampaign={handleDeleteCampaign}
          onToggleSlot={toggleSlot}
          onTogglePlatform={togglePlatform}
          previewCampaign={previewCampaign}
        />
      )}

      {subView === 'providers' && settingsDraft && (
        <AdminAdsProvidersView settingsDraft={settingsDraft} setSettingsDraft={setSettingsDraft} savingSettings={savingSettings} onSaveSettings={handleSaveSettings} />
      )}

      {subView === 'compliance' && <AdminAdsComplianceView data={data} />}
    </div>
  );
};
