// TC-142 (T-024#AC-1): footer lines on the built page. TC-143 (T-024#AC-2): the Ling note copy.
// Also covers T-024#AC-1 for layout() with omitted meta and HTML escaping of footer values.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { buildHtml } from '../../scripts/build.mjs';
import { layout } from '../../src/ui/layout.js';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url)).toString());
const html = await buildHtml();
const icon = () => '';

test('TC-142 T-024#AC-1: built page shows copyright, version 1.0, build date and made note', () => {
  assert.match(html, /data-testid="footer-copyright"[^>]*>Copyright 2026 Hiren Mistry, Mei Phing Lie</);
  assert.match(html, /data-testid="footer-version"[^>]*>Version 1\.0</);
  assert.match(html, /data-testid="footer-built"[^>]*>Built \d{4}-\d{2}-\d{2}</);
  assert.match(html, /data-testid="made-note"[^>]*>Made with AI\. It can have mistakes\.</);
  assert.equal(copy.app.made, 'Made with AI. It can have mistakes.');
});

test('TC-143 T-024#AC-2: Ling note copy reads as the new text', () => {
  assert.equal(copy.picture.ling, 'Circled on the chart: the Ling Six sounds (m, oo, ah, ee, sh, s), are used by audiologists for a quick hearing check.');
  assert.ok(html.includes('Circled on the chart: the Ling Six sounds (m, oo, ah, ee, sh, s), are used by audiologists for a quick hearing check.'));
});

test('T-024#AC-1: layout() does not throw when meta is omitted and shows default version', () => {
  const body = layout(copy, icon);
  assert.match(body, /data-testid="footer-version"[^>]*>Version 1\.0</);
  assert.match(body, /data-testid="footer-copyright"/);
  assert.match(body, /data-testid="made-note"/);
});

test('T-024#AC-1: empty built value omits the date text safely', () => {
  const body = layout(copy, icon, { version: '1.0', built: '' });
  assert.doesNotMatch(body, /Built /);
  assert.match(body, /data-testid="footer-version"/);
});

test('T-024#AC-1: footer values are HTML-escaped', () => {
  const body = layout(copy, icon, { version: '<b>x</b>', built: '<i>2026</i>' });
  assert.doesNotMatch(body, /<b>x<\/b>/);
  assert.doesNotMatch(body, /<i>2026<\/i>/);
  assert.match(body, /&lt;b&gt;x|&lt;b>x/);
});
