import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Globe,
  Hash,
  ImagePlus,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  Upload,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { ServerCategory } from '../../types';
import { isImageAvatar, processUploadedImage } from '../AvatarView';
import { authFetch } from '../../utils/authFetch';
import { appToast } from '../../utils/appDialogs';
import { t } from '../../utils/i18n';
import {
  SERVER_BANNER_PRESETS,
  SERVER_CATEGORY_LABELS,
  SERVER_TEMPLATE_PREVIEWS,
  type ServerTemplateId,
} from '../../utils/exploreHelpers';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';

const SERVER_EMOJIS = ['🎮', '⚡', '🚀', '🔥', '🛡️', '⚔️', '👾', '🎧', '☕', '🌟'];

interface HubCreateServerTabProps {
  currentServerHost: string;
  language: 'tr' | 'en' | 'de' | 'fr' | 'ru';
  onCreateServer: (
    name: string,
    icon?: string,
    template?: ServerTemplateId,
    options?: {
      isPublic?: boolean;
      category?: ServerCategory;
      description?: string;
      bannerGradient?: string;
      tags?: string[];
    }
  ) => void;
  onCreatedClose: () => void;
}

export const HubCreateServerTab: React.FC<HubCreateServerTabProps> = ({
  currentServerHost,
  language,
  onCreateServer,
  onCreatedClose,
}) => {
  const [serverName, setServerName] = useState('');
  const [serverIcon, setServerIcon] = useState('🎮');
  const [serverTemplate, setServerTemplate] = useState<ServerTemplateId>('gaming');
  const [category, setCategory] = useState<ServerCategory>('gaming');
  const [categoryLockedByUser, setCategoryLockedByUser] = useState(false);
  const [description, setDescription] = useState('');
  const [bannerGradient, setBannerGradient] = useState<string>(SERVER_BANNER_PRESETS[0].gradient);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [iconError, setIconError] = useState<string | null>(null);
  const [isImportingTemplate, setIsImportingTemplate] = useState(false);

  const iconFileRef = useRef<HTMLInputElement>(null);
  const templateFileRef = useRef<HTMLInputElement>(null);

  const selectedTpl = useMemo(
    () => SERVER_TEMPLATE_PREVIEWS.find((tpl) => tpl.id === serverTemplate) || SERVER_TEMPLATE_PREVIEWS[0],
    [serverTemplate]
  );

  const handleSelectTemplate = (tplId: ServerTemplateId) => {
    setServerTemplate(tplId);
    const tpl = SERVER_TEMPLATE_PREVIEWS.find((item) => item.id === tplId);
    if (tpl && !categoryLockedByUser) {
      setCategory(tpl.category);
    }
  };

  const addTagFromDraft = () => {
    const rawParts = tagDraft
      .split(',')
      .map((p) => p.trim().toLowerCase().replace(/^#+/, '').slice(0, 24))
      .filter(Boolean);
    if (rawParts.length === 0) return;
    setTags((prev) => Array.from(new Set([...prev, ...rawParts])).slice(0, 6));
    setTagDraft('');
  };

  const handleIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIconError(null);
    const res = await processUploadedImage(file, {
      maxWidth: 512,
      maxHeight: 512,
      maxGifBytes: 1.5 * 1024 * 1024,
    });
    if (!res.ok) {
      setIconError(res.error);
      return;
    }
    setServerIcon(res.dataUrl);
  };

  const handleImportTemplateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsImportingTemplate(true);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object') {
        appToast('Geçersiz JSON şablon dosyası.', 'error');
        return;
      }
      const resp = await authFetch(currentServerHost, '/api/servers/import-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        appToast(data?.error || 'Şablon sunucu oluşturulamadı.', 'error');
        return;
      }
      appToast(`"${data.server?.name || 'Sunucu'}" JSON şablondan oluşturuldu!`, 'success');
      onCreatedClose();
    } catch {
      appToast('JSON şablon dosyası okunamadı.', 'error');
    } finally {
      setIsImportingTemplate(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = serverName.trim();
    if (!cleanName) return;
    onCreateServer(cleanName, serverIcon, serverTemplate, {
      isPublic,
      category,
      description: description.trim() || selectedTpl.defaultDescription,
      bannerGradient,
      tags,
    });
    onCreatedClose();
  };

  const effectivePreviewDescription = description.trim() || selectedTpl.defaultDescription;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <WorkspaceSectionHeader
        title="Sunucu Oluşturma Stüdyosu"
        description="Sunucunun kimliğini, kapak gradyanını, etiketlerini ve başlangıç kanal mimarisini canlı önizleme ile tasarla."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Form Controls */}
        <div className="lg:col-span-7 space-y-5">
          <WorkspaceCard title="1. Kimlik, Simge & Kapak" tone="accent">
            <div className="space-y-4">
              {/* Icon & Custom Upload */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="text-[11px] font-semibold text-white/55 uppercase">
                    Sunucu Simgesi
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={iconFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={handleIconUpload}
                    />
                    <button
                      type="button"
                      onClick={() => iconFileRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/35 text-[11px] font-semibold text-indigo-200 flex items-center gap-1 transition"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Özel Görsel</span>
                    </button>
                    {isImageAvatar(serverIcon) && (
                      <button
                        type="button"
                        onClick={() => setServerIcon('🎮')}
                        className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] text-white/75 flex items-center gap-1 transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Emojiye Dön</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SERVER_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setServerIcon(emoji)}
                      className={`w-10 h-10 rounded-xl bg-white/[0.05] flex items-center justify-center text-lg transition hover:scale-105 border ${
                        serverIcon === emoji
                          ? 'border-indigo-400 bg-indigo-500/25 shadow-md shadow-indigo-500/20'
                          : 'border-white/10'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                {iconError && <p className="mt-1.5 text-[11px] text-rose-300">{iconError}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="hub-create-server-name"
                    className="block text-[11px] font-semibold text-white/55 uppercase mb-1"
                  >
                    Sunucu Adı
                  </label>
                  <input
                    id="hub-create-server-name"
                    type="text"
                    required
                    maxLength={64}
                    value={serverName}
                    onChange={(e) => setServerName(e.target.value)}
                    placeholder="Örn: Valorant Tayfası"
                    className="w-full px-3 py-2.5 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hub-create-server-category"
                    className="block text-[11px] font-semibold text-white/55 uppercase mb-1"
                  >
                    Kategori
                  </label>
                  <select
                    id="hub-create-server-category"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value as ServerCategory);
                      setCategoryLockedByUser(true);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/10 text-xs text-white outline-none focus:border-indigo-400"
                  >
                    {(Object.keys(SERVER_CATEGORY_LABELS) as ServerCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {SERVER_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="hub-create-server-desc"
                    className="text-[11px] font-semibold text-white/55 uppercase"
                  >
                    Açıklama
                  </label>
                  <span className="text-[10px] text-white/40">{description.length}/240</span>
                </div>
                <textarea
                  id="hub-create-server-desc"
                  rows={2}
                  maxLength={240}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={selectedTpl.defaultDescription}
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-white/30 outline-none focus:border-indigo-400 resize-none"
                />
              </div>

              {/* Tags Input */}
              <div>
                <label
                  htmlFor="hub-create-server-tags"
                  className="block text-[11px] font-semibold text-white/55 uppercase mb-1"
                >
                  Keşfet Etiketleri (En fazla 6)
                </label>
                <div className="flex gap-2">
                  <input
                    id="hub-create-server-tags"
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTagFromDraft();
                      }
                    }}
                    placeholder="Örn: fps, turnuva, sohbet (Enter veya virgül)"
                    className="flex-1 px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={addTagFromDraft}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 transition shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ekle</span>
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {tags.map((tg) => (
                      <span
                        key={tg}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/20 border border-indigo-400/35 text-[11px] font-semibold text-indigo-200"
                      >
                        #{tg}
                        <button
                          type="button"
                          onClick={() => setTags((prev) => prev.filter((item) => item !== tg))}
                          className="hover:text-white"
                          aria-label={`${tg} etiketini kaldır`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Banner Gradient Swatches */}
              <div>
                <div className="text-[11px] font-semibold text-white/55 uppercase mb-1.5">
                  Kapak Gradyanı
                </div>
                <div className="flex flex-wrap gap-2">
                  {SERVER_BANNER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setBannerGradient(preset.gradient)}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-2 transition ${
                        bannerGradient === preset.gradient
                          ? 'border-white bg-white/10 text-white'
                          : 'border-white/10 bg-white/[0.03] text-white/65 hover:text-white'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-md bg-gradient-to-br ${preset.gradient}`} />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </WorkspaceCard>

          <WorkspaceCard title="2. Şablon Seçimi & JSON İçe Aktarma">
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SERVER_TEMPLATE_PREVIEWS.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl.id)}
                    className={`p-3 rounded-xl border text-left transition ${
                      serverTemplate === tpl.id
                        ? 'bg-indigo-500/20 border-indigo-400 text-white shadow-md shadow-indigo-500/15'
                        : 'bg-white/[0.04] border-white/10 text-white/75 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <span>{tpl.icon}</span>
                      <span>{tpl.label}</span>
                    </div>
                    <div className="text-[11px] text-white/50 truncate mt-1">{tpl.shortDesc}</div>
                  </button>
                ))}
              </div>

              <input
                ref={templateFileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportTemplateFile}
              />
              <button
                type="button"
                onClick={() => templateFileRef.current?.click()}
                disabled={isImportingTemplate}
                className="w-full py-2.5 px-3 rounded-xl bg-white/[0.04] hover:bg-emerald-500/15 border border-dashed border-white/15 hover:border-emerald-400/40 text-xs font-semibold text-white/80 hover:text-emerald-200 flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {isImportingTemplate ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 text-emerald-400" />
                )}
                <span>{t(language, 'importJsonTemplate')}</span>
              </button>
            </div>
          </WorkspaceCard>

          <WorkspaceCard>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="rounded border-white/25 bg-black/40 text-emerald-500 w-4 h-4"
                />
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    {isPublic ? (
                      <Globe className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>Sunucuları Keşfet&apos;te Listele</span>
                  </div>
                  <div className="text-[11px] text-white/50">
                    Açıkken topluluğun Keşfet dizininde görünür ve doğrudan katılıma açılır.
                  </div>
                </div>
              </label>

              <button
                type="submit"
                disabled={!serverName.trim()}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 hover:brightness-110 disabled:opacity-40 text-white text-xs font-extrabold shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-1.5 transition shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>Sunucuyu Oluştur</span>
              </button>
            </div>
          </WorkspaceCard>
        </div>

        {/* Right: Sticky Live Preview */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-2">
          <WorkspaceCard title="Canlı Keşfet Kartı Önizlemesi" tone="emerald">
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#0c111e] border border-white/15 overflow-hidden shadow-xl">
                <div className={`relative h-24 w-full bg-gradient-to-br ${bannerGradient}`}>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0c111e] via-transparent to-transparent" />
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/55 border border-white/15 text-[10px] font-semibold text-white">
                    {SERVER_CATEGORY_LABELS[category]}
                  </span>
                </div>
                <div className="px-4 pb-4 -mt-6 relative">
                  <div className="flex items-end gap-3 mb-2">
                    <div className="w-12 h-12 rounded-2xl bg-[#151a2b] border-2 border-white/20 overflow-hidden flex items-center justify-center shadow-lg shrink-0">
                      {isImageAvatar(serverIcon) ? (
                        <img
                          src={serverIcon}
                          alt="Sunucu simgesi"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl">{serverIcon || '⚡'}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-white truncate">
                        {serverName.trim() || 'Yeni Sunucum'}
                      </div>
                      <div className="text-[11px] text-white/55 flex items-center gap-2">
                        <span className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />1 çevrimiçi
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3" />1 üye
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-white/70 line-clamp-2">{effectivePreviewDescription}</p>
                  {tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {tags.map((tg) => (
                        <span
                          key={tg}
                          className="px-1.5 py-0.5 rounded-md bg-white/[0.06] text-[10px] text-white/75 flex items-center gap-0.5"
                        >
                          <Tag className="w-2.5 h-2.5" />
                          {tg}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ServerRail Pill Preview */}
              <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs">
                <span className="text-[11px] text-white/55">Sol Sunucu Çubuğu Görünümü:</span>
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-2xl bg-indigo-500/25 border border-indigo-400/50 overflow-hidden flex items-center justify-center shadow-md">
                    {isImageAvatar(serverIcon) ? (
                      <img src={serverIcon} alt="Rail" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-lg">{serverIcon}</span>
                    )}
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/80 font-semibold">
                    {isPublic ? 'Keşfette Açık' : 'Yalnızca Davet'}
                  </span>
                </div>
              </div>
            </div>
          </WorkspaceCard>

          <WorkspaceCard
            title={`Şablon Kanal Ağacı: ${selectedTpl.label}`}
            subtitle="Sunucu açıldığında otomatik oluşturulacak kategoriler ve odalar"
          >
            <div className="space-y-3">
              {selectedTpl.categories.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                    {cat.name}
                  </div>
                  <div className="space-y-1">
                    {cat.channels.map((ch) => (
                      <div
                        key={ch.name}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.05] text-xs text-white/85 flex items-center gap-2"
                      >
                        {ch.type === 'voice' ? (
                          <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : ch.type === 'announcement' ? (
                          <Megaphone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        ) : ch.type === 'forum' ? (
                          <MessageSquare className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        ) : (
                          <Hash className="w-3.5 h-3.5 text-white/50 shrink-0" />
                        )}
                        <span className="truncate">{ch.name}</span>
                        {ch.isTempCreatorChannel && (
                          <span className="ml-auto text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                            Oto-Oda
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {selectedTpl.rules.length > 0 && (
                <div className="pt-2 border-t border-white/[0.06] space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    Başlangıç Kuralları
                  </div>
                  {selectedTpl.rules.map((r) => (
                    <div key={r} className="text-[11px] text-white/60 flex items-start gap-1.5">
                      <Check className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </WorkspaceCard>
        </div>
      </div>
    </form>
  );
};
