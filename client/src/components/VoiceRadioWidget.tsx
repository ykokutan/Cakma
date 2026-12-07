import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Radio, Play, Pause, Volume2, VolumeX, Youtube, ListMusic } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { RadioBotState } from '../context/socketContextTypes';
import { appToast } from '../utils/appDialogs';
import {
  RADIO_STATIONS,
  YOUTUBE_PRESETS,
  extractYouTubeId,
  loadYouTubeIframeApi,
  type DjQueueState,
  type DjQueueTrack,
  type RadioStation,
  type YTPlayerInstance,
  type YouTubePreset,
} from './voice/VoiceRadioConstants';
import { VoiceRadioDjQueueTab } from './voice/VoiceRadioDjQueueTab';
import { VoiceRadioStationsTab, VoiceRadioYouTubeTab } from './voice/VoiceRadioTabsContent';

export { RADIO_STATIONS, YOUTUBE_PRESETS, extractYouTubeId };
export type { DjQueueState, DjQueueTrack, RadioStation, YouTubePreset };

interface VoiceRadioWidgetProps {
  channelId?: string;
  channelName: string;
  onSyncState?: (state: Partial<RadioBotState>) => void;
  initialState?: RadioBotState;
  ducked?: boolean;
  duckFactor?: number;
  socket?: Socket | null;
  roomMemberCount?: number;
  currentUsername?: string;
  isAdminOrOwner?: boolean;
}

export const VoiceRadioWidget: React.FC<VoiceRadioWidgetProps> = ({
  channelId,
  channelName,
  onSyncState,
  initialState,
  ducked = false,
  duckFactor = 0.3,
  socket,
  roomMemberCount = 1,
  currentUsername = '',
  isAdminOrOwner = false,
}) => {
  const [playbackMode, setPlaybackMode] = useState<'youtube' | 'radio'>(initialState?.mode || 'youtube');
  const [activeTab, setActiveTab] = useState<'youtube' | 'radio' | 'queue'>(initialState?.mode || 'youtube');
  const [isPlaying, setIsPlaying] = useState(initialState?.isPlaying ?? false);
  const [selectedStationId, setSelectedStationId] = useState(initialState?.stationId || 'lofi');
  const [youtubeId, setYoutubeId] = useState(initialState?.youtubeId || 'jfKfPfyJRdk');
  const [youtubeTitle, setYoutubeTitle] = useState(initialState?.youtubeTitle || 'Lofi Girl - Relax & Study Radio');
  const [youtubeInput, setYoutubeInput] = useState('');
  const [showVideoPlayer, setShowVideoPlayer] = useState(false);
  const [volume, setVolume] = useState(initialState?.volume ?? 0.5);
  const [isMuted, setIsMuted] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [ytApiFailed, setYtApiFailed] = useState(false);
  const [djQueueState, setDjQueueState] = useState<DjQueueState>({
    channelId: channelId || '',
    current: null,
    queue: [],
    skipVotes: [],
  });
  const [djInput, setDjInput] = useState('');
  const [djTitleInput, setDjTitleInput] = useState('');
  const lastAppliedDjIdRef = useRef<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytFallbackIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytReadyRef = useRef(false);
  const latestStateRef = useRef({ volume, isMuted, isPlaying, youtubeId, ducked, duckFactor });
  latestStateRef.current = { volume, isMuted, isPlaying, youtubeId, ducked, duckFactor };

  const currentStation = RADIO_STATIONS.find((s) => s.id === selectedStationId) || RADIO_STATIONS[0];

  const sendFallbackCommand = useCallback((func: string, args: unknown[] = []) => {
    const win = ytFallbackIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  }, []);

  const applyYouTubeAudioState = useCallback(() => {
    const { volume: vol, isMuted: muted, isPlaying: playing, ducked: isDucked, duckFactor: factor } = latestStateRef.current;
    const effectiveVol = muted ? 0 : vol * (isDucked ? factor : 1);
    const volPercent = Math.round(effectiveVol * 100);

    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.setVolume(volPercent);
        if (muted || vol === 0) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
        if (playing) ytPlayerRef.current.playVideo();
        else ytPlayerRef.current.pauseVideo();
        return;
      } catch {}
    }

    const win = ytFallbackIframeRef.current?.contentWindow;
    if (win) {
      win.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
      sendFallbackCommand('setVolume', [volPercent]);
      sendFallbackCommand(muted || vol === 0 ? 'mute' : 'unMute');
      sendFallbackCommand(playing ? 'playVideo' : 'pauseVideo');
    }
  }, [sendFallbackCommand]);

  useEffect(() => {
    if (!initialState) return;
    if (initialState.isPlaying !== undefined) setIsPlaying(initialState.isPlaying);
    if (initialState.mode) setPlaybackMode(initialState.mode);
    if (initialState.stationId) setSelectedStationId(initialState.stationId);
    if (initialState.youtubeId) setYoutubeId(initialState.youtubeId);
    if (initialState.youtubeTitle) setYoutubeTitle(initialState.youtubeTitle);
  }, [initialState]);

  useEffect(() => {
    if (!socket || !channelId) return;
    const onQueueState = (nextState: DjQueueState) => {
      if (!nextState || nextState.channelId !== channelId) return;
      setDjQueueState(nextState);
      if (nextState.current && nextState.current.id !== lastAppliedDjIdRef.current) {
        lastAppliedDjIdRef.current = nextState.current.id;
        setHasError(false);
        setPlaybackMode(nextState.current.mode);
        if (nextState.current.mode === 'radio' && nextState.current.stationId) {
          setSelectedStationId(nextState.current.stationId);
        } else if (nextState.current.youtubeId) {
          setYoutubeId(nextState.current.youtubeId);
          setYoutubeTitle(nextState.current.title);
        }
        setIsPlaying(true);
      }
    };
    const onQueueError = (payload: { error?: string }) => {
      if (payload?.error) appToast(payload.error, 'warning');
    };
    socket.on('dj_queue_state', onQueueState);
    socket.on('dj_queue_error', onQueueError);
    socket.emit('dj_queue_get', { channelId });
    return () => {
      socket.off('dj_queue_state', onQueueState);
      socket.off('dj_queue_error', onQueueError);
    };
  }, [socket, channelId]);

  useEffect(() => {
    if (playbackMode !== 'youtube' || !youtubeId) {
      try { ytPlayerRef.current?.pauseVideo(); } catch {}
      return;
    }
    let cancelled = false;
    loadYouTubeIframeApi().then(() => {
      if (cancelled) return;
      if (!window.YT?.Player || !ytContainerRef.current) {
        setYtApiFailed(true);
        return;
      }
      setYtApiFailed(false);
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          if (latestStateRef.current.isPlaying) ytPlayerRef.current.loadVideoById(youtubeId);
          else ytPlayerRef.current.cueVideoById(youtubeId);
          applyYouTubeAudioState();
          return;
        } catch {}
      }
      ytReadyRef.current = false;
      ytContainerRef.current.innerHTML = '';
      const mountNode = document.createElement('div');
      ytContainerRef.current.appendChild(mountNode);
      try {
        ytPlayerRef.current = new window.YT.Player(mountNode, {
          width: '100%',
          height: '100%',
          videoId: youtubeId,
          playerVars: { autoplay: latestStateRef.current.isPlaying ? 1 : 0, controls: 1, rel: 0, enablejsapi: 1, origin: window.location.origin },
          events: {
            onReady: () => { ytReadyRef.current = true; applyYouTubeAudioState(); },
            onError: () => { setHasError(true); },
          },
        });
      } catch {
        setYtApiFailed(true);
      }
    });
    return () => { cancelled = true; };
  }, [playbackMode, youtubeId, applyYouTubeAudioState]);

  useEffect(() => {
    return () => {
      try { ytPlayerRef.current?.destroy(); } catch {}
      ytPlayerRef.current = null;
      ytReadyRef.current = false;
    };
  }, []);

  useEffect(() => {
    const effectiveVolume = isMuted ? 0 : volume * (ducked ? duckFactor : 1);
    if (audioRef.current) audioRef.current.volume = effectiveVolume;
    if (playbackMode === 'youtube' && youtubeId) {
      const volPercent = Math.round(effectiveVolume * 100);
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.setVolume(volPercent);
          if (isMuted || volume === 0) ytPlayerRef.current.mute();
          else ytPlayerRef.current.unMute();
        } catch {}
      } else {
        sendFallbackCommand('setVolume', [volPercent]);
        sendFallbackCommand(isMuted || volume === 0 ? 'mute' : 'unMute');
      }
    }
  }, [volume, isMuted, ducked, duckFactor, playbackMode, youtubeId, sendFallbackCommand]);

  useEffect(() => {
    if (playbackMode === 'youtube' && youtubeId) {
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          if (isPlaying) ytPlayerRef.current.playVideo();
          else ytPlayerRef.current.pauseVideo();
        } catch {}
      } else {
        sendFallbackCommand(isPlaying ? 'playVideo' : 'pauseVideo');
      }
    }
  }, [isPlaying, playbackMode, youtubeId, sendFallbackCommand]);

  useEffect(() => {
    if (playbackMode === 'radio') {
      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.preload = 'none';
      }
      const audio = audioRef.current;
      audio.volume = isMuted ? 0 : volume;
      if (isPlaying) {
        if (audio.src !== currentStation.streamUrl) {
          audio.src = currentStation.streamUrl;
          audio.load();
        }
        audio.play().catch((err) => {
          if (err?.name === 'AbortError') return;
          console.warn('[RadioBot] Autoplay blocked or stream error:', err);
          setHasError(true);
          setIsPlaying(false);
        });
      } else {
        audio.pause();
      }
    } else {
      audioRef.current?.pause();
    }
    return () => { audioRef.current?.pause(); };
  }, [isPlaying, currentStation, playbackMode, isMuted, volume]);

  const handleTabSwitch = (tab: 'youtube' | 'radio' | 'queue') => {
    setActiveTab(tab);
    if (tab === 'queue') return;
    setPlaybackMode(tab);
    setHasError(false);
    onSyncState?.({ mode: tab, isPlaying, stationId: selectedStationId, youtubeId, youtubeTitle });
  };

  const togglePlay = () => {
    setHasError(false);
    const nextPlay = !isPlaying;
    setIsPlaying(nextPlay);
    onSyncState?.({ isPlaying: nextPlay, mode: playbackMode, stationId: selectedStationId, youtubeId, youtubeTitle });
  };

  const handleStationChange = (stationId: string) => {
    setSelectedStationId(stationId);
    setHasError(false);
    setPlaybackMode('radio');
    setActiveTab('radio');
    setIsPlaying(true);
    onSyncState?.({ isPlaying: true, mode: 'radio', stationId });
  };

  const handlePlayYouTubePreset = (preset: YouTubePreset) => {
    setYoutubeId(preset.id);
    setYoutubeTitle(preset.name);
    setHasError(false);
    setPlaybackMode('youtube');
    setActiveTab('youtube');
    setIsPlaying(true);
    onSyncState?.({ isPlaying: true, mode: 'youtube', youtubeId: preset.id, youtubeTitle: preset.name });
  };

  const handlePlayCustomYouTube = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractYouTubeId(youtubeInput);
    if (!id) {
      appToast('Lütfen geçerli bir YouTube video linki (örn: https://youtu.be/... veya 11 karakterli ID) girin.', 'warning');
      return;
    }
    const title = `YouTube Parçası (${id})`;
    setYoutubeId(id);
    setYoutubeTitle(title);
    setYoutubeInput('');
    setHasError(false);
    setPlaybackMode('youtube');
    setActiveTab('youtube');
    setIsPlaying(true);
    onSyncState?.({ isPlaying: true, mode: 'youtube', youtubeId: id, youtubeTitle: title });
  };

  const handleEnqueueDjYouTube = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !channelId) return;
    const id = extractYouTubeId(djInput);
    if (!id) {
      appToast('Geçerli bir YouTube linki veya 11 haneli video ID girin.', 'warning');
      return;
    }
    socket.emit('dj_queue_add', { channelId, mode: 'youtube', youtubeInput: id, title: djTitleInput.trim() || `YouTube (${id})` });
    setDjInput('');
    setDjTitleInput('');
  };

  const handleEnqueueDjPreset = (mode: 'youtube' | 'radio', targetId: string, title: string) => {
    if (!socket || !channelId) return;
    socket.emit('dj_queue_add', { channelId, mode, youtubeInput: mode === 'youtube' ? targetId : undefined, stationId: mode === 'radio' ? targetId : undefined, title });
  };

  return (
    <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-4 shadow-2xl backdrop-blur-md animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-lg shrink-0 ${isPlaying ? 'bg-gradient-to-tr from-red-500 to-indigo-600 animate-pulse' : 'bg-slate-800'}`}>
            {playbackMode === 'youtube' ? <Youtube className="w-5 h-5" /> : <Radio className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                Müzik &amp; YouTube Botu
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold uppercase ${playbackMode === 'youtube' ? 'bg-red-500/20 text-red-300 border border-red-500/30' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'}`}>
                  {playbackMode === 'youtube' ? 'YOUTUBE' : 'RADYO'}
                </span>
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">#{channelName} ses odasında ortak eşzamanlı müzik</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex bg-slate-950/60 p-0.5 rounded-xl border border-white/10 text-xs">
            <button type="button" onClick={() => handleTabSwitch('youtube')} className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold transition-all ${activeTab === 'youtube' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
              <Youtube className="w-3.5 h-3.5" />
              <span>YouTube</span>
            </button>
            <button type="button" onClick={() => handleTabSwitch('radio')} className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold transition-all ${activeTab === 'radio' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
              <Radio className="w-3.5 h-3.5" />
              <span>Radyo</span>
            </button>
            <button type="button" onClick={() => handleTabSwitch('queue')} className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold transition-all ${activeTab === 'queue' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
              <ListMusic className="w-3.5 h-3.5" />
              <span>DJ Kuyruğu</span>
              {djQueueState.queue.length > 0 && <span className="px-1.5 py-0.2 rounded-full bg-black/30 text-[10px] font-mono">{djQueueState.queue.length}</span>}
            </button>
          </div>

          <button type="button" onClick={togglePlay} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-xs shadow-lg transition-all transform active:scale-95 ${isPlaying ? 'bg-red-500/20 text-red-300 border border-red-500/30 hover:bg-red-500/30' : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'}`}>
            {isPlaying ? <><Pause className="w-3.5 h-3.5 fill-current" /> Durdur</> : <><Play className="w-3.5 h-3.5 fill-current" /> Çal</>}
          </button>
        </div>
      </div>

      {activeTab === 'youtube' && (
        <VoiceRadioYouTubeTab
          youtubeId={youtubeId}
          youtubeTitle={youtubeTitle}
          youtubeInput={youtubeInput}
          setYoutubeInput={setYoutubeInput}
          isPlaying={isPlaying}
          hasError={hasError}
          showVideoPlayer={showVideoPlayer}
          setShowVideoPlayer={setShowVideoPlayer}
          ytApiFailed={ytApiFailed}
          ytFallbackIframeRef={ytFallbackIframeRef}
          ytContainerRef={ytContainerRef}
          applyYouTubeAudioState={applyYouTubeAudioState}
          onPlayCustomYouTube={handlePlayCustomYouTube}
          onPlayYouTubePreset={handlePlayYouTubePreset}
        />
      )}

      {activeTab === 'radio' && (
        <VoiceRadioStationsTab
          selectedStationId={selectedStationId}
          currentStation={currentStation}
          isPlaying={isPlaying}
          hasError={hasError}
          onStationChange={handleStationChange}
        />
      )}

      {activeTab === 'queue' && (
        <VoiceRadioDjQueueTab
          channelId={channelId}
          socket={socket}
          djQueueState={djQueueState}
          currentUsername={currentUsername}
          roomMemberCount={roomMemberCount}
          isAdminOrOwner={isAdminOrOwner}
          djInput={djInput}
          setDjInput={setDjInput}
          djTitleInput={djTitleInput}
          setDjTitleInput={setDjTitleInput}
          onEnqueueDjYouTube={handleEnqueueDjYouTube}
          onEnqueueDjPreset={handleEnqueueDjPreset}
        />
      )}

      <div className="flex items-center justify-between pt-3 mt-3 border-t border-white/10 text-xs text-slate-400">
        <span className="text-[11px]">Odadaki herkes için senkronize müzik</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setIsMuted((prev) => !prev)} className="text-slate-400 hover:text-white transition-colors" title={isMuted ? 'Sesi Aç' : 'Sustur'}>
            {isMuted || volume === 0 ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <input type="range" min="0" max="1" step="0.05" value={isMuted ? 0 : volume} onChange={(e) => { setIsMuted(false); setVolume(parseFloat(e.target.value)); }} className="w-24 h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500" />
          <span className="text-[10px] font-mono text-slate-300 w-8 text-right">{isMuted ? 0 : Math.round(volume * 100)}%</span>
        </div>
      </div>
    </div>
  );
};
