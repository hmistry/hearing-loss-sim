// T-007#AC-1: TC-071 (makeSample twice gives identical 6 s stereo audio, the picker loads each).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSample } from '../../src/dsp/samples.js';
import { describeSource } from '../../src/core/source.js';
import { buildHtml } from '../../scripts/build.mjs';
import { assertSameAudio, assertDifferentAudio } from './helpers/same-audio.js';

const FS = 48000;
const KINDS = ['voice', 'noise', 'sweep'];

test('TC-071 T-007#AC-1 each sample is identical on every call, 6 s stereo, finite and not silent', () => {
  for (const kind of KINDS) {
    const a = makeSample(kind);
    const b = makeSample(kind);
    assert.equal(a.sampleRate, FS, kind);
    assert.equal(a.left.length, 6 * FS, kind);
    assert.equal(a.right.length, 6 * FS, kind);
    assert.ok(a.left instanceof Float32Array && a.right instanceof Float32Array, kind);
    assertSameAudio(a.left, b.left, `${kind} left`);
    assertSameAudio(a.right, b.right, `${kind} right`);
    assert.ok(a.left.every(Number.isFinite), kind);
    const peak = a.left.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(peak > 0.05 && peak <= 1, `${kind} peak ${peak}`);
    assert.notEqual(a.left, b.left, `${kind} returns fresh buffers`);
  }
});

test('TC-071 T-007#AC-1 the three samples differ from each other', () => {
  const [v, n, s] = KINDS.map((k) => makeSample(k).left);
  assertDifferentAudio(v, n, 'voice, noise');
  assertDifferentAudio(v, s, 'voice, sweep');
  assertDifferentAudio(n, s, 'noise, sweep');
});

test('TC-071 T-007#AC-1 sweep rises in pitch; noise is voice plus noise in the pauses', () => {
  const crossings = (x, from, to) => {
    let c = 0;
    for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 !== x[i] < 0) c++;
    return c;
  };
  const sweep = makeSample('sweep').left;
  const early = crossings(sweep, FS / 2, FS);
  const late = crossings(sweep, 5 * FS, 5.5 * FS);
  assert.ok(late > 3 * early, `crossings ${early} then ${late}`);
  // Voice pauses 7 of 8 syllables in: 1.75 s to 2 s is silent in voice, filled with noise in noise.
  const voice = makeSample('voice').left.slice(1.8 * FS, 1.95 * FS);
  const noise = makeSample('noise').left.slice(1.8 * FS, 1.95 * FS);
  assert.ok(voice.every((v) => v === 0));
  assert.ok(noise.some((v) => Math.abs(v) > 0.01));
});

test('TC-071 T-007#AC-1 an unknown sample id throws RangeError', () => {
  assert.throws(() => makeSample('babble'), RangeError);
  assert.throws(() => makeSample(), RangeError);
});

test('TC-071 T-007#AC-1 describeSource gives the name and the duration as m:ss', () => {
  assert.equal(describeSource('Voice', 6), 'Voice, 0:06');
  assert.equal(describeSource('hello.wav', 125.4), 'hello.wav, 2:05');
  assert.equal(describeSource('x', 0.2), 'x, 0:00');
});

test('TC-071 T-007#AC-1 the page has a tile for each sample and a source-info line', async () => {
  const html = await buildHtml();
  for (const id of ['sample-voice', 'sample-noise', 'sample-sweep', 'source-info']) {
    assert.match(html, new RegExp(`data-testid="${id}"`), id);
  }
});
