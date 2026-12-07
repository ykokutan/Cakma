export interface DjQueueTrack {
  id: string;
  mode: 'youtube' | 'radio';
  stationId?: string;
  youtubeId?: string;
  title: string;
  addedBy: string;
  upvotes: string[];
  createdAt: number;
}

export interface DjQueueState {
  channelId: string;
  current: DjQueueTrack | null;
  queue: DjQueueTrack[];
  skipVotes: string[];
}

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
  getIframe?: () => HTMLIFrameElement;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId?: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;
export function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => resolve();
      document.head.appendChild(tag);
    }
    setTimeout(resolve, 3500);
  });
  return ytApiPromise;
}

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  streamUrl: string;
  icon: string;
}

export const RADIO_STATIONS: RadioStation[] = [
  { id: 'lofi', name: 'Lofi Chill & Downtempo', genre: 'Chill / Beats', streamUrl: 'https://ice1.somafm.com/beatblender-128-mp3', icon: '☕' },
  { id: 'synthwave', name: 'Synthwave & Cyberpunk', genre: 'Retro / Synth', streamUrl: 'https://ice2.somafm.com/defcon-128-mp3', icon: '🌆' },
  { id: 'ambient', name: 'Groove Salad Ambient', genre: 'Ambient / Focus', streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3', icon: '🌿' },
  { id: 'vaporwave', name: 'Vaporwave 90s Beats', genre: 'Vapor / Nostalgia', streamUrl: 'https://ice4.somafm.com/vaporwaves-128-mp3', icon: '📼' },
  { id: 'metal', name: 'Heavy Metal & Gaming', genre: 'Hard Rock / Metal', streamUrl: 'https://ice2.somafm.com/metal-128-mp3', icon: '⚡' },
];

export interface YouTubePreset {
  id: string;
  name: string;
  genre: string;
  icon: string;
}

export const YOUTUBE_PRESETS: YouTubePreset[] = [
  { id: 'jfKfPfyJRdk', name: 'Lofi Girl - Relax & Study Radio', genre: 'Lofi Beats', icon: '🎧' },
  { id: '4xDzrJKXOOY', name: 'Synthwave Radio - Chill Synth / Retro', genre: 'Synthwave', icon: '🚀' },
  { id: '1fueZCTYkpA', name: 'Epic Gaming & Battle Mix', genre: 'Orchestral / Gaming', icon: '⚔️' },
  { id: 'yJg-Y5byMMw', name: 'Rock & Metal Gaming Playlist', genre: 'Hard Rock', icon: '🎸' },
  { id: '5yx6BWlEVcY', name: 'Chillhop Radio - Jazzy Lofi Beats', genre: 'Chillhop', icon: '☕' },
  { id: '21X5lGlDOfg', name: 'Drift Phonk Gaming Beats', genre: 'Aggressive Phonk', icon: '🔥' },
];

export function extractYouTubeId(input: string): string | null {
  if (!input) return null;
  const clean = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
  const match = clean.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
  return match ? match[1] : null;
}
