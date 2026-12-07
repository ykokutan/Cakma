import React from 'react';
import { Disc3, ExternalLink, Play, Tv } from 'lucide-react';
import { RADIO_STATIONS, YOUTUBE_PRESETS, type RadioStation, type YouTubePreset } from './VoiceRadioConstants';

export interface VoiceRadioYouTubeTabProps {
  youtubeId: string;
  youtubeTitle: string;
  youtubeInput: string;
  setYoutubeInput: (v: string) => void;
  isPlaying: boolean;
  hasError: boolean;
  showVideoPlayer: boolean;
  setShowVideoPlayer: React.Dispatch<React.SetStateAction<boolean>>;
  ytApiFailed: boolean;
  ytFallbackIframeRef: React.RefObject<HTMLIFrameElement | null>;
  ytContainerRef: React.RefObject<HTMLDivElement | null>;
  applyYouTubeAudioState: () => void;
  onPlayCustomYouTube: (e: React.FormEvent) => void;
  onPlayYouTubePreset: (preset: YouTubePreset) => void;
}

export const VoiceRadioYouTubeTab: React.FC<VoiceRadioYouTubeTabProps> = ({
  youtubeId,
  youtubeTitle,
  youtubeInput,
  setYoutubeInput,
  isPlaying,
  hasError,
  showVideoPlayer,
  setShowVideoPlayer,
  ytApiFailed,
  ytFallbackIframeRef,
  ytContainerRef,
  applyYouTubeAudioState,
  onPlayCustomYouTube,
  onPlayYouTubePreset,
}) => {
  return (
    <div className="space-y-3">
      <form onSubmit={onPlayCustomYouTube} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="YouTube video linki veya ID girin (örn: https://youtu.be/...)"
            value={youtubeInput}
            onChange={(e) => setYoutubeInput(e.target.value)}
            className="w-full bg-slate-950/60 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-red-500 transition-colors"
          />
          <Tv className="w-4 h-4 text-red-400 absolute left-2.5 top-2" />
        </div>
        <button
          type="submit"
          disabled={!youtubeInput.trim()}
          className="px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-semibold text-xs flex items-center gap-1.5 shadow-lg shadow-red-600/20 transition-all shrink-0"
        >
          <Play className="w-3 h-3 fill-current" /> Çal
        </button>
      </form>

      <div>
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 mb-1.5">
          <span>Popüler Oyun & Müzik Listeleri</span>
          <span className="text-[10px] text-slate-500">Tıkla ve Dinle</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {YOUTUBE_PRESETS.map((p) => {
            const isSelected = youtubeId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onPlayYouTubePreset(p)}
                className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'bg-red-600/20 border-red-500 text-white shadow-inner'
                    : 'bg-white/5 border-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <span className="text-lg shrink-0">{p.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{p.name}</p>
                  <p className="text-[10px] text-slate-400 truncate">{p.genre}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {youtubeId && (
        <div className="mt-2 pt-2 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Disc3 className={`w-4 h-4 text-red-400 shrink-0 ${isPlaying ? 'animate-spin' : ''}`} />
              <span className="text-xs font-semibold text-white truncate max-w-sm">{youtubeTitle}</span>
              {hasError && <span className="text-[10px] text-amber-400 font-semibold shrink-0">(Video gömme engelli olabilir)</span>}
            </div>
            <button
              type="button"
              onClick={() => setShowVideoPlayer((prev) => !prev)}
              className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border transition-colors shrink-0 ${
                showVideoPlayer
                  ? 'bg-red-600/30 border-red-500 text-red-300'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <Tv className="w-3 h-3" />
              <span>{showVideoPlayer ? 'Videoyu Gizle' : 'Klibi Göster'}</span>
            </button>
          </div>

          <div
            className={
              showVideoPlayer
                ? 'overflow-hidden rounded-xl border border-white/10 bg-black h-48 sm:h-64 w-full'
                : 'fixed -left-[9999px] top-0 w-64 h-36 opacity-0 pointer-events-none'
            }
          >
            {ytApiFailed ? (
              <iframe
                ref={ytFallbackIframeRef}
                key={youtubeId}
                title="YouTube Music Player"
                src={`https://www.youtube.com/embed/${youtubeId}?autoplay=${isPlaying ? 1 : 0}&enablejsapi=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`}
                onLoad={() => {
                  applyYouTubeAudioState();
                  setTimeout(applyYouTubeAudioState, 400);
                  setTimeout(applyYouTubeAudioState, 1000);
                }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : (
              <div ref={ytContainerRef} className="w-full h-full" />
            )}
          </div>

          {!showVideoPlayer && (
            <div className="p-2.5 rounded-xl bg-slate-950/40 border border-white/5 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
                <span>{isPlaying ? 'YouTube arkada çalıyor (Ses Modu)' : 'YouTube duraklatıldı'}</span>
              </span>
              <a
                href={`https://www.youtube.com/watch?v=${youtubeId}`}
                target="_blank"
                rel="noreferrer"
                className="text-red-400 hover:text-red-300 flex items-center gap-1 text-[11px]"
              >
                <span>YouTube&apos;da Aç</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const VoiceRadioStationsTab: React.FC<{
  selectedStationId: string;
  currentStation: RadioStation;
  isPlaying: boolean;
  hasError: boolean;
  onStationChange: (stationId: string) => void;
}> = ({ selectedStationId, currentStation, isPlaying, hasError, onStationChange }) => (
  <div>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
      {RADIO_STATIONS.map((station) => {
        const isSelected = station.id === selectedStationId;
        return (
          <button
            key={station.id}
            type="button"
            onClick={() => onStationChange(station.id)}
            className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-all ${
              isSelected
                ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-inner'
                : 'bg-white/5 border-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <span className="text-lg shrink-0">{station.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium truncate">{station.name}</p>
              <p className="text-[10px] text-slate-400 truncate">{station.genre}</p>
            </div>
          </button>
        );
      })}
    </div>

    <div className="flex items-center gap-2 text-xs text-slate-400 pt-1 border-t border-white/5">
      <Disc3 className={`w-3.5 h-3.5 text-indigo-400 ${isPlaying ? 'animate-spin' : ''}`} />
      <span className="text-[11px] font-medium text-slate-300">
        {isPlaying ? `Canlı Radyo: ${currentStation.name}` : 'Müzik duraklatıldı'}
      </span>
      {hasError && <span className="text-[10px] text-amber-400 font-semibold">(Bağlantı hatası)</span>}
    </div>
  </div>
);
