export type VirtualBgMode =
  | 'none'
  | 'blur-soft'
  | 'blur-strong'
  | 'studio-dim'
  | 'office-gradient'
  | 'cyber-grid'
  | 'custom-image';

export const VIRTUAL_BG_MODES: readonly VirtualBgMode[] = [
  'none',
  'blur-soft',
  'blur-strong',
  'studio-dim',
  'office-gradient',
  'cyber-grid',
  'custom-image',
];

export const CUSTOM_BG_STORAGE_KEY = 'cakma_webcam_vbg_image';
export const VIRTUAL_BG_STORAGE_KEY = 'cakma_webcam_vbg_mode';

export function normalizeVirtualBgMode(value: unknown): VirtualBgMode {
  if (typeof value === 'string' && VIRTUAL_BG_MODES.includes(value as VirtualBgMode)) {
    return value as VirtualBgMode;
  }
  return 'none';
}

export function loadSavedCustomBgImage(): string | null {
  try {
    const val = localStorage.getItem(CUSTOM_BG_STORAGE_KEY);
    if (val && val.startsWith('data:image/')) return val;
  } catch {}
  return null;
}

export interface BlurredWebcamController {
  stream: MediaStream;
  setBlurred: (blurred: boolean) => void;
  isBlurred: () => boolean;
  setMode: (mode: VirtualBgMode) => void;
  getMode: () => VirtualBgMode;
  setBackgroundImage: (dataUrl: string | null) => void;
  stop: () => void;
}

/**
 * Wraps a raw camera MediaStream with Canvas2D virtual background modes:
 * - none: passthrough draw
 * - blur-soft: light halo bokeh behind speaker
 * - blur-strong: deep privacy bokeh behind speaker
 * - studio-dim: darkened background vignette + sharp portrait center
 * - office-gradient: warm studio slate gradient backdrop
 * - cyber-grid: dark neon geometric grid backdrop
 * - custom-image: user-selected image data URL backdrop (with blurred fallback)
 */
export function createBlurredWebcamStream(
  rawStream: MediaStream,
  initiallyBlurredOrMode: boolean | VirtualBgMode = true,
  initialCustomImageUrl?: string | null
): BlurredWebcamController {
  let mode: VirtualBgMode =
    typeof initiallyBlurredOrMode === 'boolean'
      ? initiallyBlurredOrMode
        ? 'blur-soft'
        : 'none'
      : normalizeVirtualBgMode(initiallyBlurredOrMode);
  let stopped = false;
  let rafId = 0;

  let customImg: HTMLImageElement | null = null;
  let customImgReady = false;
  const loadCustomImage = (dataUrl: string | null) => {
    customImgReady = false;
    customImg = null;
    if (!dataUrl || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      customImgReady = true;
    };
    img.src = dataUrl;
    customImg = img;
  };
  loadCustomImage(initialCustomImageUrl ?? loadSavedCustomBgImage());

  const video = document.createElement('video');
  video.srcObject = rawStream;
  video.muted = true;
  video.playsInline = true;
  void video.play().catch(() => {});

  const trackSettings = rawStream.getVideoTracks()[0]?.getSettings?.();
  const width = trackSettings?.width || 640;
  const height = trackSettings?.height || 480;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const drawBackdrop = (c: CanvasRenderingContext2D) => {
    if (mode === 'office-gradient') {
      const grad = c.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.5, '#1e293b');
      grad.addColorStop(1, '#312e81');
      c.fillStyle = grad;
      c.fillRect(0, 0, width, height);
    } else if (mode === 'cyber-grid') {
      const grad = c.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#090d16');
      grad.addColorStop(1, '#111827');
      c.fillStyle = grad;
      c.fillRect(0, 0, width, height);
      c.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      c.lineWidth = 1;
      const step = 32;
      for (let x = 0; x <= width; x += step) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, height);
        c.stroke();
      }
      for (let y = 0; y <= height; y += step) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(width, y);
        c.stroke();
      }
    } else if (mode === 'custom-image' && customImg && customImgReady) {
      c.drawImage(customImg, 0, 0, width, height);
    } else {
      c.save();
      if (mode === 'blur-strong') {
        c.filter = 'blur(22px) brightness(0.78)';
      } else if (mode === 'studio-dim') {
        c.filter = 'blur(10px) brightness(0.45) contrast(1.1)';
      } else {
        c.filter = 'blur(12px) brightness(0.88)';
      }
      c.drawImage(video, 0, 0, width, height);
      c.restore();
    }
  };

  const renderFrame = () => {
    if (stopped) return;
    if (ctx && video.readyState >= 2) {
      if (mode === 'none') {
        ctx.drawImage(video, 0, 0, width, height);
      } else {
        drawBackdrop(ctx);

        // Crisp centered oval spotlight for the speaker portrait
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(width / 2, height * 0.54, width * 0.34, height * 0.45, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(video, 0, 0, width, height);
        ctx.restore();
      }
    }
    rafId = window.requestAnimationFrame(renderFrame);
  };

  rafId = window.requestAnimationFrame(renderFrame);

  const canvasStream = canvas.captureStream(24);
  const audioTracks = rawStream.getAudioTracks();
  for (const at of audioTracks) {
    canvasStream.addTrack(at);
  }

  return {
    stream: canvasStream,
    setBlurred: (next: boolean) => {
      mode = next ? (mode === 'none' ? 'blur-soft' : mode) : 'none';
    },
    isBlurred: () => mode !== 'none',
    setMode: (nextMode: VirtualBgMode) => {
      mode = normalizeVirtualBgMode(nextMode);
    },
    getMode: () => mode,
    setBackgroundImage: (dataUrl: string | null) => {
      loadCustomImage(dataUrl);
    },
    stop: () => {
      stopped = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      canvasStream.getVideoTracks().forEach((t) => t.stop());
      video.srcObject = null;
    },
  };
}
