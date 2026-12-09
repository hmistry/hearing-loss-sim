// TC-107 TC-109 (T-015#AC-1), TC-110 TC-112 (T-015#AC-2): addTinnitus, its place in render, and the state setters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addTinnitus } from '../../src/dsp/safety.js';
import { render } from '../../src/dsp/render.js';
import {
  initialSettings, selectProfile, setTinnitusEnabled, setTinnitusFreq, setTinnitusLevel, setTinnitusEar,
} from '../../src/core/state.js';
import { assertSameAudio } from './helpers/same-audio.js';

const FS = 48000;
const silent = (n = FS) => ({ left: new Float32Array(n), right: new Float32Array(n), sampleRate: FS });
const sine = (freq, amp, n = FS) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / FS));
const peakDb = (x) => 20 * Math.log10(x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) + 1e-12);
const rmsDb = (x) => 10 * Math.log10(x.reduce((p, v) => p + v * v, 0) / x.length + 1e-30);
// Peak amplitude of one frequency, in dBFS.
function toneDb(x, freq) {
  let re = 0;
  let im = 0;
  for (let i = 0; i < x.length; i++) {
    re += x[i] * Math.cos((2 * Math.PI * freq * i) / FS);
    im += x[i] * Math.sin((2 * Math.PI * freq * i) / FS);
  }
  return 20 * Math.log10((2 * Math.hypot(re, im)) / x.length + 1e-12);
}
const noise = (n, amp, seed = 3) => {
  let s = seed;
  return Float32Array.from({ length: n }, () => {
    s = (s * 48271) % 2147483647;
    return amp * ((s / 2147483647) * 2 - 1);
  });
};
const source = (amp = 0.05) => ({ left: noise(2 * FS, amp, 7), right: noise(2 * FS, amp, 11), sampleRate: FS });
const on = (settings, tinnitus) => ({ ...settings, tinnitus: { ...settings.tinnitus, enabled: true, ...tinnitus } });

test('TC-107 T-015#AC-1 addTinnitus puts a sine at the level in the chosen ear only, without touching the input', () => {
  const a = silent();
  const before = a.left.slice();
  const l = addTinnitus(a, { freq: 4000, levelDb: -40, ear: 'left' });
  assertSameAudio(a.left, before, 'input');
  assert.equal(l.sampleRate, FS);
  assert.equal(l.left.length, FS);
  assert.ok(Math.abs(peakDb(l.left) + 40) < 0.1);
  assert.ok(Math.abs(toneDb(l.left, 4000) + 40) < 0.1);
  assert.ok(l.right.every((v) => v === 0));
  const r = addTinnitus(a, { freq: 4000, levelDb: -40, ear: 'right' });
  assert.ok(r.left.every((v) => v === 0));
  assert.ok(Math.abs(peakDb(r.right) + 40) < 0.1);
  const b = addTinnitus(a, { freq: 4000, levelDb: -40, ear: 'both' });
  assert.ok(Math.abs(peakDb(b.left) + 40) < 0.1 && Math.abs(peakDb(b.right) + 40) < 0.1);
});

test('TC-107 T-015#AC-1 the tone is added on top of the audio', () => {
  const base = { left: sine(500, 0.1), right: sine(500, 0.1), sampleRate: FS };
  const out = addTinnitus(base, { freq: 4000, levelDb: -40, ear: 'right' });
  assertSameAudio(out.left, base.left, 'untouched ear');
  assert.ok(Math.abs(toneDb(out.right, 500) + 20) < 0.5);
  assert.ok(Math.abs(toneDb(out.right, 4000) + 40) < 0.5);
});

test('TC-107 T-015#AC-1 render adds it to loss and aided in the chosen ear, never to original', () => {
  const base = selectProfile(initialSettings(), 'moderate');
  const aided = { ...base, aid: { ...base.aid, enabled: true } };
  const src = source();
  for (const [mode, settings] of [['loss', base], ['aided', aided]]) {
    const ref = render(src, settings, mode);
    const out = render(src, on(settings, { freq: 4000, levelDb: -40, ear: 'left' }), mode);
    assert.ok(toneDb(out.left, 4000) - toneDb(ref.left, 4000) > 10, `${mode} left has the tone`);
    assertSameAudio(out.right, ref.right, `${mode} right unchanged`);
    const hi = render(src, on(settings, { freq: 8000, levelDb: -40, ear: 'right' }), mode);
    assert.ok(toneDb(hi.right, 8000) > toneDb(hi.right, 4000) + 10, `${mode} pitch followed`);
    assertSameAudio(hi.left, ref.left, `${mode} left unchanged`);
  }
  const ref = render(src, base, 'original');
  const out = render(src, on(base, { ear: 'both' }), 'original');
  assertSameAudio(out.left, ref.left, 'left');
  assertSameAudio(out.right, ref.right, 'right');
});

test('TC-109 T-015#AC-1 edge: disabled or absent tinnitus changes nothing; a bad ear or non-number throws', () => {
  const base = selectProfile(initialSettings(), 'mild');
  const src = source();
  const ref = render(src, base, 'loss');
  const off = render(src, { ...base, tinnitus: { ...base.tinnitus, ear: 'left', levelDb: -20 } }, 'loss');
  assertSameAudio(off.left, ref.left, 'off');
  const { tinnitus, ...without } = base;
  assert.ok(tinnitus);
  assertSameAudio(render(src, without, 'loss').left, ref.left, 'settings without tinnitus still render');
  const a = silent(100);
  for (const ear of ['middle', '', undefined, null, 'LEFT']) {
    assert.throws(() => addTinnitus(a, { freq: 4000, levelDb: -40, ear }), RangeError, String(ear));
  }
  for (const bad of [NaN, '4000', undefined, null]) {
    assert.throws(() => addTinnitus(a, { freq: bad, levelDb: -40, ear: 'both' }), RangeError, `freq ${bad}`);
    assert.throws(() => addTinnitus(a, { freq: 4000, levelDb: bad, ear: 'both' }), RangeError, `level ${bad}`);
  }
  const empty = addTinnitus(silent(0), { freq: 4000, levelDb: -40, ear: 'both' });
  assert.equal(empty.left.length, 0);
});

test('TC-110 T-015#AC-2 addTinnitus clamps level to -60..-20 and pitch to 1000..10000', () => {
  const a = silent();
  const peak = (levelDb) => peakDb(addTinnitus(a, { freq: 4000, levelDb, ear: 'both' }).left);
  for (const [given, want] of [[0, -20], [50, -20], [-19.9, -20], [-20, -20], [-60, -60], [-61, -60], [-1000, -60], [Infinity, -20], [-Infinity, -60]]) {
    assert.ok(Math.abs(peak(given) - want) < 0.1, `${given} -> ${want}`);
  }
  const at = (freq) => addTinnitus(a, { freq, levelDb: -30, ear: 'left' }).left;
  assert.ok(Math.abs(toneDb(at(50000), 10000) + 30) < 0.2, 'high pitch clamps to 10000');
  assert.ok(Math.abs(toneDb(at(Infinity), 10000) + 30) < 0.2);
  assert.ok(Math.abs(toneDb(at(10), 1000) + 30) < 0.2, 'low pitch clamps to 1000');
  assert.ok(Math.abs(toneDb(at(-5), 1000) + 30) < 0.2);
  assert.ok(Math.abs(toneDb(at(1000), 1000) + 30) < 0.2 && Math.abs(toneDb(at(10000), 10000) + 30) < 0.2);
});

test('TC-110 T-015#AC-2 render with extreme tinnitus keeps the output limits', () => {
  const base = selectProfile(initialSettings(), 'severe');
  for (const mode of ['loss', 'aided']) {
    const settings = on(mode === 'aided' ? { ...base, aid: { ...base.aid, enabled: true } } : base, { levelDb: 0, freq: 99999, ear: 'both' });
    const out = render(source(0.3), settings, mode);
    for (const ch of [out.left, out.right]) {
      assert.ok(ch.every((v) => Math.abs(v) <= 0.891), `${mode} peak`);
      for (let i = 0; i + 6000 <= ch.length; i += 3000) assert.ok(rmsDb(ch.subarray(i, i + 6000)) <= -9.99, `${mode} window ${i}`);
    }
  }
});

test('TC-112 T-015#AC-2 edge: the tone is at most -20 dBFS before the limiter, even on a quiet source', () => {
  const settings = on(selectProfile(initialSettings(), 'normal'), { levelDb: 0, freq: 4000, ear: 'both' });
  const out = render(source(0.001), settings, 'loss');
  // The tone is added after the playback makeup, so its level is the level in the output.
  assert.ok(toneDb(out.left, 4000) <= -19.5);
  const silentOut = render({ ...silent(2 * FS) }, settings, 'loss');
  assert.ok(Math.abs(peakDb(silentOut.left) + 20) < 0.3, 'a silent input still carries the tone');
});

test('TC-110 T-015#AC-2 state setters clamp numbers, reject non-numbers and bad ears, and never mutate', () => {
  const s = initialSettings();
  assert.deepEqual(s.tinnitus, { enabled: false, freq: 4000, levelDb: -45, ear: 'both' });
  const e = setTinnitusEnabled(s, true);
  assert.equal(e.tinnitus.enabled, true);
  assert.equal(s.tinnitus.enabled, false);
  assert.equal(setTinnitusEnabled(e, false).tinnitus.enabled, false);
  for (const [given, want] of [[0, -20], ['-10', -20], [-500, -60], [-33, -33], ['-33.5', -33.5], [' -40 ', -40]]) {
    assert.equal(setTinnitusLevel(s, given).tinnitus.levelDb, want, String(given));
  }
  for (const [given, want] of [[50000, 10000], [5, 1000], ['6000', 6000], [1000, 1000], [10000, 10000]]) {
    assert.equal(setTinnitusFreq(s, given).tinnitus.freq, want, String(given));
  }
  for (const ear of ['left', 'right', 'both']) assert.equal(setTinnitusEar(s, ear).tinnitus.ear, ear);
  assert.equal(setTinnitusLevel(e, -30).tinnitus.enabled, true, 'other fields are kept');
  for (const bad of ['abc', '', null, undefined, NaN, '5e1', '0x10', true]) {
    assert.throws(() => setTinnitusLevel(s, bad), RangeError, `level ${bad}`);
    assert.throws(() => setTinnitusFreq(s, bad), RangeError, `freq ${bad}`);
  }
  for (const bad of ['middle', '', null, 1]) assert.throws(() => setTinnitusEar(s, bad), RangeError, `ear ${bad}`);
  for (const bad of ['yes', 1, null]) assert.throws(() => setTinnitusEnabled(s, bad), RangeError, `enabled ${bad}`);
  assert.deepEqual(s.tinnitus, { enabled: false, freq: 4000, levelDb: -45, ear: 'both' });
});
