// TC-153 (T-030#AC-1): the aid fit is 11 vertical sliders with value above and band below, gains within 0..50.
// TC-154 (T-030#AC-2): Compression is set per selected ear in 1, 2, 3; Reset restores fit and ratio 1.
// TC-158 (T-032#AC-1): the fitted gains are whole dB, 0..50. TC-159 (T-032#AC-2): compression is three pills, note under them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { buildHtml } from '../../scripts/build.mjs';
import { BANDS } from '../../src/dsp/constants.js';
import { bandName } from '../../src/ui/bands.js';
import { gainText, clampGain, nearestRatio, showGain, previewGain } from '../../src/ui/aid-fit.js';
import { initialSettings, selectProfile, setAidGain, setAidRatio, resetAid, setThreshold } from '../../src/core/state.js';
import { nalrGains } from '../../src/dsp/aid.js';
import { PRESETS } from '../../src/dsp/constants.js';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const html = await buildHtml();
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
const advanced = body.slice(body.indexOf('data-testid="advanced"'), body.lastIndexOf('</details>'));
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector} exists`);
  return css.slice(at, css.indexOf('}', at));
};
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

test('TC-153 T-030#AC-1 11 range inputs 0..50 step 1 with value above and band name below', () => {
  for (const hz of BANDS) {
    const column = advanced.match(new RegExp(`<label class="eq-col">(?:(?!</label>).)*data-testid="aid-gain-${hz}"(?:(?!</label>).)*</label>`))?.[0];
    assert.ok(column, `column ${hz}`);
    const input = column.match(/<input[^>]*>/)[0];
    assert.equal(attr(input, 'type'), 'range');
    assert.equal(attr(input, 'min'), '0');
    assert.equal(attr(input, 'max'), '50');
    assert.equal(attr(input, 'step'), '1');
    assert.equal(attr(input, 'aria-label'), copy.aid.gain_label.replace('{hz}', bandName(copy, hz)));
    const at = (needle) => column.indexOf(needle);
    assert.ok(at(`data-testid="aid-gain-value-${hz}"`) >= 0, 'readout');
    assert.ok(at(`data-testid="aid-gain-value-${hz}"`) < at('<input'), 'value above the slider');
    assert.ok(column.lastIndexOf(`>${bandName(copy, hz)}<`) > at('<input'), 'band name below the slider');
  }
  assert.equal(advanced.match(/data-testid="aid-gain-\d+"/g).length, 11);
  const eq = advanced.slice(advanced.indexOf('class="eq"'), advanced.indexOf('id="ratio-label"'));
  assert.equal(eq.match(/type="range"/g).length, 11);
});

test('TC-153 T-030#AC-1 vertical slider CSS: both engines, 44 px columns, narrow 6+5 grid', () => {
  assert.match(rule('.eq input'), /writing-mode: vertical-lr/);
  assert.match(rule('.eq input'), /direction: rtl/);
  assert.match(rule('.eq-col'), /min-width: 44px/);
  assert.match(rule('.eq-col'), /min-height: 44px/);
  assert.match(rule('.eq'), /grid-template-columns: repeat\(11, minmax\(44px, 1fr\)\)/);
  assert.match(css, /@media \(max-width: \d+px\) \{ \.eq \{ grid-template-columns: repeat\(6, minmax\(44px, 1fr\)\)/);
  assert.match(rule('.eq-val'), /font-size: var\(--t4\)/);
});

test('TC-153 T-030#AC-1 gainText and clampGain: one decimal at most, never outside 0..50', () => {
  assert.equal(gainText(2.8), '2.8');
  assert.equal(gainText(2.84), '2.8');
  assert.equal(gainText(30), '30');
  assert.equal(clampGain(-3), 0);
  assert.equal(clampGain(63), 50);
  assert.equal(clampGain('17'), 17);
  assert.equal(clampGain('abc'), 0);
});

test('TC-153 T-030#AC-1 showGain and previewGain: the readout keeps the exact fitted gain, live while dragging', () => {
  const input = { value: '' };
  const readout = { textContent: '' };
  showGain(input, readout, 2.8);
  assert.equal(readout.textContent, '2.8', 'fractional fit shown exactly');
  assert.equal(input.value, '2.8', 'the browser snaps the thumb to step 1');
  showGain(input, readout, 80);
  assert.equal(input.value, '50');
  assert.equal(readout.textContent, '50');
  input.value = '12';
  previewGain(input, readout);
  assert.equal(readout.textContent, '12');
});

test('TC-153 T-030#AC-1 the slider readout is live on input; the controller is only called on change', () => {
  const script = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
  const wiring = script.slice(script.indexOf('aidGains.forEach((input, i) => {'), script.indexOf("tinnitus.addEventListener('change'"));
  assert.match(wiring, /addEventListener\('input', \(\) => \{[^}]*previewGain/s);
  assert.doesNotMatch(wiring.slice(0, wiring.indexOf("addEventListener('change'")), /controller\.setAidGain/);
  assert.match(wiring, /addEventListener\('change'[^]*commit\(\)/);
  assert.match(script, /controller\.setAidRatio\(selectedEar, n\)/);
});

test('TC-153 T-030#AC-1 edge: gain edits stay in 0..50 and apply to one ear only', () => {
  const start = selectProfile(initialSettings(), 'moderate');
  const next = setAidGain(start, 'left', 3, '50');
  assert.equal(next.aid.left.gains[3], 50);
  assert.deepEqual(next.aid.right.gains, start.aid.right.gains);
  assert.throws(() => setAidGain(start, 'left', 3, '51'), { message: 'aid_gain_range' });
  assert.throws(() => setAidGain(start, 'left', 3, '-1'), { message: 'aid_gain_range' });
});

const group = advanced.match(/<div[^>]*data-testid="aid-ratio"[^>]*>(.*?)<\/div>/s);

test('TC-159 T-032#AC-2 Compression is a group of three pills 1 : 1, 2 : 1, 3 : 1 under its label, with Reset after', () => {
  assert.ok(group, 'group with testid aid-ratio');
  assert.match(group[0].match(/^<div[^>]*>/)[0], /role="group"/);
  assert.match(group[0].match(/^<div[^>]*>/)[0], /class="seg"/, 'the .seg pill styles are reused');
  const buttons = [...group[1].matchAll(/<button type="button" data-testid="aid-ratio-(\d)">([^<]*)<\/button>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(buttons, [['1', '1 : 1'], ['2', '2 : 1'], ['3', '3 : 1']]);
  assert.doesNotMatch(advanced, /<select[^>]*aid-ratio/);
  assert.ok(advanced.indexOf(copy.aid.compression) < advanced.indexOf('data-testid="aid-ratio"'), 'label above the pills');
  assert.match(advanced, /<button[^>]*data-testid="aid-reset"/, 'Reset stays');
  assert.ok(advanced.indexOf('data-testid="aid-reset"') > advanced.indexOf('data-testid="aid-note"'));
});

test('TC-159 T-032#AC-2 the compression note sits directly under the pills; step 3 keeps only the limits note', () => {
  const afterGroup = advanced.slice(advanced.indexOf(group[0]) + group[0].length);
  assert.match(afterGroup, new RegExp(`^\\s*<p class="hint" data-testid="aid-note">${copy.aid.compression_help}</p>`));
  const step = body.slice(body.indexOf(`>${copy.steps.aid}<`), body.indexOf('class="card stage"'));
  assert.ok(!step.includes(copy.aid.compression_help), 'not in step 3');
  assert.doesNotMatch(step, /data-testid="aid-note"/);
  assert.ok(step.includes(copy.aid.limits), 'limits stay');
  assert.equal(body.match(/data-testid="aid-note"/g).length, 1);
});

test('TC-159 T-032#AC-2 main.js sets aria-pressed from nearestRatio and commits a click to the selected ear', () => {
  const script = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
  assert.match(script, /aria-pressed', String\(n === nearestRatio\(aid\.ratio\)\)/);
  assert.match(script, /addEventListener\('click', guarded\(\(\) => controller\.setAidRatio\(selectedEar, n\)\)\)/);
  assert.doesNotMatch(script, /aidRatio\.value/);
});

test('TC-159 T-032#AC-2 the old drop-down style is gone', () => {
  assert.doesNotMatch(css, /\.ratio select/);
  assert.doesNotMatch(css, /\.ratio \{/);
});

test('TC-154 T-030#AC-2 nearestRatio maps any stored ratio to 1, 2 or 3', () => {
  assert.equal(nearestRatio(1), 1);
  assert.equal(nearestRatio(1.4), 1);
  assert.equal(nearestRatio(1.6), 2);
  assert.equal(nearestRatio(2.6), 3);
  assert.equal(nearestRatio(0), 1);
  assert.equal(nearestRatio(7), 3);
  assert.equal(nearestRatio(NaN), 1);
});

test('TC-154 T-030#AC-2 edge: ratio applies to the selected ear; Reset restores fit and ratio 1; ratio stays 1..3', () => {
  const start = selectProfile(initialSettings(), 'moderate');
  let s = setAidRatio(start, 'right', Number('3'));
  assert.equal(s.aid.right.ratio, 3);
  assert.equal(s.aid.left.ratio, 1);
  s = setAidRatio(s, 'left', Number('2'));
  assert.equal(s.aid.left.ratio, 2);
  assert.throws(() => setAidRatio(s, 'left', 4), { message: 'aid_ratio_range' });
  assert.throws(() => setAidRatio(s, 'left', 0), { message: 'aid_ratio_range' });
  s = setAidGain(s, 'left', 2, '44');
  const back = resetAid(s);
  assert.deepEqual(back.aid.left, start.aid.left);
  assert.deepEqual(back.aid.right, start.aid.right);
});

test('TC-153 TC-154 T-030 the number-box code paths are gone from the page', () => {
  assert.doesNotMatch(advanced, /<input[^>]*type="text"[^>]*data-testid="aid-gain/);
  assert.equal(copy.aid.ratio_option, '{n} : 1');
});

test('TC-153 T-030#AC-1 the spoken value follows the readout, not the snapped thumb', () => {
  const attrs = {};
  const input = { value: '', setAttribute: (name, value) => { attrs[name] = value; } };
  const readout = { textContent: '' };
  showGain(input, readout, 2.8);
  assert.equal(attrs['aria-valuetext'], '2.8');
  input.value = '33';
  previewGain(input, readout);
  assert.equal(attrs['aria-valuetext'], '33');
  assert.equal(readout.textContent, '33');
});

test('TC-153 T-030#AC-1 a drag that ends where it began frees the slider, and an ear switch frees all', () => {
  const main = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
  assert.match(main, /\['pointerup', 'pointercancel'\][^\n]*sliding\.delete\(i\)/);
  assert.match(main, /selectedEar = name;\s*sliding\.clear\(\);/);
});

test('TC-158 T-032#AC-1 a fitted gain is a whole number from 0 to 50 for every preset, ear and edited audiogram', () => {
  const whole = (gains) => gains.every((g) => Number.isInteger(g) && g >= 0 && g <= 50);
  for (const id of Object.keys(PRESETS)) {
    const s = selectProfile(initialSettings(), id);
    assert.ok(whole(s.aid.left.gains) && whole(s.aid.right.gains), id);
    assert.deepEqual(s.aid.left.gains, nalrGains(PRESETS[id]).map(Math.round), `${id} is the rounded NAL-R`);
  }
  assert.ok(whole(initialSettings().aid.left.gains), 'initial');
  for (const value of [5, 35, 65, 90, 120]) {
    const s = setThreshold(selectProfile(initialSettings(), 'normal'), 'left', 3, value);
    assert.ok(whole(s.aid.left.gains) && whole(s.aid.right.gains), `threshold ${value}`);
  }
});

test('TC-158 T-032#AC-1 edge: Reset gives whole-dB gains again after an edit; the NAL-R function stays unrounded', () => {
  const moderate = selectProfile(initialSettings(), 'moderate');
  const edited = setAidGain(setAidRatio(moderate, 'left', 3), 'left', 4, '12');
  const back = resetAid(edited);
  assert.ok([...back.aid.left.gains, ...back.aid.right.gains].every(Number.isInteger));
  assert.deepEqual(back.aid.left.gains, nalrGains(moderate.ears.left).map(Math.round));
  assert.equal(back.aid.left.ratio, 1);
  assert.ok(nalrGains(PRESETS.moderate).some((g) => !Number.isInteger(g)), 'nalrGains keeps its decimals');
  assert.ok(nalrGains(PRESETS.severe).every((g) => g <= 50), 'the bound is kept');
});

test('TC-158 T-032#AC-1 edge: an older fractional gain still shows (one decimal) and clamps into 0..50', () => {
  assert.equal(gainText(12.4), '12.4');
  assert.equal(clampGain(50.4), 50);
  assert.equal(clampGain(-0.4), 0);
});
