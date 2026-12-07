import type { Server } from '../types';
import { resolveMediaUrl } from './authFetch';
import { playSynthesizedSound } from './soundEffects';

export function playServerOrSynthSound(soundId: string, serverList: Server[], serverHost: string): void {
  for (const srv of serverList) {
    const clip = (srv.serverSounds || []).find((s) => s.id === soundId);
    if (clip?.dataUrl) {
      const audio = new Audio(resolveMediaUrl(clip.dataUrl, serverHost));
      audio.volume = 0.8;
      audio.play().catch(() => {});
      return;
    }
  }
  playSynthesizedSound(soundId);
}

export function readLiteralFromStorage<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T
): T {
  const val = localStorage.getItem(key);
  return val && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;
}

// Helper to modify WebRTC SDP and inject Opus maxaveragebitrate
export function setOpusBitrateInSdp(sdp: string, bitrateKbps: number): string {
  const targetBitrate = Math.max(32000, bitrateKbps * 1000);
  const match = sdp.match(/a=rtpmap:(\d+)\s+opus\/48000/i);
  if (!match) return sdp;
  const pt = match[1];

  const fmtpRegex = new RegExp(`a=fmtp:${pt}\\s+(.*)`, 'i');
  if (fmtpRegex.test(sdp)) {
    return sdp.replace(fmtpRegex, (_full, params) => {
      let clean = params.replace(/;\s*maxaveragebitrate=\d+/gi, '');
      clean = clean.replace(/;\s*stereo=\d+/gi, '');
      clean = clean.replace(/;\s*sprop-stereo=\d+/gi, '');
      clean = clean.replace(/;\s*cbr=\d+/gi, '');
      clean = clean.replace(/;\s*minptime=\d+/gi, '');
      clean = clean.replace(/;\s*maxplaybackrate=\d+/gi, '');
      clean = clean.replace(/;\s*sprop-maxcapturerate=\d+/gi, '');
      return `a=fmtp:${pt} ${clean};minptime=10;useinbandfec=1;maxplaybackrate=48000;sprop-maxcapturerate=48000;maxaveragebitrate=${targetBitrate};stereo=1;sprop-stereo=1;cbr=1`;
    });
  }
  return sdp.replace(
    new RegExp(`(a=rtpmap:${pt}\\s+opus\\/48000[^\r\n]*)`, 'i'),
    `$1\r\na=fmtp:${pt} minptime=10;useinbandfec=1;maxplaybackrate=48000;sprop-maxcapturerate=48000;maxaveragebitrate=${targetBitrate};stereo=1;sprop-stereo=1;cbr=1`
  );
}

// Helper to apply audio bitrate to WebRTC sender encodings in real-time
export async function applyAudioBitrate(pc: RTCPeerConnection, bitrateKbps: number): Promise<void> {
  try {
    const senders = pc.getSenders();
    for (const sender of senders) {
      if (sender.track && sender.track.kind === 'audio') {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        params.encodings[0].maxBitrate = Math.max(32000, bitrateKbps * 1000);
        try {
          (params.encodings[0] as RTCRtpEncodingParameters & { networkPriority?: string }).networkPriority = 'high';
        } catch {}
        await sender.setParameters(params);
      }
    }
  } catch (err) {
    console.warn('[WebRTC] setParameters bitrate warning:', err);
  }
}
