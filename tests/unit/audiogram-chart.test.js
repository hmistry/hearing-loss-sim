// TC-089 (T-011#AC-1): dragging, touching or keying the chart updates the selected ear nearest band
// and applies on release. Pure geometry and key logic; the DOM wiring is covered by TC-090.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { nearestBand, dbAt, keyEdit } from '../../src/core/audiogram.js';
import { buildAudiogram } from '../../src/ui/audiogram.js';
import { initialSettings, setThreshold } from '../../src/core/state.js';
import { BANDS } from '../../src/dsp/constants.js';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const limits = { count: BANDS.length, lo: -10, hi: 120 };

test('TC-089 T-011#AC-1 nearestBand picks the band whose x is closest, clamping at both ends', () => {
  const xs = [50, 100, 200];
  assert.equal(nearestBand(0, xs), 0);
  assert.equal(nearestBand(74, xs), 0);
  assert.equal(nearestBand(76, xs), 1);
  assert.equal(nearestBand(149, xs), 1);
  assert.equal(nearestBand(151, xs), 2);
  assert.equal(nearestBand(999, xs), 2);
});

test('TC-089 T-011#AC-1 dbAt maps y to dB HL downward, rounds to 5 and clamps to the chart', () => {
  const plane = { top: 40, bottom: 170, lo: -10, hi: 120 };
  assert.equal(dbAt(40, plane), -10);
  assert.equal(dbAt(170, plane), 120);
  assert.equal(dbAt(105, plane), 55);
  assert.equal(dbAt(106, plane), 55);
  assert.equal(dbAt(-500, plane), -10);
  assert.equal(dbAt(9999, plane), 120);
  assert.equal(Object.is(dbAt(41.5, { top: 40, bottom: 170, lo: -10, hi: 120 }), -0), false);
  assert.equal(dbAt(50, { top: 40, bottom: 170, lo: 0, hi: 130 }) % 5, 0);
});

test('TC-089 T-011#AC-1 keyEdit: down is louder (+5), up quieter, left and right move the band', () => {
  assert.deepEqual(keyEdit({ band: 4, value: 15 }, 'ArrowDown', limits), { band: 4, value: 20 });
  assert.deepEqual(keyEdit({ band: 4, value: 15 }, 'ArrowUp', limits), { band: 4, value: 10 });
  assert.deepEqual(keyEdit({ band: 4, value: 15 }, 'ArrowRight', limits), { band: 5, value: 15 });
  assert.deepEqual(keyEdit({ band: 4, value: 15 }, 'ArrowLeft', limits), { band: 3, value: 15 });
});

test('TC-089 T-011#AC-1 keyEdit edge: clamps at the ends; other keys are not handled', () => {
  assert.deepEqual(keyEdit({ band: 0, value: -10 }, 'ArrowUp', limits), { band: 0, value: -10 });
  assert.deepEqual(keyEdit({ band: 10, value: 120 }, 'ArrowDown', limits), { band: 10, value: 120 });
  assert.deepEqual(keyEdit({ band: 0, value: 0 }, 'ArrowLeft', limits), { band: 0, value: 0 });
  assert.deepEqual(keyEdit({ band: 10, value: 0 }, 'ArrowRight', limits), { band: 10, value: 0 });
  assert.deepEqual(keyEdit({ band: 4, value: 0 }, 'Home', limits), { band: 0, value: 0 });
  assert.deepEqual(keyEdit({ band: 4, value: 0 }, 'End', limits), { band: 10, value: 0 });
  assert.equal(keyEdit({ band: 4, value: 0 }, 'a', limits), null);
  assert.equal(keyEdit({ band: 4, value: 0 }, 'Enter', limits), null);
});

test('TC-089 T-011#AC-1 buildAudiogram draws both ears (circles and crosses), the grid and the axis titles', () => {
  const settings = initialSettings();
  const out = buildAudiogram({ settings, width: 500, copy, ear: 'right', band: 2 });
  assert.equal(out.svg.match(/<circle data-hz/g).length, 11);
  assert.equal(out.svg.match(/<path data-hz/g).length, 11);
  assert.ok(out.svg.includes(copy.picture.x_axis) && out.svg.includes(copy.picture.y_axis));
  assert.equal(out.bandX.length, 11);
  assert.ok(out.bandX.every((x, i) => i === 0 || x > out.bandX[i - 1]));
  assert.ok(out.bottom > out.top);
  assert.equal(out.lo, -10);
  assert.equal(out.hi, 120);
});

test('TC-089 T-011#AC-1 buildAudiogram marks the active band of the selected ear only', () => {
  const settings = setThreshold(initialSettings(), 'right', 3, 55);
  const out = buildAudiogram({ settings, width: 500, copy, ear: 'right', band: 3 });
  assert.equal(out.svg.match(/class="cursor"/g).length, 1);
  assert.match(out.svg, /class="cursor" cx="[\d.]+" cy="[\d.]+"/);
  assert.equal(buildAudiogram({ settings, width: 500, copy, ear: 'right', band: null }).svg.includes('cursor'), false);
});
