// Builds dist/hearing-loss-simulator.html: one file, with the JS, worker, CSS, copy, fonts, icons and recordings inlined.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { parse } from 'yaml';
import { escapeHtml, layout } from '../src/ui/layout.js';
import { EVERY_ICONS } from '../src/ui/picture.js';

export const VERSION = '1.0';

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

export const MAX_BYTES = 3 * 1024 * 1024;
const CSP = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; "
  + "style-src 'unsafe-inline'; media-src blob:; font-src data:";

async function bundle(entry, define = {}) {
  const result = await build({
    entryPoints: [path(entry)], bundle: true, format: 'iife', minify: true, write: false, define,
  });
  return result.outputFiles[0].text;
}

// The recordings, as the base64 of their bytes: once each, in the main bundle only (never the worker).
const clip = (name) => readFileSync(path(`src/assets/audio/${name}.mp3`)).toString('base64');
const clips = () => ({
  voice: clip('hearing-sentences-female'),
  talkers: ['talker-1-female', 'talker-2-male', 'talker-3-female', 'talker-4-female'].map(clip),
});

// Latin subsets only, as data URIs: the page may not fetch anything.
function fontFaces() {
  return [['Figtree', 'figtree'], ['Newsreader', 'newsreader']].map(([family, name]) => {
    const file = `node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`;
    const data = readFileSync(path(file)).toString('base64');
    return `@font-face{font-family:${family};font-weight:200 800;`
      + `src:url(data:font/woff2;base64,${data}) format('woff2')}\n`;
  }).join('');
}

// The OFL and ISC texts travel with what they cover. URL schemes are dropped: the page holds no links.
function licences() {
  const files = ['@fontsource-variable/figtree', '@fontsource-variable/newsreader', 'lucide-static'];
  const texts = files.map((name) => `${name}\n${readFileSync(path(`node_modules/${name}/LICENSE`), 'utf8')}`);
  return `/*!\n${texts.join('\n').replace(/https?:\/\//g, '').replaceAll('*/', '* /')}\n*/\n`;
}

function iconShapes(name) {
  const svg = readFileSync(path(`node_modules/lucide-static/icons/${name}.svg`), 'utf8');
  return svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
}

// The shapes of the everyday-sound icons, drawn into the chart by the page (__ICONS__).
const chartIcons = () => Object.fromEntries(Object.values(EVERY_ICONS)
  .map((name) => [name, iconShapes(name).replace(/\s*\n\s*/g, '')]));

// One Lucide icon as inline SVG, so only the icons the layout asks for are embedded.
function icon(name, size) {
  const shapes = iconShapes(name);
  return `<svg data-icon="${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" `
    + 'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + `${shapes.replace(/\s*\n\s*/g, '')}</svg>`;
}

export function page({ title, css, js, body = '' }) {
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
<main>
${body}
</main>
<script>
${script}</script>
</body>
</html>
`;
}

export async function buildHtml() {
  const copy = parse(readFileSync(path('docs/copy.yaml'), 'utf8'));
  const worker = await bundle('src/ui/worker.js');
  const js = await bundle('src/ui/main.js', {
    __COPY__: JSON.stringify(copy), __WORKER__: JSON.stringify(worker), __ICONS__: JSON.stringify(chartIcons()),
    __CLIPS__: JSON.stringify(clips()),
    // The encoder's own data: URI load is blocked by the CSP, so its WASM is passed in as bytes.
    __MP3_WASM__: JSON.stringify(readFileSync(path('node_modules/wasm-media-encoders/wasm/mp3.wasm')).toString('base64')),
  });
  const css = licences() + fontFaces() + readFileSync(path('src/ui/style.css'), 'utf8');
  const built = new Date().toISOString().slice(0, 10);
  return page({ title: copy.app.title, css, js, body: layout(copy, icon, { version: VERSION, built }) });
}

export function checkSize(html) {
  const bytes = Buffer.byteLength(html);
  if (bytes > MAX_BYTES) throw new RangeError(`page is ${bytes} bytes, the limit is ${MAX_BYTES}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = await buildHtml();
  checkSize(html);
  mkdirSync(path('dist'), { recursive: true });
  writeFileSync(path('dist/hearing-loss-simulator.html'), html);
  console.log(`dist/hearing-loss-simulator.html ${Buffer.byteLength(html)} bytes`);
}
