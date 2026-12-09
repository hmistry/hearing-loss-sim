// TC-167 (T-035#AC-1): Reset returns the tinnitus pitch, level and ear to their defaults and keeps tinnitus on.
// Covers the state function resetTinnitus and the Reset button markup inside the tinnitus block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSettings, resetTinnitus } from '../../src/core/state.js';
import { buildHtml } from '../../scripts/build.mjs';

test('TC-167 T-035#AC-1 resetTinnitus sets pitch 4000, level -45 and ear both, keeps enabled, leaves other settings', () => {
  const base = initialSettings();
  const changed = {
    ...base,
    scene: 40,
    aid: { ...base.aid, enabled: true },
    tinnitus: { enabled: true, freq: 7000, levelDb: -30, ear: 'left' },
  };
  const before = JSON.parse(JSON.stringify(changed));
  const result = resetTinnitus(changed);
  assert.deepEqual(result.tinnitus, { enabled: true, freq: 4000, levelDb: -45, ear: 'both' });
  assert.equal(result.scene, 40);
  assert.deepEqual(result.aid, changed.aid);
  assert.deepEqual(result.ears, changed.ears);
  assert.deepEqual(changed, before, 'input is not mutated');
});

test('TC-167 T-035#AC-1 resetTinnitus on already-default settings keeps tinnitus off when it was off', () => {
  const base = initialSettings();
  assert.deepEqual(resetTinnitus(base).tinnitus, { enabled: false, freq: 4000, levelDb: -45, ear: 'both' });
});

const html = await buildHtml();
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
const ringing = body.slice(body.indexOf('data-tinnitus'), body.indexOf('</details>', body.indexOf('data-tinnitus')));

test('TC-167 T-035#AC-1 a tinnitus-reset pill button sits in the tinnitus block after the ear group', () => {
  const tag = ringing.match(/<button[^>]*data-testid="tinnitus-reset"[^>]*>/)?.[0];
  assert.ok(tag, 'button present');
  assert.match(tag, /class="pill reset"/);
  assert.match(tag, /type="button"/);
  assert.ok(ringing.indexOf('data-testid="tinnitus-reset"') > ringing.indexOf('data-testid="tinnitus-ear"'));
});
