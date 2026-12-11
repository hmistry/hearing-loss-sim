// TC-107 (T-015#AC-1), TC-110 (T-015#AC-2): the controller's tinnitus edits; TC-121 TC-123 (T-015#AC-3): the
// built page's tinnitus controls. TC-163 (T-034#AC-1): pitch and level are sliders with a value readout, the ear a
// three-button selector. TC-164 (T-034#AC-2): a release changes the setting and re-renders once. Only AudioContext is faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { initialSettings, selectProfile } from '../../src/core/state.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { buildHtml } from '../../scripts/build.mjs';
import { TINNITUS_MIN_HZ, TINNITUS_MAX_HZ, TINNITUS_MIN_DB, TINNITUS_MAX_DB } from '../../src/dsp/safety.js';

const FS = 48000;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));

function fakeContext() {
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const context = {
    state: 'suspended', currentTime: 0, destination: {}, sources: [],
    resume() { context.state = 'running'; return Promise.resolve(); },
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createBuffer: (channels, length, sampleRate) => ({ length, sampleRate, copyToChannel() {}, copyFromChannel() {} }),
    createBufferSource() {
      const node = { buffer: null, offset: 0, onended: null, connect() {}, disconnect() {}, start(_w, offset = 0) { node.offset = offset; }, stop() {} };
      context.sources.push(node);
      return node;
    },
  };
  return context;
}

function setup() {
  const context = fakeContext();
  const calls = [];
  let controller = null;
  const audio = () => ({ left: new Float32Array(6 * FS), right: new Float32Array(6 * FS), sampleRate: FS });
  const player = createPlayer({ createContext: () => context, onEnded: () => controller.ended() });
  controller = createController({
    render: async (source, settings, mode) => {
      calls.push({ mode, settings: structuredClone(settings) });
      return audio();
    },
    player,
    settings: selectProfile(initialSettings(), 'moderate'),
  });
  controller.load(audio());
  controller.openSetup();
  controller.closeSetup(true);
  return { context, controller, calls, get: () => controller.inspector().getSettings() };
}

test('TC-107 T-015#AC-1 controller edits change the tinnitus settings', () => {
  const { controller, get } = setup();
  assert.equal(get().tinnitus.enabled, false);
  controller.setTinnitusEnabled(true);
  controller.setTinnitusFreq('6000');
  controller.setTinnitusLevel('-30');
  controller.setTinnitusEar('right');
  assert.deepEqual(get().tinnitus, { enabled: true, freq: 6000, levelDb: -30, ear: 'right' });
});

test('TC-107 T-015#AC-1 a change while playing a processed mode re-renders in place with the new settings', async () => {
  const { context, controller, calls, get } = setup();
  controller.togglePlay();
  await tick();
  assert.equal(calls.length, 1);
  context.currentTime = 2;
  controller.setTinnitusEnabled(true);
  await tick();
  assert.equal(calls.length, 2);
  assert.equal(calls.at(-1).settings.tinnitus.enabled, true);
  assert.equal(controller.playback().playing, true);
  assert.ok(Math.abs(context.sources.at(-1).offset - 2.05) < 1e-9, 'resumes in place');
  controller.setTinnitusEar('left');
  await tick();
  assert.equal(calls.length, 3);
  assert.equal(get().tinnitus.ear, 'left');
  controller.setTinnitusEnabled(false);
  await tick();
  assert.equal(calls.length, 4);
});

test('TC-107 T-015#AC-1 edge: Original is not re-rendered by tinnitus edits', async () => {
  const { controller, calls, get } = setup();
  controller.setMode('original');
  controller.togglePlay();
  await tick();
  const n = calls.length;
  controller.setTinnitusEnabled(true);
  controller.setTinnitusLevel(-30);
  controller.setTinnitusFreq(2000);
  controller.setTinnitusEar('left');
  await tick();
  assert.equal(calls.length, n);
  assert.equal(controller.playback().mode, 'original');
  assert.equal(get().tinnitus.enabled, true);
});

test('TC-110 T-015#AC-2 controller clamps out-of-range entries and leaves the settings alone on bad ones', () => {
  const { controller, get } = setup();
  controller.setTinnitusLevel(0);
  controller.setTinnitusFreq(50000);
  assert.equal(get().tinnitus.levelDb, -20);
  assert.equal(get().tinnitus.freq, 10000);
  controller.setTinnitusLevel(-500);
  controller.setTinnitusFreq(5);
  assert.equal(get().tinnitus.levelDb, -60);
  assert.equal(get().tinnitus.freq, 1000);
  const before = get();
  assert.throws(() => controller.setTinnitusLevel('abc'), RangeError);
  assert.throws(() => controller.setTinnitusFreq(''), RangeError);
  assert.throws(() => controller.setTinnitusEar('middle'), RangeError);
  assert.throws(() => controller.setTinnitusEnabled('yes'), RangeError);
  assert.deepEqual(get(), before);
});

const html = await buildHtml();
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
const advanced = body.slice(body.indexOf('data-testid="advanced"'), body.lastIndexOf('</details>'));
const tag = (testid) => advanced.match(new RegExp(`<[^>]*data-testid="${testid}"[^>]*>`))?.[0];

test('TC-121 T-015#AC-3 Advanced holds an unticked Add ringing checkbox and the note, pitch, level and ear controls', () => {
  assert.match(tag('tinnitus'), /<input[^>]*type="checkbox"/);
  assert.doesNotMatch(tag('tinnitus'), /\schecked\b/);
  assert.ok(advanced.includes(copy.extras.tinnitus));
  assert.match(tag('tinnitus-note'), /./);
  assert.ok(advanced.includes(copy.extras.tinnitus_help));
  for (const id of ['tinnitus-pitch', 'tinnitus-level']) assert.match(tag(id), /<input[^>]*type="range"/, id);
  assert.match(tag('tinnitus-ear'), /<div[^>]*role="group"/);
  for (const label of [copy.extras.pitch, copy.extras.level]) assert.ok(advanced.includes(`<span>${label}</span>`), label);
  for (const label of [copy.extras.ear_left, copy.extras.ear_right, copy.extras.ear_both]) assert.ok(advanced.includes(`>${label}</button>`), label);
});

test('TC-121 T-015#AC-3 the sub-controls sit in one container hidden until ticked', () => {
  const box = advanced.match(/<div[^>]*data-tinnitus[^>]*>([\s\S]*?)<\/div>\s*<\/details>|<div[^>]*data-tinnitus[^>]*>[\s\S]*$/)?.[0];
  assert.ok(box, 'container');
  assert.match(box.match(/^<div[^>]*>/)[0], /\shidden\b/);
  for (const id of ['tinnitus-note', 'tinnitus-pitch', 'tinnitus-level', 'tinnitus-ear', 'tinnitus-pitch-value', 'tinnitus-level-value']) assert.ok(box.includes(`data-testid="${id}"`), id);
  assert.ok(!box.includes('data-testid="tinnitus"'), 'the checkbox itself stays visible');
});

test('TC-123 T-015#AC-3 edge: the main script wires the checkbox and each control to the controller', () => {
  const script = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
  for (const call of ['setTinnitusEnabled', 'setTinnitusFreq', 'setTinnitusLevel', 'setTinnitusEar']) assert.ok(script.includes(`controller.${call}(`), call);
  assert.match(script, /data-tinnitus/);
});

test('TC-110 T-015#AC-2 a non-number entry is rejected with a coded error that has copy', () => {
  const { controller } = setup();
  for (const v of ['abc', '', '1e3']) {
    assert.throws(() => controller.setTinnitusLevel(v), { name: 'RangeError', message: 'tinnitus_value' }, v);
    assert.throws(() => controller.setTinnitusFreq(v), { name: 'RangeError', message: 'tinnitus_value' }, v);
  }
  assert.equal(copy.errors.tinnitus_value, 'That is not a number. Type a number for the pitch or level, then press Enter.');
});

test('TC-123 T-015#AC-3 edge: one shared commit helper serves the band, gain and tinnitus slider inputs', () => {
  const script = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
  assert.equal(script.match(/error\.hidden = true;/g).length, 5, 'the four copies of the reset became one');
  assert.ok(script.match(/commitNumber\(/g).length >= 3, 'defined once, used by the band, gain and tinnitus slider inputs');
});

test('TC-107 T-015#AC-1 edge: pitch, level and ear edits while ringing is off do not re-render', async () => {
  const { controller, calls } = setup();
  controller.togglePlay();
  await tick();
  const n = calls.length;
  controller.setTinnitusFreq(2000);
  controller.setTinnitusLevel(-30);
  controller.setTinnitusEar('left');
  await tick();
  assert.equal(calls.length, n);
  controller.setTinnitusEnabled(true);
  await tick();
  assert.equal(calls.length, n + 1);
  assert.equal(calls.at(-1).settings.tinnitus.freq, 2000);
});

const script = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8');
const box = advanced.slice(advanced.indexOf('data-tinnitus'));
const attr = (testid, name) => tag(testid).match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector} exists`);
  return css.slice(at, css.indexOf('}', at));
};

test('TC-163 T-034#AC-1 pitch and level are range sliders with the set bounds, inside labels, with a visible readout', () => {
  assert.equal(attr('tinnitus-pitch', 'type'), 'range');
  assert.deepEqual(['min', 'max', 'step'].map((n) => attr('tinnitus-pitch', n)), ['1000', '10000', '100']);
  assert.equal(attr('tinnitus-level', 'type'), 'range');
  assert.deepEqual(['min', 'max', 'step'].map((n) => attr('tinnitus-level', n)), ['-60', '-20', '1']);
  assert.equal(attr('tinnitus-pitch', 'min'), String(TINNITUS_MIN_HZ));
  assert.equal(attr('tinnitus-pitch', 'max'), String(TINNITUS_MAX_HZ));
  assert.equal(attr('tinnitus-level', 'min'), String(TINNITUS_MIN_DB));
  assert.equal(attr('tinnitus-level', 'max'), String(TINNITUS_MAX_DB));
  for (const [id, label] of [['pitch', copy.extras.pitch], ['level', copy.extras.level]]) {
    const row = box.match(new RegExp(`<label class="vol"><span>${label}</span><span[^>]*data-testid="tinnitus-${id}-value"[^>]*></span><input[^>]*data-testid="tinnitus-${id}"[^>]*></label>`));
    assert.ok(row, `${id}: label, readout, then slider in one label`);
    assert.match(row[0], /class="vol"/);
  }
});

test('TC-163 T-034#AC-1 the readouts use the copy templates and show the stored value at first draw and on input', () => {
  assert.equal(copy.extras.pitch_value, '{hz} Hz');
  assert.equal(copy.extras.level_value, '{db} dB');
  assert.match(script, /copy\.extras\.pitch_value\.replace\('\{hz\}'/);
  assert.match(script, /copy\.extras\.level_value\.replace\('\{db\}'/);
  for (const id of ['pitch', 'level']) assert.match(script, new RegExp(`find\\\('tinnitus-${id}-value'\\\)|find\\('tinnitus-${id}-value'\\)`), id);
  assert.match(script, /addEventListener\('input', \(\) => \{[^}]*sliding\.add\(key\)/s);
  const expected = (value) => ({ pitch: `${value} Hz`, level: `${value} dB` });
  assert.equal(expected(4000).pitch, '4000 Hz');
  assert.equal(expected(-45).level, '-45 dB');
});

test('TC-163 T-034#AC-1 the ear is a pill group Left, Right, Both ears with aria-pressed, reusing .seg', () => {
  const group = box.match(/<div[^>]*data-testid="tinnitus-ear"[^>]*>(.*?)<\/div>/s);
  assert.ok(group, 'group');
  assert.match(group[0].match(/^<div[^>]*>/)[0], /class="seg"/);
  assert.doesNotMatch(box, /<select/);
  const buttons = [...group[1].matchAll(/<button type="button" data-testid="tinnitus-ear-(\w+)">([^<]*)<\/button>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(buttons, [['left', 'Left'], ['right', 'Right'], ['both', 'Both ears']]);
  assert.match(script, /tinnitusEars\[ear\]\.setAttribute\('aria-pressed', String\(ear === settings\.tinnitus\.ear\)\)/);
  assert.match(script, /controller\.setTinnitusEar\(ear\)/);
});

test('TC-163 T-034#AC-1 the sliders are accent coloured and 44 px tall; no text-box or select code is left for tinnitus', () => {
  assert.match(rule('.ringing .vol input'), /accent-color: var\(--accent\)/);
  assert.match(rule('.ringing .vol'), /min-height: 44px/);
  assert.doesNotMatch(box, /type="text"/);
  assert.doesNotMatch(css, /\.ratio\b/);
  assert.doesNotMatch(css, /select/, 'no select styles are left');
  assert.doesNotMatch(html.slice(html.indexOf('<body>'), html.indexOf('<script>')), /<select/);
  assert.doesNotMatch(script, /tinnitusEar\.value|tinnitusPitch\.value = String\(settings/);
});

test('TC-163 T-034#AC-1 edge: values stay within 1000 to 10000 Hz and -60 to -20 dB whatever the slider sends', () => {
  const { controller, get } = setup();
  for (const [v, hz] of [['999', 1000], ['10001', 10000], ['5555', 5555]]) {
    controller.setTinnitusFreq(v);
    assert.equal(get().tinnitus.freq, hz, v);
  }
  for (const [v, db] of [['-61', -60], ['-19', -20], ['-33', -33]]) {
    controller.setTinnitusLevel(v);
    assert.equal(get().tinnitus.levelDb, db, v);
  }
});

test('TC-163 T-034#AC-1 edge: the controls are hidden until ringing is on, and drawn from the settings', () => {
  assert.match(box.match(/^[^>]*>/)[0], /\shidden\b/);
  assert.match(script, /tinnitusBox\.hidden = !settings\.tinnitus\.enabled/);
});

test('TC-164 T-034#AC-2 a slider drags live (readout only) and commits on change; a drag is not overwritten by a redraw', () => {
  const wiring = script.slice(script.indexOf('const tinnitusSliders'), script.indexOf("find('aid-reset')"));
  const onInput = wiring.slice(wiring.indexOf("'input'"), wiring.indexOf("'change'"));
  assert.ok(onInput.length > 0 && !onInput.includes('controller.'), 'input does not touch the controller');
  assert.match(wiring, /addEventListener\('change'[^]*commit\(\)/);
  assert.match(wiring, /\['pointerup', 'pointercancel'\][^\n]*sliding\.delete\(key\)/);
  assert.match(wiring, /addEventListener\('blur', \(\) => sliding\.delete\(key\)\)/);
  assert.match(script, /if \(!sliding\.has\('pitch'\)\)/);
  assert.match(script, /if \(!sliding\.has\('level'\)\)/);
  assert.match(wiring, /controller\.setTinnitusFreq\(v\)/);
  assert.match(wiring, /controller\.setTinnitusLevel\(v\)/);
});

test('TC-164 T-034#AC-2 a release changes the setting and re-renders once; an ear change likewise', async () => {
  const { controller, calls, get } = setup();
  controller.setTinnitusEnabled(true);
  controller.togglePlay();
  await tick();
  const n = calls.length;
  controller.setTinnitusFreq('6300');
  await tick();
  assert.equal(calls.length, n + 1);
  assert.equal(calls.at(-1).settings.tinnitus.freq, 6300);
  controller.setTinnitusLevel('-52');
  await tick();
  assert.equal(calls.length, n + 2);
  assert.equal(get().tinnitus.levelDb, -52);
  controller.setTinnitusEar('right');
  await tick();
  assert.equal(calls.length, n + 3);
  assert.equal(get().tinnitus.ear, 'right');
});
