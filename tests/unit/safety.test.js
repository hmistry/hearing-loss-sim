// TC-037 (T-002#AC-1), TC-040 (T-002#AC-2)
import test from 'node:test';
import assert from 'node:assert/strict';
import { limit } from '../../src/dsp/safety.js';
import { assertSameAudio } from './helpers/same-audio.js';

const FS = 48000;
const WINDOW = 6000;
const audio = (left, right = Float32Array.from(left)) => ({ left, right, sampleRate: FS });
const square = (n, amp = 1) => Float32Array.from({ length: n }, (_, i) => (i % 48 < 24 ? amp : -amp));
const sine = (amp, n = FS) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * 1000 * i) / FS));
// Park-Miller noise.
const noise = (n, amp, seed = 1) => {
  let s = seed;
  return Float32Array.from({ length: n }, () => {
    s = (s * 48271) % 2147483647;
    return amp * ((s / 2147483647) * 2 - 1);
  });
};

// Peak <= 0.891 and every window, summed from scratch via prefix sums, at most -10 dBFS (+0.01 dB).
function assertSafe(x, label) {
  const w = Math.min(WINDOW, x.length);
  const sum = new Float64Array(x.length + 1);
  for (let i = 0; i < x.length; i++) {
    assert.ok(Math.abs(x[i]) <= 0.891, `${label} sample ${i}: ${x[i]}`); // also fails on NaN
    sum[i + 1] = sum[i] + x[i] * x[i];
  }
  for (let i = w; w && i <= x.length; i++) {
    const db = 10 * Math.log10((sum[i] - sum[i - w]) / w);
    assert.ok(db <= -9.99, `${label} window ending ${i - 1}: ${db} dBFS`);
  }
}
const safe = (input, label) => {
  const out = limit(input);
  assert.equal(out.sampleRate, FS);
  for (const ch of ['left', 'right']) {
    assert.ok(out[ch] instanceof Float32Array);
    assert.equal(out[ch].length, input[ch].length, label);
    assertSafe(out[ch], `${label} ${ch}`);
  }
  return out;
};

test('TC-037 T-002#AC-1 full-scale, huge and non-finite input stays within peak and window limits', () => {
  const dirty = noise(FS, 4);
  for (let i = 0; i < FS; i += 97) dirty[i] = [NaN, Infinity, -Infinity, 1e30][(i / 97) % 4];
  const inputs = {
    dirty,
    square: square(FS),
    huge: noise(FS, 1e30),
    dc: new Float32Array(FS).fill(-1),
    nan: new Float32Array(FS).fill(NaN),
    inf: new Float32Array(FS).fill(-Infinity),
  };
  for (const [name, x] of Object.entries(inputs)) safe(audio(x), name);
});

test('TC-037 T-002#AC-1 boundary lengths, including shorter than one window', () => {
  for (const n of [0, 1, 2, 100, 2399, 5999, 6000, 6001, 11999, 12001]) {
    safe(audio(square(n)), `square n=${n}`);
    safe(audio(noise(n, 3, 7)), `noise n=${n}`);
  }
});

test('TC-037 T-002#AC-1 bursts at either end and of varying level at any offset', () => {
  for (const at of [0, 1, 17999, 30000, FS - 3000]) {
    const x = new Float32Array(FS);
    x.set(square(3000), at);
    safe(audio(x), `burst at ${at}`);
  }
  const x = noise(4 * FS, 1, 3);
  const level = noise(200, 1.5, 11);
  for (let i = 0; i < x.length; i++) x[i] *= Math.abs(level[Math.floor(i / 977)]);
  safe(audio(x), 'varying level');
});

test('TC-037 T-002#AC-1 gain reduction is ramped in ahead of the loud part and back out', () => {
  const x = new Float32Array(2 * FS).fill(0.1);
  x.fill(0.891, FS, FS + 12000);
  const out = safe(audio(x), 'step').left;
  const gain = (i) => out[i] / x[i];
  for (let i = 1; i < x.length; i++) {
    assert.ok(Math.abs(gain(i) - gain(i - 1)) <= 1 / 2400 + 1e-6, `gain step at ${i}`);
  }
  assert.ok(gain(FS - 1) < 0.5, 'already reduced when the loud part starts');
});

test('TC-037 T-002#AC-1 the loud part is turned down to the limit, not muted', () => {
  const out = safe(audio(square(FS)), 'square').left;
  assert.ok(Math.abs(Math.abs(out[FS / 2]) - Math.sqrt(0.1)) < 1e-4);
});

test('TC-040 T-002#AC-2 quiet audio is unchanged, in new arrays', () => {
  // A sine of amplitude 0.447 is just under -10 dBFS RMS.
  const inputs = [sine(0.1), sine(0.447), noise(FS, 0.5), new Float32Array(FS), new Float32Array(0)];
  for (const x of [...inputs, Float32Array.of(0.3), square(5999, 0.31)]) {
    const input = audio(x);
    const out = limit(input);
    assertSameAudio(out.left, x, 'left');
    assertSameAudio(out.right, x, 'right');
    assert.notEqual(out.left, input.left);
    assert.notEqual(out.right, input.right);
  }
});

test('TC-040 T-002#AC-2 audio away from a loud part is unchanged in both channels', () => {
  const x = sine(0.1, 2 * FS);
  x.set(square(3000), FS);
  const quiet = sine(0.1, 2 * FS);
  const out = limit(audio(x, quiet));
  for (const [got, want] of [[out.left, x], [out.right, quiet]]) {
    assertSameAudio(got.subarray(0, FS - 12000), want.subarray(0, FS - 12000), 'before');
    assertSameAudio(got.subarray(FS + 15000), want.subarray(FS + 15000), 'after');
  }
});

test('TC-037 T-002#AC-1 one gain curve for both channels: uneven ears keep their L/R ratio', () => {
  const loud = square(FS, 0.8);
  const soft = square(FS, 0.2);
  for (const [left, right] of [[loud, soft], [soft, loud]]) {
    const out = safe(audio(left, right), 'uneven ears');
    assert.ok(Math.abs(out.left[FS / 2]) < Math.abs(left[FS / 2]), 'both channels are turned down');
    assert.ok(Math.abs(out.right[FS / 2]) < Math.abs(right[FS / 2]), 'both channels are turned down');
    for (let i = 0; i < FS; i++) {
      assert.ok(Math.abs(out.left[i] / out.right[i] - left[i] / right[i]) < 1e-5, `ratio at ${i}`);
    }
  }
});

test('TC-037 T-002#AC-1 each channel meets the bound when their loud parts differ in time', () => {
  const left = noise(3 * FS, 0.05, 5);
  const right = noise(3 * FS, 0.05, 9);
  left.set(square(9000), FS / 2);
  right.set(square(9000), 2 * FS);
  safe(audio(left, right), 'staggered');
});

test('TC-037 T-002#AC-1 channels of different length throw RangeError', () => {
  assert.throws(() => limit(audio(square(100), square(99))), RangeError);
  assert.throws(() => limit(audio(square(0), square(1))), RangeError);
});

test('TC-040 T-002#AC-2 quiet audio with non-finite samples only has those zeroed; input not mutated', () => {
  const x = sine(0.1);
  x[100] = NaN;
  x[200] = Infinity;
  const before = x.slice();
  const want = x.slice();
  want[100] = 0;
  want[200] = 0;
  assertSameAudio(limit(audio(x)).left, want, 'limited');
  assertSameAudio(x, before, 'input mutated');
});
