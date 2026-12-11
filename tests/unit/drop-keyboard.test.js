// TC-211 T-043#AC-1 the drop area takes focus with a ring; TC-213 T-043#AC-2 Enter and Space open the picker
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
const rules = (selector) => css.split('\n').filter((line) => line.startsWith(`${selector} {`)).join('\n');
// Either of these takes a control out of the tab order.
const unfocusable = /display: none|visibility: hidden/;

test('TC-211 T-043#AC-1 the input is hidden from sight but stays in the tab order', () => {
  assert.doesNotMatch(rules('.drop input'), unfocusable);
  assert.match(rules('.drop input'), /position: absolute;[^}]*opacity: 0;/);
});

test('TC-211 T-043#AC-1 the zone is ringed while its input has focus', () => {
  assert.match(rules('.drop:focus-within'), /outline: 3px solid var\(--turq\)/);
});

test('TC-213 T-043#AC-2 the focused control is a native file input, so Enter and Space open the picker', () => {
  assert.match(main, /input\.type = 'file';/);
  assert.match(main, /zone\.append\([^;]*, input\);/);
  assert.doesNotMatch(main, /input\.(tabIndex|disabled|hidden) =/);
  assert.doesNotMatch(rules('.drop input'), unfocusable);
});
