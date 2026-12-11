// TC-203 T-040#AC-1 the drop area closes when a built-in tile is chosen; TC-204 T-040#AC-2 a drop on the card still loads
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
const body = (start, end) => main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));

test('TC-203 T-040#AC-1 loadSample hides the Your file drop area', () => {
  const loadSample = body('const loadSample = (name) => {', '// 48 kHz context');
  assert.match(loadSample, /filePanel\.hidden = true;/);
});

test('TC-203 T-040#AC-1 the drop area is the file-area test id and choosing Your file shows it again', () => {
  assert.match(main, /zone\.dataset\.testid = 'file-area';/);
  const open = body('const openFilePanel = () => {', 'const zone = document');
  assert.match(open, /filePanel\.hidden = false;/);
});

test('TC-204 T-040#AC-2 the card drop listener is kept while the area is hidden', () => {
  const drop = body("card.addEventListener('drop'", 'filePanel.append(zone);');
  assert.match(drop, /loadFile\(event\.dataTransfer\?\.files\[0\]\);/);
  assert.match(main, /const card = filePanel\.closest\('section'\);/);
});
