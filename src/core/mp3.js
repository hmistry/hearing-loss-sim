// Encodes stereo float audio as a 256 kbps CBR MP3 (wasm-media-encoders, bundled), and joins renders. Pure apart
// from yielding to the page between batches.
import { createEncoder, createMp3Encoder } from 'wasm-media-encoders';

const BITRATE = 256;
const BATCH = 1152 * 40; // frames per yield: about 1 s at 48 kHz

const clip = (src, from, to) => {
  const out = new Float32Array(to - from);
  for (let i = from; i < to; i++) out[i - from] = Math.min(1, Math.max(-1, src[i]));
  return out;
};

// `signal` (an AbortSignal) stops it between batches: the promise rejects with an AbortError.
export async function encodeMp3({ left, right, sampleRate }, onProgress, signal) {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new RangeError('sample rate');
  // In the page the build injects the WASM bytes (the CSP blocks the library's own data: URI load).
  const encoder = typeof __MP3_WASM__ === 'string'
    ? await createEncoder('audio/mpeg', Uint8Array.from(atob(__MP3_WASM__), (c) => c.charCodeAt(0)))
    : await createMp3Encoder();
  encoder.configure({ sampleRate, channels: 2, bitrate: BITRATE });
  const frames = Math.min(left.length, right.length);
  const chunks = [];
  const keep = (chunk) => { if (chunk.length) chunks.push(chunk.slice()); }; // the encoder owns its buffer
  for (let from = 0; from < frames; from += BATCH) {
    signal?.throwIfAborted();
    const to = Math.min(frames, from + BATCH);
    keep(encoder.encode([clip(left, from, to), clip(right, from, to)]));
    if (onProgress) onProgress(to / frames);
    await new Promise((resolve) => setTimeout(resolve));
  }
  signal?.throwIfAborted();
  keep(encoder.finalize());
  if (onProgress && frames === 0) onProgress(1);
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out.buffer;
}

// Joins two renders with silence between them, as one clip. Pure: the inputs are not changed.
export function joinWithGap(first, second, seconds) {
  if (first.sampleRate !== second.sampleRate) throw new RangeError('sample rate');
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('gap');
  const gap = Math.round(seconds * first.sampleRate);
  const join = (a, b) => {
    const out = new Float32Array(a.length + gap + b.length);
    out.set(a, 0);
    out.set(b, a.length + gap);
    return out;
  };
  return { left: join(first.left, second.left), right: join(first.right, second.right), sampleRate: first.sampleRate };
}
