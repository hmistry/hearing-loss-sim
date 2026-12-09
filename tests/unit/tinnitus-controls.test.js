// TC-107 (T-015#AC-1), TC-110 (T-015#AC-2): the controller's tinnitus edits; TC-121 TC-123 (T-015#AC-3): the
// built page's tinnitus controls. Only AudioContext is faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { initialSettings, selectProfile } from '../../src/core/state.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { buildHtml } from '../../scripts/build.mjs';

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
const advanced = body.slice(body.indexOf('data-testid="advanced"'), body.indexOf('</details>'));
const tag = (testid) => advanced.match(new RegExp(`<[^>]*data-testid="${testid}"[^>]*>`))?.[0];

test('TC-121 T-015#AC-3 Advanced holds an unticked Add ringing checkbox and the note, pitch, level and ear controls', () => {
  assert.match(tag('tinnitus'), /<input[^>]*type="checkbox"/);
  assert.doesNotMatch(tag('tinnitus'), /\schecked\b/);
  assert.ok(advanced.includes(copy.extras.tinnitus));
  assert.match(tag('tinnitus-note'), /./);
  assert.ok(advanced.includes(copy.extras.tinnitus_help));
  for (const id of ['tinnitus-pitch', 'tinnitus-level']) assert.match(tag(id), /<input[^>]*type="text"/, id);
  assert.match(tag('tinnitus-ear'), /<select/);
  for (const label of [copy.extras.pitch, copy.extras.level, copy.extras.ear]) assert.ok(advanced.includes(`<span>${label}</span>`), label);
  for (const [value, label] of [['left', copy.extras.ear_left], ['right', copy.extras.ear_right], ['both', copy.extras.ear_both]]) {
    assert.match(advanced, new RegExp(`<option value="${value}"[^>]*>${label}</option>`), value);
  }
});

test('TC-121 T-015#AC-3 the sub-controls sit in one container hidden until ticked', () => {
  const box = advanced.match(/<div[^>]*data-tinnitus[^>]*>([\s\S]*?)<\/div>\s*<\/details>|<div[^>]*data-tinnitus[^>]*>[\s\S]*$/)?.[0];
  assert.ok(box, 'container');
  assert.match(box.match(/^<div[^>]*>/)[0], /\shidden\b/);
  for (const id of ['tinnitus-note', 'tinnitus-pitch', 'tinnitus-level', 'tinnitus-ear']) assert.ok(box.includes(`data-testid="${id}"`), id);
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

test('TC-123 T-015#AC-3 edge: one shared commit helper serves the band, gain, ratio and tinnitus number inputs', () => {
  const script = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
  assert.equal(script.match(/error\.hidden = true;/g).length, 5, 'the four copies of the reset became one');
  assert.ok(script.match(/commitNumber\(/g).length >= 5, 'defined once, used by four inputs');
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
