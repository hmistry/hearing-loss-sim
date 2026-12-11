// Approved copy fixes (docs/copy_proposal_*.md): one small check per ticket.
// TC-137 (T-020#AC-1): profile and picture keys are real copy, with the approved wording.
// TC-139 (T-021#AC-1): audiogram text uses the 1k form and the range error fills from the thresholds.
// TC-140 (T-022#AC-1): aided copy avoids the Never word "restore" and uses the approved ratio form.
// TC-141 (T-023#AC-1): export and tinnitus errors say what happened and what to do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { MIN_THRESHOLD, MAX_THRESHOLD } from '../../src/core/state.js';
import { bandName } from '../../src/ui/bands.js';
import { chartFrame } from '../../src/ui/chart.js';
import { buildHtml } from '../../scripts/build.mjs';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));

test('TC-137 T-020#AC-1 severity label, typical hearing, live sound names and legend shapes are copied', async () => {
  assert.equal(copy.profile.severity, 'Severity');
  assert.equal(copy.profile.normal, 'Typical hearing');
  assert.equal(copy.picture.watch, 'Ticking watch');
  assert.equal(copy.picture.drip, 'Dripping tap');
  assert.equal(copy.picture.band, 'Live band');
  assert.equal(copy.picture.right, 'Right ear (circles)');
  assert.equal(copy.picture.left, 'Left ear (crosses)');
  assert.deepEqual(copy.player, copy.play, 'player keys are copied, same strings as play');
  const html = await buildHtml();
  assert.ok(html.includes('aria-label="Severity"'), 'severity slider named by its own key');
});

test('TC-139 T-021#AC-1 band names use the 1k form and the range error fills from the thresholds', () => {
  assert.equal(bandName(copy, 250), '250');
  assert.equal(bandName(copy, 1000), '1k');
  assert.equal(copy.audiogram.band_label.replace('{hz}', bandName(copy, 1000)), '1k Hz');
  const value = copy.audiogram.value_text.replace('{hz}', bandName(copy, 1000)).replace('{db}', '55');
  assert.equal(value, '1k, 55 dB HL');
  const range = copy.errors.value_range.replaceAll('{lo}', MIN_THRESHOLD).replaceAll('{hi}', MAX_THRESHOLD);
  assert.equal(range, 'That value is outside the range. Enter a number from -10 to 120 dB HL.');
  const frame = chartFrame({ width: 500, height: 350, lo: -10, hi: 120, xTitle: 'x', yTitle: 'y', copy: { audiogram: { band_k: '{n} kHz' } } });
  assert.match(frame.svg, />1 kHz</, 'chart axis takes its band names from copy, not a code literal');
  assert.match(chartFrame({ width: 500, height: 350, lo: -10, hi: 120, xTitle: 'x', yTitle: 'y', copy }).svg, />1k</);
});

test('TC-140 T-022#AC-1 aided copy avoids the Never word restore and uses the ratio form', () => {
  assert.doesNotMatch(copy.aid.limits, /restore/i);
  assert.equal(copy.aid.limits, 'A hearing aid helps, but it cannot return hearing to normal.');
  assert.equal(copy.aid.range_hint, 'Gain 0 to 50 dB. Ratio 1:1 to 3:1.');
  assert.match(copy.aid.compression_help, /1:1 is off/);
  assert.equal(copy.play.now_aided, 'Playing: with hearing loss and hearing aid');
  assert.equal(copy.aid.gain_label.replace('{hz}', bandName(copy, 1000)), 'Gain at 1k Hz', 'aid gain inputs have their own label');
});

test('TC-141 T-023#AC-1 export and tinnitus errors say what happened and what to do', () => {
  assert.equal(copy.errors.export_failed, 'Could not prepare the download. Try a shorter file, or reload the page.');
  assert.ok(copy.errors.export_memory.endsWith('Use a shorter audio file.'));
  assert.equal(copy.extras.export, 'Download audio (MP3)');
  assert.equal(copy.extras.download_name, 'hearing-loss-sim.mp3');
  assert.match(copy.errors.tinnitus_value, /^That is not a number\. .+ then press Enter\.$/);
});
