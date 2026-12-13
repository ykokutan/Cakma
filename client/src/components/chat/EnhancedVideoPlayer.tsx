import React, { useEffect, useRef, useState } from 'react';
import { PictureInPicture2, Gauge, Download } from 'lucide-react';

export const VIDEO_PLAYBACK_RATES = [1, 1.5, 2] as const;
export type VideoPlaybackRate = (typeof VIDEO_PLAYBACK_RATES)[number];

export function nextVideoPlaybackRate(current: number): VideoPlaybackRate {
  const idx = VIDEO_PLAYBACK_RATES.indexOf(current as VideoPlaybackRate);
  if (idx === -1) return 1;
  return VIDEO_PLAYBACK_RATES[(idx + 1) % VIDEO_PLAYBACK_RATES.length];
}

interface EnhancedVideoPlayerProps {
  url: string;
  name: string;
  isVideoNote?: boolean;
}

export const EnhancedVideoPlayer: React.FC<EnhancedVideoPlayerProps> = ({
  url,
  name,
  isVideoNote = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackRate, setPlaybackRate] = useState<VideoPlaybackRate>(1);
  const [isPipActive, setIsPipActive] = useState(false);

  const supportsPip =
    typeof document !== 'undefined' &&
    Boolean((document as Document & { pictureInPictureEnabled?: boolean }).pictureInPictureEnabled);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const onEnterPip = () => setIsPipActive(true);
    const onLeavePip = () => setIsPipActive(false);
    el.addEventListener('enterpictureinpicture', onEnterPip);
    el.addEventListener('leavepictureinpicture', onLeavePip);
    return () => {
      el.removeEventListener('enterpictureinpicture', onEnterPip);
      el.removeEventListener('leavepictureinpicture', onLeavePip);
    };
  }, []);

  const handleTogglePip = async () => {
    const el = videoRef.current;
    if (!el || !supportsPip) return;
    try {
      const doc = document as Document & {
        pictureInPictureElement?: Element | null;
        exitPictureInPicture?: () => Promise<void>;
      };
      if (doc.pictureInPictureElement === el && doc.exitPictureInPicture) {
        await doc.exitPictureInPicture();
      } else if (typeof el.requestPictureInPicture === 'function') {
        await el.requestPictureInPicture();
      }
    } catch {
      // ignore PiP rejection in unsupported WebView environments
    }
  };

  return (
    <div className="pt-1 inline-flex flex-col gap-1.5 w-fit max-w-full sm:max-w-sm">
      <video
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        src={url}
        className={
          isVideoNote
            ? 'w-56 h-56 rounded-2xl object-cover border-2 border-rose-400/40 shadow-xl bg-black block'
            : 'block max-h-72 max-w-full w-auto h-auto rounded-xl border border-white/10 shadow-lg bg-black'
        }
      />
      <div className="flex items-center justify-between gap-2 text-[10px] text-white/60">
        <span className="truncate min-w-0">{name}</span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setPlaybackRate((prev) => nextVideoPlaybackRate(prev))}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-white/15 border border-white/10 text-white/80 font-mono transition"
            title="Oynatma Hızı (1x / 1.5x / 2x)"
          >
            <Gauge className="w-3 h-3 text-cyan-400" />
            <span>{playbackRate}x</span>
          </button>
          {supportsPip && (
            <button
              type="button"
              onClick={() => void handleTogglePip()}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border transition ${
                isPipActive
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                  : 'bg-white/5 hover:bg-white/15 border-white/10 text-white/80'
              }`}
              title="Resim İçinde Resim (PiP)"
            >
              <PictureInPicture2 className="w-3 h-3" />
              <span>PiP</span>
            </button>
          )}
          <a
            href={url}
            download={name}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-white/15 border border-white/10 text-white/75 hover:text-white transition"
            title="Videoyu İndir"
          >
            <Download className="w-3 h-3" />
            <span>İndir</span>
          </a>
        </div>
      </div>
    </div>
  );
};
