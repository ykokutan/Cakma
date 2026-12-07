import React from 'react';
import { Check, CheckCircle2, Radio } from 'lucide-react';
import type { Server } from '../../../types';

const BITRATE_PRESETS = [
  { kbps: 64, label: '64 kbps', title: 'Mobil / Tasarruf', desc: 'Düşük internet kullanımı, temel ses iletişimi.' },
  { kbps: 128, label: '128 kbps', title: 'Standart HD', desc: 'Discord varsayılanı, kristal netliğinde insan sesi.' },
  { kbps: 256, label: '256 kbps', title: 'TeamSpeak Pro', desc: 'Geniş dinamik aralık ve ultra düşük sıkıştırma.' },
  { kbps: 384, label: '384 kbps', title: 'Ultra Studio', desc: 'Kayıpsız seviyesinde stereo müzik ve profesyonel yayıncı kalitesi.' },
];

export const ServerSettingsVoiceTab: React.FC<{
  server: Server;
  canManageServer: boolean;
  bitrateKbps: number;
  setBitrateKbps: (v: number) => void;
  sfuMode: 'auto' | 'p2p' | 'sfu';
  setSfuMode: (v: 'auto' | 'p2p' | 'sfu') => void;
  afkChannelId: string;
  setAfkChannelId: (v: string) => void;
  afkTimeoutMinutes: number;
  setAfkTimeoutMinutes: (v: number) => void;
  voiceRegion: string;
  setVoiceRegion: (v: string) => void;
  onSaveSettings: () => void;
}> = ({
  server,
  canManageServer,
  bitrateKbps,
  setBitrateKbps,
  sfuMode,
  setSfuMode,
  afkChannelId,
  setAfkChannelId,
  afkTimeoutMinutes,
  setAfkTimeoutMinutes,
  voiceRegion,
  setVoiceRegion,
  onSaveSettings,
}) => (
  <div className="space-y-6 max-w-2xl">
    <div>
      <h2 className="text-xl font-bold tracking-tight mb-1">Ses Kalitesi &amp; WebRTC Parametreleri</h2>
      <p className="text-xs text-white/50">Sunucudaki ses kanallarının Opus kodek bant genişliğini, AFK süresini ve bölgesel iletim ayarlarını yapılandırın.</p>
    </div>

    <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
          <span className="text-sm font-bold text-white">Ses İletim Kalitesi (Opus Bitrate)</span>
        </div>
        <span className="text-sm font-black font-mono px-3 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow">{bitrateKbps} kbps</span>
      </div>

      <div className="space-y-2">
        <input type="range" min={64} max={384} step={32} value={bitrateKbps} onChange={(e) => setBitrateKbps(Number(e.target.value))} className="w-full accent-emerald-500 h-2 bg-white/10 rounded-lg cursor-pointer" />
        <div className="flex justify-between text-[10px] text-white/40 font-mono">
          <span>64 kbps</span>
          <span>128 kbps (HD)</span>
          <span>256 kbps (Pro)</span>
          <span>384 kbps (Ultra)</span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
        {BITRATE_PRESETS.map((preset) => (
          <button
            key={preset.kbps}
            type="button"
            onClick={() => setBitrateKbps(preset.kbps)}
            className={`p-2.5 rounded-xl border text-left transition ${bitrateKbps === preset.kbps ? 'bg-emerald-500/20 border-emerald-500/60 shadow-lg shadow-emerald-500/10' : 'bg-white/[0.02] border-white/5 hover:bg-white/5'}`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-white">{preset.label}</span>
              {bitrateKbps === preset.kbps && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 mb-0.5">{preset.title}</div>
            <div className="text-[10px] text-white/40 leading-tight">{preset.desc}</div>
          </button>
        ))}
      </div>

      <div className="pt-3 border-t border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white">Ses &amp; Yayın Mimarisi (P2P / LiveKit SFU)</span>
          <span className="text-[10px] text-white/45">Sunucu geneli geçerlidir</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { id: 'auto' as const, title: 'Otomatik (Hibrit)', desc: 'Küçük odalar P2P, kalabalık odalar LiveKit SFU' },
            { id: 'p2p' as const, title: 'Her Zaman P2P Mesh', desc: 'Doğrudan uçtan uca bağlantı (düşük gecikme)' },
            { id: 'sfu' as const, title: 'Her Zaman LiveKit SFU', desc: 'Tüm odalar merkezi LiveKit SFU üzerinden akar' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSfuMode(opt.id)}
              className={`p-2.5 rounded-xl border text-left transition ${sfuMode === opt.id ? 'bg-blue-500/20 border-blue-400/60 text-white' : 'bg-white/[0.02] border-white/10 text-white/70 hover:bg-white/5'}`}
            >
              <div className="text-xs font-bold">{opt.title}</div>
              <div className="text-[10px] text-white/45 mt-0.5 leading-tight">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
        <label className="block text-[11px] font-semibold text-white/40 uppercase">AFK Odası</label>
        <select value={afkChannelId} onChange={(e) => setAfkChannelId(e.target.value)} className="w-full bg-[#18191f] border border-white/15 text-white text-xs rounded-xl px-3 py-2.5 outline-none">
          <option value="">(AFK Odası Yok)</option>
          {server.channels.filter((c) => c.type === 'voice').map((vc) => <option key={vc.id} value={vc.id}>🔊 {vc.name}</option>)}
        </select>
        <span className="text-[10px] text-white/40 block">Uzun süre mikrofon kullanmayanlar bu kanala taşınır.</span>
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
        <label className="block text-[11px] font-semibold text-white/40 uppercase">AFK Zaman Aşımı</label>
        <select value={afkTimeoutMinutes} onChange={(e) => setAfkTimeoutMinutes(Number(e.target.value))} className="w-full bg-[#18191f] border border-white/15 text-white text-xs rounded-xl px-3 py-2.5 outline-none">
          <option value={1}>1 Dakika (Agresif)</option>
          <option value={5}>5 Dakika</option>
          <option value={15}>15 Dakika (Önerilen)</option>
          <option value={30}>30 Dakika</option>
          <option value={60}>1 Saat</option>
        </select>
        <span className="text-[10px] text-white/40 block">Sessizlik süresi dolduğunda otomatik tetiklenir.</span>
      </div>
    </div>

    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
      <label className="block text-[11px] font-semibold text-white/40 uppercase">Bölgesel Ses İletim Düğümü (Voice Region)</label>
      <div className="grid grid-cols-2 gap-3">
        <div onClick={() => setVoiceRegion('tr-istanbul')} className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition ${voiceRegion === 'tr-istanbul' ? 'bg-blue-500/20 border-blue-500/60' : 'bg-white/[0.02] border-white/5 hover:bg-white/5'}`}>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5"><span>🇹🇷 Türkiye (İstanbul Edge)</span></div>
            <div className="text-[10px] text-emerald-400 mt-0.5">Ultra Düşük Gecikme (10-18ms)</div>
          </div>
          {voiceRegion === 'tr-istanbul' && <Check className="w-4 h-4 text-blue-400" />}
        </div>
        <div onClick={() => setVoiceRegion('eu-frankfurt')} className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition ${voiceRegion === 'eu-frankfurt' ? 'bg-blue-500/20 border-blue-500/60' : 'bg-white/[0.02] border-white/5 hover:bg-white/5'}`}>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5"><span>🇩🇪 Almanya (Frankfurt Node)</span></div>
            <div className="text-[10px] text-white/40 mt-0.5">Avrupa İçi Düşük Ping (35-45ms)</div>
          </div>
          {voiceRegion === 'eu-frankfurt' && <Check className="w-4 h-4 text-blue-400" />}
        </div>
      </div>
    </div>

    {canManageServer && (
      <button type="button" onClick={onSaveSettings} className="px-6 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs shadow-lg shadow-emerald-500/30 transition flex items-center gap-2">
        <Check className="w-4 h-4" />
        <span>Ses Ayarlarını &amp; Bitrate&apos;i Uygula</span>
      </button>
    )}
  </div>
);

export const ServerSettingsSecurityTab: React.FC<{
  canManageServer: boolean;
  verificationLevel: 'none' | 'low' | 'medium' | 'high';
  setVerificationLevel: (v: 'none' | 'low' | 'medium' | 'high') => void;
  autoModEnabled: boolean;
  setAutoModEnabled: (v: boolean) => void;
  onSaveSettings: () => void;
}> = ({ canManageServer, verificationLevel, setVerificationLevel, autoModEnabled, setAutoModEnabled, onSaveSettings }) => (
  <div className="space-y-6 max-w-2xl">
    <div>
      <h2 className="text-xl font-bold tracking-tight mb-1">Güvenlik &amp; Moderasyon</h2>
      <p className="text-xs text-white/50">Sunucunuza yeni katılan kullanıcıların doğrulama seviyesini ve otomatik moderasyon kurallarını belirleyin.</p>
    </div>

    <div className="space-y-3">
      <label className="block text-[11px] font-semibold text-white/40 uppercase">Doğrulama Seviyesi (Spam Önleme)</label>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            { id: 'none', title: 'Yok', desc: 'Herhangi bir kısıtlama yok, katılan anında yazabilir.' },
            { id: 'low', title: 'Düşük (Önerilen)', desc: 'Kullanıcının kayıtlı bir hesabı olması gerekir.' },
            { id: 'medium', title: 'Orta', desc: 'Platformda en az 5 dakikadır kayıtlı olmalıdır.' },
            { id: 'high', title: 'Yüksek', desc: 'Sunucuda en az 10 dakikadır üye olmalıdır.' },
          ] as const
        ).map((lvl) => (
          <div
            key={lvl.id}
            onClick={() => setVerificationLevel(lvl.id)}
            className={`p-3.5 rounded-2xl border transition cursor-pointer flex flex-col justify-between ${verificationLevel === lvl.id ? 'bg-purple-600/20 border-purple-500 shadow-lg shadow-purple-500/10' : 'bg-white/[0.02] border-white/5 hover:bg-white/5'}`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-white">{lvl.title}</span>
              {verificationLevel === lvl.id && <Check className="w-3.5 h-3.5 text-purple-400" />}
            </div>
            <span className="text-[11px] text-white/40 leading-tight">{lvl.desc}</span>
          </div>
        ))}
      </div>
    </div>

    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-bold text-white">Otomatik Moderatör (AutoMod)</div>
          <div className="text-[11px] text-white/40">Spam mesajları, flood ve aşırı büyük harfleri otomatik engeller.</div>
        </div>
        <button type="button" onClick={() => setAutoModEnabled(!autoModEnabled)} className={`w-11 h-6 rounded-full transition-colors p-1 flex items-center ${autoModEnabled ? 'bg-purple-600 justify-end' : 'bg-white/20 justify-start'}`}>
          <div className="w-4 h-4 rounded-full bg-white shadow-md" />
        </button>
      </div>
    </div>

    {canManageServer && (
      <button type="button" onClick={onSaveSettings} className="px-6 py-2.5 rounded-2xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs shadow-lg shadow-blue-500/30 transition">
        Güvenlik Ayarlarını Kaydet
      </button>
    )}
  </div>
);
