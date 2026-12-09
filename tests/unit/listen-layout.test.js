// TC-150 (T-028#AC-1): the Listen card has no Stop button; Sound setup and Download share a line; volume has its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { layout } from '../../src/ui/layout.js';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const body = layout(copy, () => '');
const listen = body.slice(body.indexOf('<section class="card stage">'), body.indexOf('</section>', body.indexOf('<section class="card stage">')));
const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');

test('TC-150 T-028#AC-1 there is no Stop button in the Listen card', () => {
  assert.doesNotMatch(listen, /data-testid="stop"/);
  assert.match(listen, /data-testid="play"/);
  assert.match(listen, /data-testid="cancel"/, 'Cancel for a render in progress stays');
});

test('TC-150 T-028#AC-1 Sound setup and Download audio share one line, in that order', () => {
  const row = /<div class="tools">([^]*?)<\/div>/.exec(listen);
  assert.ok(row, 'a tools row exists');
  const at = (id) => row[1].indexOf(`data-testid="${id}"`);
  assert.ok(at('setup-reopen') >= 0 && at('export') > at('setup-reopen'), row[1]);
  assert.doesNotMatch(row[1], /data-testid="volume"/);
});

test('TC-150 T-028#AC-1 the volume has its own line, after the tools row and the mode toggle', () => {
  const tools = listen.indexOf('<div class="tools">');
  const volume = listen.indexOf('data-testid="volume"');
  const mode = listen.indexOf('data-testid="mode-original"');
  assert.ok(mode < tools && tools < volume, 'mode toggle, tools, then volume');
  assert.match(css, /\.tools \{[^}]*display: flex/);
});
