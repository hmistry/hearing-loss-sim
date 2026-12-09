import { BANDS } from './constants.js';

// The STFT shared by the hearing loss and the aid: one smoothed level and one gain per band.
export const FS = 48000;
const N = 2048;
const HOP = 512;
const PROGRESS_FRAMES = 100;
const WINDOW = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
const WINDOW_POWER = WINDOW.reduce((sum, w) => sum + w * w, 0);
// Summed w² of the overlapping windows: the same at every sample.
const OVERLAP = WINDOW_POWER / HOP;
const COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N));
const SIN = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N));
const ATTACK = Math.exp(-HOP / (0.005 * FS));
const RELEASE = Math.exp(-HOP / (0.05 * FS));
// Band edges are the geometric means of neighbouring centres; the end bands extend to 0 and Nyquist.
const EDGES = BANDS.slice(1).map((f, i) => Math.sqrt(f * BANDS[i]));
const BIN_BAND = Uint8Array.from({ length: N / 2 + 1 }, (_, k) => EDGES.filter((e) => e <= (k * FS) / N).length);

// In-place radix-2 FFT of length N. Swapping re and im gives the unscaled inverse.
function fft(re, im) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const half = len >> 1;
    const step = N / len;
    for (let start = 0; start < N; start += len) {
      for (let k = 0; k < half; k++) {
        const a = start + k;
        const b = a + half;
        const wr = COS[k * step];
        const wi = -SIN[k * step];
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

export const frameCount = (length) => Math.ceil((length + N - HOP) / HOP);

// Calls onProgress(done / total) after every PROGRESS_FRAMES frames; the returned function counts one frame.
export function frameCounter(total, onProgress) {
  let done = 0;
  return () => {
    if (++done % PROGRESS_FRAMES === 0) onProgress(done / total);
  };
}

export const checkBands = (values) => values?.length === BANDS.length && Array.prototype.every.call(values, Number.isFinite);

// Per frame, setGains(smoothedPower, gain) turns each band's smoothed power P_b (linear, full scale = 1) into its
// linear gain. Returns a new array of the same length.
export function processEar(x, setGains, onFrame) {
  const out = new Float32Array(x.length);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const power = new Float64Array(BANDS.length);
  const smoothed = new Float64Array(BANDS.length);
  const gain = new Float64Array(BANDS.length);
  const first = HOP - N; // zero padding, so every sample is under the same number of windows
  for (let start = first; start < x.length; start += HOP) {
    for (let j = 0; j < N; j++) {
      const v = x[start + j]; // undefined outside the clip
      re[j] = Number.isFinite(v) ? v * WINDOW[j] : 0;
      im[j] = 0;
    }
    fft(re, im);
    power.fill(0);
    for (let k = 0; k <= N / 2; k++) {
      const sides = k === 0 || k === N / 2 ? 1 : 2;
      power[BIN_BAND[k]] += sides * (re[k] * re[k] + im[k] * im[k]);
    }
    for (let b = 0; b < BANDS.length; b++) {
      const p = power[b] / (N * WINDOW_POWER);
      const keep = p > smoothed[b] ? ATTACK : RELEASE;
      smoothed[b] = start === first ? p : p + keep * (smoothed[b] - p);
    }
    setGains(smoothed, gain);
    for (let k = 0; k < N; k++) {
      const g = gain[BIN_BAND[Math.min(k, N - k)]];
      re[k] *= g;
      im[k] *= g;
    }
    fft(im, re);
    const end = Math.min(N, x.length - start);
    for (let j = Math.max(0, -start); j < end; j++) out[start + j] += (re[j] * WINDOW[j]) / (N * OVERLAP);
    onFrame();
  }
  return out;
}
