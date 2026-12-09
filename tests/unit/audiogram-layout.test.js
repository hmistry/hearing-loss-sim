// TC-155 (T-031#AC-1): Advanced shows the link-ears checkbox above the ear selector (blue Left, red Right),
// 26 px navy checkboxes, and tinnitus under an Extras heading.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { layout } from '../../src/ui/layout.js';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const body = layout(copy, () => '');
const start = body.indexOf('<details class="card" data-testid="advanced">');
const advanced = body.slice(start, body.indexOf('</details>', start));
const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector} exists`);
  return css.slice(at, css.indexOf('}', at));
};

test('TC-155 T-031#AC-1 the link-ears checkbox comes before the Left and Right ear buttons', () => {
  const link = advanced.indexOf('data-testid="link-ears"');
  const left = advanced.indexOf('data-testid="ear-left"');
  const right = advanced.indexOf('data-testid="ear-right"');
  assert.ok(link >= 0 && left >= 0 && right >= 0, 'all three testids render');
  assert.ok(link < left && left < right, 'link-ears, then ear-left, then ear-right');
});

test('TC-155 T-031#AC-1 the Extras heading sits before the tinnitus checkbox', () => {
  const heading = advanced.indexOf(`<h3 id="extras-title">${copy.extras.title}</h3>`);
  const tinnitus = advanced.indexOf('data-testid="tinnitus"');
  assert.ok(heading >= 0, 'an h3 with copy extras.title renders');
  assert.ok(heading < tinnitus, 'Extras heading before tinnitus');
});

test('TC-155 T-031#AC-1 checkboxes draw a 26 px navy-bordered box with an 8 px radius inside a 44 px input', () => {
  const input = rule('.chk input[type=checkbox]');
  assert.match(input, /appearance: none/);
  assert.match(input, /width: 44px/);
  assert.match(input, /height: 44px/);
  const box = rule('.chk input[type=checkbox]::before');
  assert.match(box, /width: 26px/);
  assert.match(box, /height: 26px/);
  assert.match(box, /border: 2px solid var\(--accent\)/);
  assert.match(box, /border-radius: 8px/);
  assert.match(rule('.chk input[type=checkbox]:checked::before'), /background: var\(--accent\)/);
  assert.match(css, /\.chk input\[type=checkbox\]:checked::after \{ display: block; \}/);
});

test('TC-155 T-031#AC-1 the checkbox rows keep a 44 px tap target and use the chk class', () => {
  assert.match(rule('.link'), /min-height: 44px/);
  assert.match(advanced, /<label class="link chk"><input type="checkbox" data-testid="link-ears"/);
  assert.match(advanced, /<label class="link chk"><input type="checkbox" data-testid="tinnitus"/);
});

test('TC-155 T-031#AC-1 Left label is blue, Right label red, and the selected ear is white with a 2 px outline', () => {
  assert.match(css, /#earseg button\.ear-l \{[^}]*color: var\(--left\)/);
  assert.match(css, /#earseg button\.ear-r \{[^}]*color: var\(--right\)/);
  const pressed = rule('#earseg button[aria-pressed="true"]');
  assert.match(pressed, /background: var\(--card\)/);
  assert.match(pressed, /box-shadow: inset 0 0 0 2px currentColor/);
  assert.match(pressed, /font-weight: 600/);
  assert.match(advanced, /<div class="seg" id="earseg"[^>]*>/);
  assert.match(advanced, /<button type="button" data-testid="ear-left" class="ear-l">/);
  assert.match(advanced, /<button type="button" data-testid="ear-right" class="ear-r">/);
});
