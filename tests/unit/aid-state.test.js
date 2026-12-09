// T-012 unit tests for the aid state functions and heard(). TC-124 (T-012#AC-4), TC-126 (AC-4 edge),
// TC-100 and TC-103 (state behaviour shared with T-013).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, PRESETS } from '../../src/dsp/constants.js';
import { nalrGains } from '../../src/dsp/aid.js';
import {
  initialSettings, selectProfile, setLinkEars, setThreshold, setAidEnabled, setAidGain, setAidRatio, resetAid,
} from '../../src/core/state.js';
import { SPEECH, EVERYDAY, heard } from '../../src/core/picture.js';

const sounds = [...SPEECH, ...EVERYDAY];
const close = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
const B = BANDS.indexOf(2000);
const fitOf = (thresholds) => nalrGains(thresholds).map(Math.round); // the state fit is whole dB (T-032)

test('TC-100 T-012#AC-4 initial settings carry the fit for the default profile, aid off, ratio 1', () => {
  const s = initialSettings();
  assert.equal(s.aid.enabled, false);
  assert.ok(close(s.aid.left.gains, fitOf(PRESETS.age)));
  assert.ok(close(s.aid.right.gains, fitOf(PRESETS.age)));
  assert.equal(s.aid.left.ratio, 1);
  assert.notEqual(s.aid.left.gains, s.aid.right.gains);
});

test('TC-100 T-012#AC-4 gain and ratio edits apply to the chosen ear; reset restores the fit and ratio 1', () => {
  const s = setAidEnabled(setLinkEars(selectProfile(initialSettings(), 'moderate'), false), true);
  const fit = fitOf(PRESETS.moderate);
  assert.equal(s.aid.enabled, true);
  assert.ok(close(s.aid.left.gains, fit));
  let e = setAidGain(s, 'left', B, 33);
  assert.equal(e.aid.left.gains[B], 33);
  assert.ok(close(e.aid.right.gains, fit));
  assert.equal(s.aid.left.gains[B], fit[B], 'input not mutated');
  e = setAidRatio(e, 'right', 2.5);
  assert.equal(e.aid.right.ratio, 2.5);
  assert.equal(e.aid.left.ratio, 1);
  assert.equal(setAidGain(s, 'right', B, '50').aid.right.gains[B], 50);
  assert.equal(setAidGain(s, 'left', B, 0).aid.left.gains[B], 0);
  const r = resetAid(e);
  assert.ok(close(r.aid.left.gains, fit) && close(r.aid.right.gains, fit));
  assert.equal(r.aid.right.ratio, 1);
  assert.equal(r.aid.enabled, true, 'reset keeps the aid on');
  assert.deepEqual(resetAid(r), r);
});

test('TC-100 T-012#AC-4 a threshold or profile change refits and drops gain edits', () => {
  let s = setAidGain(selectProfile(initialSettings(), 'moderate'), 'left', B, 1);
  const t = setThreshold(s, 'left', B, 80);
  assert.ok(close(t.aid.left.gains, fitOf(t.ears.left)));
  assert.ok(close(t.aid.right.gains, fitOf(t.ears.right)));
  s = setAidGain(s, 'left', B, 1);
  const p = selectProfile(s, 'mild');
  assert.ok(close(p.aid.left.gains, fitOf(PRESETS.mild)));
  const back = selectProfile(setThreshold(p, 'left', 0, 60), 'custom');
  assert.ok(close(back.aid.left.gains, fitOf(back.ears.left)));
});

test('TC-100 T-012#AC-4 edge: out-of-range or non-numeric edits throw RangeError and change nothing', () => {
  const s = selectProfile(initialSettings(), 'severe');
  for (const v of [-5, 51, 100, NaN, 'abc', '', null, undefined, true, '0x10', Infinity]) {
    assert.throws(() => setAidGain(s, 'left', 4, v), RangeError, `gain ${v}`);
  }
  for (const v of [0, 0.5, 3.5, 10, NaN, 'abc', '', null, true]) {
    assert.throws(() => setAidRatio(s, 'left', v), RangeError, `ratio ${v}`);
  }
  assert.equal(setAidRatio(s, 'left', 1).aid.left.ratio, 1);
  assert.equal(setAidRatio(s, 'left', '3').aid.left.ratio, 3);
  for (const ear of ['both', '', undefined]) {
    assert.throws(() => setAidGain(s, ear, 4, 10), RangeError);
    assert.throws(() => setAidRatio(s, ear, 2), RangeError);
  }
  for (const band of [-1, 11, 1.5, '4', NaN]) assert.throws(() => setAidGain(s, 'left', band, 10), RangeError);
  for (const flag of [1, 'true', null, undefined]) assert.throws(() => setAidEnabled(s, flag), RangeError);
});

test('TC-124 T-012#AC-4 with the aid on, heard keeps every sound and the fit brings some back', () => {
  for (const profile of ['mild', 'moderate', 'severe', 'age']) {
    const off = selectProfile(initialSettings(), profile);
    const on = setAidEnabled(off, true);
    let back = 0;
    for (const x of sounds) {
      if (heard(x, off)) assert.equal(heard(x, on), true, `${profile} ${x.id}`);
      else if (heard(x, on)) back++;
    }
    if (profile === 'moderate' || profile === 'severe') assert.ok(back > 0, `${profile} sounds return`);
  }
});

test('TC-103 T-012#AC-4 turning the aid off again restores the unaided result', () => {
  const base = selectProfile(initialSettings(), 'moderate');
  const round = setAidEnabled(setAidEnabled(base, true), false);
  for (const x of sounds) assert.equal(heard(x, round), heard(x, base), x.id);
});

test('TC-126 T-012#AC-4 edge: normal ears unchanged, very deaf ears stay deaf, zero and maximum gains', () => {
  const normal = selectProfile(initialSettings(), 'normal');
  for (const x of sounds) assert.equal(heard(x, setAidEnabled(normal, true)), heard(x, normal), x.id);
  let deaf = setAidEnabled(normal, true);
  for (let b = 0; b < 11; b++) deaf = setThreshold(deaf, 'left', b, 120);
  for (const x of sounds) if (x.level + 50 <= 120) assert.equal(heard(x, deaf), false, x.id);
  const base = selectProfile(initialSettings(), 'moderate');
  let zero = setAidEnabled(base, true);
  let max = zero;
  for (const ear of ['left', 'right']) {
    for (let b = 0; b < 11; b++) { zero = setAidGain(zero, ear, b, 0); max = setAidGain(max, ear, b, 50); }
  }
  const fitted = setAidEnabled(base, true);
  for (const x of sounds) {
    assert.equal(heard(x, zero), heard(x, base), `${x.id} zero gain`);
    if (heard(x, fitted)) assert.equal(heard(x, max), true, `${x.id} max gain`);
  }
});
