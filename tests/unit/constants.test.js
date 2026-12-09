// T-001: constants and PRESETS from tech_spec §3 and §4 (inputs to T-001#AC-1 and AC-2) TC-033, TC-035.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, RETSPL, FS_SPL, PRESETS } from '../../src/dsp/constants.js';

test('T-001#AC-1 bands, RETSPL and full-scale level', () => {
  assert.deepEqual(BANDS, [125, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000]);
  assert.deepEqual(RETSPL, [45, 25.5, 11.5, 7.5, 7, 6.5, 9, 10, 9.5, 15.5, 13]);
  assert.equal(FS_SPL, 100);
});

test('T-001#AC-1 presets match the data model table', () => {
  assert.deepEqual(PRESETS, {
    normal: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    mild: [25, 25, 25, 30, 30, 35, 35, 40, 40, 45, 45],
    moderate: [40, 40, 40, 45, 45, 50, 50, 55, 60, 60, 65],
    severe: [60, 65, 70, 70, 75, 75, 80, 80, 85, 90, 90],
    age: [10, 10, 10, 10, 15, 20, 30, 45, 55, 65, 70],
    noise: [5, 5, 5, 10, 10, 10, 15, 40, 60, 40, 20],
  });
});
