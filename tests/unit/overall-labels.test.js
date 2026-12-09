// TC-162 (T-033#AC-1): the Overall slider is blue (accent) and each tick label is centred under the thumb
// position of its step: left = thumb / 2 + (track - thumb) * i / 3, with the same thumb width in every engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { buildHtml } from '../../scripts/build.mjs';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector} exists`);
  return css.slice(at, css.indexOf('}', at));
};
const html = await buildHtml();
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
const amount = body.match(/<div class="amount"[^>]*>[\s\S]*?<\/div>\s*<\/div>|<div class="amount"[^>]*>[\s\S]*?<div class="ticks"[^>]*>[\s\S]*?<\/div>/)[0];

test('TC-162 T-033#AC-1 the Overall slider uses the accent (blue) colour, not turquoise', () => {
  assert.match(rule('.amount input'), /accent-color: var\(--accent\)/);
  assert.doesNotMatch(rule('.amount input'), /--turq/);
  for (const thumb of ['::-webkit-slider-thumb', '::-moz-range-thumb']) {
    assert.match(rule(`.amount input${thumb}`), /background: var\(--accent\)/, thumb);
  }
});

test('TC-162 T-033#AC-1 the four labels are in step order, one span each', () => {
  const ticks = amount.match(/<div class="ticks"[^>]*>(.*?)<\/div>/s)[1];
  const labels = [...ticks.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['normal', 'mild', 'moderate', 'severe'].map((name) => copy.profile[name]));
});

test('TC-162 T-033#AC-1 each label is centred on its thumb position: i/3 of the track less the thumb width', () => {
  const ticks = rule('.ticks');
  assert.match(ticks, /position: relative/);
  const span = rule('.ticks span');
  assert.match(span, /position: absolute/);
  assert.match(span, /left: calc\(var\(--thumb\) \/ 2 \+ \(100% - var\(--thumb\)\) \* var\(--i\) \/ 3\)/);
  assert.match(span, /translateX\(-50%\)/);
  const thumb = css.match(/--thumb: (\d+)px/)?.[1];
  assert.ok(thumb, '--thumb is declared once');
  for (const [n, i] of [[1, 0], [2, 1], [3, 2], [4, 3]]) {
    assert.match(rule(`.ticks span:nth-child(${n})`), new RegExp(`--i: ${i}\\b`), `label ${n}`);
  }
  // Same thumb width in Chrome, WebKit and Firefox, so the formula holds in all three.
  for (const pseudo of ['::-webkit-slider-thumb', '::-moz-range-thumb']) {
    assert.match(rule(`.amount input${pseudo}`), new RegExp(`width: var\\(--thumb\\)`), pseudo);
  }
  // Worked example: a 300 px track and a 28 px thumb put the four centres at 14, 104.67, 195.33 and 286 px.
  const centre = (i, track = 300, size = 28) => size / 2 + ((track - size) * i) / 3;
  assert.deepEqual([0, 1, 2, 3].map((i) => Math.round(centre(i) * 100) / 100), [14, 104.67, 195.33, 286]);
});

test('TC-162 T-033#AC-1 edge: the slider has no horizontal margin or padding that would shift its track', () => {
  const input = rule('.amount input');
  assert.match(input, /margin: 0/);
  assert.match(input, /width: 100%/);
});
