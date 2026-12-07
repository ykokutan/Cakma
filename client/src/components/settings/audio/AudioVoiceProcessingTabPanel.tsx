import React from 'react';
import { Radio, Sliders, Sparkles, VolumeX } from 'lucide-react';
import { NOISE_DSP_PROFILE_CONFIGS, type NoiseDspProfile } from '../../../utils/noiseDspProfiles';
import { VOICE_FX_PRESETS, type VoiceFxPreset } from '../../../utils/voiceFxChain';
import { isAutoPipEnabled, setAutoPipEnabled } from '../../../utils/mobileVoiceBridge';
import { AudioNoiseGatePanel } from '../AudioNoiseGatePanel';
import { MicLoopbackTester } from '../MicLoopbackTester';

export interface AudioVoiceProcessingTabPanelProps {
  selectedInputDeviceId: string;
  noiseSuppression: boolean;
  setNoiseSuppression: (v: boolean) => void;
  echoCancellation: boolean;
  setEchoCancellation: (v: boolean) => void;
  autoGainControl: boolean;
  setAutoGainControl: (v: boolean) => void;
  studioAudioDsp: boolean;
  setStudioAudioDsp: (v: boolean) => void;
  aiNoiseSuppression: boolean;
  setAiNoiseSuppression: (v: boolean) => void;
  noiseProfile: NoiseDspProfile;
  setNoiseProfile: (profile: NoiseDspProfile) => void;
  voiceFxPreset: VoiceFxPreset;
  setVoiceFxPreset: (preset: VoiceFxPreset) => Promise<void> | void;
  lowLatencyAudio: boolean;
  setLowLatencyAudio: (v: boolean) => void;
  globalLoudnessNormalize: boolean;
  setGlobalLoudnessNormalize: (v: boolean) => void;
  duckingEnabled: boolean;
  setDuckingEnabled: (v: boolean) => void;
  duckingLevel: number;
  setDuckingLevel: (v: number) => void;
  inputSensitivity: number;
  setInputSensitivity: (v: number) => void;
  tsSoundEffectsEnabled: boolean;
  setTsSoundEffectsEnabled: (v: boolean) => void;
  desktopNotificationsEnabled: boolean;
  setDesktopNotificationsEnabled: (v: boolean) => void;
}

export const AudioVoiceProcessingTabPanel: React.FC<AudioVoiceProcessingTabPanelProps> = ({
  selectedInputDeviceId,
  noiseSuppression,
  setNoiseSuppression,
  echoCancellation,
  setEchoCancellation,
  autoGainControl,
  setAutoGainControl,
  studioAudioDsp,
  setStudioAudioDsp,
  aiNoiseSuppression,
  setAiNoiseSuppression,
  noiseProfile,
  setNoiseProfile,
  voiceFxPreset,
  setVoiceFxPreset,
  lowLatencyAudio,
  setLowLatencyAudio,
  globalLoudnessNormalize,
  setGlobalLoudnessNormalize,
  duckingEnabled,
  setDuckingEnabled,
  duckingLevel,
  setDuckingLevel,
  inputSensitivity,
  setInputSensitivity,
  tsSoundEffectsEnabled,
  setTsSoundEffectsEnabled,
  desktopNotificationsEnabled,
  setDesktopNotificationsEnabled,
}) => (
  <div className="space-y-6">
    <div>
      <h3 className="text-xl font-bold text-white tracking-tight">Gürültü &amp; Ses İşleme (DSP)</h3>
      <p className="text-xs text-white/50 mt-0.5">Arka plan gürültülerini filtreleyin ve ses kalitesini stüdyo seviyesine çıkarın.</p>
    </div>

    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
      <div className="text-xs font-semibold text-white">Hazır Ses &amp; Kodek Profilleri</div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => { setNoiseSuppression(true); setEchoCancellation(true); setAutoGainControl(true); }}
          className="p-2.5 rounded-xl bg-black/30 hover:bg-blue-500/20 border border-white/10 hover:border-blue-400/40 text-left transition"
        >
          <div className="text-xs font-bold text-white">🎮 Oyun Modu</div>
          <div className="text-[10px] text-white/50 mt-0.5">Net ses, klavye filtresi açık</div>
        </button>
        <button
          type="button"
          onClick={() => { setNoiseSuppression(true); setEchoCancellation(true); setAutoGainControl(true); }}
          className="p-2.5 rounded-xl bg-black/30 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/40 text-left transition"
        >
          <div className="text-xs font-bold text-white">🎙️ Toplantı / Sohbet</div>
          <div className="text-[10px] text-white/50 mt-0.5">Dengeli yankı &amp; AGC kontrolü</div>
        </button>
        <button
          type="button"
          onClick={() => { setNoiseSuppression(false); setEchoCancellation(false); setAutoGainControl(false); }}
          className="p-2.5 rounded-xl bg-black/30 hover:bg-purple-500/20 border border-white/10 hover:border-purple-400/40 text-left transition"
        >
          <div className="text-xs font-bold text-white">🎵 Müzik / Stüdyo</div>
          <div className="text-[10px] text-white/50 mt-0.5">Ham ses (DSP filtreleri kapalı)</div>
        </button>
      </div>
    </div>

    <div className="space-y-3">
      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            Yapay Zeka Gürültü Engelleme (Noise Suppression)
          </div>
          <div className="text-[11px] text-white/40">Klavye tıklamalarını, bilgisayar fanını ve arka plan uğultularını tamamen siler.</div>
        </div>
        <div onClick={() => setNoiseSuppression(!noiseSuppression)} className={`ios-toggle ${noiseSuppression ? 'bg-emerald-500' : 'bg-white/20'}`}>
          <div className="ios-toggle-dot" style={{ transform: noiseSuppression ? 'translateX(20px)' : 'translateX(0)' }} />
        </div>
      </div>

      <AudioNoiseGatePanel />

      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <VolumeX className="w-3.5 h-3.5 text-blue-400" />
            Yankı Engelleme (Echo Cancellation)
          </div>
          <div className="text-[11px] text-white/40">Hoparlörden çıkan seslerin mikrofonunuza geri dönmesini ve yankı yapmasını önler.</div>
        </div>
        <div onClick={() => setEchoCancellation(!echoCancellation)} className={`ios-toggle ${echoCancellation ? 'bg-blue-500' : 'bg-white/20'}`}>
          <div className="ios-toggle-dot" style={{ transform: echoCancellation ? 'translateX(20px)' : 'translateX(0)' }} />
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-indigo-400" />
            Otomatik Kazanç Denetimi (Auto Gain Control)
          </div>
          <div className="text-[11px] text-white/40">Kısık veya yüksek sesle konuştuğunuzda ses düzeyinizi otomatik olarak dengeler.</div>
        </div>
        <div onClick={() => setAutoGainControl(!autoGainControl)} className={`ios-toggle ${autoGainControl ? 'bg-indigo-500' : 'bg-white/20'}`}>
          <div className="ios-toggle-dot" style={{ transform: autoGainControl ? 'translateX(20px)' : 'translateX(0)' }} />
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Stüdyo DSP Zinciri (80Hz Uğultu Filtresi &amp; Compressor)
          </div>
          <div className="text-[11px] text-white/40">Masa/fan uğultusunu keser, ani bağırmalarda patlamayı önler ve gerçek giriş kazancını uygular.</div>
        </div>
        <div onClick={() => setStudioAudioDsp(!studioAudioDsp)} className={`ios-toggle ${studioAudioDsp ? 'bg-amber-500' : 'bg-white/20'}`}>
          <div className="ios-toggle-dot" style={{ transform: studioAudioDsp ? 'translateX(20px)' : 'translateX(0)' }} />
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              Yapay Zekâ / Spektral Gürültü Engelleme (AudioWorklet 48kHz)
            </div>
            <div className="text-[11px] text-white/40">Klavye tıklaması, kasa fanı ve sabit oda gürültüsünü ana iş parçacığını yormadan temizler (Stüdyo DSP açıkken aktiftir).</div>
          </div>
          <div onClick={() => setAiNoiseSuppression(!aiNoiseSuppression)} className={`ios-toggle ${aiNoiseSuppression ? 'bg-emerald-500' : 'bg-white/20'}`}>
            <div className="ios-toggle-dot" style={{ transform: aiNoiseSuppression ? 'translateX(20px)' : 'translateX(0)' }} />
          </div>
        </div>
        {aiNoiseSuppression && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
            <span className="text-[11px] text-white/55 mr-1">Aktif Profil:</span>
            {(Object.keys(NOISE_DSP_PROFILE_CONFIGS) as NoiseDspProfile[]).map((pid) => {
              const cfg = NOISE_DSP_PROFILE_CONFIGS[pid];
              const active = noiseProfile === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setNoiseProfile(pid)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                    active ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                  }`}
                  title={cfg.description}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
            Gerçek Zamanlı Ses Efekti (WebAudio Voice FX)
          </div>
          <span className="text-[10px] font-mono text-fuchsia-300 uppercase">{voiceFxPreset}</span>
        </div>
        <p className="text-[11px] text-white/45">Mikrofon çıkışınıza gerçek zamanlı ekolayzer / radyo / oda akustik efekti uygular.</p>
        <div className="flex flex-wrap gap-1.5">
          {VOICE_FX_PRESETS.map((preset) => {
            const active = voiceFxPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => void setVoiceFxPreset(preset.id)}
                title={preset.description}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
                  active ? 'bg-fuchsia-500/25 border-fuchsia-400/60 text-fuchsia-200' : 'bg-white/5 border-white/10 text-white/65 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-cyan-400" />
            Düşük Gecikmeli Ses Tamponu (20 ms)
          </div>
          <div className="text-[11px] text-white/40">Gelen ses tamponunu 20 ms seviyesine indirir; ağ dalgalıysa kapatarak kararlılık artırılabilir.</div>
        </div>
        <div onClick={() => setLowLatencyAudio(!lowLatencyAudio)} className={`ios-toggle ${lowLatencyAudio ? 'bg-cyan-500' : 'bg-white/20'}`}>
          <div className="ios-toggle-dot" style={{ transform: lowLatencyAudio ? 'translateX(20px)' : 'translateX(0)' }} />
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-emerald-400" />
            Otomatik Ses Düzeyi Dengeleyici (Loudness Normalizer)
          </div>
          <div className="text-[11px] text-white/40">Kısık konuşan katılımcıları dengeler, yüksek sesli ani çıkışları yumuşatarak tüm konuşmacıları aynı seviyede tutar.</div>
        </div>
        <div onClick={() => setGlobalLoudnessNormalize(!globalLoudnessNormalize)} className={`ios-toggle ${globalLoudnessNormalize ? 'bg-emerald-500' : 'bg-white/20'}`}>
          <div className="ios-toggle-dot" style={{ transform: globalLoudnessNormalize ? 'translateX(20px)' : 'translateX(0)' }} />
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white">Audio Ducking (Konuşma Anında Radyo/Müzik Kısma)</div>
            <div className="text-[11px] text-white/40">Ses odasında biri konuşurken Radyo Botu / YouTube sesini otomatik düşürür.</div>
          </div>
          <div
            onClick={() => {
              const next = !duckingEnabled;
              setDuckingEnabled(next);
              try { localStorage.setItem('cakma_ducking_enabled', String(next)); } catch { /* ignore */ }
            }}
            className={`ios-toggle ${duckingEnabled ? 'bg-emerald-500' : 'bg-white/20'}`}
          >
            <div className="ios-toggle-dot" style={{ transform: duckingEnabled ? 'translateX(20px)' : 'translateX(0)' }} />
          </div>
        </div>
        {duckingEnabled && (
          <div className="space-y-1 pt-1 border-t border-white/5">
            <div className="flex justify-between text-[11px] text-white/70">
              <span>Kısma Seviyesi</span>
              <span className="font-mono font-semibold text-emerald-300">%{duckingLevel}</span>
            </div>
            <input
              type="range"
              min={10}
              max={70}
              step={5}
              value={duckingLevel}
              onChange={(e) => {
                const v = Number(e.target.value);
                setDuckingLevel(v);
                try { localStorage.setItem('cakma_ducking_level', String(v)); } catch { /* ignore */ }
              }}
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>
        )}
      </div>
    </div>

    <MicLoopbackTester
      selectedInputDeviceId={selectedInputDeviceId}
      noiseSuppression={noiseSuppression}
      echoCancellation={echoCancellation}
      autoGainControl={autoGainControl}
    />

    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3">
      <div>
        <div className="text-sm font-semibold text-white">Otomatik Küçük Pencere (PiP)</div>
        <div className="text-xs text-white/55 mt-0.5">Android cihazda ekran yayını izlerken uygulamadan çıkıldığında otomatik mini oynatıcıya geçer.</div>
      </div>
      <input type="checkbox" defaultChecked={isAutoPipEnabled()} onChange={(e) => setAutoPipEnabled(e.target.checked)} className="w-4 h-4 accent-emerald-400 cursor-pointer shrink-0" />
    </div>

    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
      <div className="flex justify-between items-center text-xs">
        <span className="font-semibold text-white">Giriş Hassasiyeti (Eşik Değeri)</span>
        <span className="text-white/60">{inputSensitivity}%</span>
      </div>
      <input type="range" min="5" max="80" value={inputSensitivity} onChange={(e) => setInputSensitivity(Number(e.target.value))} className="w-full" />
      <div className="flex justify-between text-[10px] text-white/40">
        <span>Çok Hassas (Fısıltı)</span>
        <span>Dengeli</span>
        <span>Gürültülü Ortam (Sert)</span>
      </div>
    </div>

    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
      <div>
        <div className="text-xs font-bold text-white flex items-center gap-2">
          <span>📢 TeamSpeak Sesli Uyarıları (Sound Events)</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-bold">Klasik TS</span>
        </div>
        <p className="text-[11px] text-white/50 mt-0.5">Odaya biri girdiğinde/çıktığında ve mikrofon susturulduğunda sesli uyarı çal.</p>
      </div>
      <button type="button" onClick={() => setTsSoundEffectsEnabled(!tsSoundEffectsEnabled)} className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${tsSoundEffectsEnabled ? 'bg-amber-500' : 'bg-white/10'}`}>
        <div className={`w-5 h-5 rounded-full bg-white transition-transform ${tsSoundEffectsEnabled ? 'translate-x-6' : 'translate-x-0'}`} />
      </button>
    </div>

    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
      <div>
        <div className="text-xs font-bold text-white flex items-center gap-2">
          <span>🔔 Masaüstü Bildirimleri (Push Notifications)</span>
        </div>
        <p className="text-[11px] text-white/50 mt-0.5">Birisi sizden bahsettiğinde (@etiket) veya özel mesaj attığında masaüstünde bildirim göster.</p>
      </div>
      <button type="button" onClick={() => setDesktopNotificationsEnabled(!desktopNotificationsEnabled)} className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${desktopNotificationsEnabled ? 'bg-blue-500' : 'bg-white/10'}`}>
        <div className={`w-5 h-5 rounded-full bg-white transition-transform ${desktopNotificationsEnabled ? 'translate-x-6' : 'translate-x-0'}`} />
      </button>
    </div>
  </div>
);
