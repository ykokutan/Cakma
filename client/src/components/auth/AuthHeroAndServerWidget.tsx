import React from 'react';
import {
  ArrowRightLeft,
  Compass,
  Globe,
  Headphones,
  Monitor,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Wifi,
  X,
} from 'lucide-react';
import { type AppLanguage, LANGUAGE_OPTIONS, t } from '../../utils/i18n';
import { AdSlot } from '../ads/AdSlot';

export const AuthServerWidget: React.FC<{
  compact?: boolean;
  language: AppLanguage;
  currentServerHost: string;
  isDedicatedServer: boolean;
  connectionState: string;
  ping: number;
  statusDotClass: string;
  statusLabel: string;
  showServerSwitch: boolean;
  setShowServerSwitch: React.Dispatch<React.SetStateAction<boolean>>;
  customServerInput: string;
  setCustomServerInput: (v: string) => void;
  onServerConnect: (e?: React.FormEvent) => void;
  onResetToMainServer: () => void;
}> = ({
  compact = false,
  language,
  currentServerHost,
  isDedicatedServer,
  connectionState,
  ping,
  statusDotClass,
  statusLabel,
  showServerSwitch,
  setShowServerSwitch,
  customServerInput,
  setCustomServerInput,
  onServerConnect,
  onResetToMainServer,
}) => (
  <div className={`rounded-2xl border border-white/10 bg-white/[0.04] ${compact ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'}`}>
    <div className="flex items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} />
        <span className="text-white/60 truncate">
          <span className="text-white/45 mr-1">{t(language, 'serverLabel')}</span>
          <b className="text-white font-mono">{currentServerHost}</b>
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
            connectionState === 'connected'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : connectionState === 'reconnecting'
              ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
              : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
          }`}
        >
          <Wifi className="w-2.5 h-2.5" />
          {connectionState === 'connected' && ping > 0 ? `${ping} ms` : statusLabel}
        </span>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" onClick={() => setShowServerSwitch((v) => !v)} className="text-[11px] font-semibold text-white/60 hover:text-white inline-flex items-center gap-1 transition">
        <ArrowRightLeft className="w-3 h-3" />
        {showServerSwitch ? 'Vazgeç' : t(language, 'switchServer')}
      </button>

      {isDedicatedServer && (
        <button
          type="button"
          onClick={onResetToMainServer}
          className="px-2.5 py-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-semibold transition inline-flex items-center gap-1"
          title={t(language, 'returnMainServer')}
        >
          <RefreshCw className="w-3 h-3" />
          {t(language, 'returnMainServer')}
        </button>
      )}
    </div>

    {showServerSwitch && (
      <div className="flex items-center gap-1.5 pt-1 animate-fade-in">
        <input
          type="text"
          value={customServerInput}
          onChange={(e) => setCustomServerInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onServerConnect();
            }
          }}
          placeholder="host:port (örn. ses.alanadiniz.com:4001)"
          className="flex-1 min-w-0 bg-black/25 border border-white/10 text-white font-mono text-[11px] rounded-xl px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-rose-500 placeholder:text-white/30"
        />
        <button type="button" onClick={() => onServerConnect()} disabled={!customServerInput.trim()} className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 text-white text-[11px] font-semibold disabled:opacity-50 transition shrink-0">
          Bağlan
        </button>
      </div>
    )}
  </div>
);

export const AuthHeroShowcaseAside: React.FC<{
  heroTitle: string;
  heroSubtitle: string;
  serverWidget: React.ReactNode;
}> = ({ heroTitle, heroSubtitle, serverWidget }) => (
  <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between p-7 border-r border-white/[0.08] bg-gradient-to-br from-indigo-500/[0.08] via-black/20 to-emerald-500/[0.06] relative overflow-hidden">
    <div className="space-y-5 relative z-10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src="/app-icon.png" alt="Çakma" className="w-12 h-12 rounded-2xl shadow-xl ring-1 ring-white/15 object-cover" draggable={false} />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-white">Çakma</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/25 border border-indigo-400/35 text-indigo-200">v4.0.4</span>
            </div>
            <p className="text-[11px] text-white/55">Spatial Glass 2.0 · Ses &amp; Topluluk</p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-semibold text-white/80">
          <Sparkles className="w-3 h-3 text-amber-400" />
          Yeni Nesil İletişim Stüdyosu
        </div>
        <h1 className="text-2xl font-extrabold text-white tracking-tight leading-snug">{heroTitle}</h1>
        <p className="text-xs text-white/60 leading-relaxed">{heroSubtitle}</p>
      </div>

      <div className="space-y-2">
        {[
          { icon: Headphones, title: '48 kHz LiveKit SFU & 3D Ses', desc: 'AudioWorklet gürültü filtresi, kişi başı EQ ve hibrit P2P/SFU motoru.', tint: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/25' },
          { icon: Monitor, title: '60 FPS Yayın, WASAPI & Uzaktan Yardım', desc: 'Pencere bazlı ses yakalama ve izinli canlı masaüstü kontrolü.', tint: 'text-sky-300 bg-sky-500/15 border-sky-500/25' },
          { icon: ShieldCheck, title: 'E2EE DM, Passkey, 2FA & QR Giriş', desc: 'Donanım/TOTP koruması ve tek taramada güvenli cihaz eşleştirme.', tint: 'text-rose-300 bg-rose-500/15 border-rose-500/25' },
          { icon: Compass, title: 'Keşfet Merkezi & Ortak Çalışma Araçları', desc: 'Ortak Kod Defteri, DJ kuyruğu, Dedicated Ping ve masaüstü/Android eşitleme.', tint: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/25' },
        ].map((feat) => {
          const Icon = feat.icon;
          return (
            <div key={feat.title} className="p-2.5 rounded-2xl bg-black/30 border border-white/[0.08] flex items-start gap-3">
              <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${feat.tint}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white leading-tight">{feat.title}</div>
                <div className="text-[11px] text-white/55 mt-0.5 leading-snug">{feat.desc}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>

    <div className="pt-4 relative z-10 space-y-3">
      <AdSlot slot="auth_showcase" variant="compact" />
      {serverWidget}
    </div>
  </aside>
);

export const AuthTopControlsBar: React.FC<{
  forced: boolean;
  currentServerHost: string;
  isConnected: boolean;
  statusDotClass: string;
  statusLabel: string;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  isLightTheme: boolean;
  onToggleTheme: () => void;
  onClose: () => void;
}> = ({
  forced,
  currentServerHost,
  isConnected,
  statusDotClass,
  statusLabel,
  language,
  setLanguage,
  isLightTheme,
  onToggleTheme,
  onClose,
}) => (
  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.07]">
    <div className={`flex items-center gap-2.5 min-w-0 ${forced ? 'lg:hidden' : ''}`}>
      <img src="/app-icon.png" alt="Çakma" className="w-9 h-9 rounded-xl shadow-md shadow-red-600/25 ring-1 ring-white/15 object-cover shrink-0" draggable={false} />
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-bold text-white truncate">Çakma</span>
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} title={statusLabel} />
        </div>
        <div className="text-[10px] text-white/45 font-mono truncate">{currentServerHost}</div>
      </div>
    </div>

    {forced && (
      <div className="hidden lg:flex items-center gap-2 text-xs text-white/55">
        <span className={`w-2 h-2 rounded-full ${statusDotClass}`} />
        <span>{isConnected ? 'Sunucuya güvenli bağlantı aktif' : statusLabel}</span>
      </div>
    )}

    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
      <div className="relative flex items-center">
        <Globe className="w-3.5 h-3.5 text-white/50 absolute left-2 pointer-events-none" />
        <select
          aria-label="Dil seçimi"
          value={language}
          onChange={(e) => setLanguage(e.target.value as AppLanguage)}
          className="pl-7 pr-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-white outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id} className="bg-slate-900 text-white">
              {opt.flag} {opt.id.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white/75 hover:text-white transition"
        title={isLightTheme ? 'Karanlık Temaya Geç' : 'Aydınlık Temaya Geç'}
        aria-label={isLightTheme ? 'Karanlık Temaya Geç' : 'Aydınlık Temaya Geç'}
      >
        {isLightTheme ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
      </button>

      {!forced && (
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white/70 hover:text-white transition"
          aria-label="Kapat"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  </div>
);
