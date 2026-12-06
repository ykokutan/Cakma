import React from 'react';
import { Cpu, Keyboard, Radio, RefreshCw, RotateCcw } from 'lucide-react';
import type { User } from '../../types';
import { isTauriRuntime } from '../../utils/authFetch';
import {
  addCustomGameRule,
  DEFAULT_INTERACTIVE_OVERLAY_HOTKEY,
  removeCustomGameRule,
  saveCustomGameRules,
  type CustomGameRule,
  type GameDspProfilePref,
  type GameInputModePref,
} from '../../utils/gameDetectionRules';
import { t, type AppLanguage } from '../../utils/i18n';
import {
  WorkspaceCard,
  WorkspaceSectionHeader,
  WorkspaceSegmentedTabs,
} from '../ui/WorkspaceShell';

export type GamingSubTab = 'overlay' | 'keybindings';

export interface SettingsGamingTabProps {
  subTab: GamingSubTab;
  onChangeSubTab: (t: GamingSubTab) => void;
  language: AppLanguage;
  currentUser: User | null;
  overlayEnabled: boolean;
  setOverlayEnabled: (v: boolean) => void;
  detectedGame: string | null;
  refreshDetectedGame: () => Promise<unknown> | void;
  autoGameDnd: boolean;
  setAutoGameDnd: (v: boolean) => void;
  overlayCorner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  onOverlayCornerChange: (c: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right') => void;
  overlayOpacity: number;
  setOverlayOpacity: (v: number) => void;
  overlayConfig: {
    onlySpeaking: boolean;
    showControls: boolean;
    showPing: boolean;
    size: 'compact' | 'standard' | 'wide';
  };
  onUpdateOverlayConfig: (patch: Partial<{
    onlySpeaking: boolean;
    showControls: boolean;
    showPing: boolean;
    size: 'compact' | 'standard' | 'wide';
  }>) => void;
  overlayLocked: boolean;
  onToggleOverlayLock: () => void;
  customGameRules: CustomGameRule[];
  setCustomGameRules: (rules: CustomGameRule[]) => void;
  customGameExeInput: string;
  setCustomGameExeInput: (v: string) => void;
  customGameNameInput: string;
  setCustomGameNameInput: (v: string) => void;
  customGameInputMode: GameInputModePref;
  setCustomGameInputMode: (v: GameInputModePref) => void;
  customGameDspProfile: GameDspProfilePref;
  setCustomGameDspProfile: (v: GameDspProfilePref) => void;
  customGameAutoOverlay: boolean;
  setCustomGameAutoOverlay: (v: boolean) => void;
  runningProcesses: string[];
  setRunningProcesses: (list: string[]) => void;
  loadingProcesses: boolean;
  setLoadingProcesses: (v: boolean) => void;
  pttKey: string;
  setPttKey: (k: string) => void;
  recordingKey: boolean;
  setRecordingKey: (v: boolean) => void;
  pttReleaseDelayMs: number;
  setPttReleaseDelayMs: (ms: number) => void;
  advShortcuts: {
    muteShortcut: string;
    deafenShortcut: string;
    screenShareShortcut: string;
  };
  updateAdvShortcuts: (patch: Partial<{
    muteShortcut: string;
    deafenShortcut: string;
    screenShareShortcut: string;
  }>) => void;
  recordingShortcutFor: null | 'muteShortcut' | 'deafenShortcut' | 'screenShareShortcut';
  setRecordingShortcutFor: (v: null | 'muteShortcut' | 'deafenShortcut' | 'screenShareShortcut') => void;
  globalMuteShortcut: string;
  setGlobalMuteShortcut: (v: string) => void;
  globalDeafenShortcut: string;
  setGlobalDeafenShortcut: (v: string) => void;
  soundboardShortcut: string;
  setSoundboardShortcut: (v: string) => void;
  interactiveOverlayShortcut: string;
  setInteractiveOverlayShortcut: (v: string) => void;
  recordingGlobalFor: null | 'mute' | 'deafen' | 'soundboard' | 'overlayInteractive';
  setRecordingGlobalFor: (v: null | 'mute' | 'deafen' | 'soundboard' | 'overlayInteractive') => void;
  onResetGamingDefaults: () => void;
  highlightCardId?: string | null;
}

export const SettingsGamingTab: React.FC<SettingsGamingTabProps> = ({
  subTab,
  onChangeSubTab,
  language,
  currentUser,
  overlayEnabled,
  setOverlayEnabled,
  detectedGame,
  refreshDetectedGame,
  autoGameDnd,
  setAutoGameDnd,
  overlayCorner,
  onOverlayCornerChange,
  overlayOpacity,
  setOverlayOpacity,
  overlayConfig,
  onUpdateOverlayConfig,
  overlayLocked,
  onToggleOverlayLock,
  customGameRules,
  setCustomGameRules,
  customGameExeInput,
  setCustomGameExeInput,
  customGameNameInput,
  setCustomGameNameInput,
  customGameInputMode,
  setCustomGameInputMode,
  customGameDspProfile,
  setCustomGameDspProfile,
  customGameAutoOverlay,
  setCustomGameAutoOverlay,
  runningProcesses,
  setRunningProcesses,
  loadingProcesses,
  setLoadingProcesses,
  pttKey,
  setPttKey,
  recordingKey,
  setRecordingKey,
  pttReleaseDelayMs,
  setPttReleaseDelayMs,
  advShortcuts,
  updateAdvShortcuts,
  recordingShortcutFor,
  setRecordingShortcutFor,
  globalMuteShortcut,
  setGlobalMuteShortcut,
  globalDeafenShortcut,
  setGlobalDeafenShortcut,
  soundboardShortcut,
  setSoundboardShortcut,
  interactiveOverlayShortcut,
  setInteractiveOverlayShortcut,
  recordingGlobalFor,
  setRecordingGlobalFor,
  onResetGamingDefaults,
  highlightCardId,
}) => {
  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="Oyun & Kısayollar"
        description="Oyun içi katman konumu, özel .exe algılama kuralları, Bas-Konuş ve masaüstü global kısayol tuşları."
        rightSlot={
          <button
            type="button"
            onClick={onResetGamingDefaults}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white/75 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılana Sıfırla</span>
          </button>
        }
      />

      <WorkspaceSegmentedTabs
        activeTab={subTab}
        onChange={(id) => onChangeSubTab(id as GamingSubTab)}
        tabs={[
          { id: 'overlay', label: 'Katman & Algılama', icon: Radio },
          { id: 'keybindings', label: 'Tuş Atamaları & Hotkey', icon: Keyboard },
        ]}
      />

      {subTab === 'overlay' && (
        <div className="space-y-5">
          <WorkspaceCard
            cardId="gaming-overlay"
            highlighted={highlightCardId === 'gaming-overlay'}
            title="Oyun İçi Konuşanlar Overlay & Otomatik Algılama"
            icon={<Radio className="w-4 h-4 text-emerald-400" />}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Oyun İçi Konuşanlar Overlay&apos;i</div>
                  <div className="text-xs text-white/45">
                    Ses odasındayken konuşanları ve ping durumunu her zaman üstte göster (Masaüstü)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOverlayEnabled(!overlayEnabled)}
                  className={`w-12 h-6 rounded-full transition-all relative shrink-0 ${
                    overlayEnabled ? 'bg-emerald-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                      overlayEnabled ? 'left-7' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Cpu className="w-4 h-4 text-purple-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">Otomatik Oyun Algılama</div>
                    <div className="text-[11px] text-white/45 truncate">
                      {detectedGame ? (
                        <span className="text-emerald-400 font-semibold">Algılanan: {detectedGame}</span>
                      ) : (
                        'Şu anda çalışan bilinen bir oyun algılanmadı'
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => refreshDetectedGame()}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 transition shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Şimdi Tara</span>
                </button>
              </div>

              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-white">{t(language, 'autoGameDnd')}</div>
                  <div className="text-[11px] text-white/45">
                    Oyun algılandığında durumunuzu otomatik olarak &quot;Rahatsız Etmeyin&quot; moduna alır.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoGameDnd}
                  onClick={() => setAutoGameDnd(!autoGameDnd)}
                  className={`w-11 h-6 rounded-full transition relative shrink-0 ${
                    autoGameDnd ? 'bg-indigo-500' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                      autoGameDnd ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </div>

              {/* Custom Game EXE Rules */}
              <div
                data-setting-card-id="gaming-exe-rules"
                className={`pt-3 border-t border-white/[0.06] space-y-2.5 ${
                  highlightCardId === 'gaming-exe-rules'
                    ? 'p-2.5 rounded-xl ring-2 ring-amber-400/80'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">Özel Oyun / Uygulama (.exe) Kuralları</div>
                    <div className="text-[11px] text-white/45">
                      Listede olmayan oyunları veya programları .exe adına göre otomatik algılatın.
                    </div>
                  </div>
                  {isTauriRuntime() && (
                    <button
                      type="button"
                      disabled={loadingProcesses}
                      onClick={async () => {
                        setLoadingProcesses(true);
                        try {
                          const { invoke } = await import('@tauri-apps/api/core');
                          const procs = await invoke<string[]>('list_running_processes');
                          setRunningProcesses(Array.isArray(procs) ? procs : []);
                        } catch {
                          setRunningProcesses([]);
                        } finally {
                          setLoadingProcesses(false);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white/80 transition shrink-0"
                    >
                      {loadingProcesses ? 'Taranıyor...' : 'Çalışan İşlemleri Listele'}
                    </button>
                  )}
                </div>

                {runningProcesses.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setCustomGameExeInput(e.target.value);
                      if (!customGameNameInput.trim()) {
                        setCustomGameNameInput(e.target.value.replace(/\.exe$/i, ''));
                      }
                    }}
                    className="w-full bg-black/45 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                  >
                    <option value="">Çalışan işlemlerden seçin ({runningProcesses.length})...</option>
                    {runningProcesses.map((proc) => (
                      <option key={proc} value={proc}>
                        {proc}
                      </option>
                    ))}
                  </select>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                  <input
                    type="text"
                    value={customGameExeInput}
                    onChange={(e) => setCustomGameExeInput(e.target.value)}
                    placeholder="Süreç adı (örn: oyunum.exe)"
                    className="bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <input
                    type="text"
                    value={customGameNameInput}
                    onChange={(e) => setCustomGameNameInput(e.target.value)}
                    placeholder="Görünen ad (örn: Silkroad)"
                    className="bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = addCustomGameRule(customGameRules, customGameExeInput, customGameNameInput, {
                        inputMode: customGameInputMode,
                        dspProfile: customGameDspProfile,
                        autoOpenOverlay: customGameAutoOverlay,
                      });
                      if (next !== customGameRules) {
                        setCustomGameRules(next);
                        saveCustomGameRules(next);
                        setCustomGameExeInput('');
                        setCustomGameNameInput('');
                        setCustomGameInputMode('auto');
                        setCustomGameDspProfile('auto');
                        setCustomGameAutoOverlay(false);
                        void refreshDetectedGame();
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-xs font-bold text-white transition"
                  >
                    Kural Ekle
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <select
                    value={customGameInputMode}
                    onChange={(e) => setCustomGameInputMode(e.target.value as GameInputModePref)}
                    className="bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-[11px] text-white outline-none"
                    title="Oyun açılınca mikrofon modu"
                  >
                    <option value="auto">İletim: Değiştirme</option>
                    <option value="vad">İletim: Ses Aktivasyonu (VAD)</option>
                    <option value="ptt">İletim: Bas-Konuş (PTT)</option>
                  </select>
                  <select
                    value={customGameDspProfile}
                    onChange={(e) => setCustomGameDspProfile(e.target.value as GameDspProfilePref)}
                    className="bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-[11px] text-white outline-none"
                    title="Oyun açılınca DSP gürültü profili"
                  >
                    <option value="auto">DSP: Değiştirme</option>
                    <option value="studio">DSP: Stüdyo</option>
                    <option value="balanced">DSP: Dengeli</option>
                    <option value="aggressive">DSP: Agresif</option>
                    <option value="keyboard_guard">DSP: Klavye Koruması</option>
                    <option value="voice_isolation">DSP: Ses İzolasyonu</option>
                  </select>
                  <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-black/30 border border-white/10 text-[11px] text-white/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customGameAutoOverlay}
                      onChange={(e) => setCustomGameAutoOverlay(e.target.checked)}
                      className="rounded accent-purple-500"
                    />
                    <span>Overlay Otomatik Aç</span>
                  </label>
                </div>

                {customGameRules.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {customGameRules.map((rule) => (
                      <span
                        key={rule.exe}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/30 text-[11px] text-purple-200"
                      >
                        <span className="font-mono text-white/70">{rule.exe}</span>
                        <span>→</span>
                        <span className="font-semibold">{rule.name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = removeCustomGameRule(customGameRules, rule.exe);
                            setCustomGameRules(next);
                            saveCustomGameRules(next);
                            void refreshDetectedGame();
                          }}
                          className="text-white/50 hover:text-rose-300 ml-0.5"
                          title="Kuralı Sil"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </WorkspaceCard>

          {/* Live Mini Overlay Preview + Position/Opacity */}
          <WorkspaceCard title="Overlay Görünüm, Konum & Saydamlık">
            <div className="space-y-4">
              <div className="relative h-28 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 via-indigo-950/50 to-slate-950 overflow-hidden p-3">
                <div className="text-[10px] text-white/35 uppercase font-semibold tracking-wider">Canlı Önizleme</div>
                <div
                  style={{ opacity: Math.max(0.2, overlayOpacity / 100) }}
                  className={`absolute ${
                    overlayCorner === 'top-left'
                      ? 'top-2 left-2'
                      : overlayCorner === 'top-right'
                      ? 'top-2 right-2'
                      : overlayCorner === 'bottom-left'
                      ? 'bottom-2 left-2'
                      : 'bottom-2 right-2'
                  } ${
                    overlayConfig.size === 'compact' ? 'w-36' : overlayConfig.size === 'wide' ? 'w-56' : 'w-44'
                  } rounded-xl bg-slate-950/65 backdrop-blur-md border border-white/15 p-2 shadow-xl space-y-1`}
                >
                  <div className="flex items-center justify-between text-[9px] text-white/75">
                    <span className="font-bold truncate">🔊 Ses Odası</span>
                    {overlayConfig.showPing && <span className="font-mono text-emerald-300">24ms</span>}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded-md">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span className="truncate">{currentUser?.username || 'Kullanıcı'}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'top-left', label: 'Sol Üst' },
                    { id: 'top-right', label: 'Sağ Üst' },
                    { id: 'bottom-left', label: 'Sol Alt' },
                    { id: 'bottom-right', label: 'Sağ Alt' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOverlayCornerChange(c.id)}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition ${
                      overlayCorner === c.id
                        ? 'bg-indigo-500 text-white border-indigo-400 shadow'
                        : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div>
                <div className="flex justify-between text-xs text-white/70 mb-1.5">
                  <span>Overlay Cam Saydamlığı</span>
                  <span className="font-mono">%{overlayOpacity}</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="w-full accent-indigo-500 cursor-pointer h-1.5 bg-white/10 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'compact', label: 'Kompakt' },
                    { id: 'standard', label: 'Standart' },
                    { id: 'wide', label: 'Geniş' },
                  ] as const
                ).map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => onUpdateOverlayConfig({ size: sz.id })}
                    className={`py-1.5 px-3 rounded-xl border text-xs font-semibold transition ${
                      overlayConfig.size === sz.id
                        ? 'bg-indigo-500 text-white border-indigo-400 shadow'
                        : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    label: 'Yalnızca Konuşanları Göster',
                    desc: 'Sessizdeki kişileri gizler',
                    checked: overlayConfig.onlySpeaking,
                    onToggle: () => onUpdateOverlayConfig({ onlySpeaking: !overlayConfig.onlySpeaking }),
                  },
                  {
                    label: 'Hızlı Kontrol Çubuğu',
                    desc: 'Alt Mikrofon/Kulaklık butonları',
                    checked: overlayConfig.showControls,
                    onToggle: () => onUpdateOverlayConfig({ showControls: !overlayConfig.showControls }),
                  },
                  {
                    label: 'Ping Göstergesi',
                    desc: 'Başlıkta ms gecikmesini gösterir',
                    checked: overlayConfig.showPing,
                    onToggle: () => onUpdateOverlayConfig({ showPing: !overlayConfig.showPing }),
                  },
                  {
                    label: 'Tıklama Geçirgenliği (Ctrl+Shift+O)',
                    desc: 'Oyun içinde fare tıklamalarını geçirir',
                    checked: overlayLocked,
                    onToggle: onToggleOverlayLock,
                  },
                ].map((opt) => (
                  <div
                    key={opt.label}
                    className="p-2.5 rounded-xl bg-black/25 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{opt.label}</div>
                      <div className="text-[10px] text-white/45 truncate">{opt.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={opt.onToggle}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 ${
                        opt.checked ? 'bg-emerald-500' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          opt.checked ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </WorkspaceCard>
        </div>
      )}

      {subTab === 'keybindings' && (
        <div className="space-y-5">
          <WorkspaceCard
            cardId="gaming-ptt"
            highlighted={highlightCardId === 'gaming-ptt'}
            title="Bas-Konuş (Push-to-Talk) & Uygulama Kısayolları"
            icon={<Keyboard className="w-4 h-4 text-indigo-400" />}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-white">Bas-Konuş (Push-to-Talk) Tuşu</div>
                  <div className="text-xs text-white/45">
                    Bas-Konuş modu seçiliyken mikrofonu açmak için basılı tutulacak tuş.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRecordingKey(true);
                    const handler = (e: KeyboardEvent) => {
                      e.preventDefault();
                      setPttKey(e.code);
                      setRecordingKey(false);
                      window.removeEventListener('keydown', handler);
                    };
                    window.addEventListener('keydown', handler);
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-mono font-bold border transition ${
                    recordingKey
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300 animate-pulse'
                      : 'bg-black/40 border-white/15 text-white hover:border-indigo-400'
                  }`}
                >
                  {recordingKey ? 'Tuşa Basın...' : pttKey}
                </button>
              </div>

              <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-white/60">Fare Yan Tuşları</span>
                  <div className="flex items-center gap-1.5">
                    {(['Mouse4', 'Mouse5', 'MouseMiddle'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPttKey(preset)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition ${
                          pttKey === preset
                            ? 'bg-indigo-500 text-white border-indigo-400 shadow'
                            : 'bg-black/30 text-white/65 border-white/10 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs text-white/70 mb-1">
                    <span>{t(language, 'pttReleaseDelay')}</span>
                    <span className="font-mono font-bold text-indigo-300">{pttReleaseDelayMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1500}
                    step={50}
                    value={pttReleaseDelayMs}
                    onChange={(e) => setPttReleaseDelayMs(Number(e.target.value))}
                    className="w-full accent-indigo-500 cursor-pointer h-1.5 bg-white/10 rounded-lg"
                  />
                </div>
              </div>

              {(
                [
                  { key: 'muteShortcut', label: 'Mikrofonu Sessize Al / Aç', desc: 'Ses kanalındayken mikrofon durumunu değiştirir.' },
                  { key: 'deafenShortcut', label: 'Kulaklığı Kapat / Aç (Deafen)', desc: 'Gelen tüm sesleri susturur.' },
                  { key: 'screenShareShortcut', label: 'Ekran Yayınını Başlat / Durdur', desc: 'Yayın ayarlarını açar veya yayını sonlandırır.' },
                ] as const
              ).map((item) => (
                <div key={item.key} className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
                  <div>
                    <div className="text-sm font-semibold text-white">{item.label}</div>
                    <div className="text-xs text-white/45">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRecordingShortcutFor(item.key);
                      const handler = (e: KeyboardEvent) => {
                        e.preventDefault();
                        updateAdvShortcuts({ [item.key]: e.code });
                        setRecordingShortcutFor(null);
                        window.removeEventListener('keydown', handler);
                      };
                      window.addEventListener('keydown', handler);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-mono font-bold border transition ${
                      recordingShortcutFor === item.key
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 animate-pulse'
                        : 'bg-black/40 border-white/15 text-white hover:border-indigo-400'
                    }`}
                  >
                    {recordingShortcutFor === item.key ? 'Tuşa Basın...' : advShortcuts[item.key]}
                  </button>
                </div>
              ))}
            </div>
          </WorkspaceCard>

          <WorkspaceCard
            cardId="gaming-global-hotkeys"
            highlighted={highlightCardId === 'gaming-global-hotkeys'}
            title="Masaüstü Global Kısayolları"
            subtitle="Uygulama arka plandayken bile çalışır (En az bir yardımcı tuş + harf/sayı kombinasyonu girin)."
            headerRight={
              <button
                type="button"
                onClick={() => {
                  setGlobalMuteShortcut('Ctrl+Shift+M');
                  setGlobalDeafenShortcut('Ctrl+Shift+D');
                  setSoundboardShortcut('Ctrl+Shift+B');
                  setInteractiveOverlayShortcut(DEFAULT_INTERACTIVE_OVERLAY_HOTKEY);
                  setRecordingGlobalFor(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-white/70 hover:text-white transition shrink-0"
              >
                Varsayılana Sıfırla
              </button>
            }
          >
            <div className="space-y-2.5 text-xs">
              {(
                [
                  { id: 'mute' as const, label: 'Global Mikrofon Sustur', value: globalMuteShortcut },
                  { id: 'deafen' as const, label: 'Global Sağırlaştır', value: globalDeafenShortcut },
                  { id: 'soundboard' as const, label: 'Global Soundboard Aç/Kapat', value: soundboardShortcut },
                  {
                    id: 'overlayInteractive' as const,
                    label: 'Etkileşimli Oyun İçi Overlay (Steam ile çakışmaz)',
                    value: interactiveOverlayShortcut,
                  },
                ]
              ).map((item) => {
                const isRecording = recordingGlobalFor === item.id;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between bg-black/30 border border-white/[0.06] rounded-xl px-3.5 py-2.5"
                  >
                    <span className="text-white/85 font-medium">{item.label}</span>
                    <button
                      type="button"
                      onClick={() => setRecordingGlobalFor(isRecording ? null : item.id)}
                      className={`px-3 py-1 rounded-lg font-mono font-bold border transition ${
                        isRecording
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300 animate-pulse'
                          : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                      }`}
                    >
                      {isRecording ? 'Kombinasyon Bekleniyor (Esc: İptal)' : item.value}
                    </button>
                  </div>
                );
              })}
            </div>
          </WorkspaceCard>
        </div>
      )}
    </div>
  );
};
