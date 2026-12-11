// TC-046 (T-003#AC-1)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const file = `${root}dist/hearing-loss-simulator.html`;
const CSP = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; "
  + "style-src 'unsafe-inline'; media-src blob:; font-src data:";
const script = () => import('../../scripts/build.mjs');
const build = () => execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, stdio: 'pipe' });

test('TC-046 T-003#AC-1 build writes one HTML file of at most 3 MB with the CSP', () => {
  build();
  assert.deepEqual(readdirSync(`${root}dist`).filter((f) => f.endsWith('.html')), ['hearing-loss-simulator.html']);
  assert.ok(statSync(file).size <= 3 * 1024 * 1024);
  const html = readFileSync(file, 'utf8');
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${CSP}">`));
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<style'));
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'));
});

test('TC-046 T-003#AC-1 JS, worker, CSS and copy are inlined; nothing is fetched', async () => {
  const { buildHtml } = await script();
  const html = await buildHtml();
  assert.equal(html.match(/<script/g).length, 1);
  assert.equal(html.match(/<\/script/g).length, 1);
  assert.ok(html.includes('<style>'));
  assert.ok(html.includes('<title>Hearing Loss Simulator</title>'));
  assert.ok(html.includes('With hearing loss'), 'copy.yaml is inlined');
  assert.ok(html.includes('onmessage'), 'worker source is inlined');
  assert.doesNotMatch(html, /<script[^>]*\ssrc=|<link\b|^\s*import\s|\bimportScripts\(/m);
  assert.doesNotMatch(html, /https?:\/\//);
});

test('TC-046 T-003#AC-1 edge: the 3 MB limit is inclusive, in bytes, and fails the build above it', async () => {
  const { checkSize, MAX_BYTES } = await script();
  assert.equal(MAX_BYTES, 3 * 1024 * 1024);
  assert.doesNotThrow(() => checkSize('a'.repeat(MAX_BYTES)));
  assert.throws(() => checkSize('a'.repeat(MAX_BYTES + 1)), RangeError);
  assert.throws(() => checkSize('é'.repeat(MAX_BYTES / 2 + 1)), RangeError);
});

test('TC-046 T-003#AC-1 edge: inlined text cannot close its tag early', async () => {
  const { page } = await script();
  const html = page({ title: 'a<b&c', css: '', js: 'x="</script><!--";y="</SCRIPT>"' });
  assert.equal(html.match(/<\/script/gi).length, 1);
  assert.ok(!html.includes('<!--'));
  assert.ok(html.includes('<title>a&lt;b&amp;c</title>'));
});
