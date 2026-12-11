// T-007#AC-1: TC-071 (makeSample twice gives identical 10 s sweep audio, the picker has a tile for each sound).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSample } from '../../src/dsp/samples.js';
import { describeSource } from '../../src/core/source.js';
import { buildHtml } from '../../scripts/build.mjs';
import { assertSameAudio } from './helpers/same-audio.js';

const FS = 48000;

test('TC-071 T-007#AC-1 the sweep is identical on every call, 10 s stereo, finite and not silent', () => {
  const a = makeSample('sweep');
  const b = makeSample('sweep');
  assert.equal(a.sampleRate, FS);
  assert.equal(a.left.length, 10 * FS);
  assert.equal(a.right.length, 10 * FS);
  assert.ok(a.left instanceof Float32Array && a.right instanceof Float32Array);
  assertSameAudio(a.left, b.left, 'left');
  assertSameAudio(a.right, b.right, 'right');
  assert.ok(a.left.every(Number.isFinite));
  const peak = a.left.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(peak > 0.05 && peak <= 1, `peak ${peak}`);
  assert.notEqual(a.left, b.left, 'returns fresh buffers');
});

test('TC-071 T-007#AC-1 the sweep rises in pitch', () => {
  const crossings = (x, from, to) => {
    let c = 0;
    for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 !== x[i] < 0) c++;
    return c;
  };
  const sweep = makeSample('sweep').left;
  const early = crossings(sweep, FS / 2, FS);
  const late = crossings(sweep, 9 * FS, 9.5 * FS);
  assert.ok(late > 3 * early, `crossings ${early} then ${late}`);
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
