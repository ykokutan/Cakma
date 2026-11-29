/**
 * Captures a scaled low-framerate JPEG thumbnail from a live screen/camera MediaStream
 * without keeping any DOM elements or heavy canvas buffers alive.
 */
export async function captureVideoStreamThumbnailDataUrl(
  stream: MediaStream,
  maxWidth = 320,
  quality = 0.52
): Promise<string | null> {
  if (typeof document === 'undefined' || !stream) return null;
  const videoTracks = stream.getVideoTracks().filter((t) => t.readyState === 'live');
  if (videoTracks.length === 0) return null;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.srcObject = stream;

  try {
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      const timer = window.setTimeout(finish, 900);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        finish();
      };
      void video.play().catch(() => {});
    });

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;

    const targetWidth = Math.min(maxWidth, vw);
    const targetHeight = Math.max(1, Math.round((vh / vw) * targetWidth));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (!dataUrl.startsWith('data:image/jpeg;base64,') || dataUrl.length > 45_000) {
      return null;
    }
    return dataUrl;
  } catch {
    return null;
  } finally {
    try {
      video.pause();
      video.srcObject = null;
    } catch {}
  }
}
