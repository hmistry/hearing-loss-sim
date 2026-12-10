// TC-169 T-036#AC-1
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { buildHtml } from '../../scripts/build.mjs';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));

test('TC-169 T-036#AC-1 a hint under the scene heading says it is room loudness, not playback volume', async () => {
  const html = await buildHtml();
  const hint = copy.scene.hint;
  assert.match(hint, /room/);
  assert.match(hint, /not your speaker volume/);
  const at = html.indexOf('id="scene-label"');
  assert.ok(at > 0);
  const after = html.slice(at, at + 400);
  assert.match(after, /<\/h3>\s*<p class="hint">/);
  assert.ok(after.includes('How loud the sound is in the room'));
});
