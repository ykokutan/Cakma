import React from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Link2,
  Palette,
  RefreshCw,
  Smile,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import { t, type AppLanguage } from '../../utils/i18n';
import { STATUS_EXPIRY_OPTIONS, type StatusExpiryPreset } from '../../utils/statusExpiry';
import { AVATAR_FRAME_CATALOG, NAME_GRADIENT_CATALOG, isClientCosmeticUnlocked } from '../../utils/cosmeticsCatalog';
import { appToast } from '../../utils/appDialogs';
import {
  formatConnectionSummary,
  getProviderDisplayMeta,
  refreshSteamConnection,
  runOAuthPopupAndPoll,
  unlinkVerifiedConnection,
  updateVerifiedConnectionVisibility,
  type OAuthProvidersAvailability,
} from '../../utils/oauthClient';
import { isImageAvatar } from '../AvatarView';
import type { User, VerifiedProviderId } from '../../types';
import { BANNER_PRESETS } from './UserProfileHeaderAndBanner';

const STATUS_PRESETS = [
  { icon: '🎮', text: 'CS2 & Valorant Oynuyor' },
  { icon: '🎧', text: 'Lo-Fi Müzik Dinliyor' },
  { icon: '💻', text: 'Kod Yazıyor (React & Node)' },
  { icon: '☕', text: 'Kahve Molasında' },
  { icon: '🚀', text: 'Dedicated Sunucu Kuruyor' },
  { icon: '💤', text: 'Rahatsız Etmeyin' },
];

const AVATAR_PRESETS = ['🛡️', '👑', '🚀', '💎', '⚡', '🎮', '🎧', '🤖', '🦊', '🐱', '🔥', '🌟'];

export const UserProfileStatusAndBioEditor: React.FC<{
  language: AppLanguage;
  editStatusMessage: string;
  setEditStatusMessage: (v: string) => void;
  statusExpiryPreset: StatusExpiryPreset;
  setStatusExpiryPreset: (v: StatusExpiryPreset) => void;
  editBio: string;
  setEditBio: (v: string) => void;
}> = ({
  language,
  editStatusMessage,
  setEditStatusMessage,
  statusExpiryPreset,
  setStatusExpiryPreset,
  editBio,
  setEditBio,
}) => (
  <>
    <div className="space-y-1.5">
      <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider flex items-center gap-1">
        <Smile className="w-3.5 h-3.5" />
        Özel Durum Mesajı
      </label>
      <input
        type="text"
        value={editStatusMessage}
        onChange={(e) => setEditStatusMessage(e.target.value)}
        placeholder="🎮 CS2 Oynuyor, 🎧 Lo-Fi Dinliyor..."
        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-blue-500"
      />
      <div className="flex flex-wrap gap-1.5 pt-1">
        {STATUS_PRESETS.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setEditStatusMessage(`${p.icon} ${p.text}`)}
            className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] text-white/70 hover:text-white border border-white/5 transition"
          >
            {p.icon} {p.text}
          </button>
        ))}
      </div>
      <div className="pt-1.5 flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[10px] text-white/45 font-semibold uppercase tracking-wider">{t(language, 'statusExpiry')}</span>
        <div className="flex flex-wrap gap-1">
          {STATUS_EXPIRY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusExpiryPreset(opt.id)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                statusExpiryPreset === opt.id ? 'bg-blue-500/25 border-blue-400/50 text-blue-200' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>

    <div className="space-y-1.5 pt-1">
      <div className="flex items-center justify-between text-[11px] font-semibold text-white/40 uppercase tracking-wider">
        <span>Hakkında</span>
        <span className="font-mono text-[10px] text-white/40">{editBio.length} / 500</span>
      </div>
      <textarea
        value={editBio}
        maxLength={500}
        onChange={(e) => setEditBio(e.target.value)}
        rows={2}
        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-blue-500 resize-none"
        placeholder="Kendinizden bahsedin (https://... linkler otomatik tıklanabilir)..."
      />
    </div>
  </>
);

export const UserProfileCustomizersPanel: React.FC<{
  user: User;
  socket: Socket | null;
  currentServerHost: string;
  oauthAvail: OAuthProvidersAvailability | null;
  connBusy: string | null;
  setConnBusy: (v: string | null) => void;
  uploadError: string | null;
  setUploadError: (v: string | null) => void;
  editStatus: 'online' | 'idle' | 'dnd' | 'offline';
  setEditStatus: (s: 'online' | 'idle' | 'dnd' | 'offline') => void;
  editAvatar: string;
  setEditAvatar: (v: string) => void;
  avatarUrlInput: string;
  setAvatarUrlInput: (v: string) => void;
  avatarFileRef: React.RefObject<HTMLInputElement | null>;
  editBannerColor: string;
  setEditBannerColor: (v: string) => void;
  editBannerImage: string;
  setEditBannerImage: (v: string) => void;
  editBannerPosition: 'top' | 'center' | 'bottom';
  setEditBannerPosition: (v: 'top' | 'center' | 'bottom') => void;
  bannerUrlInput: string;
  setBannerUrlInput: (v: string) => void;
  bannerFileRef: React.RefObject<HTMLInputElement | null>;
  editAvatarFrame: NonNullable<User['avatarFrame']>;
  setEditAvatarFrame: (v: NonNullable<User['avatarFrame']>) => void;
  editNameGradient: NonNullable<User['nameGradient']>;
  setEditNameGradient: (v: NonNullable<User['nameGradient']>) => void;
  editSocialLinks: { steam?: string; github?: string; website?: string };
  setEditSocialLinks: React.Dispatch<React.SetStateAction<{ steam?: string; github?: string; website?: string }>>;
}> = (p) => (
  <div className="space-y-4 pt-3 border-t border-white/10">
    {p.uploadError && (
      <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">{p.uploadError}</div>
    )}

    <div>
      <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider block mb-1.5">Çevrimiçi Durumu</label>
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'online' as const, label: 'Çevrimiçi', dot: 'bg-emerald-400' },
          { id: 'idle' as const, label: 'Boşta', dot: 'bg-amber-400' },
          { id: 'dnd' as const, label: 'Rahatsız Etme', dot: 'bg-red-400' },
        ].map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => p.setEditStatus(st.id)}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition ${
              p.editStatus === st.id ? 'bg-blue-500/20 border-blue-400 text-white' : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${st.dot}`} />
            <span>{st.label}</span>
          </button>
        ))}
      </div>
    </div>

    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider flex items-center gap-1">
          <Smile className="w-3.5 h-3.5" />
          Profil Resmi (GIF / Resim / Emoji)
        </label>
        <button type="button" onClick={() => p.avatarFileRef.current?.click()} className="px-2.5 py-1 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/30 text-[10px] font-bold flex items-center gap-1 transition">
          <Upload className="w-3 h-3" />
          <span>Dosya Yükle</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Link2 className="w-3.5 h-3.5 text-white/30 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input type="url" value={p.avatarUrlInput} onChange={(e) => p.setAvatarUrlInput(e.target.value)} placeholder="Veya GIF / Resim URL yapıştır (https://...)" className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-[11px] text-white outline-none focus:border-blue-500" />
        </div>
        <button
          type="button"
          onClick={() => {
            const url = p.avatarUrlInput.trim();
            if (url.startsWith('http://') || url.startsWith('https://')) {
              p.setEditAvatar(url);
              p.setAvatarUrlInput('');
              p.setUploadError(null);
            } else p.setUploadError('Geçerli bir http:// veya https:// görsel linki girin.');
          }}
          className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition"
        >
          Uygula
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {AVATAR_PRESETS.map((emoji) => (
          <button key={emoji} type="button" onClick={() => p.setEditAvatar(emoji)} className={`w-8 h-8 rounded-xl flex items-center justify-center text-lg bg-white/5 hover:bg-white/15 transition ${p.editAvatar === emoji ? 'ring-2 ring-blue-400 bg-white/20 scale-105' : ''}`}>
            {emoji}
          </button>
        ))}
        {isImageAvatar(p.editAvatar) && (
          <span className="px-2 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-300 font-semibold flex items-center">Özel Görsel Aktif</span>
        )}
      </div>
    </div>

    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider flex items-center gap-1">
          <Palette className="w-3.5 h-3.5" />
          Banner (GIF / Resim / Gradyan)
        </label>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => p.bannerFileRef.current?.click()} className="px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 text-[10px] font-bold flex items-center gap-1 transition">
            <Upload className="w-3 h-3" />
            <span>Banner Yükle</span>
          </button>
          {p.editBannerImage && (
            <button type="button" onClick={() => p.setEditBannerImage('')} className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[10px] font-bold transition">Kaldır</button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Link2 className="w-3.5 h-3.5 text-white/30 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input type="url" value={p.bannerUrlInput} onChange={(e) => p.setBannerUrlInput(e.target.value)} placeholder="Veya Banner GIF / Resim URL (https://...)" className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-[11px] text-white outline-none focus:border-purple-500" />
        </div>
        <button
          type="button"
          onClick={() => {
            const url = p.bannerUrlInput.trim();
            if (url.startsWith('http://') || url.startsWith('https://')) {
              p.setEditBannerImage(url);
              p.setBannerUrlInput('');
              p.setUploadError(null);
            } else p.setUploadError('Geçerli bir http:// veya https:// görsel linki girin.');
          }}
          className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition"
        >
          Uygula
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {BANNER_PRESETS.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => { p.setEditBannerColor(b.class); p.setEditBannerImage(''); }}
            className={`h-7 rounded-lg bg-gradient-to-r ${b.class} border transition ${!p.editBannerImage && p.editBannerColor === b.class ? 'ring-2 ring-white border-transparent scale-105' : 'border-white/20'}`}
            title={b.name}
          />
        ))}
      </div>

      {p.editBannerImage && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-white/50 font-medium">Banner Odak Noktası:</span>
          <div className="flex items-center gap-1">
            {([{ id: 'top', label: 'Yukarı' }, { id: 'center', label: 'Orta' }, { id: 'bottom', label: 'Aşağı' }] as const).map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => p.setEditBannerPosition(pos.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition ${p.editBannerPosition === pos.id ? 'bg-purple-500/25 border-purple-400 text-white' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'}`}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>

    <div className="space-y-1.5">
      <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider block">Avatar Çerçevesi (Seviye veya Cüzdan ile Aç)</label>
      <div className="grid grid-cols-5 gap-1.5">
        {AVATAR_FRAME_CATALOG.map((fr) => {
          const unlocked = isClientCosmeticUnlocked(`frame:${fr.id}`, p.user.level || 1, p.user.unlockedCosmetics || []);
          return (
            <button
              key={fr.id}
              type="button"
              onClick={() => { if (unlocked) p.setEditAvatarFrame(fr.id); else p.socket?.emit('unlock_cosmetic', { cosmeticId: `frame:${fr.id}` }); }}
              title={unlocked ? fr.label : `Seviye ${fr.requiredLevel} veya ₺${fr.walletPrice} ile hemen aç`}
              className={`py-1.5 px-1 rounded-xl border text-[10px] font-semibold flex flex-col items-center gap-0.5 transition ${
                p.editAvatarFrame === fr.id ? 'bg-white/15 border-white text-white' : unlocked ? 'bg-white/5 border-white/10 text-white/75 hover:text-white' : 'bg-black/40 border-amber-500/25 text-amber-200/80 hover:border-amber-400'
              }`}
            >
              <span className={`w-4 h-4 rounded-full border border-white/30 ${fr.swatch}`} />
              <span className="truncate max-w-full">{fr.label}</span>
              {!unlocked && <span className="text-[9px] text-amber-300 font-mono">Lv.{fr.requiredLevel}/₺{fr.walletPrice}</span>}
            </button>
          );
        })}
      </div>
    </div>

    <div className="space-y-1.5">
      <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider block">İsim Rengi &amp; Gradyanı</label>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {NAME_GRADIENT_CATALOG.map((gr) => {
          const unlocked = isClientCosmeticUnlocked(`grad:${gr.id}`, p.user.level || 1, p.user.unlockedCosmetics || []);
          return (
            <button
              key={gr.id}
              type="button"
              onClick={() => { if (unlocked) p.setEditNameGradient(gr.id); else p.socket?.emit('unlock_cosmetic', { cosmeticId: `grad:${gr.id}` }); }}
              className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-semibold flex flex-col items-center gap-0.5 transition ${
                p.editNameGradient === gr.id ? 'bg-white/15 border-white text-white' : unlocked ? 'bg-white/5 border-white/10 text-white/75 hover:text-white' : 'bg-black/40 border-amber-500/25 text-amber-200/80 hover:border-amber-400'
              }`}
            >
              <span className={`w-full h-2 rounded-full ${gr.swatch}`} />
              <span className="truncate max-w-full">{gr.label}</span>
              {!unlocked && <span className="text-[9px] text-amber-300 font-mono">Lv.{gr.requiredLevel}/₺{gr.walletPrice}</span>}
            </button>
          );
        })}
      </div>
    </div>

    <div className="space-y-2 p-3 rounded-xl bg-white/[0.03] border border-white/10">
      <span className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Doğrulanmış Bağlı Hesaplar</span>
      </span>
      <div className="space-y-1.5">
        {(['steam', 'github', 'google'] as VerifiedProviderId[]).map((prov) => {
          const existing = (p.user.verifiedConnections || []).find((c) => c.provider === prov);
          const meta = getProviderDisplayMeta(prov);
          const enabled = p.oauthAvail ? p.oauthAvail[prov] : prov === 'steam';
          return (
            <div key={prov} className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/30 border border-white/5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span>{meta.icon}</span>
                <div className="min-w-0">
                  <div className="font-semibold text-white flex items-center gap-1">
                    <span>{meta.label}</span>
                    {existing && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                  </div>
                  <div className="text-[10px] text-white/50 truncate">
                    {existing ? formatConnectionSummary(existing) : enabled ? 'Doğrulanmış hesap bağlı değil' : 'Sunucuda yapılandırılmamış'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {existing ? (
                  <>
                    {prov === 'steam' && (
                      <button
                        type="button"
                        disabled={p.connBusy !== null}
                        onClick={async () => {
                          p.setConnBusy('steam-refresh');
                          const res = await refreshSteamConnection(p.currentServerHost);
                          p.setConnBusy(null);
                          appToast(res.ok ? 'Steam bilgisi güncellendi.' : res.error || 'Güncellenemedi.', res.ok ? 'success' : 'error');
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-sky-300 transition disabled:opacity-40"
                        title="Steam oyun bilgisini yenile"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${p.connBusy === 'steam-refresh' ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={p.connBusy !== null}
                      onClick={async () => {
                        p.setConnBusy(`vis-${prov}`);
                        const res = await updateVerifiedConnectionVisibility(p.currentServerHost, prov, !(existing.showOnProfile !== false));
                        p.setConnBusy(null);
                        if (!res.ok) appToast(res.error || 'Güncellenemedi.', 'error');
                      }}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/75 transition disabled:opacity-40"
                      title={existing.showOnProfile !== false ? 'Profilden Gizle' : 'Profilde Göster'}
                    >
                      {existing.showOnProfile !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      disabled={p.connBusy !== null}
                      onClick={async () => {
                        p.setConnBusy(`del-${prov}`);
                        const res = await unlinkVerifiedConnection(p.currentServerHost, prov);
                        p.setConnBusy(null);
                        appToast(res.ok ? `${meta.label} bağlantısı kaldırıldı.` : res.error || 'Kaldırılamadı.', res.ok ? 'info' : 'error');
                      }}
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 transition disabled:opacity-40"
                      title="Bağlantıyı Kaldır"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!enabled || p.connBusy !== null}
                    onClick={async () => {
                      p.setConnBusy(`link-${prov}`);
                      const out = await runOAuthPopupAndPoll(p.currentServerHost, { provider: prov, intent: 'link' });
                      p.setConnBusy(null);
                      appToast(out.ok ? `${meta.label} hesabı doğrulandı!` : out.error || `${meta.label} bağlanamadı.`, out.ok ? 'success' : 'error');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-200 text-[11px] font-bold transition disabled:opacity-40"
                  >
                    {p.connBusy === `link-${prov}` ? 'Bağlanıyor...' : 'Bağla'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>

    <div className="space-y-1.5">
      <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider block">Sosyal &amp; Oyun Bağlantıları (İsteğe Bağlı)</label>
      <div className="grid grid-cols-3 gap-1.5">
        <input type="text" value={p.editSocialLinks.steam || ''} onChange={(e) => p.setEditSocialLinks((s) => ({ ...s, steam: e.target.value }))} placeholder="Steam ID / URL" className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-[11px] text-white outline-none focus:border-sky-500" />
        <input type="text" value={p.editSocialLinks.github || ''} onChange={(e) => p.setEditSocialLinks((s) => ({ ...s, github: e.target.value }))} placeholder="GitHub / URL" className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-[11px] text-white outline-none focus:border-sky-500" />
        <input type="text" value={p.editSocialLinks.website || ''} onChange={(e) => p.setEditSocialLinks((s) => ({ ...s, website: e.target.value }))} placeholder="Web Sitesi" className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-[11px] text-white outline-none focus:border-sky-500" />
      </div>
    </div>
  </div>
);
