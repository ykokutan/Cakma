import React from 'react';
import { Headphones, Keyboard, Mic, RefreshCw, Trash2, Upload, Volume2 } from 'lucide-react';
import { t, type AppLanguage } from '../../../utils/i18n';
import { appToast } from '../../../utils/appDialogs';
import { authFetch, resolveBackendBaseUrl } from '../../../utils/authFetch';
import { MIC_ECHO_DELAY_OPTIONS } from '../../../utils/micEchoTester';
import type { CustomSoundboardEntry } from '../AudioDevicesAndDspSection';

export interface AudioDevicesTabPanelProps {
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
}

export const AudioDevicesTabPanel: React.FC<AudioDevicesTabPanelProps> = ({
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
}) => (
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

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="space-y-1.5">
        <label htmlFor="audio-input-device" className="text-[11px] font-semibold text-white/50 uppercase flex items-center gap-1.5">
          <Mic className="w-3.5 h-3.5 text-emerald-400" />
          Giriş Aygıtı (Mikrofon)
        </label>
        <select
          id="audio-input-device"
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
            aria-label="Mikrofon Düzeyi"
            value={inputVolume}
            onChange={(e) => setInputVolume(Number(e.target.value))}
            className="w-full"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="audio-output-device" className="text-[11px] font-semibold text-white/50 uppercase flex items-center gap-1.5">
          <Headphones className="w-3.5 h-3.5 text-blue-400" />
          Çıkış Aygıtı (Kulaklık / Hoparlör)
        </label>
        <select
          id="audio-output-device"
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
            aria-label="Çıkış Ses Düzeyi"
            value={outputVolume}
            onChange={(e) => setOutputVolume(Number(e.target.value))}
            className="w-full"
          />
        </div>
      </div>
    </div>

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
          <div className="text-[11px] text-white/40">Konuştuğunda sesin otomatik iletilir.</div>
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
          <div className="text-[11px] text-white/40">Belirlediğin tuşa basılı tutarak konuş.</div>
        </button>
      </div>
    </div>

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
                    ? 'bg-blue-600 text-white border-blue-400 shadow'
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
            aria-label={t(language, 'pttReleaseDelay')}
            value={pttReleaseDelayMs}
            onChange={(e) => setPttReleaseDelayMs(Number(e.target.value))}
            className="w-full accent-blue-500 cursor-pointer h-1.5 bg-white/10 rounded-lg"
          />
        </div>
      </div>
    )}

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
              ? 'bg-red-600 text-white shadow-red-500/30'
              : 'bg-emerald-700 hover:bg-emerald-600 text-white shadow-emerald-500/30'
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
                micEchoDelayMs === ms ? 'bg-blue-600 text-white shadow' : 'text-white/65 hover:text-white'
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
            className={`h-full rounded-full transition-all duration-75 ${isSpeaking ? 'bg-emerald-400' : 'bg-blue-400'}`}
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

    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-white">Özel Soundboard Sesleri</div>
          <div className="text-xs text-white/40">Ses odalarında çalmak için kendi kısa ses efektlerinizi yükleyin (Maks. 500 KB)</div>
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
                  } catch {
                    // Fallback to dataUrl when upload API fails
                  }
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
            <div key={cs.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-white/10">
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
