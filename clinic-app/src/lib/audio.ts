/**
 * Browser audio for the scribe: record or decode to 16 kHz mono 16-bit WAV.
 * About 2 MB per minute, which every AI audio path accepts. Everything happens in the browser.
 */
const RATE = 16_000;

export function encodeWavMono16(chunks: Float32Array[], sampleRate = RATE): Blob {
  let frames = 0;
  for (const c of chunks) frames += c.length;
  const dataBytes = frames * 2;
  const view = new DataView(new ArrayBuffer(44 + dataBytes));
  const ascii = (o: number, s: string) => [...s].forEach((ch, i) => view.setUint8(o + i, ch.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);
  let o = 44;
  for (const c of chunks) {
    for (let i = 0; i < c.length; i++) {
      const s = Math.max(-1, Math.min(1, c[i]));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

async function resample(mono: Float32Array, fromRate: number): Promise<Float32Array> {
  if (fromRate === RATE) return mono;
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil((mono.length / fromRate) * RATE)), RATE);
  const buffer = offline.createBuffer(1, mono.length, fromRate);
  buffer.getChannelData(0).set(mono);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start();
  return (await offline.startRendering()).getChannelData(0);
}

type AudioCtor = typeof AudioContext;
const audioCtor = (): AudioCtor =>
  window.AudioContext ?? (window as unknown as { webkitAudioContext: AudioCtor }).webkitAudioContext;

/** Any browser-decodable file (wav, mp3, m4a, webm, ogg, flac) to 16 kHz mono WAV. */
export async function fileToWav16k(file: File): Promise<{ wav: Blob; seconds: number }> {
  const ctx = new (audioCtor())();
  try {
    let decoded: AudioBuffer;
    try {
      decoded = await ctx.decodeAudioData(await file.arrayBuffer());
    } catch {
      throw new Error("This browser could not read that audio file. Try WAV, MP3, M4A or WebM.");
    }
    const mono = new Float32Array(decoded.length);
    const n = Math.max(1, decoded.numberOfChannels);
    for (let ch = 0; ch < n; ch++) {
      const d = decoded.getChannelData(ch);
      for (let i = 0; i < mono.length; i++) mono[i] += d[i] / n;
    }
    const out = await resample(mono, decoded.sampleRate);
    return { wav: encodeWavMono16([out]), seconds: Math.round(out.length / RATE) };
  } finally {
    void ctx.close().catch(() => undefined);
  }
}

export interface Capture {
  setPaused(p: boolean): void;
  stop(): Promise<{ wav: Blob; seconds: number }>;
  cancel(): void;
}

/** Live capture from a microphone stream. The caller owns the stream's tracks. */
export async function startCapture(stream: MediaStream, onLevel?: (rms: number) => void): Promise<Capture> {
  const Ctx = audioCtor();
  let ctx: AudioContext;
  try {
    ctx = new Ctx({ sampleRate: RATE });
  } catch {
    ctx = new Ctx();
  }
  if (ctx.state !== "running") await ctx.resume();

  const source = ctx.createMediaStreamSource(stream);
  const mute = ctx.createGain();
  mute.gain.value = 0; // keeps the graph pulling without echoing the room back
  const chunks: Float32Array[] = [];
  let paused = false;
  let done = false;

  const push = (s: Float32Array) => {
    if (done || paused || !s.length) return;
    chunks.push(s);
    if (onLevel) {
      let sum = 0;
      for (let i = 0; i < s.length; i++) sum += s[i] * s[i];
      onLevel(Math.sqrt(sum / s.length));
    }
  };

  let node: AudioNode;
  try {
    if (!ctx.audioWorklet) throw new Error("no worklet");
    await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}worklets/pcm-recorder.js`);
    const w = new AudioWorkletNode(ctx, "pcm-recorder");
    w.port.onmessage = (e: MessageEvent) => {
      const d = e.data;
      if (d instanceof Float32Array) push(d);
      else if (d instanceof ArrayBuffer) push(new Float32Array(d));
    };
    node = w;
  } catch {
    const sp = ctx.createScriptProcessor(4096, 1, 1);
    sp.onaudioprocess = (e) => push(e.inputBuffer.getChannelData(0).slice(0));
    node = sp;
  }
  source.connect(node);
  node.connect(mute);
  mute.connect(ctx.destination);

  const close = () => {
    done = true;
    try {
      source.disconnect();
      node.disconnect();
    } catch {
      /* already torn down */
    }
    void ctx.close().catch(() => undefined);
  };

  return {
    setPaused: (p) => {
      paused = p;
    },
    stop: async () => {
      if (!chunks.length) {
        close();
        throw new Error("No audio was captured. Check the microphone and try again.");
      }
      let total = 0;
      chunks.forEach((c) => (total += c.length));
      const merged = new Float32Array(total);
      let o = 0;
      for (const c of chunks) {
        merged.set(c, o);
        o += c.length;
      }
      const rate = ctx.sampleRate;
      close();
      const out = await resample(merged, rate);
      return { wav: encodeWavMono16([out]), seconds: Math.round(out.length / RATE) };
    },
    cancel: close,
  };
}
