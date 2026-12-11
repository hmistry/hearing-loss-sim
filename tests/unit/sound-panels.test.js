// T-029: AC-1 TC-151 (file drop area: icon, prompt, limit, no native button), AC-2 TC-152 (round record
// button, level dots, elapsed out of 3:00, hint).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_SECONDS } from '../../src/core/recorder.js';
import { clock, elapsedOf } from '../../src/ui/clock.js';
import { buildHtml } from '../../scripts/build.mjs';

const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
const html = await buildHtml();
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector} exists`);
  return css.slice(at, css.indexOf('}', at));
};

test('TC-151 T-029#AC-1 the page carries the upload icon for the drop area', () => {
  assert.match(html, /<template data-upload>\s*<svg data-icon="upload" width="26"/);
});

test('TC-151 T-029#AC-1 the drop area is a dashed label with a hidden native input, prompt and limit', () => {
  assert.match(rule('.drop'), /border: 2px dashed var\(--line\)[^}]*text-align: center[^}]*cursor: pointer/);
  assert.match(rule('.drop input'), /opacity: 0/); // visually hidden, still focusable (T-043)
  assert.match(rule('.drop b'), /font-size: var\(--t3\)/);
  assert.match(main, /createElement\('label'\)/);
  assert.match(main, /dataset\.testid = 'file-input'/);
  assert.match(main, /copy\.input\.file_prompt/);
  assert.match(main, /copy\.input\.file_hint/);
  assert.match(main, /addEventListener\('drop'/);
});

test('TC-152 T-029#AC-2 the elapsed time reads m:ss / 3:00 from the 180 s limit', () => {
  assert.equal(MAX_SECONDS, 180);
  assert.equal(clock(65.9), '1:05');
  assert.equal(elapsedOf(0, MAX_SECONDS), '0:00 / 3:00');
  assert.equal(elapsedOf(75, MAX_SECONDS), '1:15 / 3:00');
  assert.equal(elapsedOf(999, MAX_SECONDS), '3:00 / 3:00');
});

test('TC-152 T-029#AC-2 the record panel is dashed and centred with a round button that turns square', () => {
  assert.match(rule('.record'), /border: 2px dashed var\(--line\)[^}]*text-align: center/);
  const button = rule('.recbtn');
  assert.match(button, /width: 68px; height: 68px;[^}]*border-radius: 50%; border: 4px solid var\(--line\); background: var\(--card\)/);
  assert.match(rule('.recbtn::after'), /width: 34px; height: 34px; border-radius: 50%; background: var\(--right\)/);
  assert.match(rule('.recbtn.recording::after'), /width: 24px; height: 24px; border-radius: 5px/);
  assert.match(main, /className = 'recbtn'/);
  assert.match(main, /dataset\.testid = 'record'/);
  assert.match(main, /classList\.add\('recording'\)/);
  assert.match(main, /classList\.remove\('recording'\)/);
});

test('TC-152 T-029#AC-2 the level is a row of dots and the time and hint sit under it', () => {
  assert.match(main, /dataset\.testid = 'record-level'/);
  assert.match(css, /\.record meter::-webkit-meter-bar/);
  assert.match(css, /\.record meter::-webkit-meter-optimum-value/);
  assert.match(css, /\.record meter::-moz-meter-bar/);
  assert.match(rule('.record [data-testid="record-elapsed"]'), /color: var\(--ink\)/);
});
