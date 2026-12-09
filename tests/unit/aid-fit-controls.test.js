// TC-153 (T-030#AC-1): the aid fit is 11 vertical sliders with value above and band below, gains within 0..50.
// TC-154 (T-030#AC-2): Compression is a drop-down of 1, 2, 3 for the selected ear; Reset restores fit and ratio 1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { buildHtml } from '../../scripts/build.mjs';
import { BANDS } from '../../src/dsp/constants.js';
import { bandName } from '../../src/ui/bands.js';
import { gainText, clampGain, nearestRatio, showGain, previewGain } from '../../src/ui/aid-fit.js';
import { initialSettings, selectProfile, setAidGain, setAidRatio, resetAid } from '../../src/core/state.js';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const html = await buildHtml();
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
const advanced = body.slice(body.indexOf('data-testid="advanced"'), body.indexOf('</details>'));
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
  assert.equal(advanced.match(/type="range"/g).length, 11);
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
  const wiring = script.slice(script.indexOf('aidGains.forEach((input, i) => {'), script.indexOf('aidRatio.addEventListener'));
  assert.match(wiring, /addEventListener\('input', \(\) => \{[^}]*previewGain/s);
  assert.doesNotMatch(wiring.slice(0, wiring.indexOf("addEventListener('change'")), /controller\.setAidGain/);
  assert.match(wiring, /addEventListener\('change'[^]*commit\(\)/);
  assert.match(script, /setAidRatio\(selectedEar, Number\(v\)\)/);
});

test('TC-153 T-030#AC-1 edge: gain edits stay in 0..50 and apply to one ear only', () => {
  const start = selectProfile(initialSettings(), 'moderate');
  const next = setAidGain(start, 'left', 3, '50');
  assert.equal(next.aid.left.gains[3], 50);
  assert.deepEqual(next.aid.right.gains, start.aid.right.gains);
  assert.throws(() => setAidGain(start, 'left', 3, '51'), { message: 'aid_gain_range' });
  assert.throws(() => setAidGain(start, 'left', 3, '-1'), { message: 'aid_gain_range' });
});

test('TC-154 T-030#AC-2 Compression is a drop-down with 1 : 1, 2 : 1 and 3 : 1, next to its label', () => {
  const select = advanced.match(/<select[^>]*data-testid="aid-ratio"[^>]*>(.*?)<\/select>/s);
  assert.ok(select, 'select with testid aid-ratio');
  assert.doesNotMatch(advanced, /<input[^>]*data-testid="aid-ratio"/);
  const options = [...select[1].matchAll(/<option value="(\d)">([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(options, [['1', '1 : 1'], ['2', '2 : 1'], ['3', '3 : 1']]);
  assert.ok(advanced.includes(copy.aid.compression));
  assert.ok(advanced.includes(copy.aid.compression_help) || body.includes(copy.aid.compression_help), 'compression help shown');
  assert.match(advanced, /<button[^>]*data-testid="aid-reset"/, 'Reset stays');
  assert.ok(advanced.includes(copy.aid.reset));
});

test('TC-154 T-030#AC-2 the select reuses the existing select style', () => {
  assert.match(rule('.ratio select'), /min-height: 44px/);
  assert.doesNotMatch(advanced, /<(?:input|select)[^>]*class=/, 'no new input style classes');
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
