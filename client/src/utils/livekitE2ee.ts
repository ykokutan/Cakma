import type { E2EEOptions, ExternalE2EEKeyProvider } from 'livekit-client';

export interface LiveKitE2eeHandle {
  e2eeOptions: E2EEOptions;
  keyProvider: ExternalE2EEKeyProvider;
  worker: Worker;
}

export function supportsLiveKitE2ee(): boolean {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return false;
  const w = window as unknown as { RTCRtpScriptTransform?: unknown };
  const proto =
    typeof RTCRtpSender !== 'undefined'
      ? (RTCRtpSender.prototype as unknown as { createEncodedStreams?: unknown })
      : null;
  return typeof w.RTCRtpScriptTransform === 'function' || typeof proto?.createEncodedStreams === 'function';
}

export async function createLiveKitE2eeConfig(passphrase: string): Promise<LiveKitE2eeHandle | null> {
  const cleanPass = String(passphrase || '').trim();
  if (!cleanPass || !supportsLiveKitE2ee()) return null;

  try {
    const { ExternalE2EEKeyProvider } = await import('livekit-client');
    const keyProvider = new ExternalE2EEKeyProvider();
    const worker = new Worker(new URL('livekit-client/e2ee-worker', import.meta.url), {
      type: 'module',
    });
    await keyProvider.setKey(cleanPass);
    return {
      e2eeOptions: {
        keyProvider,
        worker,
      },
      keyProvider,
      worker,
    };
  } catch {
    return null;
  }
}
