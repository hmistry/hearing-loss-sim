// TC-133 (T-018#AC-1), TC-134 (T-018#AC-2): checked on the built page. The 360 px rendering itself
// needs a browser; here the CSS is checked for what would force a horizontal scroll.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { buildHtml } from '../../scripts/build.mjs';
import { BANDS } from '../../src/dsp/constants.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url));
const copy = parse(read('docs/copy.yaml').toString());
const html = await buildHtml();
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const text = body.replace(/<[^>]*>/g, '');

test('TC-133 T-018#AC-1 header, disclaimer, cards in FR-12 order and footer', () => {
  const order = [
    copy.app.title, copy.app.tagline, copy.app.how, copy.app.disclaimer,
    `1${copy.steps.hearing}`, `2${copy.steps.sound}`, `3${copy.steps.aid}`,
    copy.steps.listen, copy.steps.advanced, copy.app.made,
  ];
  let from = 0;
  for (const part of order) {
    const at = text.indexOf(part, from);
    assert.ok(at >= 0, `${part} missing or out of order`);
    from = at + part.length;
  }
  assert.match(body, /data-testid="disclaimer"/);
  assert.match(body, /data-testid="made-note"/);
});

test('TC-133 T-018#AC-1 Advanced is a collapsed details; existing controls are in their cards', () => {
  const details = body.match(/<details[^>]*data-testid="advanced"[^>]*>/)[0];
  assert.match(details, /data-testid="advanced"/);
  assert.doesNotMatch(details, /\sopen\b/);
  const ids = [...body.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['disclaimer', 'kind-age', 'kind-noise', 'kind-overall', 'kind-custom', 'severity', 'profile-name',
    'profile-desc', 'picture-toggle', 'view-speech', 'view-every', 'picture', 'heard-count', 'sample-voice', 'sample-noise', 'sample-sweep', 'noise-level', 'source-info', 'aid-off', 'aid-on', 'meter', 'play', 'position', 'position-time', 'mode-original',
    'mode-processed', 'setup-reopen', 'export', 'volume', 'busy', 'cancel', 'quiet-note', 'error',
    'advanced', 'scene-soft', 'scene-normal', 'scene-loud',
    'link-ears', 'ear-left', 'ear-right', 'audiogram', ...BANDS.map((hz) => `band-${hz}`), 'cap-note', ...BANDS.flatMap((hz) => [`aid-gain-value-${hz}`, `aid-gain-${hz}`]), 'aid-ratio', 'aid-ratio-1', 'aid-ratio-2', 'aid-ratio-3', 'aid-note', 'aid-reset', 'tinnitus', 'tinnitus-note', 'tinnitus-pitch-value', 'tinnitus-pitch', 'tinnitus-level-value', 'tinnitus-level', 'tinnitus-ear', 'tinnitus-ear-left', 'tinnitus-ear-right', 'tinnitus-ear-both', 'tinnitus-reset', 'made-note', 'footer-copyright', 'footer-version', 'footer-built', 'setup', 'check-left', 'check-right',
    'reference', 'no-sound-help', 'setup-skip', 'setup-done']);
});

test('TC-134 T-018#AC-2 Latin woff2 fonts and licence texts are embedded; nothing external', () => {
  for (const [family, name] of [['Figtree', 'figtree'], ['Newsreader', 'newsreader']]) {
    const font = read(`node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`);
    assert.ok(css.includes(`font-family:${family};`), family);
    assert.ok(css.includes(`url(data:font/woff2;base64,${font.toString('base64')})`), family);
  }
  assert.equal(css.match(/@font-face/g).length, 2);
  assert.doesNotMatch(css, /url\((?!data:)|@import/);
  assert.match(html, /SIL OPEN FONT LICENSE/i);
  assert.match(html, /ISC License/);
  assert.doesNotMatch(html, /https?:\/\/|<link\b|<img\b/);
});

test('TC-134 T-018#AC-2 only the used icons are inlined', () => {
  const names = [...body.matchAll(/data-icon="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(names, ['activity', 'audio-lines', 'audio-waveform', 'activity', 'file-audio', 'mic', 'upload', 'ear', 'play', 'pause', 'sliders-horizontal']);
  assert.equal(body.match(/<svg/g).length, names.length);
});

test('TC-134 T-018#AC-2 nothing in the CSS is wider than 360 px', () => {
  assert.match(html, /width=device-width, initial-scale=1/);
  assert.match(css, /box-sizing:\s*border-box/);
  for (const [, px] of css.matchAll(/(?<![-\w])(?:min-)?width:\s*(\d+)px/g)) assert.ok(Number(px) <= 300, px);
});

test('TC-133 T-018#AC-1 player errors show inside the Listen card', () => {
  const stage = body.match(/<section class="card stage">[\s\S]*?<\/section>/)[0];
  assert.match(stage, /data-testid="error" role="alert" hidden/);
});

test('TC-134 T-018#AC-2 focus on the dark stage has at least 3:1 contrast', () => {
  const hex = (name) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))[1];
  const luminance = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ring = css.match(/\.stage :focus-visible \{ outline-color: var\(--([\w-]+)\)/)[1];
  assert.ok((luminance(hex(ring)) + 0.05) / (luminance(hex('stage')) + 0.05) >= 3);
});
