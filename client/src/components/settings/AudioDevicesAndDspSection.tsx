import React from 'react';
import {
  Headphones,
  Keyboard,
  Mic,
  Radio,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import { appToast } from '../../utils/appDialogs';
import { authFetch, resolveBackendBaseUrl } from '../../utils/authFetch';
import { MIC_ECHO_DELAY_OPTIONS } from '../../utils/micEchoTester';
import { NOISE_DSP_PROFILE_CONFIGS, type NoiseDspProfile } from '../../utils/noiseDspProfiles';
import { VOICE_FX_PRESETS, type VoiceFxPreset } from '../../utils/voiceFxChain';
import { isAutoPipEnabled, setAutoPipEnabled } from '../../utils/mobileVoiceBridge';
import { AudioNoiseGatePanel } from './AudioNoiseGatePanel';
import { MicLoopbackTester } from './MicLoopbackTester';

export interface CustomSoundboardEntry {
  id: string;
  name: string;
  dataUrl: string;
}

export interface AudioDevicesAndDspSectionProps {
  activeTab: 'audio' | 'voice_processing';
  language: AppLanguage;
  currentServerHost: string;
  refreshAudioDevices: () => void;
  audioInputDevices: MediaDeviceInfo[];
  audioOutputDevices: MediaDeviceInfo[];
  selectedInputDeviceId: string;
  setSelectedInputDeviceId: (id: string) => void;
  selectedOutputDeviceId: string;
  setSelectedOutputDeviceId: (id: string) => void;
  inputVolume: number;
  setInputVolume: (v: number) => void;
  outputVolume: number;
  setOutputVolume: (v: number) => void;
  inputMode: 'vad' | 'ptt';
  setInputMode: (mode: 'vad' | 'ptt') => void;
  pttKey: string;
  setPttKey: (key: string) => void;
  recordingKey: boolean;
  setRecordingKey: (v: boolean) => void;
  pttReleaseDelayMs: number;
  setPttReleaseDelayMs: (ms: number) => void;
  handleEchoMicTestToggle: () => void;
  isMicTesting: boolean;
  isEchoLoopbackActive: boolean;
  micEchoDelayMs: number;
  toggleMicTest: () => void;
  stopLocalEchoLoopback: () => void;
  setMicEchoDelayMs: (ms: number) => void;
  isSpeaking: boolean;
  micVolumeLevel: number;
  customSoundboard: CustomSoundboardEntry[];
  addCustomSound: (name: string, dataUrl: string) => void;
  removeCustomSound: (id: string) => void;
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

export const AudioDevicesAndDspSection: React.FC<AudioDevicesAndDspSectionProps> = ({
  activeTab,
  language,
  currentServerHost,
  refreshAudioDevices,
  audioInputDevices,
  audioOutputDevices,
  selectedInputDeviceId,
  setSelectedInputDeviceId,
  selectedOutputDeviceId,
  setSelectedOutputDeviceId,
  inputVolume,
  setInputVolume,
  outputVolume,
  setOutputVolume,
  inputMode,
  setInputMode,
  pttKey,
  setPttKey,
  recordingKey,
  setRecordingKey,
  pttReleaseDelayMs,
  setPttReleaseDelayMs,
  handleEchoMicTestToggle,
  isMicTesting,
  isEchoLoopbackActive,
  micEchoDelayMs,
  toggleMicTest,
  stopLocalEchoLoopback,
  setMicEchoDelayMs,
  isSpeaking,
  micVolumeLevel,
  customSoundboard,
  addCustomSound,
  removeCustomSound,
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
}) => {
  if (activeTab === 'audio') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold text-white tracking-tight">Ses Aygıtları &amp; Giriş</h3>
            <p className="text-xs text-white/50 mt-0.5">
              Mikrofon, kulaklık ve giriş hassasiyetini özelleştirin.
            </p>
          </div>
          <button
            onClick={refreshAudioDevices}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition flex items-center gap-1.5 text-xs"
            title="Aygıtları Yenile"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Yenile</span>
          </button>
        </div>

        {/* Hardware Device Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-white/50 uppercase flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-emerald-400" />
              Giriş Aygıtı (Mikrofon)
            </label>
            <select
              value={selectedInputDeviceId}
              onChange={(e) => setSelectedInputDeviceId(e.target.value)}
              className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-2xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              {audioInputDevices.map((device, idx) => (
                <option key={device.deviceId || idx} value={device.deviceId} className="bg-[#1a1b22] text-white">
                  {device.label || `Mikrofon ${idx + 1}`}
                </option>
              ))}
              {audioInputDevices.length === 0 && (
                <option value="" className="bg-[#1a1b22] text-white">Varsayılan Sistem Mikrofonu</option>
              )}
            </select>

            <div className="pt-2 space-y-1">
              <div className="flex justify-between text-[11px] text-white/60">
                <span>Mikrofon Düzeyi</span>
                <span>{inputVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="150"
                value={inputVolume}
                onChange={(e) => setInputVolume(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-white/50 uppercase flex items-center gap-1.5">
              <Headphones className="w-3.5 h-3.5 text-blue-400" />
              Çıkış Aygıtı (Kulaklık / Hoparlör)
            </label>
            <select
              value={selectedOutputDeviceId}
              onChange={(e) => setSelectedOutputDeviceId(e.target.value)}
              className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-2xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              {audioOutputDevices.map((device, idx) => (
                <option key={device.deviceId || idx} value={device.deviceId} className="bg-[#1a1b22] text-white">
                  {device.label || `Hoparlör ${idx + 1}`}
                </option>
              ))}
              {audioOutputDevices.length === 0 && (
                <option value="" className="bg-[#1a1b22] text-white">Varsayılan Sistem Çıkışı</option>
              )}
            </select>

            <div className="pt-2 space-y-1">
              <div className="flex justify-between text-[11px] text-white/60">
                <span>Çıkış Ses Düzeyi</span>
                <span>{outputVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="150"
                value={outputVolume}
                onChange={(e) => setOutputVolume(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>
        </div>

        {/* Input Mode: VAD vs PTT */}
        <div>
          <label className="block text-[11px] font-semibold text-white/40 uppercase mb-2">
            İletim Modu
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setInputMode('vad')}
              className={`p-3.5 rounded-2xl border text-left transition ${
                inputMode === 'vad'
                  ? 'border-blue-400 bg-blue-500/15 text-white shadow-sm'
                  : 'border-white/10 text-white/60 hover:border-white/20'
              }`}
            >
              <div className="font-semibold text-xs flex items-center gap-2 mb-1">
                <Mic className="w-4 h-4 text-emerald-400" />
                Ses Algılama (VAD)
              </div>
              <div className="text-[11px] text-white/40">
                Konuştuğunda sesin otomatik iletilir.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setInputMode('ptt')}
              className={`p-3.5 rounded-2xl border text-left transition ${
                inputMode === 'ptt'
                  ? 'border-blue-400 bg-blue-500/15 text-white shadow-sm'
                  : 'border-white/10 text-white/60 hover:border-white/20'
              }`}
            >
              <div className="font-semibold text-xs flex items-center gap-2 mb-1">
                <Keyboard className="w-4 h-4 text-blue-400" />
                Bas-Konuş (PTT)
              </div>
              <div className="text-[11px] text-white/40">
                Belirlediğin tuşa basılı tutarak konuş.
              </div>
            </button>
          </div>
        </div>

        {/* PTT Key Assignment */}
        {inputMode === 'ptt' && (
          <div className="bg-white/[0.04] p-3.5 rounded-2xl flex items-center justify-between border border-white/10">
            <div>
              <div className="text-xs font-semibold text-white">Bas-Konuş Tuşu</div>
              <div className="text-[11px] text-white/40">Tuşu değiştirmek için butona tıklayıp basılı tutun.</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setRecordingKey(true);
                const handleOnce = (e: KeyboardEvent) => {
                  e.preventDefault();
                  setPttKey(e.key);
                  setRecordingKey(false);
                  window.removeEventListener('keydown', handleOnce);
                };
                window.addEventListener('keydown', handleOnce);
              }}
              className="px-4 py-1.5 bg-white/10 hover:bg-white/20 text-white font-mono text-xs rounded-xl border border-white/15 transition shadow-sm"
            >
              {recordingKey ? 'Bir tuşa basın...' : `Tuş: [${pttKey}]`}
            </button>
          </div>
        )}

        {inputMode === 'ptt' && (
          <div className="bg-white/[0.04] p-3.5 rounded-2xl border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/80">Hızlı Fare Yan Tuşu Ataması</span>
              <div className="flex items-center gap-1.5">
                {(['Mouse4', 'Mouse5', 'MouseMiddle'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPttKey(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition ${
                      pttKey === preset
                        ? 'bg-blue-500 text-white border-blue-400 shadow'
                        : 'bg-black/30 text-white/65 border-white/10 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs text-white/75 mb-1">
                <span>{t(language, 'pttReleaseDelay')}</span>
                <span className="font-mono font-bold text-blue-300">{pttReleaseDelayMs} ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={1500}
                step={50}
                value={pttReleaseDelayMs}
                onChange={(e) => setPttReleaseDelayMs(Number(e.target.value))}
                className="w-full accent-blue-500 cursor-pointer h-1.5 bg-white/10 rounded-lg"
              />
            </div>
          </div>
        )}

        {/* Live Mic Test with Loopback & Echo Delay */}
        <div className="bg-white/[0.04] p-4 rounded-2xl space-y-3 border border-white/10">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white">Mikrofon Testi &amp; Sesimi Dinle</div>
              <div className="text-[11px] text-white/40">Mikrofonunuzun nasıl duyulduğunu anlık veya gecikmeli yankı ile test edin.</div>
            </div>
            <button
              type="button"
              onClick={handleEchoMicTestToggle}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition shadow-md ${
                isMicTesting || isEchoLoopbackActive
                  ? 'bg-red-500 text-white shadow-red-500/30'
                  : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/30'
              }`}
            >
              {isMicTesting || isEchoLoopbackActive ? 'Testi Durdur' : 'Sesimi Dinle'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] text-white/55 font-medium">{t(language, 'echoLoopbackTest')}:</span>
            <div className="flex items-center gap-1.5 bg-black/25 p-1 rounded-xl border border-white/10">
              {MIC_ECHO_DELAY_OPTIONS.map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => {
                    if (ms > 0 && isMicTesting) toggleMicTest();
                    if (ms === 0 && isEchoLoopbackActive) stopLocalEchoLoopback();
                    setMicEchoDelayMs(ms);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition ${
                    micEchoDelayMs === ms
                      ? 'bg-blue-500 text-white shadow'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {ms === 0 ? 'Anlık (0ms)' : ms < 1000 ? `${ms}ms Yankı` : `${(ms / 1000).toFixed(1)}sn Yankı`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="h-2.5 bg-white/10 rounded-full overflow-hidden p-0.5">
              <div
                className={`h-full rounded-full transition-all duration-75 ${
                  isSpeaking ? 'bg-emerald-400' : 'bg-blue-400'
                }`}
                style={{ width: `${micVolumeLevel}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-white/40">
              <span>Sessiz</span>
              <span className={isSpeaking ? 'text-emerald-400 font-bold' : ''}>
                {isSpeaking ? 'SES ALGILANDI (İletiliyor)' : 'Eşik Altı (Sessiz)'}
              </span>
              <span>%100</span>
            </div>
          </div>
        </div>

        {/* Custom Soundboard Sounds */}
        <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Özel Soundboard Sesleri</div>
              <div className="text-xs text-white/40">
                Ses odalarında çalmak için kendi kısa ses efektlerinizi yükleyin (Maks. 500 KB)
              </div>
            </div>
            <label className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 shrink-0 transition">
              <Upload className="w-3.5 h-3.5" />
              <span>Ses Ekle</span>
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 500 * 1024) {
                    appToast('Özel ses dosyası 500 KB boyutunu geçmemelidir.', 'warning');
                    e.target.value = '';
                    return;
                  }
                  const soundName = file.name.replace(/\.[^/.]+$/, '').slice(0, 24) || 'Özel Ses';
                  const reader = new FileReader();
                  reader.onload = async () => {
                    if (typeof reader.result === 'string') {
                      try {
                        const res = await authFetch(currentServerHost, '/api/sounds/upload', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ name: soundName, dataUrl: reader.result }),
                        });
                        const data = await res.json();
                        if (data?.ok && data?.url) {
                          addCustomSound(soundName, `${resolveBackendBaseUrl(currentServerHost)}${data.url}`);
                          return;
                        }
                      } catch {}
                      addCustomSound(soundName, reader.result);
                    }
                  };
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {customSoundboard.length === 0 ? (
            <div className="text-xs text-white/40 py-2">Henüz özel ses yüklenmedi.</div>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {customSoundboard.map((cs) => (
                <div
                  key={cs.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-white/10"
                >
                  <span className="text-xs font-medium text-white truncate">🎵 {cs.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const audio = new Audio(cs.dataUrl);
                        audio.volume = 0.8;
                        audio.play().catch(() => {});
                      }}
                      className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 transition"
                      title="Dinle"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCustomSound(cs.id)}
                      className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 transition"
                      title="Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-bold text-white tracking-tight">Gürültü &amp; Ses İşleme (DSP)</h3>
        <p className="text-xs text-white/50 mt-0.5">
          Arka plan gürültülerini filtreleyin ve ses kalitesini stüdyo seviyesine çıkarın.
        </p>
      </div>

      {/* Ready Audio & Codec Profiles */}
      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
        <div className="text-xs font-semibold text-white">Hazır Ses &amp; Kodek Profilleri</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setNoiseSuppression(true);
              setEchoCancellation(true);
              setAutoGainControl(true);
            }}
            className="p-2.5 rounded-xl bg-black/30 hover:bg-blue-500/20 border border-white/10 hover:border-blue-400/40 text-left transition"
          >
            <div className="text-xs font-bold text-white">🎮 Oyun Modu</div>
            <div className="text-[10px] text-white/50 mt-0.5">Net ses, klavye filtresi açık</div>
          </button>
          <button
            type="button"
            onClick={() => {
              setNoiseSuppression(true);
              setEchoCancellation(true);
              setAutoGainControl(true);
            }}
            className="p-2.5 rounded-xl bg-black/30 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/40 text-left transition"
          >
            <div className="text-xs font-bold text-white">🎙️ Toplantı / Sohbet</div>
            <div className="text-[10px] text-white/50 mt-0.5">Dengeli yankı &amp; AGC kontrolü</div>
          </button>
          <button
            type="button"
            onClick={() => {
              setNoiseSuppression(false);
              setEchoCancellation(false);
              setAutoGainControl(false);
            }}
            className="p-2.5 rounded-xl bg-black/30 hover:bg-purple-500/20 border border-white/10 hover:border-purple-400/40 text-left transition"
          >
            <div className="text-xs font-bold text-white">🎵 Müzik / Stüdyo</div>
            <div className="text-[10px] text-white/50 mt-0.5">Ham ses (DSP filtreleri kapalı)</div>
          </button>
        </div>
      </div>

      {/* Toggles List */}
      <div className="space-y-3">
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              Yapay Zeka Gürültü Engelleme (Noise Suppression)
            </div>
            <div className="text-[11px] text-white/40">
              Klavye tıklamalarını, bilgisayar fanını ve arka plan uğultularını tamamen siler.
            </div>
          </div>
          <div
            onClick={() => setNoiseSuppression(!noiseSuppression)}
            className={`ios-toggle ${noiseSuppression ? 'bg-emerald-500' : 'bg-white/20'}`}
          >
            <div
              className="ios-toggle-dot"
              style={{ transform: noiseSuppression ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </div>
        </div>

        <AudioNoiseGatePanel />

        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <VolumeX className="w-3.5 h-3.5 text-blue-400" />
              Yankı Engelleme (Echo Cancellation)
            </div>
            <div className="text-[11px] text-white/40">
              Hoparlörden çıkan seslerin mikrofonunuza geri dönmesini ve yankı yapmasını önler.
            </div>
          </div>
          <div
            onClick={() => setEchoCancellation(!echoCancellation)}
            className={`ios-toggle ${echoCancellation ? 'bg-blue-500' : 'bg-white/20'}`}
          >
            <div
              className="ios-toggle-dot"
              style={{ transform: echoCancellation ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-indigo-400" />
              Otomatik Kazanç Denetimi (Auto Gain Control)
            </div>
            <div className="text-[11px] text-white/40">
              Kısık veya yüksek sesle konuştuğunuzda ses düzeyinizi otomatik olarak dengeler.
            </div>
          </div>
          <div
            onClick={() => setAutoGainControl(!autoGainControl)}
            className={`ios-toggle ${autoGainControl ? 'bg-indigo-500' : 'bg-white/20'}`}
          >
            <div
              className="ios-toggle-dot"
              style={{ transform: autoGainControl ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Stüdyo DSP Zinciri (80Hz Uğultu Filtresi &amp; Compressor)
            </div>
            <div className="text-[11px] text-white/40">
              Masa/fan uğultusunu keser, ani bağırmalarda patlamayı önler ve gerçek giriş kazancını uygular.
            </div>
          </div>
          <div
            onClick={() => setStudioAudioDsp(!studioAudioDsp)}
            className={`ios-toggle ${studioAudioDsp ? 'bg-amber-500' : 'bg-white/20'}`}
          >
            <div
              className="ios-toggle-dot"
              style={{ transform: studioAudioDsp ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </div>
        </div>

        {/* Real-Time Spectral & Neural RNNoise AI Noise Suppression (AudioWorklet) */}
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Yapay Zekâ / Spektral Gürültü Engelleme (AudioWorklet 48kHz)
              </div>
              <div className="text-[11px] text-white/40">
                Klavye tıklaması, kasa fanı ve sabit oda gürültüsünü ana iş parçacığını yormadan temizler (Stüdyo DSP açıkken aktiftir).
              </div>
            </div>
            <div
              onClick={() => setAiNoiseSuppression(!aiNoiseSuppression)}
              className={`ios-toggle ${aiNoiseSuppression ? 'bg-emerald-500' : 'bg-white/20'}`}
            >
              <div
                className="ios-toggle-dot"
                style={{ transform: aiNoiseSuppression ? 'translateX(20px)' : 'translateX(0)' }}
              />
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
                      active
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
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

        {/* WebAudio Voice FX */}
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
              Gerçek Zamanlı Ses Efekti (WebAudio Voice FX)
            </div>
            <span className="text-[10px] font-mono text-fuchsia-300 uppercase">{voiceFxPreset}</span>
          </div>
          <p className="text-[11px] text-white/45">
            Mikrofon çıkışınıza gerçek zamanlı ekolayzer / radyo / oda akustik efekti uygular.
          </p>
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
                    active
                      ? 'bg-fuchsia-500/25 border-fuchsia-400/60 text-fuchsia-200'
                      : 'bg-white/5 border-white/10 text-white/65 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Low Latency Playout Delay */}
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              Düşük Gecikmeli Ses Tamponu (20 ms)
            </div>
            <div className="text-[11px] text-white/40">
              Gelen ses tamponunu 20 ms seviyesine indirir; ağ dalgalıysa kapatarak kararlılık artırılabilir.
            </div>
          </div>
          <div
            onClick={() => setLowLatencyAudio(!lowLatencyAudio)}
            className={`ios-toggle ${lowLatencyAudio ? 'bg-cyan-500' : 'bg-white/20'}`}
          >
            <div
              className="ios-toggle-dot"
              style={{ transform: lowLatencyAudio ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </div>
        </div>

        {/* Per-Speaker RMS Audio Loudness Normalizer */}
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              Otomatik Ses Düzeyi Dengeleyici (Loudness Normalizer)
            </div>
            <div className="text-[11px] text-white/40">
              Kısık konuşan katılımcıları dengeler, yüksek sesli ani çıkışları yumuşatarak tüm konuşmacıları aynı seviyede tutar.
            </div>
          </div>
          <div
            onClick={() => setGlobalLoudnessNormalize(!globalLoudnessNormalize)}
            className={`ios-toggle ${globalLoudnessNormalize ? 'bg-emerald-500' : 'bg-white/20'}`}
          >
            <div
              className="ios-toggle-dot"
              style={{ transform: globalLoudnessNormalize ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </div>
        </div>

        {/* Audio Ducking Default & Level */}
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-white">
                Audio Ducking (Konuşma Anında Radyo/Müzik Kısma)
              </div>
              <div className="text-[11px] text-white/40">
                Ses odasında biri konuşurken Radyo Botu / YouTube sesini otomatik düşürür.
              </div>
            </div>
            <div
              onClick={() => {
                const next = !duckingEnabled;
                setDuckingEnabled(next);
                try {
                  localStorage.setItem('cakma_ducking_enabled', String(next));
                } catch {}
              }}
              className={`ios-toggle ${duckingEnabled ? 'bg-emerald-500' : 'bg-white/20'}`}
            >
              <div
                className="ios-toggle-dot"
                style={{ transform: duckingEnabled ? 'translateX(20px)' : 'translateX(0)' }}
              />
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
                  try {
                    localStorage.setItem('cakma_ducking_level', String(v));
                  } catch {}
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

      {/* Auto PiP Toggle */}
      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-white">Otomatik Küçük Pencere (PiP)</div>
          <div className="text-xs text-white/55 mt-0.5">
            Android cihazda ekran yayını izlerken uygulamadan çıkıldığında otomatik mini oynatıcıya geçer.
          </div>
        </div>
        <input
          type="checkbox"
          defaultChecked={isAutoPipEnabled()}
          onChange={(e) => setAutoPipEnabled(e.target.checked)}
          className="w-4 h-4 accent-emerald-400 cursor-pointer shrink-0"
        />
      </div>

      {/* Voice Sensitivity Slider */}
      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
        <div className="flex justify-between items-center text-xs">
          <span className="font-semibold text-white">Giriş Hassasiyeti (Eşik Değeri)</span>
          <span className="text-white/60">{inputSensitivity}%</span>
        </div>
        <input
          type="range"
          min="5"
          max="80"
          value={inputSensitivity}
          onChange={(e) => setInputSensitivity(Number(e.target.value))}
          className="w-full"
        />
        <div className="flex justify-between text-[10px] text-white/40">
          <span>Çok Hassas (Fısıltı)</span>
          <span>Dengeli</span>
          <span>Gürültülü Ortam (Sert)</span>
        </div>
      </div>

      {/* TeamSpeak Sound Events */}
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
        <div>
          <div className="text-xs font-bold text-white flex items-center gap-2">
            <span>📢 TeamSpeak Sesli Uyarıları (Sound Events)</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-bold">Klasik TS</span>
          </div>
          <p className="text-[11px] text-white/50 mt-0.5">
            Odaya biri girdiğinde/çıktığında ve mikrofon susturulduğunda sesli uyarı çal.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTsSoundEffectsEnabled(!tsSoundEffectsEnabled)}
          className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${
            tsSoundEffectsEnabled ? 'bg-amber-500' : 'bg-white/10'
          }`}
        >
          <div
            className={`w-5 h-5 rounded-full bg-white transition-transform ${
              tsSoundEffectsEnabled ? 'translate-x-6' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Desktop Push Notifications */}
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
        <div>
          <div className="text-xs font-bold text-white flex items-center gap-2">
            <span>🔔 Masaüstü Bildirimleri (Push Notifications)</span>
          </div>
          <p className="text-[11px] text-white/50 mt-0.5">
            Birisi sizden bahsettiğinde (@etiket) veya özel mesaj attığında masaüstünde bildirim göster.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDesktopNotificationsEnabled(!desktopNotificationsEnabled)}
          className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${
            desktopNotificationsEnabled ? 'bg-blue-500' : 'bg-white/10'
          }`}
        >
          <div
            className={`w-5 h-5 rounded-full bg-white transition-transform ${
              desktopNotificationsEnabled ? 'translate-x-6' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </div>
  );
};
