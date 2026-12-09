// Builds dist/hearing-sim.html: one file, with the JS, worker, CSS and copy inlined.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { parse } from 'yaml';

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

export const MAX_BYTES = 2 * 1024 * 1024;
const CSP = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; "
  + "style-src 'unsafe-inline'; media-src blob:; font-src data:";

async function bundle(entry, define = {}) {
  const result = await build({
    entryPoints: [path(entry)], bundle: true, format: 'iife', minify: true, write: false, define,
  });
  return result.outputFiles[0].text;
}

const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

export function page({ title, css, js }) {
  // Both rewrites keep a JS string's value while stopping the HTML parser from acting on it.
  const script = js.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '<\\!--');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
${css}</style>
</head>
<body>
<main id="app"></main>
<script>
${script}</script>
</body>
</html>
`;
}

export async function buildHtml() {
  const copy = parse(readFileSync(path('docs/copy.yaml'), 'utf8'));
  const worker = await bundle('src/ui/worker.js');
  const js = await bundle('src/ui/main.js', { __COPY__: JSON.stringify(copy), __WORKER__: JSON.stringify(worker) });
  return page({ title: copy.app.title, css: readFileSync(path('src/ui/style.css'), 'utf8'), js });
}

export function checkSize(html) {
  const bytes = Buffer.byteLength(html);
  if (bytes > MAX_BYTES) throw new RangeError(`page is ${bytes} bytes, the limit is ${MAX_BYTES}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = await buildHtml();
  checkSize(html);
  mkdirSync(path('dist'), { recursive: true });
  writeFileSync(path('dist/hearing-sim.html'), html);
  console.log(`dist/hearing-sim.html ${Buffer.byteLength(html)} bytes`);
}
