// Real-Time Neural RNNoise WASM AudioWorkletProcessor (48 kHz, 480-sample 10ms frames)
class RnnoiseWorkletProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.enabled = true;
    this.ready = false;
    this.destroyed = false;
    this.exports = null;
    this.memory = null;
    this.statePtr = 0;
    this.inPtr = 0;
    this.outPtr = 0;

    // 480-sample (10 ms @ 48 kHz) accumulation and denoised output queues
    this.frameSize = 480;
    this.inBuf = new Float32Array(480);
    this.inLen = 0;
    this.outQueue = [];
    this.telemetryCounter = 0;
    this.lastVadProb = 0;

    this.port.onmessage = (event) => {
      const data = event?.data || {};
      if (data.type === 'wasm' && data.wasmBinary instanceof ArrayBuffer) {
        void this.initWasm(data.wasmBinary);
        return;
      }
      if (typeof data.enabled === 'boolean') {
        this.enabled = data.enabled;
      }
      if (data.type === 'destroy') {
        this.cleanup();
      }
    };
  }

  cleanup() {
    this.destroyed = true;
    this.ready = false;
    try {
      if (this.exports) {
        if (this.statePtr) this.exports.h(this.statePtr);
        if (this.inPtr) this.exports.i(this.inPtr);
        if (this.outPtr) this.exports.i(this.outPtr);
      }
    } catch {
      // Ignore WASM teardown errors
    }
    this.statePtr = 0;
    this.inPtr = 0;
    this.outPtr = 0;
  }

  async initWasm(wasmBinary) {
    try {
      let wasmMemory = null;
      const imports = {
        a: {
          b: (dest, src, num) => {
            if (!wasmMemory) return;
            new Uint8Array(wasmMemory.buffer).copyWithin(dest, src, src + num);
          },
          a: (requestedSize) => {
            if (!wasmMemory) return 0;
            try {
              const byteLen = wasmMemory.buffer.byteLength;
              const pages = ((requestedSize - byteLen + 65535) >>> 16);
              if (pages > 0) wasmMemory.grow(pages);
              return 1;
            } catch {
              return 0;
            }
          },
        },
      };

      const { instance } = await WebAssembly.instantiate(wasmBinary, imports);
      if (this.destroyed) return;

      const exp = instance.exports;
      wasmMemory = exp.c;
      this.memory = wasmMemory;
      this.exports = exp;

      if (typeof exp.d === 'function') {
        exp.d(); // __wasm_call_ctors
      }
      if (typeof exp.e === 'function') {
        exp.e(); // rnnoise_init
      }

      this.statePtr = exp.f(); // rnnoise_create(NULL)
      this.inPtr = exp.g(this.frameSize * 4); // malloc
      this.outPtr = exp.g(this.frameSize * 4); // malloc
      if (!this.statePtr || !this.inPtr || !this.outPtr) {
        throw new Error('RNNoise WASM bellek ayırma başarısız');
      }

      this.ready = true;
      this.port.postMessage({ type: 'rnnoise_ready' });
    } catch (err) {
      this.ready = false;
      this.port.postMessage({
        type: 'rnnoise_error',
        message: err instanceof Error ? err.message : String(err || 'RNNoise init failed'),
      });
    }
  }

  process(inputs, outputs) {
    const input = inputs?.[0];
    const output = outputs?.[0];
    if (!input || !output || input.length === 0 || output.length === 0) {
      return true;
    }

    const inCh0 = input[0];
    const blockLen = inCh0 ? inCh0.length : 0;
    if (blockLen === 0) return true;

    if (!this.enabled || !this.ready || !this.exports || !this.memory) {
      for (let c = 0; c < output.length; c++) {
        const src = input[c] || inCh0;
        output[c].set(src);
      }
      return true;
    }

    let inSumSq = 0;
    let outSumSq = 0;

    for (let i = 0; i < blockLen; i++) {
      const sample = inCh0[i];
      inSumSq += sample * sample;
      this.inBuf[this.inLen++] = sample;

      if (this.inLen === this.frameSize) {
        const heapF32 = new Float32Array(this.memory.buffer);
        const inIdx = this.inPtr >>> 2;
        const outIdx = this.outPtr >>> 2;

        for (let k = 0; k < this.frameSize; k++) {
          heapF32[inIdx + k] = this.inBuf[k] * 32768.0;
        }

        this.lastVadProb = this.exports.j(this.statePtr, this.outPtr, this.inPtr);

        const refreshedF32 =
          heapF32.buffer === this.memory.buffer ? heapF32 : new Float32Array(this.memory.buffer);
        for (let k = 0; k < this.frameSize; k++) {
          this.outQueue.push(Math.max(-1, Math.min(1, refreshedF32[outIdx + k] / 32768.0)));
        }
        this.inLen = 0;
      }
    }

    const outCh0 = output[0];
    if (this.outQueue.length >= blockLen) {
      for (let i = 0; i < blockLen; i++) {
        const val = this.outQueue[i];
        outCh0[i] = val;
        outSumSq += val * val;
      }
      this.outQueue.splice(0, blockLen);
    } else {
      outCh0.set(inCh0);
      outSumSq = inSumSq;
    }

    for (let c = 1; c < output.length; c++) {
      output[c].set(outCh0);
    }

    this.telemetryCounter++;
    if (this.telemetryCounter >= 24) {
      this.telemetryCounter = 0;
      const inRms = Math.sqrt(inSumSq / blockLen);
      const outRms = Math.sqrt(outSumSq / blockLen);
      const inputDb = Math.max(-72, Math.round(20 * Math.log10(inRms + 1e-6)));
      const outputDb = Math.max(-72, Math.round(20 * Math.log10(outRms + 1e-6)));
      const noiseReductionDb = Math.max(0, inputDb - outputDb);

      this.port.postMessage({
        type: 'telemetry',
        profile: 'rnnoise_ai',
        inputDb,
        outputDb,
        noiseReductionDb,
        vadSpeech: this.lastVadProb >= 0.35,
        vadProbability: Number(this.lastVadProb.toFixed(2)),
      });
    }

    return true;
  }
}

registerProcessor('rnnoise-noise-suppressor', RnnoiseWorkletProcessor);
