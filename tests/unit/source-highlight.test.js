// TC-205 T-041#AC-1 Your file and Record highlight their tile alone, also when the panel is already built;
// TC-206 T-041#AC-2 a failed load or no pick keeps the source line, and a built-in tile still highlights.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
const body = (start, end) => main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));

test('TC-205 T-041#AC-1 one helper sets aria-pressed on all five tiles and showSource uses it', () => {
  const helper = body('const pressTile = (pressed) => {', '};');
  assert.match(helper, /Object\.entries\(\{ \.\.\.tiles, file: fileTile, record: recordTile \}\)/);
  assert.match(helper, /button\.setAttribute\('aria-pressed', String\(tile === pressed\)\)/);
  const show = body('const showSource = (label, audio, pressed) => {', 'let loading = 0');
  assert.match(show, /pressTile\(pressed\);/);
  assert.doesNotMatch(show, /aria-pressed/);
});

test('TC-205 T-041#AC-1 openFilePanel highlights Your file before its early return', () => {
  const open = body('const openFilePanel = () => {', 'if (filePanel.firstChild) return;');
  assert.match(open, /pressTile\('file'\);/);
});

test('TC-205 T-041#AC-1 openRecordPanel highlights Record before its early return', () => {
  const open = body('const openRecordPanel = () => {', 'if (panel) return;');
  assert.match(open, /pressTile\('record'\);/);
});

test('TC-206 T-041#AC-2 a failed load changes only the error, not the source line or the pressed tile', () => {
  const fail = body('const loadFile = async (file) => {', '// The picker is made');
  assert.match(fail, /if \(request === loading\) fail\(codeOf\(e, 'file_read'\)\);/);
  assert.doesNotMatch(fail.slice(fail.indexOf('} catch')), /pressTile|sourceInfo/);
});

test('TC-206 T-041#AC-2 the source line is only written by showSource, so a built-in tile still loads and names its sound', () => {
  assert.equal(main.match(/sourceInfo\.textContent = /g).length, 1);
  assert.match(body('const loadSample = (name) => {', '// 48 kHz context'), /showSource\(copy\.input\[name\], samples\[name\]\(\), name\);/);
});

test('TC-205 T-041#AC-1 the Voice fallback after decoding keeps the highlight of an open Your file or Record panel', () => {
  const fallback = body('if (chosen) update();', '}, () => {');
  assert.match(fallback, /showSource\(copy\.input\.voice, voice, 'voice'\);/);
  assert.match(fallback, /if \(panel\) pressTile\('record'\);/);
  assert.match(fallback, /else if \(filePanel\.firstChild && !filePanel\.hidden\) pressTile\('file'\);/);
});
