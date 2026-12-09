// Shared signal helpers for the node acceptance tests. No code under test is imported at module level.
import assert from 'node:assert/strict';

export const FS = 48000;
export const BANDS = [125, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000];
export const RETSPL = [45, 25.5, 11.5, 7.5, 7, 6.5, 9, 10, 9.5, 15.5, 13];
export const PEAK = 0.891;

const src = (p) => import(new URL(`../../../src/${p}`, import.meta.url).href);
export const load = {
  level: () => src('dsp/level.js'),
  loss: () => src('dsp/loss.js'),
  safety: () => src('dsp/safety.js'),
  render: () => src('dsp/render.js'),
  state: () => src('core/state.js'),
};

export const audio = (left, right = Float32Array.from(left)) => ({ left, right, sampleRate: FS });
export const clone = (a) => audio(a.left.slice(), a.right.slice());
export const flat = (t) => new Array(11).fill(t);

export function sine(freq, amp, n = FS) {
  return Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / FS));
}
export const toneAt = (band, levelHL, n = FS) =>
  audio(sine(BANDS[band], Math.SQRT2 * 10 ** ((levelHL + RETSPL[band] - 100) / 20), n));

export function noise(n, amp, seed = 1) {
  let s = seed;
  return Float32Array.from({ length: n }, () => {
    s = (s * 48271) % 2147483647;
    return amp * ((s / 2147483647) * 2 - 1);
  });
}

export function rmsDb(x, from = 0, to = x.length) {
  let p = 0;
  for (let i = from; i < to; i++) p += x[i] * x[i];
  return 10 * Math.log10(p / (to - from));
}
// Level in dB HL, away from the first and last 250 ms.
export const levelHL = (x, band) => rmsDb(x, FS / 4, x.length - FS / 4) + 100 - RETSPL[band];

export function assertSafe(a, label = '') {
  for (const ch of ['left', 'right']) {
    const x = a[ch];
    const w = Math.min(6000, x.length);
    const max = w * 10 ** ((-10 + 0.01) / 10);
    let sum = 0;
    for (let i = 0; i < x.length; i++) {
      assert.ok(Number.isFinite(x[i]), `${label} ${ch}[${i}] not finite`);
      assert.ok(Math.abs(x[i]) <= PEAK + 1e-6, `${label} ${ch}[${i}] peak ${x[i]}`);
      sum += x[i] * x[i];
      if (i >= w) sum -= x[i - w] * x[i - w];
      if (i >= w - 1) assert.ok(sum <= max, `${label} ${ch} window ending ${i}: ${10 * Math.log10(sum / w)} dBFS`);
    }
  }
}

export function assertSame(actual, expected, tol = 0, label = '') {
  assert.equal(actual.length, expected.length, `${label} length`);
  for (let i = 0; i < actual.length; i++) {
    const same = Object.is(actual[i], expected[i]) || Math.abs(actual[i] - expected[i]) <= tol;
    if (!same) assert.fail(`${label} sample ${i}: ${actual[i]} != ${expected[i]}`);
  }
}
