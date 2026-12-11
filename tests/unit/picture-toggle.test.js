// TC-217 (T-045#AC-1): step 1 shows the Speech Banana Audiogram header open, presets visible.
// TC-218 (T-045#AC-3): collapse and expand keep the tab; the chart redraws on the details toggle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { layout } from '../../src/ui/layout.js';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const icon = () => '<svg></svg>';
const html = layout(copy, icon, { version: '1.0', built: '' });
const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');

const toggle = html.match(/<details class="picture-toggle" open data-testid="picture-toggle">[\s\S]*?<\/details>/)?.[0] ?? '';

test('TC-217 T-045#AC-1: the picture toggle starts open with the picture title as its summary', () => {
  assert.ok(toggle, 'picture-toggle details is present and open');
  assert.match(toggle, new RegExp(`<summary class="sub"><h3>${copy.picture.title}</h3></summary>`));
  assert.doesNotMatch(toggle.slice(0, toggle.indexOf('</summary>')), /<svg|data-icon/, 'no icon next to the header');
  assert.match(toggle, /data-testid="picture"/);
});

test('TC-217 T-045#AC-1: presets, severity, profile name and description stay outside the toggle', () => {
  for (const testid of ['kind-age', 'severity', 'profile-name', 'profile-desc']) {
    assert.match(html, new RegExp(`data-testid="${testid}"`));
    assert.equal(toggle.includes(`data-testid="${testid}"`), false, testid);
  }
});

test('TC-218 T-045#AC-3: the toggle wraps the view tabs and the picture block', () => {
  assert.match(toggle, /data-testid="view-speech"/);
  assert.match(toggle, /data-testid="view-every"/);
  assert.match(toggle, /data-testid="heard-count"/);
  assert.match(toggle, /data-chart/);
});

test('TC-217 T-045#AC-2: the header is an h3 sub-header with the Advanced chevron', () => {
  assert.match(css, /\.picture-toggle > \.view \{/);
  assert.match(css, /summary\.sub::after \{ content: "▾"/);
  assert.match(css, /details\[open\] > summary\.sub::after \{ content: "▴"/);
});

test('TC-218 T-045#AC-3: main.js redraws the picture on the picture toggle toggle event', () => {
  assert.match(main, /const pictureToggle = find\('picture-toggle'\)/);
  assert.match(main, /pictureToggle\.addEventListener\('toggle', drawPicture\)/);
});
