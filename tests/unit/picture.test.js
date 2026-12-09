// TC-127 (T-016#AC-1): picture data and heard(): either-ear rule, log-f interpolation, aid gain when enabled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPEECH, EVERYDAY, heard } from '../../src/core/picture.js';
import { initialSettings, selectProfile } from '../../src/core/state.js';
import { BANDS } from '../../src/dsp/constants.js';

const flat = (v) => BANDS.map(() => v);
const withEars = (left, right) => ({ ...initialSettings(), ears: { left, right } });
const withAid = (s, left, right = left) => ({ ...s, aid: { ...s.aid, enabled: true, left: { ...s.aid.left, gains: left }, right: { ...s.aid.right, gains: right } } });

test('TC-127 T-016#AC-1 data: 23 speech and 13 everyday sounds with unique ids, Hz and dB HL', () => {
  assert.equal(SPEECH.length, 23);
  assert.equal(EVERYDAY.length, 13);
  const all = [...SPEECH, ...EVERYDAY];
  assert.equal(new Set(all.map((x) => x.id)).size, 36);
  for (const x of all) {
    assert.equal(typeof x.id, 'string');
    assert.ok(x.hz >= 125 && x.hz <= 8000, x.id);
    assert.ok(Number.isFinite(x.level), x.id);
  }
  assert.deepEqual(SPEECH.filter((x) => x.ling).map((x) => x.id).sort(), ['ah', 'ee', 'm', 'oo', 's', 'sh']);
  assert.deepEqual(SPEECH.find((x) => x.id === 's'), { id: 's', hz: 5200, level: 38, ling: true });
  assert.deepEqual(EVERYDAY.find((x) => x.id === 'leaves'), { id: 'leaves', hz: 1000, level: -2 });
});

test('TC-127 T-016#AC-1 heard: level must exceed the threshold (strict), aid off', () => {
  const s = withEars(flat(40), flat(40));
  assert.equal(heard({ id: 'a', hz: 1000, level: 41 }, s), true);
  assert.equal(heard({ id: 'a', hz: 1000, level: 40 }, s), false);
  assert.equal(heard({ id: 'a', hz: 1000, level: 39 }, s), false);
});

test('TC-127 T-016#AC-1 heard: either-ear rule uses the better ear', () => {
  const s = withEars(flat(120), flat(30));
  assert.equal(heard({ id: 'a', hz: 2000, level: 31 }, s), true);
  const t = withEars(flat(30), flat(120));
  assert.equal(heard({ id: 'a', hz: 2000, level: 31 }, t), true);
  assert.equal(heard({ id: 'a', hz: 2000, level: 29 }, t), false);
  assert.equal(heard({ id: 'a', hz: 2000, level: 100 }, withEars(flat(120), flat(120))), false);
});

test('TC-127 T-016#AC-1 heard: threshold interpolates on log f and is held at the ends', () => {
  const th = [...flat(0)];
  th[4] = 20; // 1000 Hz
  th[6] = 40; // 2000 Hz
  const s = withEars(th, th);
  // Midway on log f between 1000 Hz (20) and 1500 Hz (0).
  const mid = Math.sqrt(1000 * 1500);
  const T = 20 + (0 - 20) * 0.5;
  assert.equal(heard({ id: 'a', hz: mid, level: T + 0.01 }, s), true);
  assert.equal(heard({ id: 'a', hz: mid, level: T - 0.01 }, s), false);
  // Held at the ends.
  const e = [...flat(10)];
  e[0] = 70;
  e[10] = 55;
  const s2 = withEars(e, e);
  assert.equal(heard({ id: 'a', hz: 60, level: 69 }, s2), false);
  assert.equal(heard({ id: 'a', hz: 60, level: 71 }, s2), true);
  assert.equal(heard({ id: 'a', hz: 12000, level: 54 }, s2), false);
  assert.equal(heard({ id: 'a', hz: 12000, level: 56 }, s2), true);
});

test('TC-127 T-016#AC-1 heard: aid gain adds to level only when enabled, per ear', () => {
  const s = withEars(flat(50), flat(50));
  const x = { id: 'a', hz: 1000, level: 40 };
  assert.equal(heard(x, s), false);
  assert.equal(heard(x, withAid(s, flat(15))), true);
  assert.equal(heard(x, withAid(s, flat(10))), false);
  // Disabled aid with gains present adds nothing.
  const off = withAid(s, flat(30));
  off.aid.enabled = false;
  assert.equal(heard(x, off), false);
  // The gain of an ear pairs with that ear's threshold.
  const lr = withEars(flat(50), flat(80));
  assert.equal(heard(x, withAid(lr, flat(15), flat(0))), true);
  assert.equal(heard(x, withAid(lr, flat(0), flat(15))), false);
});

test('TC-127 T-016#AC-1 heard: aid gain interpolates on log f like the threshold', () => {
  const g = flat(0);
  g[4] = 20; // 1000 Hz
  g[5] = 0; // 1500 Hz
  const s = withAid(withEars(flat(50), flat(50)), g);
  const mid = Math.sqrt(1000 * 1500); // gain 10
  assert.equal(heard({ id: 'a', hz: mid, level: 40.5 }, s), true);
  assert.equal(heard({ id: 'a', hz: mid, level: 39.5 }, s), false);
});

test('TC-127 T-016#AC-1 heard: normal profile hears nearly everything above 0 dB HL', () => {
  const s = selectProfile(initialSettings(), 'normal');
  for (const x of [...SPEECH, ...EVERYDAY]) assert.equal(heard(x, s), x.level > 0, x.id);
});
