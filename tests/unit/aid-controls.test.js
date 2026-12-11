// TC-100 TC-102 (T-013#AC-1), TC-103 TC-105 (T-013#AC-2): the controller's aid edits and toggle, and the built
// page's aid controls. Only AudioContext is faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { initialSettings, selectProfile } from '../../src/core/state.js';
import { nalrGains } from '../../src/dsp/aid.js';
import { BANDS } from '../../src/dsp/constants.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { buildHtml } from '../../scripts/build.mjs';

const FS = 48000;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const B = BANDS.indexOf(2000);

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

function setup(start = selectProfile(initialSettings(), 'moderate')) {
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
    settings: start,
  });
  controller.load(audio());
  controller.openSetup();
  controller.closeSetup(true);
  const get = () => controller.inspector().getSettings();
  return { context, controller, calls, get };
}

test('TC-100 T-013#AC-1 gain and ratio edits apply to the chosen ear only, within limits', () => {
  const { controller, get } = setup();
  const fit = get().aid.left.gains;
  controller.setAidGain('left', B, '33');
  assert.equal(get().aid.left.gains[B], 33);
  assert.equal(get().aid.right.gains[B], fit[B], 'right ear untouched, even when ears are linked');
  controller.setAidRatio('right', '2');
  assert.equal(get().aid.right.ratio, 2);
  assert.equal(get().aid.left.ratio, 1);
  controller.setAidGain('left', B, 50);
  assert.equal(get().aid.left.gains[B], 50);
  controller.setAidGain('left', B, 0);
  assert.equal(get().aid.left.gains[B], 0);
  controller.setAidRatio('right', 3);
  assert.equal(get().aid.right.ratio, 3);
});

test('TC-100 T-013#AC-1 reset restores the automatic fit and ratio 1 in both ears', () => {
  const { controller, get } = setup();
  controller.setAidGain('left', B, 33);
  controller.setAidRatio('left', 2);
  controller.setAidRatio('right', 3);
  controller.resetAid();
  const s = get();
  assert.deepEqual(s.aid.left.gains, nalrGains(s.ears.left).map(Math.round));
  assert.deepEqual(s.aid.right.gains, nalrGains(s.ears.right).map(Math.round));
  assert.equal(s.aid.left.ratio, 1);
  assert.equal(s.aid.right.ratio, 1);
});

test('TC-102 T-013#AC-1 edge: out-of-range or non-numeric entries throw their own coded error and change nothing', () => {
  const { controller, get } = setup();
  const before = get();
  for (const v of [-5, 51, 99, 'abc', '', null, NaN, '5e1', '0x10']) {
    assert.throws(() => controller.setAidGain('left', B, v), { name: 'RangeError', message: 'aid_gain_range' }, String(v));
  }
  for (const v of [0, 0.99, 3.01, 4, 10, 'x', '', NaN]) {
    assert.throws(() => controller.setAidRatio('left', v), { name: 'RangeError', message: 'aid_ratio_range' }, String(v));
  }
  assert.throws(() => controller.setAidGain('middle', B, 10), RangeError);
  assert.throws(() => controller.setAidGain('left', 11, 10), RangeError);
  assert.deepEqual(get(), before);
});

test('TC-100 TC-103 T-013#AC-1 T-013#AC-2 an edit while the aid is off changes the settings without re-rendering', async () => {
  const { controller, calls, get } = setup();
  controller.setAidGain('left', B, 33);
  assert.equal(get().aid.left.gains[B], 33);
  assert.equal(calls.length, 0);
  controller.togglePlay();
  await tick();
  assert.equal(calls.length, 1);
  controller.setAidGain('left', B, 20);
  await tick();
  assert.equal(calls.length, 1, 'the aid is off: the loss sound does not change');
  assert.equal(calls[0].mode, 'loss');
});

test('TC-103 T-013#AC-2 switching the aid on plays aided in place; off plays loss again', async () => {
  const { context, controller, calls, get } = setup();
  controller.togglePlay();
  await tick();
  assert.equal(calls.at(-1).mode, 'loss');
  assert.equal(controller.playback().mode, 'loss');
  context.currentTime = 2;
  controller.setAidEnabled(true);
  await tick();
  assert.equal(get().aid.enabled, true);
  assert.equal(calls.at(-1).mode, 'aided');
  assert.equal(calls.at(-1).settings.aid.enabled, true);
  assert.equal(controller.playback().mode, 'aided');
  assert.equal(controller.playback().playing, true);
  assert.ok(Math.abs(context.sources.at(-1).offset - 2.05) < 1e-9, 'resumes in place');
  assert.ok(controller.rendered('aided'), 'the aided render is available to the inspector');
  controller.setAidEnabled(false);
  await tick();
  assert.equal(calls.length, 2, 'the loss sound is cached for the unchanged settings');
  assert.equal(controller.playback().mode, 'loss');
  assert.equal(context.sources.length, 3, 'and played again');
  assert.equal(controller.mode(), 'loss', 'the chosen mode is still the second one');
});

test('TC-103 T-013#AC-2 stopped: the toggle changes the settings and the next Play uses the aided sound', async () => {
  const { controller, calls, get } = setup();
  controller.setAidEnabled(true);
  assert.equal(get().aid.enabled, true);
  assert.equal(calls.length, 0);
  assert.equal(controller.playback().mode, 'aided');
  controller.togglePlay();
  await tick();
  assert.equal(calls.at(-1).mode, 'aided');
});

test('TC-105 T-013#AC-2 edge: Original stays Original through toggling; a non-boolean throws', async () => {
  const { controller, calls, get } = setup();
  controller.setMode('original');
  controller.togglePlay();
  await tick();
  const n = calls.length;
  controller.setAidEnabled(true);
  controller.setAidEnabled(false);
  controller.setAidEnabled(true);
  await tick();
  assert.equal(calls.length, n, 'the original does not depend on the aid');
  assert.equal(controller.playback().mode, 'original');
  assert.throws(() => controller.setAidEnabled('yes'), RangeError);
  assert.throws(() => controller.setAidEnabled(1), RangeError);
  assert.equal(get().aid.enabled, true);
});

test('TC-105 T-013#AC-2 edge: repeated toggles end with the latest state playing', async () => {
  const { controller, calls, get } = setup();
  controller.togglePlay();
  await tick();
  for (let i = 0; i < 3; i++) {
    controller.setAidEnabled(true);
    controller.setAidEnabled(false);
  }
  controller.setAidEnabled(true);
  await tick();
  assert.equal(get().aid.enabled, true);
  assert.equal(calls.at(-1).mode, 'aided');
  assert.equal(controller.playback().mode, 'aided');
});

test('TC-100 TC-103 T-013#AC-1 T-013#AC-2 the page has the aid toggle, note, and Advanced aid controls', async () => {
  const html = await buildHtml();
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  const advancedAt = body.indexOf('data-testid="advanced"');
  const step = body.slice(body.indexOf(`>${copy.steps.aid}<`), body.indexOf('class="card stage"'));
  for (const id of ['aid-off', 'aid-on']) assert.match(step, new RegExp(`data-testid="${id}"`), id);
  assert.ok(step.includes(copy.aid.without) && step.includes(copy.aid.with));
  assert.ok(!step.includes(copy.aid.compression_help), 'the compression note moved to Advanced (T-032)');
  assert.ok(step.includes(copy.aid.limits), 'limits');
  const advanced = body.slice(advancedAt, body.lastIndexOf('</details>'));
  for (const hz of BANDS) {
    const input = advanced.match(new RegExp(`<input[^>]*data-testid="aid-gain-${hz}"[^>]*>`))?.[0];
    assert.ok(input, `aid-gain-${hz}`);
    assert.match(input, /type="range"/, 'sliders since T-030');
  }
  assert.match(advanced, /<div[^>]*role="group"[^>]*data-testid="aid-ratio"[^>]*>/);
  assert.match(advanced, /data-testid="aid-note"/);
  assert.match(advanced, /<button[^>]*data-testid="aid-reset"/);
  for (const text of [copy.aid.fit, copy.aid.fit_hint, copy.aid.compression, copy.aid.reset]) {
    assert.ok(advanced.includes(text), text);
  }
  assert.ok(html.includes(copy.play.now_aided), 'copy reaches main.js');
});

test('TC-102 T-013#AC-1 edge: aid limits have their own messages and are shown by the controls', async () => {
  assert.equal(copy.errors.aid_gain_range, 'That gain is outside 0 to 50 dB. Enter a value from 0 to 50 dB.');
  assert.equal(copy.errors.aid_ratio_range, 'That ratio is outside 1:1 to 3:1. Enter a value from 1:1 to 3:1.');
  const html = await buildHtml();
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  const advanced = body.slice(body.indexOf('data-testid="advanced"'), body.lastIndexOf('</details>'));
  assert.ok(advanced.includes(copy.aid.range_hint), 'limits shown near the controls');
  assert.ok(html.includes('aid_gain_range') && html.includes('aid_ratio_range'), 'coded errors reach main.js');
});
