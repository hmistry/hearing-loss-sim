// TC-043 (T-002#AC-3)
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../../src/dsp/constants.js';
import { scaleToScene } from '../../src/dsp/level.js';
import { simulateLoss } from '../../src/dsp/loss.js';
import { limit } from '../../src/dsp/safety.js';
import { render, MAKEUP_DB } from '../../src/dsp/render.js';
import { assertSameAudio, assertDifferentAudio, makeup } from './helpers/same-audio.js';

const FS = 48000;
const audio = (left, right = Float32Array.from(left)) => ({ left, right, sampleRate: FS });
const sine = (amp, n = FS) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * 1000 * i) / FS));
const settings = (scene = 65, ears = PRESETS.age) => ({ scene, ears: { left: ears, right: ears } });
const rmsDb = (x) => 10 * Math.log10(x.reduce((p, v) => p + v * v, 0) / x.length);
const peak = (x) => x.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
// Quiet tone with clicks: scene scaling pushes the clicks far above full scale.
const clicks = () => {
  const x = sine(0.001);
  for (let i = 0; i < x.length; i += 4800) x[i] = 1;
  return x;
};

test('TC-043 T-002#AC-3 original is scene-scaled, given the playback makeup, then limited', () => {
  for (const scene of [50, 65, 80]) {
    const out = render(audio(sine(0.5)), settings(scene), 'original');
    assert.ok(Math.abs(rmsDb(out.left) - Math.min(scene - 100 + MAKEUP_DB, -10)) < 0.1, `${scene}: ${rmsDb(out.left)}`);
  }
  const scaled = scaleToScene(audio(clicks()), 80);
  assert.ok(peak(scaled.left) > 0.891, 'the input must need limiting');
  const out = render(audio(clicks()), settings(80), 'original');
  assertSameAudio(out, limit(makeup(scaled)), 'original');
  assert.ok(peak(out.left) <= 0.891);
});

test('TC-043 T-002#AC-3 loss is scene-scaled, passed through the loss, then limited, per ear', () => {
  const s = { scene: 80, ears: { left: PRESETS.severe, right: PRESETS.normal } };
  const input = audio(clicks());
  const out = render(input, s, 'loss');
  assertSameAudio(out, limit(makeup(simulateLoss(scaleToScene(input, 80), s.ears))), 'loss');
  assert.ok(peak(out.right) <= 0.891);
  assertDifferentAudio(out.left, out.right, 'ears');
});

test('TC-043 T-002#AC-3 input and settings are not mutated', () => {
  const left = clicks();
  left[10] = NaN;
  const input = audio(left, sine(1, FS));
  const before = { left: input.left.slice(), right: input.right.slice() };
  const s = settings(80);
  const copy = JSON.stringify(s);
  for (const mode of ['original', 'loss']) {
    const out = render(input, s, mode);
    assert.notEqual(out.left, input.left);
    assert.notEqual(out.right, input.right);
    assert.ok(out.left.every(Number.isFinite));
  }
  assertSameAudio(input.left, before.left, 'input left');
  assertSameAudio(input.right, before.right, 'input right');
  assert.equal(JSON.stringify(s), copy);
});

test('TC-043 T-002#AC-3 silent, empty and tiny input', () => {
  for (const mode of ['original', 'loss']) {
    for (const n of [0, 1, 100, FS]) {
      const out = render(audio(new Float32Array(n)), settings(80), mode);
      assertSameAudio(out.left, new Float32Array(n), `silent ${n}`);
      assertSameAudio(out.right, new Float32Array(n), `silent ${n}`);
      assert.equal(out.sampleRate, FS);
    }
  }
});

test('TC-043 T-002#AC-3 onProgress reports rising fractions ending at 1', () => {
  for (const mode of ['original', 'loss']) {
    const seen = [];
    render(audio(sine(0.1)), settings(), mode, (f) => seen.push(f));
    assert.ok(seen.every((f, i) => f >= 0 && f <= 1 && !(f < seen[i - 1])), `${seen}`);
    assert.equal(seen.at(-1), 1);
  }
});

test('TC-043 T-002#AC-3 loss reports real fractions about every 100 STFT frames', () => {
  const input = audio(sine(0.1, 4 * FS)); // 378 frames per ear at hop 512
  const cases = [
    [{ left: PRESETS.age, right: PRESETS.age }, 756],
    [{ left: PRESETS.normal, right: PRESETS.age }, 378], // an ear without loss has no frames to process
  ];
  for (const [ears, frames] of cases) {
    const seen = [];
    const out = render(input, { scene: 65, ears }, 'loss', (f) => seen.push(f));
    assert.equal(seen[0], 0);
    assert.equal(seen.at(-1), 1);
    assert.equal(seen.length, Math.floor(frames / 100) + 2, `${seen}`);
    for (let i = 1; i < seen.length; i++) {
      assert.ok(seen[i] > seen[i - 1], `${seen}`);
      if (i < seen.length - 1) assert.ok(seen[i] - seen[i - 1] <= 100 / frames + 1e-9, `${seen}`);
    }
    assert.ok(seen.at(-2) > 0.6, `${seen}`);
    assertSameAudio(out, render(input, { scene: 65, ears }, 'loss'), 'repeat');
  }
});

test('TC-043 T-002#AC-3 invalid mode, scene or thresholds throw RangeError', () => {
  const input = audio(sine(0.1, 100));
  for (const mode of ['bogus', undefined]) {
    assert.throws(() => render(input, settings(), mode), RangeError, `${mode}`);
  }
  for (const mode of ['original', 'loss']) {
    assert.throws(() => render(input, settings(100), mode), RangeError);
  }
  assert.throws(() => render(input, settings(65, [0, 0]), 'loss'), RangeError);
  assert.throws(() => render(input, settings(), 'aided'), RangeError, 'aided without aid settings');
});
