import React, { useState } from 'react';
import { Camera, Cpu, Image as ImageIcon, MonitorPlay, RotateCcw } from 'lucide-react';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';
import {
  CUSTOM_BG_STORAGE_KEY,
  loadSavedCustomBgImage,
  type VirtualBgMode,
} from '../../utils/cameraBlur';

export interface VideoAdvancedSettings {
  useOpenH264: boolean;
  hardwareAcceleration: boolean;
  preferredCodec: 'auto' | 'AV1' | 'H264' | 'VP9' | 'VP8';
  av1Backend: string;
  h264Backend: string;
  vp9Backend: string;
  vp8Backend: string;
  cameraResolution: '480p' | '720p' | '1080p';
  cameraFps: 15 | 30 | 60;
}

export interface SettingsVideoTabProps {
  advSettings: VideoAdvancedSettings;
  updateAdv: (patch: Partial<VideoAdvancedSettings>) => void;
  defaultStreamHdr: boolean;
  onToggleDefaultStreamHdr: () => void;
  defaultViewerQuality: string;
  onChangeDefaultViewerQuality: (q: string) => void;
  defaultStreamVolume: number;
  onChangeDefaultStreamVolume: (vol: number) => void;
  isCameraTesting: boolean;
  onToggleCameraTest: () => void;
  cameraVideoRef: React.RefObject<HTMLVideoElement | null>;
  onResetVideoDefaults: () => void;
  highlightCardId?: string | null;
  webcamBgMode?: VirtualBgMode;
  onChangeWebcamBgMode?: (mode: VirtualBgMode) => void;
}

export const SettingsVideoTab: React.FC<SettingsVideoTabProps> = ({
  advSettings,
  updateAdv,
  defaultStreamHdr,
  onToggleDefaultStreamHdr,
  defaultViewerQuality,
  onChangeDefaultViewerQuality,
  defaultStreamVolume,
  onChangeDefaultStreamVolume,
  isCameraTesting,
  onToggleCameraTest,
  cameraVideoRef,
  onResetVideoDefaults,
  highlightCardId,
  webcamBgMode = 'none',
  onChangeWebcamBgMode,
}) => {
  const [customBgPreview, setCustomBgPreview] = useState<string | null>(() => loadSavedCustomBgImage());

  const handleUploadCustomBg = (file: File | undefined) => {
    if (!file || file.size > 1_500_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
      try {
        localStorage.setItem(CUSTOM_BG_STORAGE_KEY, dataUrl);
      } catch {}
      setCustomBgPreview(dataUrl);
      onChangeWebcamBgMode?.('custom-image');
    };
    reader.readAsDataURL(file);
  };
  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="Video & Donanım Hızlandırma"
        description="Video codec tercihlerini, GPU donanım hızlandırmayı, HDR yayın modunu ve kamera kalitesini yapılandırın."
        rightSlot={
          <button
            type="button"
            onClick={onResetVideoDefaults}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white/75 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılana Sıfırla</span>
          </button>
        }
      />

      <WorkspaceCard
        cardId="video-codecs"
        highlighted={highlightCardId === 'video-codecs'}
        title="Hardware Acceleration & Codec Motorları"
        icon={<Cpu className="w-4 h-4 text-sky-400" />}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Cisco OpenH264 Kullan</div>
              <div className="text-xs text-white/45">H.264 video kodlama ve çözme için OpenH264 desteğini etkinleştirir.</div>
            </div>
            <button
              type="button"
              onClick={() => updateAdv({ useOpenH264: !advSettings.useOpenH264 })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                advSettings.useOpenH264 ? 'bg-emerald-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  advSettings.useOpenH264 ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Donanım Hızlandırma (GPU)</div>
              <div className="text-xs text-white/45">Video akışlarını işlerken GPU hızlandırmasından faydalanır.</div>
            </div>
            <button
              type="button"
              onClick={() => updateAdv({ hardwareAcceleration: !advSettings.hardwareAcceleration })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                advSettings.hardwareAcceleration ? 'bg-emerald-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  advSettings.hardwareAcceleration ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <div className="text-xs font-semibold text-white/75">Tercih Edilen Video Codec</div>
            <div className="grid grid-cols-5 gap-2">
              {(['auto', 'AV1', 'H264', 'VP9', 'VP8'] as const).map((codec) => (
                <button
                  key={codec}
                  type="button"
                  onClick={() => updateAdv({ preferredCodec: codec })}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition ${
                    advSettings.preferredCodec === codec
                      ? 'bg-indigo-500 text-white border-indigo-400 shadow'
                      : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  {codec === 'auto' ? 'Otomatik' : codec}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {[
                { label: 'AV1 Codec Backend', key: 'av1Backend' as const, opts: ['Hardware (Auto)', 'AMD AMF AV1', 'NVIDIA NVENC AV1', 'Internal (Software)'] },
                { label: 'H.264 Codec Backend', key: 'h264Backend' as const, opts: ['Hardware (Auto)', 'AMD AMF H.264', 'NVIDIA NVENC H.264', 'OpenH264 (Software)'] },
                { label: 'VP9 Codec Backend', key: 'vp9Backend' as const, opts: ['Internal (Software)', 'Hardware (Auto)'] },
                { label: 'VP8 Codec Backend', key: 'vp8Backend' as const, opts: ['Internal (Software)', 'Hardware (Auto)'] },
              ].map((item) => (
                <div key={item.key} className="bg-black/30 rounded-xl p-3 border border-white/5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-white/70">{item.label}</div>
                  <select
                    value={advSettings[item.key]}
                    onChange={(e) => updateAdv({ [item.key]: e.target.value })}
                    className="w-full bg-[#131826] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                  >
                    {item.opts.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        cardId="video-camera"
        highlighted={highlightCardId === 'video-camera'}
        title="Kamera Kalitesi & Canlı Test"
        icon={<Camera className="w-4 h-4 text-emerald-400" />}
        headerRight={
          <button
            type="button"
            onClick={onToggleCameraTest}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
              isCameraTesting
                ? 'bg-red-500 hover:bg-red-600 text-white'
                : 'bg-indigo-500 hover:bg-indigo-400 text-white'
            }`}
          >
            {isCameraTesting ? 'Kamerayı Kapat' : 'Kamerayı Test Et'}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-white/60 mb-1.5">Çözünürlük</div>
              <div className="flex gap-1.5">
                {(['480p', '720p', '1080p'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => updateAdv({ cameraResolution: r })}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      advSettings.cameraResolution === r
                        ? 'bg-indigo-500 text-white border-indigo-400'
                        : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs text-white/60 mb-1.5">FPS</div>
              <div className="flex gap-1.5">
                {([15, 30, 60] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => updateAdv({ cameraFps: f })}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      advSettings.cameraFps === f
                        ? 'bg-indigo-500 text-white border-indigo-400'
                        : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    {f} FPS
                  </button>
                ))}
              </div>
            </div>
          </div>

          {isCameraTesting && (
            <div className="aspect-video w-full max-w-md mx-auto rounded-xl overflow-hidden border border-white/10 bg-black">
              <video ref={cameraVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
            </div>
          )}

          {onChangeWebcamBgMode && (
            <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-white">Sanal Kamera Arka Planı (Yerel İşleme)</div>
                  <div className="text-xs text-white/45">Bulanıklaştırma, stüdyo/cyber tema veya özel görsel seçin.</div>
                </div>
                <label className="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-white/80 cursor-pointer flex items-center gap-1.5 shrink-0">
                  <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                  <span>{customBgPreview ? 'Görseli Değiştir' : 'Görsel Yükle'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadCustomBg(e.target.files?.[0])}
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'none', label: 'Yok' },
                    { id: 'blur-soft', label: 'Hafif Blur' },
                    { id: 'blur-strong', label: 'Güçlü Blur' },
                    { id: 'studio-dim', label: 'Stüdyo' },
                    { id: 'office-gradient', label: 'Ofis Gradient' },
                    { id: 'cyber-grid', label: 'Cyber Izgara' },
                    { id: 'custom-image', label: 'Özel Görsel' },
                  ] as Array<{ id: VirtualBgMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.id === 'custom-image' && !customBgPreview}
                    onClick={() => onChangeWebcamBgMode(opt.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition disabled:opacity-35 ${
                      webcamBgMode === opt.id
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'bg-white/[0.04] border-white/10 text-white/70 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        cardId="video-hdr"
        highlighted={highlightCardId === 'video-hdr'}
        title="Varsayılan Ekran Yayını & İzleme Tercihleri"
        icon={<MonitorPlay className="w-4 h-4 text-amber-400" />}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Varsayılan HDR Yayın Modu (10-bit AV1 / VP9)</div>
              <div className="text-xs text-white/45">Go Live açıldığında HDR modu varsayılan olarak seçili gelir.</div>
            </div>
            <button
              type="button"
              onClick={onToggleDefaultStreamHdr}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                defaultStreamHdr ? 'bg-amber-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  defaultStreamHdr ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/[0.06]">
            <div>
              <label className="block text-xs text-white/60 mb-1.5">Varsayılan İzleme Kalitesi</label>
              <select
                value={defaultViewerQuality}
                onChange={(e) => onChangeDefaultViewerQuality(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white outline-none"
              >
                <option value="auto">Otomatik</option>
                <option value="source">Kaynak</option>
                <option value="1080">1080p</option>
                <option value="720">720p</option>
                <option value="480">480p</option>
                <option value="360">360p</option>
              </select>
            </div>
            <div>
              <div className="flex justify-between text-xs text-white/60 mb-1.5">
                <span>Varsayılan Yayın Sesi</span>
                <span className="font-mono">%{defaultStreamVolume}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={defaultStreamVolume}
                onChange={(e) => onChangeDefaultStreamVolume(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer mt-1"
              />
            </div>
          </div>
        </div>
      </WorkspaceCard>
    </div>
  );
};
