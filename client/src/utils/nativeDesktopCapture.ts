export interface DesktopMonitorSource {
  index: number;
  name: string;
  width: number;
  height: number;
  is_primary: boolean;
  thumbnail_data_url: string | null;
}

export interface DesktopWindowSource {
  hwnd: number;
  title: string;
  is_minimized: boolean;
  pid: number;
  process_name: string;
  width: number;
  height: number;
  thumbnail_data_url: string | null;
}

export interface DesktopCaptureCatalog {
  supported: boolean;
  monitors: DesktopMonitorSource[];
  windows: DesktopWindowSource[];
}

export type SelectedDesktopSource =
  | {
      kind: 'monitor';
      index: number;
      name: string;
      width: number;
      height: number;
    }
  | {
      kind: 'window';
      hwnd: number;
      title: string;
      pid: number;
      processName: string;
      width: number;
      height: number;
    };

export interface NativeVideoFramePacket {
  seq: number;
  width: number;
  height: number;
  jpegBytes: Uint8Array;
}

interface NativeCaptureStartResult {
  session_id: string;
  width: number;
  height: number;
  audio_active: boolean;
  capture_backend?: string;
}

export interface NativeDesktopCaptureOptions {
  maxWidth?: number;
  maxHeight?: number;
  fps: number;
  audioEnabled: boolean;
  appAudioOnly: boolean;
}

interface StreamControlHandle {
  sessionId: string;
  sourceKey: string;
  audioEnabled: boolean;
  appAudioOnly: boolean;
  captureBackend: string;
  stopAll: () => void;
  updateVideo: (opts: { maxWidth?: number; maxHeight?: number; fps: number }) => Promise<void>;
}

const nativeStreamHandles = new WeakMap<MediaStream, StreamControlHandle>();

export function isWindowsTauriApp(): boolean {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) {
    return false;
  }
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const plat = `${nav?.platform || ''} ${nav?.userAgent || ''}`;
  return /win/i.test(plat);
}

export function getSelectedSourceKey(source: SelectedDesktopSource): string {
  return source.kind === 'monitor' ? `monitor:${source.index}` : `window:${source.hwnd}`;
}

export function parseNativeVideoPacket(raw: ArrayBuffer | Uint8Array | number[]): NativeVideoFramePacket | null {
  let bytes: Uint8Array;
  if (raw instanceof Uint8Array) {
    bytes = raw;
  } else if (raw instanceof ArrayBuffer) {
    bytes = new Uint8Array(raw);
  } else if (Array.isArray(raw)) {
    bytes = new Uint8Array(raw);
  } else {
    return null;
  }

  if (bytes.byteLength <= 8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const seq = view.getUint32(0, true);
  const width = view.getUint16(4, true);
  const height = view.getUint16(6, true);
  const jpegBytes = bytes.subarray(8);
  return { seq, width, height, jpegBytes };
}

function parseRawFloat32AudioBytes(raw: ArrayBuffer | Uint8Array | number[]): Float32Array | null {
  let bytes: Uint8Array;
  if (raw instanceof Uint8Array) {
    bytes = raw;
  } else if (raw instanceof ArrayBuffer) {
    bytes = new Uint8Array(raw);
  } else if (Array.isArray(raw)) {
    bytes = new Uint8Array(raw);
  } else {
    return null;
  }
  const usable = bytes.byteLength - (bytes.byteLength % 4);
  if (usable <= 0) return null;
  const aligned = new ArrayBuffer(usable);
  new Uint8Array(aligned).set(bytes.subarray(0, usable));
  return new Float32Array(aligned);
}

function buildTargetPayload(source: SelectedDesktopSource) {
  if (source.kind === 'monitor') {
    return {
      source_type: 'monitor',
      monitor_index: source.index,
      hwnd: null,
      pid: null,
    };
  }
  return {
    source_type: 'window',
    monitor_index: null,
    hwnd: source.hwnd,
    pid: source.pid || null,
  };
}

export async function listDesktopCaptureSources(): Promise<DesktopCaptureCatalog> {
  if (!isWindowsTauriApp()) {
    return { supported: false, monitors: [], windows: [] };
  }
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<DesktopCaptureCatalog>('list_desktop_capture_sources');
}

export async function captureDesktopSourceStillDataUrl(source: SelectedDesktopSource): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('capture_desktop_source_still', {
    target: buildTargetPayload(source),
  });
}

export function getNativeStreamInfo(stream: MediaStream | null): StreamControlHandle | null {
  if (!stream) return null;
  return nativeStreamHandles.get(stream) ?? null;
}

export async function updateNativeStreamVideo(
  stream: MediaStream | null,
  opts: { maxWidth?: number; maxHeight?: number; fps: number }
): Promise<boolean> {
  const handle = getNativeStreamInfo(stream);
  if (!handle) return false;
  await handle.updateVideo(opts);
  return true;
}

const LOOPBACK_WORKLET_CODE = `
class NativeLoopbackProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.cap = 32768;
    this.ringL = new Float32Array(this.cap);
    this.ringR = new Float32Array(this.cap);
    this.writeIdx = 0;
    this.readIdx = 0;
    this.avail = 0;
    this.port.onmessage = (e) => {
      const interleaved = e.data;
      if (!(interleaved instanceof Float32Array)) return;
      const frames = Math.floor(interleaved.length / 2);
      for (let i = 0; i < frames; i++) {
        this.ringL[this.writeIdx] = interleaved[i * 2];
        this.ringR[this.writeIdx] = interleaved[i * 2 + 1];
        this.writeIdx = (this.writeIdx + 1) % this.cap;
        if (this.avail < this.cap) {
          this.avail++;
        } else {
          this.readIdx = (this.readIdx + 1) % this.cap;
        }
      }
    };
  }
  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const left = out[0];
    const right = out[1] || out[0];
    for (let i = 0; i < left.length; i++) {
      if (this.avail > 0) {
        left[i] = this.ringL[this.readIdx];
        right[i] = this.ringR[this.readIdx];
        this.readIdx = (this.readIdx + 1) % this.cap;
        this.avail--;
      } else {
        left[i] = 0;
        right[i] = 0;
      }
    }
    return true;
  }
}
registerProcessor('native-loopback-processor', NativeLoopbackProcessor);
`;

async function createWasapiAudioBridge(
  sessionId: string,
  invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>,
  isStopped: () => boolean
): Promise<{ track: MediaStreamTrack | null; cleanup: () => void }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { track: null, cleanup: () => {} };
  }

  const audioCtx = new AudioCtx({ sampleRate: 48000 });
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }
  const dest = audioCtx.createMediaStreamDestination();

  let workletNode: AudioWorkletNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let fallbackQueue: Float32Array[] = [];
  let fallbackOffset = 0;

  let usingWorklet = false;
  if (audioCtx.audioWorklet) {
    try {
      const blob = new Blob([LOOPBACK_WORKLET_CODE], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      try {
        await audioCtx.audioWorklet.addModule(blobUrl);
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
      workletNode = new AudioWorkletNode(audioCtx, 'native-loopback-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      workletNode.connect(dest);
      usingWorklet = true;
    } catch {
      usingWorklet = false;
    }
  }

  if (!usingWorklet) {
    scriptNode = audioCtx.createScriptProcessor(1024, 0, 2);
    scriptNode.onaudioprocess = (ev) => {
      const outL = ev.outputBuffer.getChannelData(0);
      const outR = ev.outputBuffer.getChannelData(1);
      for (let i = 0; i < outL.length; i++) {
        while (fallbackQueue.length > 0 && fallbackOffset + 1 >= fallbackQueue[0].length) {
          fallbackQueue.shift();
          fallbackOffset = 0;
        }
        if (fallbackQueue.length > 0) {
          const chunk = fallbackQueue[0];
          outL[i] = chunk[fallbackOffset] || 0;
          outR[i] = chunk[fallbackOffset + 1] || 0;
          fallbackOffset += 2;
        } else {
          outL[i] = 0;
          outR[i] = 0;
        }
      }
    };
    scriptNode.connect(dest);
  }

  let audioPolling = true;
  const pollAudioLoop = async () => {
    while (audioPolling && !isStopped()) {
      try {
        const raw = await invoke<ArrayBuffer | Uint8Array | number[]>('poll_native_capture_audio', {
          sessionId,
        });
        const samples = parseRawFloat32AudioBytes(raw);
        if (samples && samples.length >= 2) {
          if (usingWorklet && workletNode) {
            workletNode.port.postMessage(samples, [samples.buffer]);
          } else {
            fallbackQueue.push(samples);
            if (fallbackQueue.length > 24) {
              fallbackQueue = fallbackQueue.slice(-12);
              fallbackOffset = 0;
            }
          }
        }
      } catch {
        // Ignore transient poll errors
      }
      await new Promise((r) => setTimeout(r, 20));
    }
  };
  void pollAudioLoop();

  const track = dest.stream.getAudioTracks()[0] ?? null;
  const cleanup = () => {
    audioPolling = false;
    try {
      workletNode?.disconnect();
    } catch {}
    try {
      scriptNode?.disconnect();
    } catch {}
    void audioCtx.close().catch(() => {});
  };

  return { track, cleanup };
}

export async function startNativeDesktopStream(
  source: SelectedDesktopSource,
  opts: NativeDesktopCaptureOptions
): Promise<MediaStream> {
  const { invoke } = await import('@tauri-apps/api/core');
  const started = await invoke<NativeCaptureStartResult>('start_native_capture', {
    target: buildTargetPayload(source),
    maxWidth: opts.maxWidth ?? null,
    maxHeight: opts.maxHeight ?? null,
    fps: Math.max(5, Math.min(60, Math.round(opts.fps || 30))),
    audioEnabled: opts.audioEnabled,
    appAudioOnly: opts.appAudioOnly,
  });

  const sessionId = started.session_id;
  let currentWidth = Math.max(2, started.width || 1280);
  let currentHeight = Math.max(2, started.height || 720);
  let currentFps = Math.max(5, Math.min(60, Math.round(opts.fps || 30)));
  let stopped = false;

  const TrackGenCtor = (
    window as unknown as {
      MediaStreamTrackGenerator?: new (init: { kind: 'video' }) => MediaStreamTrack & {
        writable: WritableStream<VideoFrame>;
      };
    }
  ).MediaStreamTrackGenerator;

  let videoTrack: MediaStreamTrack;
  let generatorWriter: WritableStreamDefaultWriter<VideoFrame> | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let canvasCtx: CanvasRenderingContext2D | null = null;
  let useCanvasFallback = typeof TrackGenCtor !== 'function';

  if (!useCanvasFallback && TrackGenCtor) {
    try {
      const gen = new TrackGenCtor({ kind: 'video' });
      generatorWriter = gen.writable.getWriter();
      videoTrack = gen;
    } catch {
      useCanvasFallback = true;
    }
  }

  if (useCanvasFallback) {
    canvas = document.createElement('canvas');
    canvas.width = currentWidth;
    canvas.height = currentHeight;
    canvasCtx = canvas.getContext('2d');
    const captured = canvas.captureStream(currentFps);
    videoTrack = captured.getVideoTracks()[0];
  } else {
    videoTrack = videoTrack!;
  }

  const origGetSettings = videoTrack.getSettings.bind(videoTrack);
  videoTrack.getSettings = () => ({
    ...origGetSettings(),
    width: currentWidth,
    height: currentHeight,
    frameRate: currentFps,
  });

  let audioCleanup = () => {};
  let audioTrack: MediaStreamTrack | null = null;
  if (opts.audioEnabled && started.audio_active) {
    const bridge = await createWasapiAudioBridge(sessionId, invoke, () => stopped);
    audioTrack = bridge.track;
    audioCleanup = bridge.cleanup;
  }

  const stream = new MediaStream([videoTrack]);
  if (audioTrack) {
    stream.addTrack(audioTrack);
  }

  const stopAll = (dispatchEnded = false) => {
    if (stopped) return;
    stopped = true;
    audioCleanup();
    if (generatorWriter) {
      generatorWriter.close().catch(() => {});
    }
    try {
      audioTrack?.stop();
    } catch {}
    void invoke('stop_native_capture', { sessionId }).catch(() => {});
    if (dispatchEnded) {
      try {
        videoTrack.dispatchEvent(new Event('ended'));
        if (typeof videoTrack.onended === 'function') {
          videoTrack.onended.call(videoTrack, new Event('ended'));
        }
      } catch {}
    }
  };

  const origVideoStop = videoTrack.stop.bind(videoTrack);
  videoTrack.stop = () => {
    stopAll(false);
    try {
      origVideoStop();
    } catch {}
  };

  if (audioTrack) {
    const origAudioStop = audioTrack.stop.bind(audioTrack);
    audioTrack.stop = () => {
      audioCleanup();
      try {
        origAudioStop();
      } catch {}
    };
  }

  nativeStreamHandles.set(stream, {
    sessionId,
    sourceKey: getSelectedSourceKey(source),
    audioEnabled: opts.audioEnabled,
    appAudioOnly: opts.appAudioOnly,
    captureBackend: started.capture_backend || 'gdi-dwm',
    stopAll: () => stopAll(false),
    updateVideo: async ({ maxWidth, maxHeight, fps }) => {
      currentFps = Math.max(5, Math.min(60, Math.round(fps || 30)));
      await invoke('update_native_capture', {
        sessionId,
        maxWidth: maxWidth ?? 0,
        maxHeight: maxHeight ?? 0,
        fps: currentFps,
      });
    },
  });

  const pumpFrames = async () => {
    let lastSeq = 0;
    while (!stopped) {
      try {
        const raw = await invoke<ArrayBuffer | Uint8Array | number[]>('poll_native_capture_frame', {
          sessionId,
          lastSeq,
        });
        if (stopped) break;
        const pkt = parseNativeVideoPacket(raw);
        if (!pkt) continue;
        lastSeq = pkt.seq;
        currentWidth = pkt.width || currentWidth;
        currentHeight = pkt.height || currentHeight;

        const copyBuf = new Uint8Array(pkt.jpegBytes.byteLength);
        copyBuf.set(pkt.jpegBytes);
        const blob = new Blob([copyBuf], { type: 'image/jpeg' });
        const bitmap = await createImageBitmap(blob);
        if (stopped) {
          bitmap.close();
          break;
        }

        if (generatorWriter) {
          const frame = new VideoFrame(bitmap, {
            timestamp: Math.round(performance.now() * 1000),
          });
          bitmap.close();
          try {
            await generatorWriter.write(frame);
          } finally {
            frame.close();
          }
        } else if (canvas && canvasCtx) {
          if (canvas.width !== currentWidth || canvas.height !== currentHeight) {
            canvas.width = currentWidth;
            canvas.height = currentHeight;
          }
          canvasCtx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close();
        } else {
          bitmap.close();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || '');
        if (/CAPTURE_ENDED/i.test(msg)) {
          stopAll(true);
          break;
        }
        await new Promise((r) => setTimeout(r, 15));
      }
    }
  };
  void pumpFrames();

  return stream;
}
