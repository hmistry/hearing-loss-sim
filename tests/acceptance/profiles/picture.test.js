// TC-128: heard() follows the either-ear rule, including aid gain. Imports inside the test.
import test from 'node:test';
import assert from 'node:assert/strict';

test('TC-128 heard follows the either-ear rule, including aid gain when enabled', async () => {
  const { SPEECH, EVERYDAY, heard } = await import('../../../src/core/picture.js');
  const state = await import('../../../src/core/state.js');
  const sounds = [...SPEECH, ...EVERYDAY];
  assert.equal(SPEECH.length, 23);
  assert.equal(EVERYDAY.length, 13);

  // Normal hearing hears everything above 0 dB HL.
  let s = state.selectProfile(state.initialSettings(), 'normal');
  for (const x of sounds) assert.equal(heard(x, s), x.level > 0, x.id);

  // Left ear deaf (120), right normal: still heard through the better ear.
  let e = state.setLinkEars(s, false);
  for (let b = 0; b < 11; b++) e = state.setThreshold(e, 'left', b, 120);
  for (const x of sounds) assert.equal(heard(x, e), x.level > 0, x.id);

  // Both ears 120: nothing heard (levels are below 120 dB HL).
  for (let b = 0; b < 11; b++) e = state.setThreshold(e, 'right', b, 120);
  for (const x of sounds) assert.equal(heard(x, e), false, x.id);

  // Flat 40 dB HL threshold: heard exactly when level > 40.
  let f = state.setLinkEars(state.initialSettings(), true);
  for (let b = 0; b < 11; b++) f = state.setThreshold(f, 'left', b, 40);
  for (const x of sounds) assert.equal(heard(x, f), x.level > 40, x.id);

  // Aid gain adds to level: sounds heard without the aid stay heard, and some return.
  const aided = state.setAidEnabled(f, true);
  let returned = 0;
  for (const x of sounds) {
    if (heard(x, f)) assert.equal(heard(x, aided), true, x.id);
    else if (heard(x, aided)) returned++;
  }
  assert.ok(returned > 0, 'aid gain brings some sounds back');
});
