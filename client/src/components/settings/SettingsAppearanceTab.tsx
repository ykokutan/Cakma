import React from 'react';
import { Bell, Check, Globe, Monitor, Palette, RotateCcw, Smartphone } from 'lucide-react';
import type { User } from '../../types';
import type { UiThemeId } from '../../context/socketContextTypes';
import { appToast } from '../../utils/appDialogs';
import { LANGUAGE_OPTIONS, t, type AppLanguage } from '../../utils/i18n';
import { DEFAULT_CUSTOM_THEME, decodeShareableTheme, encodeShareableTheme } from '../../utils/themeBuilder';
import { AccessibilitySettingsSection } from './AccessibilitySettingsSection';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';

export interface CustomThemeConfig {
  mode: 'dark' | 'light';
  bgColor: string;
  accentColor: string;
}

export interface SettingsAppearanceTabProps {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  currentUser: User | null;
  uiTheme: string;
  setUiTheme: (theme: UiThemeId) => void;
  customTheme: CustomThemeConfig;
  setCustomTheme: (patch: Partial<CustomThemeConfig>) => void;
  chatFontSize: 'sm' | 'base' | 'lg';
  setChatFontSize: (s: 'sm' | 'base' | 'lg') => void;
  messageDensity: 'cozy' | 'compact';
  setMessageDensity: (d: 'cozy' | 'compact') => void;
  chatLayout: 'auto' | 'classic' | 'bubble';
  setChatLayout: (l: 'auto' | 'classic' | 'bubble') => void;
  glassIntensity: 'low' | 'normal' | 'high';
  setGlassIntensity: (g: 'low' | 'normal' | 'high') => void;
  cornerStyle: 'rounded' | 'sharp';
  setCornerStyle: (c: 'rounded' | 'sharp') => void;
  bgPattern: 'grid' | 'dots' | 'clean';
  setBgPattern: (p: 'grid' | 'dots' | 'clean') => void;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
  autostartEnabled: boolean;
  onToggleAutostart: () => void;
  closeToTrayEnabled: boolean;
  onToggleCloseToTray: () => void;
  notifPermission: NotificationPermission;
  onRequestNotifPermission: () => void;
  pushRegStatus: string | null;
  onRegisterWebPush: () => void;
  onResetAppearanceDefaults: () => void;
  highlightCardId?: string | null;
}

export const SettingsAppearanceTab: React.FC<SettingsAppearanceTabProps> = ({
  language,
  setLanguage,
  currentUser,
  uiTheme,
  setUiTheme,
  customTheme,
  setCustomTheme,
  chatFontSize,
  setChatFontSize,
  messageDensity,
  setMessageDensity,
  chatLayout,
  setChatLayout,
  glassIntensity,
  setGlassIntensity,
  cornerStyle,
  setCornerStyle,
  bgPattern,
  setBgPattern,
  reduceMotion,
  setReduceMotion,
  autostartEnabled,
  onToggleAutostart,
  closeToTrayEnabled,
  onToggleCloseToTray,
  notifPermission,
  onRequestNotifPermission,
  pushRegStatus,
  onRegisterWebPush,
  onResetAppearanceDefaults,
  highlightCardId,
}) => {
  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title={t(language, 'appearanceTitle')}
        description="Renk temalarını, uygulama dilini, cam saydamlığını, erişilebilirlik ve masaüstü davranışlarını özelleştirin."
        rightSlot={
          <button
            type="button"
            onClick={onResetAppearanceDefaults}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white/75 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılana Sıfırla</span>
          </button>
        }
      />

      {/* Language Selector */}
      <WorkspaceCard
        cardId="appearance-language"
        highlighted={highlightCardId === 'appearance-language'}
        title={t(language, 'languageTitle')}
        subtitle={t(language, 'languageDesc')}
        icon={<Globe className="w-4 h-4 text-cyan-400" />}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLanguage(opt.id)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition ${
                language === opt.id
                  ? 'bg-indigo-500 text-white border-indigo-400 shadow'
                  : 'bg-black/30 border-white/10 text-white/70 hover:text-white'
              }`}
            >
              <span>{opt.flag}</span>
              <span>{opt.native}</span>
            </button>
          ))}
        </div>
      </WorkspaceCard>

      {/* Theme Presets & Live Builder */}
      <WorkspaceCard
        cardId="appearance-themes"
        highlighted={highlightCardId === 'appearance-themes'}
        title="Arayüz Teması (Otomatik + 8 Koyu + 4 Açık Tema)"
        icon={<Palette className="w-4 h-4 text-purple-400" />}
        headerRight={<span className="text-[11px] text-white/45 font-mono">{uiTheme}</span>}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                { id: 'system', label: 'Otomatik (Sistem)', desc: 'İşletim Sistemi Gün/Gece', grad: 'from-slate-800 via-indigo-500/40 to-slate-100', dot: 'bg-cyan-400' },
                { id: 'vision-dark', label: 'Vision Dark', desc: 'Obsidian & Amber', grad: 'from-slate-800 via-zinc-900 to-amber-900/60', dot: 'bg-slate-300' },
                { id: 'midnight-blue', label: 'Midnight Blue', desc: 'Safir & İndigo', grad: 'from-blue-950 via-indigo-950 to-slate-900', dot: 'bg-blue-400' },
                { id: 'cyber-emerald', label: 'Cyber Emerald', desc: 'Zümrüt & Camgöbeği', grad: 'from-emerald-950 via-teal-950 to-slate-900', dot: 'bg-emerald-400' },
                { id: 'amber-gold', label: 'Amber Gold', desc: 'Sıcak Altın', grad: 'from-amber-950 via-orange-950 to-stone-950', dot: 'bg-amber-400' },
                { id: 'crimson-rose', label: 'Crimson Rose', desc: 'Yakut & Pembe', grad: 'from-rose-950 via-pink-950 to-zinc-950', dot: 'bg-rose-400' },
                { id: 'royal-violet', label: 'Royal Violet', desc: 'Kozmik Mor', grad: 'from-violet-950 via-purple-950 to-slate-950', dot: 'bg-violet-400' },
                { id: 'nordic-frost', label: 'Nordic Frost', desc: 'Buz Mavisi', grad: 'from-sky-950 via-slate-900 to-zinc-950', dot: 'bg-sky-400' },
                { id: 'oled-black', label: 'OLED Siyah', desc: 'Saf AMOLED #000', grad: 'from-black via-neutral-950 to-black', dot: 'bg-white' },
                { id: 'pearl-white', label: 'İnci Beyazı', desc: 'Açık · Saf Cam', grad: 'from-white via-slate-100 to-blue-100', dot: 'bg-blue-600' },
                { id: 'sky-daylight', label: 'Gündüz Mavisi', desc: 'Açık · Ferah Gökyüzü', grad: 'from-sky-50 via-sky-100 to-indigo-100', dot: 'bg-sky-600' },
                { id: 'warm-sand', label: 'Sıcak Kum', desc: 'Açık · Göz Dostu Krem', grad: 'from-amber-50 via-orange-50 to-stone-200', dot: 'bg-amber-600' },
                { id: 'mint-breeze', label: 'Nane Esintisi', desc: 'Açık · Pastel Yeşil', grad: 'from-emerald-50 via-teal-50 to-emerald-100', dot: 'bg-emerald-600' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setUiTheme(preset.id)}
                className={`text-left p-2.5 rounded-xl border transition-all group ${
                  uiTheme === preset.id
                    ? 'bg-indigo-500/15 border-indigo-400 text-white shadow-lg shadow-indigo-500/10'
                    : 'bg-black/25 border-white/10 text-white/70 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <div className={`w-full h-7 rounded-lg bg-gradient-to-r ${preset.grad} border border-white/10 mb-2 flex items-center px-2`}>
                  <span className={`w-2.5 h-2.5 rounded-full ${preset.dot} shadow`} />
                </div>
                <div className="text-xs font-bold truncate">{preset.label}</div>
                <div className="text-[10px] text-white/45 truncate">{preset.desc}</div>
              </button>
            ))}
          </div>

          {/* Custom Theme Builder */}
          <div className="p-4 rounded-2xl bg-black/25 border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <Palette className="w-3.5 h-3.5 text-indigo-400" />
                  Özel Tema Oluşturucu (CSS Değişkenleri)
                </div>
                <div className="text-[11px] text-white/50">
                  Kendi zemin renginizi, vurgu renginizi ve açık/koyu kontrast modunuzu oluşturun.
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setUiTheme('custom')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                    uiTheme === 'custom'
                      ? 'bg-indigo-500 border-indigo-400 text-white shadow'
                      : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                  }`}
                >
                  {uiTheme === 'custom' ? '✓ Özel Tema Aktif' : 'Özel Temayı Uygula'}
                </button>
                <button
                  type="button"
                  onClick={() => setCustomTheme(DEFAULT_CUSTOM_THEME)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-white/60"
                >
                  Sıfırla
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">Kontrast Modu</label>
                <div className="flex gap-1.5">
                  {(['dark', 'light'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setCustomTheme({
                          mode: m,
                          bgColor:
                            m === 'light' && customTheme.bgColor === '#111827'
                              ? '#f3f6fb'
                              : m === 'dark' && customTheme.bgColor === '#f3f6fb'
                              ? '#111827'
                              : customTheme.bgColor,
                        });
                        setUiTheme('custom');
                      }}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        customTheme.mode === m
                          ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300'
                          : 'bg-black/25 border-white/10 text-white/60'
                      }`}
                    >
                      {m === 'dark' ? '🌙 Koyu' : '☀️ Açık'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">Zemin Rengi</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={customTheme.bgColor}
                    onChange={(e) => {
                      setCustomTheme({ bgColor: e.target.value });
                      setUiTheme('custom');
                    }}
                    className="w-9 h-8 rounded-lg bg-transparent border border-white/15 cursor-pointer"
                  />
                  <span className="text-xs font-mono text-white/75">{customTheme.bgColor}</span>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">Vurgu Parlaması</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={customTheme.accentColor}
                    onChange={(e) => {
                      setCustomTheme({ accentColor: e.target.value });
                      setUiTheme('custom');
                    }}
                    className="w-9 h-8 rounded-lg bg-transparent border border-white/15 cursor-pointer"
                  />
                  <span className="text-xs font-mono text-white/75">{customTheme.accentColor}</span>
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const code = encodeShareableTheme(`${currentUser?.username || 'Özel'} Teması`, customTheme);
                  navigator.clipboard?.writeText(code).catch(() => {});
                  appToast('Tema paylaşım kodu panoya kopyalandı! Sohbete yapıştırabilirsiniz.', 'success');
                }}
                className="px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-[11px] font-semibold text-indigo-200 transition"
              >
                🎨 Temayı Paylaşım Kodu Olarak Kopyala
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard?.readText();
                    const parsed = clip ? decodeShareableTheme(clip) : null;
                    if (!parsed) {
                      appToast('Panoda geçerli bir [[CAKMA_THEME:...]] kodu bulunamadı.', 'warning');
                      return;
                    }
                    setCustomTheme(parsed.config);
                    setUiTheme('custom');
                    appToast(`"${parsed.name}" teması içe aktarıldı!`, 'success');
                  } catch {
                    appToast('Pano okunamadı.', 'error');
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white/80 transition"
              >
                Panodan Tema İçe Aktar
              </button>
            </div>
          </div>

          {/* Live Mini Preview */}
          <div className="p-3.5 rounded-xl ios-glass border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-sm shrink-0">
                🎨
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Canlı Görünüm Önizlemesi</div>
                <div
                  className={`text-white/70 truncate ${
                    chatFontSize === 'sm' ? 'text-xs' : chatFontSize === 'lg' ? 'text-base' : 'text-sm'
                  }`}
                >
                  Merhaba! Seçtiğin tema ve yazı boyutu anlık olarak uygulanır.
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-mono text-white/75 shrink-0">
              {glassIntensity} • {cornerStyle}
            </span>
          </div>

          {/* Font Size & Density */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            <div>
              <div className="text-xs font-semibold text-white/80 mb-2">Sohbet Yazı Boyutu</div>
              <div className="flex gap-2">
                {(
                  [
                    { id: 'sm', label: 'Küçük' },
                    { id: 'base', label: 'Normal' },
                    { id: 'lg', label: 'Büyük' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setChatFontSize(s.id)}
                    className={`flex-1 py-1.5 px-2.5 rounded-xl border text-xs font-semibold transition ${
                      chatFontSize === s.id
                        ? 'ui-accent-bg shadow'
                        : 'bg-black/25 border-white/10 text-white/60 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-white/80 mb-2">Mesaj Görünüm Yoğunluğu</div>
              <div className="flex gap-2">
                {(
                  [
                    { id: 'cozy', label: 'Rahat (Cozy)' },
                    { id: 'compact', label: 'Sıkışık (Compact)' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setMessageDensity(d.id)}
                    className={`flex-1 py-1.5 px-2.5 rounded-xl border text-xs font-semibold transition ${
                      messageDensity === d.id
                        ? 'ui-accent-bg shadow'
                        : 'bg-black/25 border-white/10 text-white/60 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Chat Layout */}
          <div className="pt-2 border-t border-white/10">
            <div className="text-xs font-semibold text-white/80 mb-2">{t(language, 'chatLayoutTitle')}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto', label: `${t(language, 'chatLayoutAuto')} (Sunucu: Klasik · DM: Balon)` },
                  { id: 'classic', label: t(language, 'chatLayoutClassic') },
                  { id: 'bubble', label: t(language, 'chatLayoutBubble') },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setChatLayout(mode.id)}
                  className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-semibold transition ${
                    chatLayout === mode.id
                      ? 'ui-accent-bg shadow'
                      : 'bg-black/25 border-white/10 text-white/60 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Accessibility & Side-Monitor Layout */}
          <div
            data-setting-card-id="appearance-accessibility"
            className={
              highlightCardId === 'appearance-accessibility'
                ? 'rounded-2xl ring-2 ring-amber-400/80 transition-all'
                : ''
            }
          >
            <AccessibilitySettingsSection language={language} />
          </div>

          {/* Glass, Corners, Pattern */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-white/10">
            <div>
              <div className="text-xs font-semibold text-white/80 mb-2">Cam Efekti (Blur)</div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'low', label: 'Hafif' },
                    { id: 'normal', label: 'Dengeli' },
                    { id: 'high', label: 'Yoğun' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGlassIntensity(g.id)}
                    className={`flex-1 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition ${
                      glassIntensity === g.id
                        ? 'ui-accent-bg shadow'
                        : 'bg-black/25 border-white/10 text-white/60 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-white/80 mb-2">Köşe Stili</div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'rounded', label: 'Yumuşak' },
                    { id: 'sharp', label: 'Keskin' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCornerStyle(c.id)}
                    className={`flex-1 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition ${
                      cornerStyle === c.id
                        ? 'ui-accent-bg shadow'
                        : 'bg-black/25 border-white/10 text-white/60 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-white/80 mb-2">Arka Plan Deseni</div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'grid', label: 'Izgara' },
                    { id: 'dots', label: 'Nokta' },
                    { id: 'clean', label: 'Sade' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setBgPattern(p.id)}
                    className={`flex-1 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition ${
                      bgPattern === p.id
                        ? 'ui-accent-bg shadow'
                        : 'bg-black/25 border-white/10 text-white/60 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-white/10">
            <div>
              <div className="text-xs font-semibold text-white">Animasyonları Azalt (Performans Modu)</div>
              <div className="text-[11px] text-white/45">
                Oyun oynarken veya düşük GPU kullanımında geçiş animasyonlarını kapatır.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReduceMotion(!reduceMotion)}
              className={`w-12 h-6 rounded-full transition-all relative shrink-0 ${
                reduceMotion ? 'ui-accent-bg' : 'bg-white/15'
              }`}
            >
              <span
                className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                  reduceMotion ? 'left-7' : 'left-1'
                }`}
              />
            </button>
          </div>
        </div>
      </WorkspaceCard>

      {/* Desktop & Notification Quick Integrations */}
      <WorkspaceCard
        cardId="appearance-desktop"
        highlighted={highlightCardId === 'appearance-desktop'}
        title="Masaüstü Uygulama & Sistem Tepsisi"
        icon={<Monitor className="w-4 h-4 text-emerald-400" />}
      >
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Windows Başlangıçta Otomatik Başlat</div>
              <div className="text-xs text-white/45">Bilgisayar açıldığında Çakma masaüstü uygulamasını otomatik başlatır</div>
            </div>
            <button
              type="button"
              onClick={onToggleAutostart}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                autostartEnabled ? 'bg-emerald-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  autostartEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Kapat (X) Tuşunda Sistem Tepsisine Küçült</div>
              <div className="text-xs text-white/45">
                Açıkken pencere kapatıldığında arka planda çalışmaya devam eder; kapatılırsa uygulamadan tamamen çıkar
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleCloseToTray}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                closeToTrayEnabled ? 'bg-emerald-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  closeToTrayEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">Masaüstü Bildirim İzni</div>
                <div className="text-xs text-white/45">Bahsedildiğinizde veya özel mesaj aldığınızda anlık bildirim alın</div>
              </div>
            </div>
            {notifPermission === 'granted' ? (
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> İzin Verildi
              </span>
            ) : (
              <button
                type="button"
                onClick={onRequestNotifPermission}
                className="px-4 py-1.5 rounded-full bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold shadow transition"
              >
                İzin Ver
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/35 flex items-center justify-center text-purple-300">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">PWA &amp; Web Push Service Worker</div>
                <div className="text-xs text-white/45">Tarayıcı sekmesi arka plandayken bile bildirim ve PWA kurulumu sağlayın.</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onRegisterWebPush}
              className="px-3.5 py-1.5 rounded-xl bg-purple-500/25 hover:bg-purple-500/35 border border-purple-400/40 text-purple-200 text-xs font-semibold transition shrink-0"
            >
              Service Worker / Push Etkinleştir
            </button>
            {pushRegStatus && (
              <div className="w-full text-xs px-3 py-2 rounded-xl bg-black/30 border border-purple-400/30 text-purple-200">
                {pushRegStatus}
              </div>
            )}
          </div>
        </div>
      </WorkspaceCard>
    </div>
  );
};
