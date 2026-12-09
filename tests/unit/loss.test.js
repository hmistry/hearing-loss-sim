// TC-033 (T-001#AC-1)
import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, RETSPL, PRESETS } from '../../src/dsp/constants.js';
import { lossOutputHL, simulateLoss } from '../../src/dsp/loss.js';
import { assertSameAudio } from './helpers/same-audio.js';

const FS = 48000;
const flat = (t) => new Array(11).fill(t);
const audio = (left, right = Float32Array.from(left)) => ({ left, right, sampleRate: FS });
const tone = (band, hl, n = FS) => {
  const amp = Math.SQRT2 * 10 ** ((hl + RETSPL[band] - 100) / 20);
  return audio(Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * BANDS[band] * i) / FS)));
};
// dB HL, away from the first and last 250 ms.
const levelHL = (x, band) => {
  const part = x.subarray(FS / 4, x.length - FS / 4);
  return 10 * Math.log10(part.reduce((p, v) => p + v * v, 0) / part.length) + 100 - RETSPL[band];
};

test('TC-033 T-001#AC-1 lossOutputHL follows the formula and clamps T at 90', () => {
  assert.equal(lossOutputHL(70, 40), 50);
  assert.equal(lossOutputHL(40, 40), -Infinity);
  assert.equal(lossOutputHL(30, 40), -Infinity);
  assert.equal(lossOutputHL(100, 60), 100);
  assert.equal(lossOutputHL(30, 0), 30);
  assert.equal(lossOutputHL(30, -10), 30);
  assert.equal(lossOutputHL(96, 120), lossOutputHL(96, 90));
});

test('TC-033 T-001#AC-1 tone output follows lossOutputHL within 5 dB at all bands, T 5..90', () => {
  const bad = [];
  for (let b = 0; b < BANDS.length; b++) {
    for (let T = 5; T <= 90; T += 5) {
      const L = T + (100 - T) * 0.6;
      const out = simulateLoss(tone(b, L), { left: flat(T), right: flat(T) });
      const got = levelHL(out.left, b);
      if (!(Math.abs(got - lossOutputHL(L, T)) <= 5)) bad.push(`${BANDS[b]} Hz T=${T}: ${got}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('T-001#AC-1 same length, input unchanged, ears independent, no-loss ear unchanged', () => {
  for (const n of [0, 1, 100, 2047, 5000]) {
    const input = tone(4, 70, n);
    const out = simulateLoss(input, { left: flat(40), right: flat(0) });
    assert.equal(out.left.length, n);
    assertSameAudio(out.right, input.right, 'right');
    assert.notEqual(out.right, input.right);
    assertSameAudio(input.left, tone(4, 70, n).left, 'input left');
    assert.equal(out.sampleRate, FS);
  }
});

test('T-001#AC-1 a band without loss is reconstructed up to both ends', () => {
  const input = tone(4, 70, 5000);
  const ear = [40, ...flat(0).slice(1)]; // loss only at 125 Hz, so the STFT path runs
  const out = simulateLoss(input, { left: ear, right: ear });
  assert.ok(Math.abs(out.left[2500] - input.left[2500]) < 1e-6);
  // The abrupt start and end of the clip spill a little into the lossy band, hence the wider tolerance.
  for (const i of [1, 12, 4999]) assert.ok(Math.abs(out.left[i] - input.left[i]) < 0.01, `sample ${i}`);
});

test('T-001#AC-1 silence and non-finite samples give finite output', () => {
  const x = tone(4, 70).left.slice();
  x[100] = NaN;
  x[200] = Infinity;
  const ears = { left: PRESETS.age, right: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 40] };
  for (const input of [audio(x), audio(new Float32Array(FS))]) {
    const out = simulateLoss(input, ears);
    assert.ok(out.left.every(Number.isFinite));
    assert.ok(out.right.every(Number.isFinite));
  }
  const after = simulateLoss(audio(x), { left: flat(40), right: flat(40) });
  assert.ok(Math.abs(levelHL(after.left, 4) - 50) <= 5);
});

test('T-001#AC-1 invalid thresholds throw RangeError', () => {
  const input = tone(4, 70, 100);
  for (const bad of [undefined, flat(0).slice(1), flat(NaN), flat('20')]) {
    assert.throws(() => simulateLoss(input, { left: bad, right: flat(0) }), RangeError);
    assert.throws(() => simulateLoss(input, { left: flat(0), right: bad }), RangeError);
  }
});
