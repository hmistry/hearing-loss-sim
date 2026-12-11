// TC-047 TC-048
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const file = `${root}dist/hearing-loss-simulator.html`;
const build = () => execSync('npm run build', { cwd: root, stdio: 'pipe' });
const CSP = [
  "default-src 'none'", "script-src 'unsafe-inline' blob:", 'worker-src blob:',
  "style-src 'unsafe-inline'", 'media-src blob:', 'font-src data:',
];
function policy(html) {
  const meta = html.match(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/i);
  assert.ok(meta, 'CSP meta tag');
  const content = meta[0].match(/content=(["'])(.*?)\1/is);
  assert.ok(content, 'CSP content');
  return content[2].replace(/&#39;|&#x27;|&apos;/gi, "'").split(';').map((d) => d.trim()).filter(Boolean);
}

test('TC-047 npm run build gives one HTML file of at most 2 MB with the CSP', () => {
  build();
  assert.ok(statSync(file).size <= 2 * 1024 * 1024);
  assert.deepEqual(policy(readFileSync(file, 'utf8')).sort(), [...CSP].sort());
});

test('TC-048 build edge: rebuild works, nothing external is referenced, CSP precedes scripts', () => {
  build();
  build();
  const html = readFileSync(file, 'utf8');
  assert.doesNotMatch(html, /<script[^>]*\ssrc\s*=/i);
  assert.doesNotMatch(html, /<link[^>]*\shref\s*=\s*["']?(?!data:|#)/i);
  assert.doesNotMatch(html, /<(img|audio|video|source|iframe)[^>]*\ssrc\s*=\s*["']?(https?:|\/\/)/i);
  assert.doesNotMatch(html, /url\(\s*["']?(https?:|\/\/)/i);
  assert.ok(html.search(/Content-Security-Policy/i) < html.search(/<script/i));
  assert.equal(policy(html).length, CSP.length);
});
