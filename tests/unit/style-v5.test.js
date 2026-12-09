// TC-144 (T-025#AC-1): the page matches mockup v5 (docs/style_audit.md, M-1..M-9). Unit-level checks of the
// rules that were wrong; the screenshots at desktop and 360 px were compared by eye.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { splitCount } from '../../src/ui/picture.js';

const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector} exists`);
  return css.slice(at, css.indexOf('}', at));
};

test('TC-144 T-025#AC-1 M-3 splitCount separates the figures, the label and the counts', () => {
  assert.deepEqual(splitCount('19 of 23 speech sounds heard'), { figures: '19 of 23', label: 'speech sounds heard', heard: 19, total: 23 });
  assert.deepEqual(splitCount('0 of 13 everyday sounds heard'), { figures: '0 of 13', label: 'everyday sounds heard', heard: 0, total: 13 });
  assert.deepEqual(splitCount('unexpected'), { figures: 'unexpected', label: '', heard: 0, total: 0 });
});

test('TC-144 T-025#AC-1 M-1 selected segments are navy with white text, except on the Listen card', () => {
  assert.match(rule('.seg button[aria-pressed="true"]'), /background: var\(--accent\)[^}]*color: var\(--card\)/);
  assert.match(rule('.stage .seg button[aria-pressed="true"]'), /background: var\(--card\)[^}]*color: var\(--stage\)/);
});

test('TC-144 T-025#AC-1 M-2 the profile name is serif and the note is small', () => {
  assert.match(rule('.pname'), /color: var\(--accent\)[^}]*font-family: var\(--serif\)[^}]*font-size: var\(--t2\)/);
  assert.match(rule('.pdesc'), /font-size: var\(--t4\)/);
});

test('TC-144 T-025#AC-1 M-3 the count is a tinted banner with a row of dashes', () => {
  assert.match(rule('.count'), /background: var\(--soft\)/);
  assert.match(rule('.count strong'), /font-family: var\(--serif\)[^}]*font-size: var\(--t1\)/);
  assert.match(rule('.dots i'), /background: var\(--turq\)/);
  assert.match(rule('.dots i.off'), /background: var\(--line\)/);
});

test('TC-144 T-025#AC-1 M-5 the selected sound tile has a navy border on a soft fill', () => {
  assert.match(rule('.tiles button[aria-pressed="true"]'), /background: var\(--soft\)[^}]*border-color: var\(--accent\)/);
});

test('TC-144 T-025#AC-1 M-7 M-8 no blank space: empty status row collapses; a closed Advanced card is compact', () => {
  assert.match(css, /\.status:not\(:has\(> :not\(\[hidden\]\)\)\) \{ display: none; \}/);
  assert.match(css, /details:not\(\[open\]\) > summary\.title \{ margin: -6px 0; \}/);
});

test('TC-144 T-025#AC-1 M-9 segment labels never break inside a word', () => {
  assert.match(rule('.seg button'), /overflow-wrap: normal/);
  assert.match(rule('.seg button'), /flex: 1 1 auto/);
});
