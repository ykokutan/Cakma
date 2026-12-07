import React from 'react';
import { AlertTriangle, Check, Copy, Image as ImageIcon, Link, Upload, Zap } from 'lucide-react';
import type { Server, ServerCategory } from '../../../types';
import { appToast } from '../../../utils/appDialogs';
import { BOOST_COST_COINS, type ServerBoostTierSummary } from '../../../utils/serverBoosts';
import { isImageAvatar } from '../../AvatarView';

const PRESET_ICONS = ['🎮', '🚀', '🛡️', '⚔️', '🎧', '💻', '🏆', '🔥', '👑', '⚡', '💎', '👾', '🎯', '⚽', '🏎️', '💬'];

export const SERVER_BANNER_THEMES = [
  { id: 'indigo', name: 'Gece Mavisi', class: 'from-blue-600 via-indigo-600 to-purple-600' },
  { id: 'emerald', name: 'Zümrüt Yeşili', class: 'from-emerald-600 via-teal-600 to-cyan-600' },
  { id: 'sunset', name: 'Ateş Kırmızı', class: 'from-amber-500 via-orange-600 to-red-600' },
  { id: 'cyber', name: 'Siberpunk Mor', class: 'from-fuchsia-600 via-purple-600 to-pink-600' },
  { id: 'midnight', name: 'Titanyum Siyah', class: 'from-neutral-800 via-neutral-900 to-black' },
];

export interface ServerSettingsOverviewTabProps {
  server: Server;
  canManageServer: boolean;
  walletBalance: number;
  boostSummary: ServerBoostTierSummary;
  name: string;
  setName: (v: string) => void;
  icon: string;
  setIcon: (v: string) => void;
  bannerGradient: string;
  setBannerGradient: (v: string) => void;
  bannerImage: string;
  setBannerImage: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  isPublic: boolean;
  setIsPublic: React.Dispatch<React.SetStateAction<boolean>>;
  category: ServerCategory;
  setCategory: (v: ServerCategory) => void;
  tagsText: string;
  setTagsText: (v: string) => void;
  mediaUploadError: string | null;
  iconFileInputRef: React.RefObject<HTMLInputElement | null>;
  bannerFileInputRef: React.RefObject<HTMLInputElement | null>;
  onIconUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBannerUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  vanityCode: string;
  setVanityCode: (v: string) => void;
  copiedInvite: boolean;
  onCopyInvite: () => void;
  systemChannelId: string;
  setSystemChannelId: (v: string) => void;
  defaultNotification: 'all' | 'mentions';
  setDefaultNotification: (v: 'all' | 'mentions') => void;
  onSaveSettings: (e?: React.FormEvent) => void;
  onBoostServer: (serverId: string) => void;
  onAddServerEmoji: (serverId: string, name: string, dataUrl: string) => void;
  onDeleteServerEmoji: (serverId: string, emojiId: string) => void;
}

export const ServerSettingsOverviewTab: React.FC<ServerSettingsOverviewTabProps> = ({
  server,
  canManageServer,
  walletBalance,
  boostSummary,
  name,
  setName,
  icon,
  setIcon,
  bannerGradient,
  setBannerGradient,
  bannerImage,
  setBannerImage,
  description,
  setDescription,
  isPublic,
  setIsPublic,
  category,
  setCategory,
  tagsText,
  setTagsText,
  mediaUploadError,
  iconFileInputRef,
  bannerFileInputRef,
  onIconUpload,
  onBannerUpload,
  vanityCode,
  setVanityCode,
  copiedInvite,
  onCopyInvite,
  systemChannelId,
  setSystemChannelId,
  defaultNotification,
  setDefaultNotification,
  onSaveSettings,
  onBoostServer,
  onAddServerEmoji,
  onDeleteServerEmoji,
}) => (
  <>
    <form onSubmit={onSaveSettings} className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold tracking-tight mb-1">Genel Bakış &amp; Sunucu Kimliği</h2>
        <p className="text-xs text-white/50">Sunucunuzun adını, simgesini, temasını ve genel davet bağlantısını özelleştirin.</p>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
              {isImageAvatar(icon) ? (
                <img src={icon} alt={name} className="w-full h-full object-cover" />
              ) : (
                <input
                  type="text"
                  value={icon}
                  maxLength={4}
                  onChange={(e) => setIcon(e.target.value)}
                  aria-label="Sunucu simgesi emoji"
                  className="w-full h-full text-center text-2xl bg-transparent outline-none text-white"
                />
              )}
            </div>
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-white/40 uppercase">Sunucu Simgesi (Maks. 512×512)</label>
              <div className="flex flex-wrap items-center gap-2">
                <input ref={iconFileInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onIconUpload} className="hidden" />
                <button
                  type="button"
                  onClick={() => iconFileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/30 text-blue-300 text-xs font-medium flex items-center gap-1.5 transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Simge Yükle
                </button>
                {isImageAvatar(icon) && (
                  <button type="button" onClick={() => setIcon('💬')} className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-red-500/20 border border-white/10 text-white/70 hover:text-red-300 text-xs transition">
                    Görseli Kaldır
                  </button>
                )}
              </div>
              <p className="text-[10px] text-white/35">PNG, JPG, WEBP veya GIF (otomatik ≤512×512 boyutlandırılır)</p>
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <label className="block text-[11px] font-semibold text-white/40 uppercase mb-2">Sunucu Adı</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-12 px-4 rounded-2xl bg-white/5 border border-white/10 focus:border-blue-500 outline-none text-sm text-white" />
          </div>
        </div>

        {mediaUploadError && (
          <div className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{mediaUploadError}</span>
          </div>
        )}
      </div>

      <div>
        <span className="text-[10px] text-white/40 block mb-1.5 uppercase font-medium">Hızlı Emoji Simge Seç:</span>
        <div className="flex flex-wrap gap-2">
          {PRESET_ICONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setIcon(emoji)}
              className={`w-8 h-8 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-base transition ${icon === emoji ? 'ring-2 ring-blue-500 bg-blue-500/20' : ''}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-white/40 uppercase">Sunucu Banner Görseli (Maks. 960×540 · 16:9)</label>
            <p className="text-[10px] text-white/35 mt-0.5">Kanal listesinin üst başlığında görünür. PNG, JPG, WEBP veya GIF desteklenir.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input ref={bannerFileInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onBannerUpload} className="hidden" />
            <button type="button" onClick={() => bannerFileInputRef.current?.click()} className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-xs font-medium flex items-center gap-1.5 transition">
              <ImageIcon className="w-3.5 h-3.5" />
              {bannerImage ? 'Banner Değiştir' : 'Banner Yükle'}
            </button>
            {bannerImage && (
              <button type="button" onClick={() => setBannerImage('')} className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-red-500/20 border border-white/10 text-white/70 hover:text-red-300 text-xs transition">
                Kaldır
              </button>
            )}
          </div>
        </div>

        <div className="relative h-28 rounded-2xl overflow-hidden border border-white/10 bg-[#141720]">
          {bannerImage ? <img src={bannerImage} alt={`${name} banner`} className="w-full h-full object-cover" /> : <div className={`w-full h-full bg-gradient-to-br ${bannerGradient}`} />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-3.5 gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-black/40 border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
              {isImageAvatar(icon) ? <img src={icon} alt={name} className="w-full h-full object-cover" /> : <span className="text-lg">{icon}</span>}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{name || 'Sunucu Adı'}</p>
              <p className="text-[10px] text-white/60">{bannerImage ? 'Özel Banner Önizleme (960×540)' : 'Gradient Tema Önizleme'}</p>
            </div>
          </div>
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-white/40 uppercase mb-2">Sunucu Başlık Teması (Görsel Gradient)</label>
        <div className="grid grid-cols-5 gap-2.5">
          {SERVER_BANNER_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => setBannerGradient(theme.class)}
              className={`h-12 rounded-xl bg-gradient-to-r ${theme.class} p-1 relative border transition flex items-end justify-start ${
                bannerGradient === theme.class ? 'ring-2 ring-white border-transparent scale-105' : 'border-white/10 opacity-70 hover:opacity-100'
              }`}
            >
              <span className="text-[9px] font-bold text-white bg-black/40 px-1.5 py-0.5 rounded-md backdrop-blur-sm truncate">{theme.name}</span>
              {bannerGradient === theme.class && <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white text-black flex items-center justify-center text-[10px] font-bold">✓</div>}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-white/40 uppercase mb-2">Sunucu Açıklaması</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Sunucunuz hakkında üyelere ve ziyaretçilere kısa bilgi verin..." rows={2} className="w-full p-3 rounded-2xl bg-white/5 border border-white/10 focus:border-blue-500 outline-none text-xs text-white resize-none" />
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-white">Sunucuları Keşfet&apos;te Listele</div>
            <div className="text-[10px] text-white/45">Açıkken bu sunucu Keşfet dizininde görünür ve kullanıcılar kendi isteğiyle katılabilir.</div>
          </div>
          <button type="button" onClick={() => setIsPublic((v) => !v)} className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${isPublic ? 'bg-emerald-500' : 'bg-white/15'}`}>
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isPublic ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/5">
          <div>
            <label className="block text-[11px] font-semibold text-white/40 uppercase mb-1">Sunucu Kategorisi</label>
            <select value={category} onChange={(e) => setCategory(e.target.value as ServerCategory)} className="w-full bg-[#18191f] border border-white/15 text-white text-xs rounded-xl px-3 py-2 outline-none">
              <option value="gaming">🎮 Oyun &amp; e-Spor</option>
              <option value="community">💬 Topluluk &amp; Sohbet</option>
              <option value="tech">💻 Teknoloji &amp; Yazılım</option>
              <option value="music">🎵 Müzik &amp; Eğlence</option>
              <option value="education">📚 Eğitim &amp; Çalışma</option>
              <option value="other">✨ Diğer</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/40 uppercase mb-1">Etiketler (virgülle ayırın, maks. 6)</label>
            <input type="text" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="Örn: Valorant, Sohbet, 18+" className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-xs text-white outline-none focus:border-blue-500" />
          </div>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-gradient-to-br from-fuchsia-950/50 via-purple-950/35 to-indigo-950/40 border border-fuchsia-500/30 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/35 text-fuchsia-300 flex items-center justify-center shrink-0"><Zap className="w-4 h-4" /></div>
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <span>Sunucu Takviyesi (Boost)</span>
                <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/35 text-[10px]">
                  Seviye {boostSummary.tier} · {boostSummary.activeBoostCount} Boost
                </span>
              </div>
              <div className="text-[10px] text-white/60 mt-0.5">
                Limitler: {boostSummary.maxEmojis} Emoji · {boostSummary.maxStickers} Çıkartma · {boostSummary.maxBitrateKbps} kbps Ses
                {boostSummary.vanityUnlocked ? ' · Özel URL Açık' : ' · Özel URL (Seviye 2 / 5 Boost)'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onBoostServer(server.id)}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-indigo-500 hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-fuchsia-500/25 transition shrink-0"
            title={`Bakiyeniz: ${walletBalance} Coin`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Takviye Et ({BOOST_COST_COINS} Coin)</span>
          </button>
        </div>
        {boostSummary.nextTierAt !== null && (
          <div className="text-[10px] text-fuchsia-200/75">Sonraki seviye için kalan: {boostSummary.nextTierAt - boostSummary.activeBoostCount} takviye.</div>
        )}
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-300"><Link className="w-4 h-4" /><span>Özel Davet Bağlantısı (Vanity URL)</span></div>
          <button type="button" onClick={onCopyInvite} className="px-2.5 py-1 rounded-xl bg-blue-500/20 hover:bg-blue-500 text-blue-300 hover:text-white border border-blue-400/30 text-[11px] font-semibold flex items-center gap-1.5 transition">
            {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedInvite ? 'Kopyalandı!' : 'Linki Kopyala'}</span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-white/40 font-mono">ses.yahyakemalokutan.com/c/</span>
          <input type="text" value={vanityCode} placeholder={server.id} onChange={(e) => setVanityCode(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ''))} className="flex-1 px-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white font-mono outline-none focus:border-blue-500" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-[11px] font-semibold text-white/40 uppercase mb-1.5">Sistem Mesajları Kanalı</label>
          <select value={systemChannelId} onChange={(e) => setSystemChannelId(e.target.value)} className="w-full bg-[#18191f] border border-white/15 text-white text-xs rounded-xl px-3 py-2.5 outline-none">
            <option value="">(Otomatik Duyuru Yok)</option>
            {server.channels.filter((c) => c.type === 'text').map((tc) => <option key={tc.id} value={tc.id}># {tc.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/40 uppercase mb-1.5">Varsayılan Bildirimler</label>
          <select value={defaultNotification} onChange={(e) => setDefaultNotification(e.target.value as 'all' | 'mentions')} className="w-full bg-[#18191f] border border-white/15 text-white text-xs rounded-xl px-3 py-2.5 outline-none">
            <option value="all">Tüm Yeni Mesajlar</option>
            <option value="mentions">Yalnızca @Bahsetmeler (@mention)</option>
          </select>
        </div>
      </div>

      {canManageServer && (
        <button type="submit" className="px-6 py-2.5 rounded-2xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs shadow-lg shadow-blue-500/30 transition">
          Değişiklikleri Kaydet
        </button>
      )}
    </form>

    {canManageServer && (
      <div className="mt-6 p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-bold text-white">Özel Sunucu Emojileri</div>
            <div className="text-xs text-white/40">Sunucuya özel PNG veya GIF emojiler yükleyin.</div>
          </div>
          <label className="cursor-pointer px-3.5 py-1.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold transition">
            Emoji Yükle
            <input
              type="file"
              accept="image/png,image/gif,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 350 * 1024) { appToast('Emoji boyutu 350KB altında olmalıdır.', 'warning'); return; }
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    const emojiName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_]/g, '') || 'emoji';
                    onAddServerEmoji(server.id, emojiName, reader.result);
                  }
                };
                reader.readAsDataURL(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {!server.customEmojis || server.customEmojis.length === 0 ? (
          <p className="text-xs text-white/40">Henüz özel emoji eklenmedi.</p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {server.customEmojis.map((em) => (
              <div key={em.id} className="flex items-center justify-between p-2 rounded-xl bg-black/30 border border-white/10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <img src={em.url} alt={em.name} className="w-6 h-6 object-contain rounded shrink-0" />
                  <span className="text-[11px] text-white/80 truncate">:{em.name}:</span>
                </div>
                <button type="button" onClick={() => onDeleteServerEmoji(server.id, em.id)} className="text-red-400 hover:text-red-300 text-xs px-1" title="Sil">×</button>
              </div>
            ))}
          </div>
        )}
      </div>
    )}
  </>
);
