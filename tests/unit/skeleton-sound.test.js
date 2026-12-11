// TC-049 (T-003#AC-2): the sound and settings the walking skeleton plays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../../src/dsp/constants.js';
import { makeSample } from '../../src/dsp/samples.js';
import { initialSettings } from '../../src/core/state.js';
import { syntheticSample } from '../helpers/synthetic-voice.js';
import { assertSameAudio } from './helpers/same-audio.js';

const FS = 48000;
const rmsDb = (x, from = 0, to = x.length) => {
  let p = 0;
  for (let i = from; i < to; i++) p += x[i] * x[i];
  return 10 * Math.log10(p / (to - from));
};

test('TC-049 T-003#AC-2 voice is 6 s of 48 kHz stereo, identical on every call', () => {
  const a = syntheticSample('voice');
  assert.equal(a.sampleRate, FS);
  assert.equal(a.left.length, 6 * FS);
  assertSameAudio(a.right, a.left, 'channels');
  assert.notEqual(a.right.buffer, a.left.buffer);
  assertSameAudio(syntheticSample('voice'), a, 'repeat');
});

test('TC-049 T-003#AC-2 voice is audible, finite, within full scale and has syllables', () => {
  const { left } = syntheticSample('voice');
  assert.ok(left.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.9));
  assert.ok(rmsDb(left) > -30);
  const blocks = [];
  for (let i = 0; i + 2400 <= left.length; i += 2400) blocks.push(rmsDb(left, i, i + 2400));
  assert.ok(Math.max(...blocks) - Math.min(...blocks) > 20, 'loud and quiet parts');
});

test('TC-049 T-003#AC-2 voice has energy above 3 kHz (consonant bursts)', () => {
  const { left } = syntheticSample('voice');
  const high = left.map((v, i) => (v - 2 * (left[i - 1] ?? 0) + (left[i - 2] ?? 0)) / 4);
  assert.ok(rmsDb(high) > rmsDb(left) - 35);
});

test('TC-049 T-003#AC-2 edge: unknown sample names are rejected', () => {
  for (const name of ['', 'voice', 'bogus', undefined]) assert.throws(() => makeSample(name), RangeError);
});

test('TC-049 T-003#AC-2 initial settings are the data model defaults', () => {
  const s = initialSettings();
  assert.equal(s.profile, 'age');
  assert.equal(s.linkEars, true);
  assert.equal(s.scene, 65);
  assert.deepEqual(s.ears, { left: PRESETS.age, right: PRESETS.age });
  assert.equal(s.custom, null);
  assert.equal(s.aid.enabled, false);
  for (const ear of ['left', 'right']) {
    assert.equal(s.aid[ear].gains.length, 11);
    assert.equal(s.aid[ear].ratio, 1);
  }
  assert.deepEqual(s.tinnitus, { enabled: false, freq: 4000, levelDb: -45, ear: 'both' });
});

test('TC-049 T-003#AC-2 edge: settings share no arrays with presets or each other', () => {
  const a = initialSettings();
  a.ears.left[0] = 120;
  a.aid.left.gains[0] = 50;
  assert.equal(a.ears.right[0], 10);
  assert.equal(a.aid.right.gains[0], 0);
  assert.equal(PRESETS.age[0], 10);
  assert.equal(initialSettings().ears.left[0], 10);
});
