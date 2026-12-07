import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Globe,
  HelpCircle,
  Lock,
  Minus,
  Plus,
  Server,
  Share2,
  Users,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react';
import type {
  ScreenShareConnectionMode,
  ScreenSharePreset,
  ScreenSharePrivacy,
  ScreenShareSettings,
} from '../../types';

const PRESETS: { id: ScreenSharePreset; label: string }[] = [
  { id: '360', label: '360p' },
  { id: '480', label: '480p' },
  { id: '720', label: '720p' },
  { id: '1080', label: '1080p' },
  { id: '1440', label: '1440p' },
  { id: 'source', label: 'Kaynak' },
  { id: 'presentation', label: 'Sunum' },
];

const RESOLUTIONS: { id: ScreenShareSettings['resolution']; label: string }[] = [
  { id: '360', label: '360p' },
  { id: '480', label: '480p' },
  { id: '720', label: '720p' },
  { id: '1080', label: '1080p' },
  { id: '1440', label: '1440p' },
  { id: 'source', label: 'Kaynak' },
];

const AUDIO_BITRATES: (64 | 96 | 128 | 192 | 256 | 320)[] = [64, 96, 128, 192, 256, 320];

const PRIVACY_CHOICES: { id: ScreenSharePrivacy; label: string; icon: LucideIcon }[] = [
  { id: 'public', label: 'Herkese Açık', icon: Globe },
  { id: 'contacts', label: 'Arkadaşlar', icon: Users },
  { id: 'private', label: 'Özel', icon: Lock },
];

const CONNECTION_MODES: { id: ScreenShareConnectionMode; label: string; icon: LucideIcon }[] = [
  { id: 'p2p', label: 'Doğrudan (P2P)', icon: Share2 },
  { id: 'server', label: 'Sunucu', icon: Server },
];

export interface GoLiveSettingsPanelProps {
  settings: ScreenShareSettings;
  errorMsg: string | null;
  showAdvanced: boolean;
  setShowAdvanced: (v: boolean) => void;
  audioCaps: { process_loopback_supported: boolean; os_platform: string; backend: string } | null;
  displaySupportsHdr: boolean;
  isStarting: boolean;
  updateSettings: (patch: Partial<ScreenShareSettings>) => void;
  onPresetChange: (preset: ScreenSharePreset) => void;
  onCancel: () => void;
  onStartBroadcast: () => Promise<void>;
}

export const GoLiveSettingsPanel: React.FC<GoLiveSettingsPanelProps> = ({
  settings,
  errorMsg,
  showAdvanced,
  setShowAdvanced,
  audioCaps,
  displaySupportsHdr,
  isStarting,
  updateSettings,
  onPresetChange,
  onCancel,
  onStartBroadcast,
}) => {
  return (
    <div className="lg:col-span-5 flex flex-col min-h-0 overflow-hidden">
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {errorMsg && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Temel Ayarlar</h3>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300 shrink-0" title="Çözünürlük, FPS ve bit hızını tek tıkla kullanım senaryonuza göre ayarlar.">
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
              <span>Hazır Profil</span>
            </div>
            <div className="flex flex-wrap items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onPresetChange(p.id)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition ${
                    settings.preset === p.id ? 'bg-blue-600 text-white shadow' : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300" title="Paylaşılan pencere veya sistem sesinin izleyicilere iletilmesini sağlar.">
                <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                <span>Uygulama / Sistem Sesi</span>
              </div>
              <button
                type="button"
                onClick={() => updateSettings({ audioEnabled: !settings.audioEnabled })}
                className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${
                  settings.audioEnabled ? 'bg-emerald-500' : 'bg-slate-600'
                }`}
                title={settings.audioEnabled ? 'Yayın Sesi Açık' : 'Yayın Sesi Kapalı'}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${settings.audioEnabled ? 'translate-x-5' : 'translate-x-1'}`} />
              </button>
            </div>

            <div className={`rounded-xl border border-white/10 bg-[#121a2d] p-3 space-y-2 transition-opacity ${settings.audioEnabled ? 'opacity-100' : 'opacity-45 pointer-events-none'}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  {settings.masterVolume > 0 && settings.audioEnabled ? <Volume2 className="w-4 h-4 text-blue-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                  <span>Ana Ses Seviyesi</span>
                </div>
                <div className="flex items-center gap-2.5 flex-1 max-w-[230px]">
                  <span className="text-[11px] font-mono text-slate-300 w-9 text-right">{settings.masterVolume}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={settings.masterVolume}
                    onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
                    className="w-full accent-blue-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-white">Yalnızca Seçili Pencere/Oyun Sesi (WASAPI)</span>
                    {audioCaps?.process_loopback_supported && settings.appAudioOnly && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-[9px] font-bold text-emerald-300">
                        {audioCaps.backend} Hazır
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Sistem genelindeki sesler yerine mümkün olduğunda yalnızca seçili pencerenin sesini yakalar.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updateSettings({ appAudioOnly: !settings.appAudioOnly })}
                  className={`w-9 h-5 rounded-full transition-colors relative shrink-0 ${settings.appAudioOnly ? 'bg-emerald-500' : 'bg-white/15'}`}
                >
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${settings.appAudioOnly ? 'left-4' : 'left-0.5'}`} />
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Ses ekosu/gürültü filtresi kapalı olarak ham stüdyo kalitesinde aktarılır ve Ana Ses Seviyesi ile dengelenir.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300" title="Yayını kimlerin izleyebileceğini belirler.">
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
              <span>Gizlilik</span>
            </div>
            <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
              {PRIVACY_CHOICES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateSettings({ privacy: id })}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md transition ${
                    settings.privacy === id ? 'bg-blue-600 text-white shadow' : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300 transition"
          >
            <span>Gelişmiş Ayarlar</span>
            {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showAdvanced && (
            <div className="mt-2 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-300" title="Yayının video çözünürlüğünü belirler. Kaynak seçeneği monitörünüzün doğal çözünürlüğünü kullanır.">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                  <span>Çözünürlük</span>
                </div>
                <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                  {RESOLUTIONS.map((r) => (
                    <button key={r.id} type="button" onClick={() => updateSettings({ resolution: r.id })} className={`px-2 py-1 text-[11px] font-medium rounded-md transition ${settings.resolution === r.id ? 'bg-blue-600 text-white shadow' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}>
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-300" title="Oyunlar için 60 FPS, masaüstü ve sunumlar için 30 FPS veya 5 FPS önerilir.">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                  <span>Kare Hızı (FPS)</span>
                </div>
                <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                  {([5, 30, 60] as const).map((fps) => (
                    <button key={fps} type="button" onClick={() => updateSettings({ fps })} className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition ${settings.fps === fps ? 'bg-blue-600 text-white shadow' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}>
                      {fps}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-300" title="Yüksek bit hızı görüntüyü netleştirir ancak daha fazla yükleme (upload) hızı gerektirir.">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                  <span>Video Bit Hızı</span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => updateSettings({ bitrateKbps: Math.max(500, settings.bitrateKbps - 500) })} className="w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/30 text-red-400 flex items-center justify-center transition">
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={500}
                    max={25000}
                    step={500}
                    value={settings.bitrateKbps}
                    onChange={(e) => updateSettings({ bitrateKbps: Math.min(25000, Math.max(500, Number(e.target.value) || 500)) })}
                    className="w-20 rounded-full bg-[#161f33] border border-white/10 px-2.5 py-1 text-center text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">Kbps</span>
                  <button type="button" onClick={() => updateSettings({ bitrateKbps: Math.min(25000, settings.bitrateKbps + 500) })} className="w-6 h-6 rounded-full bg-white/10 hover:bg-emerald-500/30 text-emerald-400 flex items-center justify-center transition">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-300" title="Yayın sesinin kalitesini belirler. Müzik ve oyunlar için 192-320 Kbps önerilir.">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                  <span>Ses Bit Hızı (Kbps)</span>
                </div>
                <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                  {AUDIO_BITRATES.map((ab) => (
                    <button key={ab} type="button" onClick={() => updateSettings({ audioBitrateKbps: ab })} className={`px-2 py-1 text-[11px] font-medium rounded-md transition ${settings.audioBitrateKbps === ab ? 'bg-blue-600 text-white shadow' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}>
                      {ab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#161f33]/80 border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-500 to-rose-500 text-[10px] font-black text-white tracking-wider">HDR</span>
                    <div>
                      <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                        <span>HDR Yayın Modu (10-bit AV1 / VP9)</span>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${displaySupportsHdr ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/10 text-slate-400'}`}>
                          {displaySupportsHdr ? 'HDR Ekran Algılandı' : 'SDR Ekran'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400">10-bit destekli AV1/VP9 codec önceliği ve yüksek bitrate (≥18 Mbps) kullanır.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextHdr = !settings.hdrEnabled;
                      updateSettings({ hdrEnabled: nextHdr, bitrateKbps: nextHdr ? Math.max(settings.bitrateKbps, 18000) : settings.bitrateKbps });
                    }}
                    className={`w-10 h-5 rounded-full transition-colors relative shrink-0 ${settings.hdrEnabled ? 'bg-amber-500' : 'bg-white/15'}`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${settings.hdrEnabled ? 'left-5' : 'left-0.5'}`} />
                  </button>
                </div>
                {settings.hdrEnabled && (
                  <p className="text-[10px] text-amber-300/85 leading-relaxed">
                    Not: WebRTC codec tercihi AV1/VP9 10-bit olarak ayarlanır; Windows/WebView2 ekran yakalamanın donanımsal HDR metadata geçişi ekran sürücüsü ve tarayıcı motoruna bağlıdır.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-300" title="Aynı anda yayını izleyebilecek maksimum kişi sayısı (0 = Sınırsız).">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                  <span>İzleyici Sınırı <span className="text-[10px] text-slate-500">(0 = Sınırsız)</span></span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => updateSettings({ viewerLimit: Math.max(0, settings.viewerLimit - 1) })} className="w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/30 text-red-400 flex items-center justify-center transition">
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.viewerLimit}
                    onChange={(e) => updateSettings({ viewerLimit: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                    className="w-16 rounded-full bg-[#161f33] border border-white/10 px-2.5 py-1 text-center text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                  <button type="button" onClick={() => updateSettings({ viewerLimit: Math.min(100, settings.viewerLimit + 1) })} className="w-6 h-6 rounded-full bg-white/10 hover:bg-emerald-500/30 text-emerald-400 flex items-center justify-center transition">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-300" title="Doğrudan (P2P) en düşük gecikmeyi sunar; Sunucu modu kalabalık odalarda daha kararlıdır.">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                  <span>Bağlantı Modu</span>
                </div>
                <div className="flex items-center rounded-lg bg-[#161f33] p-0.5 border border-white/5">
                  {CONNECTION_MODES.map(({ id, label, icon: Icon }) => (
                    <button key={id} type="button" onClick={() => updateSettings({ connectionMode: id })} className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md transition ${settings.connectionMode === id ? 'bg-blue-600 text-white shadow' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}>
                      <Icon className="w-3 h-3" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between px-5 py-3.5 border-t border-white/10 bg-[#070b14]/90 shrink-0">
        <button type="button" onClick={onCancel} className="text-xs font-semibold text-white/75 hover:text-white px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 transition">
          Geri
        </button>
        <button type="button" onClick={() => void onStartBroadcast()} disabled={isStarting} className="rounded-xl bg-gradient-to-r from-indigo-500 to-blue-600 hover:brightness-110 disabled:opacity-50 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-indigo-500/25 transition">
          {isStarting ? 'Başlatılıyor...' : 'Yayını Başlat'}
        </button>
      </div>
    </div>
  );
};
