import React from 'react';
import { ExternalLink, Eye, Megaphone, Pencil, Plus, RotateCcw, Save, Sparkles, Trash2 } from 'lucide-react';
import type { AdAccentColor, AdBadgeLabel, AdPlatformTarget, AdSlotId } from '../../../utils/adEngine';
import { NativeSponsorCard } from '../../ads/AdSlot';
import { WorkspaceCard, WorkspaceStatusBadge } from '../../ui/WorkspaceShell';
import {
  ACCENT_OPTIONS,
  EMPTY_AD_FORM,
  PLATFORM_LABELS,
  SLOT_LABELS,
  type AdminAdCampaign,
  type AdminAdsResponse,
  type CampaignFormState,
} from './AdminAdsTypes';

export interface AdminAdsCampaignsViewProps {
  data: AdminAdsResponse | null;
  form: CampaignFormState;
  setForm: React.Dispatch<React.SetStateAction<CampaignFormState>>;
  savingCampaign: boolean;
  onSaveCampaign: (e: React.FormEvent) => void;
  onToggleCampaign: (camp: AdminAdCampaign) => void;
  onEditCampaign: (camp: AdminAdCampaign) => void;
  onResetStats: (id: string) => void;
  onDeleteCampaign: (id: string) => void;
  onToggleSlot: (slot: AdSlotId) => void;
  onTogglePlatform: (plat: AdPlatformTarget) => void;
  previewCampaign: {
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
  };
}

export const AdminAdsCampaignsView: React.FC<AdminAdsCampaignsViewProps> = ({
  data,
  form,
  setForm,
  savingCampaign,
  onSaveCampaign,
  onToggleCampaign,
  onEditCampaign,
  onResetStats,
  onDeleteCampaign,
  onToggleSlot,
  onTogglePlatform,
  previewCampaign,
}) => (
  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
    <div className="xl:col-span-5 space-y-4">
      <WorkspaceCard
        title={form.id ? 'Kampanyayı Düzenle' : 'Yeni Yerli Sponsorluk Oluştur'}
        icon={<Plus className="w-4 h-4 text-amber-400" />}
        headerRight={
          form.id ? (
            <button type="button" onClick={() => setForm(EMPTY_AD_FORM)} className="text-[11px] text-white/60 hover:text-white underline">
              Yeniye Dön
            </button>
          ) : null
        }
      >
        <form onSubmit={onSaveCampaign} className="space-y-3 text-xs">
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
              <label className="block text-[11px] font-semibold text-white/55 mb-1">Vurgu Rengi &amp; Öncelik</label>
              <div className="flex gap-1.5">
                <select
                  value={form.accentColor}
                  onChange={(e) => setForm((p) => ({ ...p, accentColor: e.target.value as AdAccentColor }))}
                  className="flex-1 px-2.5 py-2 rounded-xl bg-black/40 border border-white/10 text-white outline-none"
                >
                  {ACCENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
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
                    onClick={() => onToggleSlot(sl.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                      active ? 'bg-amber-500/20 border-amber-400/50 text-amber-200' : 'bg-white/[0.04] border-white/10 text-white/55 hover:text-white'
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
                    onClick={() => onTogglePlatform(pl.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                      active ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' : 'bg-white/[0.04] border-white/10 text-white/55 hover:text-white'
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
            <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))} className="accent-amber-500 w-4 h-4" />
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
              const ctr = camp.impressions > 0 ? Math.round((camp.clicks / camp.impressions) * 10000) / 100 : 0;
              return (
                <div key={camp.id} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${camp.enabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/10 text-white/50 border border-white/15'}`}>
                          {camp.enabled ? 'Aktif' : 'Duraklatıldı'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 text-[10px] font-bold">{camp.badgeLabel}</span>
                        <span className="text-sm font-bold text-white truncate">{camp.title}</span>
                      </div>
                      <p className="text-xs text-white/60 mt-1 line-clamp-2">{camp.description}</p>
                      <a href={camp.targetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-300/80 hover:text-cyan-200 mt-1">
                        <span className="truncate max-w-xs">{camp.targetUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button type="button" onClick={() => onToggleCampaign(camp)} className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-semibold text-white transition">
                        {camp.enabled ? 'Duraklat' : 'Aktifleştir'}
                      </button>
                      <button type="button" onClick={() => onEditCampaign(camp)} className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-indigo-500/25 text-white/75 hover:text-white transition" title="Düzenle">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => onResetStats(camp.id)} className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-amber-500/25 text-white/75 hover:text-amber-200 transition" title="Gösterim/Tıklama Sayaçlarını Sıfırla">
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => onDeleteCampaign(camp.id)} className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-rose-500/25 text-white/75 hover:text-rose-200 transition" title="Sil">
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
);
