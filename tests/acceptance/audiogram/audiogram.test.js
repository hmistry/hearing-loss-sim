// TC-084 TC-086 TC-088: entry rules through the state API. Imports inside the tests only.
import test from 'node:test';
import assert from 'node:assert/strict';

const S = () => import('../../../src/core/state.js');

test('TC-084 entry rounds to 5, rejects out-of-range or non-numeric, sets Custom', async () => {
  const st = await S();
  const base = st.initialSettings();
  const i = 4; // 1000 Hz
  const cases = [[52, 50], ['52', 50], [53, 55], [57.4, 55], [0, 0], [-10, -10], [120, 120], [-9, -10], [118, 120]];
  for (const [input, want] of cases) {
    const s = st.setThreshold(base, 'left', i, input);
    assert.equal(s.ears.left[i], want, `${input}`);
    assert.equal(s.profile, 'custom');
    assert.ok(s.custom, 'custom updated');
    assert.equal(s.custom.left[i], want);
  }
  for (const bad of [-15, 125, 121, 200, 'abc', '', NaN, undefined, null]) {
    assert.throws(() => st.setThreshold(base, 'left', i, bad), RangeError, String(bad));
  }
  assert.equal(base.profile, 'age', 'input not mutated');
});

test('TC-086 linked edits change both ears, unlinked only the selected ear', async () => {
  const st = await S();
  const base = st.selectProfile(st.initialSettings(), 'normal');
  assert.equal(base.linkEars, true);
  const i = 6;
  let s = st.setThreshold(base, 'right', i, 60);
  assert.equal(s.ears.left[i], 60);
  assert.equal(s.ears.right[i], 60);
  s = st.setLinkEars(base, false);
  assert.equal(s.linkEars, false);
  s = st.setThreshold(s, 'left', i, 45);
  assert.equal(s.ears.left[i], 45);
  assert.equal(s.ears.right[i], base.ears.right[i]);
  s = st.setThreshold(s, 'right', 2, 30);
  assert.equal(s.ears.right[2], 30);
  assert.equal(s.ears.left[2], base.ears.left[2]);
  assert.equal(s.profile, 'custom');
});

test('TC-088 thresholds above 90 are stored as set (cap applies in the simulation, note in the UI)', async () => {
  const st = await S();
  const s = st.setThreshold(st.initialSettings(), 'left', 3, 100);
  assert.equal(s.ears.left[3], 100);
  const { lossOutputHL } = await import('../../../src/dsp/loss.js');
  assert.equal(lossOutputHL(95, 100), lossOutputHL(95, 90));
});
