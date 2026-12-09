// TC-035 (T-001#AC-2)
import test from 'node:test';
import assert from 'node:assert/strict';
import { FS_SPL } from '../../src/dsp/constants.js';
import { scaleToScene } from '../../src/dsp/level.js';
import { assertSameAudio } from './helpers/same-audio.js';

const FS = 48000;
const audio = (left, right = Float32Array.from(left)) => ({ left, right, sampleRate: FS });
const sine = (amp, n = 2 * FS) =>
  Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * 1000 * i) / FS));
const rmsDb = (x) => 10 * Math.log10(x.reduce((p, v) => p + v * v, 0) / x.length);
const gainDb = (out, input) => 20 * Math.log10(out[12] / input[12]);

test('TC-035 T-001#AC-2 one gain reaches spl-100 dBFS at 50, 65 and 80 SPL', () => {
  const input = audio(sine(0.1));
  for (const spl of [50, 65, 80]) {
    const out = scaleToScene(input, spl);
    assert.ok(Math.abs(rmsDb(out.left) - (spl - FS_SPL)) < 0.01);
    assertSameAudio(out.right, out.left, 'channels');
    assert.equal(out.sampleRate, FS);
  }
  assertSameAudio(input.left, sine(0.1), 'input mutated');
});

test('TC-035 T-001#AC-2 boost is at most 40 dB and silence stays silent', () => {
  const faint = audio(sine(1e-5));
  assert.ok(Math.abs(gainDb(scaleToScene(faint, 80).left, faint.left) - 40) < 0.01);
  const silent = scaleToScene(audio(new Float32Array(FS)), 65);
  assert.ok(silent.left.every((v) => v === 0));
  assert.equal(scaleToScene(audio(new Float32Array(0)), 65).left.length, 0);
});

test('TC-035 T-001#AC-2 blocks more than 30 dB below the loudest are gated out', () => {
  // 2 s tone (5 whole blocks) then 8 s at 40 dB lower.
  const x = new Float32Array(10 * FS);
  x.set(sine(0.0005, 8 * FS), 2 * FS);
  x.set(sine(0.05));
  const out = scaleToScene(audio(x), 65);
  assert.ok(Math.abs(rmsDb(out.left.subarray(0, 2 * FS)) + 35) < 0.01);
});

test('TC-035 T-001#AC-2 channels are measured together and get the same gain', () => {
  const input = audio(sine(0.1), sine(0.01));
  const out = scaleToScene(input, 65);
  assert.ok(Math.abs(gainDb(out.left, input.left) - gainDb(out.right, input.right)) < 1e-4);
  const power = (10 ** (rmsDb(out.left) / 10) + 10 ** (rmsDb(out.right) / 10)) / 2;
  assert.ok(Math.abs(10 * Math.log10(power) + 35) < 0.01);
});

test('TC-035 T-001#AC-2 short clips and non-finite samples still scale', () => {
  const short = scaleToScene(audio(sine(0.1, 480)), 65);
  assert.ok(Math.abs(rmsDb(short.left) + 35) < 0.01);
  const x = sine(0.1);
  x[100] = NaN;
  x[200] = -Infinity;
  const out = scaleToScene(audio(x), 65);
  assert.ok(out.left.every(Number.isFinite));
  assert.ok(Math.abs(rmsDb(out.left) + 35) < 0.01);
});

test('T-001#AC-2 an spl other than 50, 65 or 80 throws RangeError', () => {
  for (const spl of [undefined, NaN, 60, '65']) {
    assert.throws(() => scaleToScene(audio(sine(0.1, 10)), spl), RangeError);
  }
});
