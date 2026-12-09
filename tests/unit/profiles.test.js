// TC-067 (T-006#AC-1), TC-069 (T-006#AC-2): selectProfile, the controller resuming in place, and the
// built page's profile controls. Only AudioContext is faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { initialSettings, selectProfile } from '../../src/core/state.js';
import { PRESETS } from '../../src/dsp/constants.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { buildHtml } from '../../scripts/build.mjs';

const FS = 48000;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const CUSTOM = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110];

test('TC-067 T-006#AC-1 every preset fills both ears with a copy of its audiogram', () => {
  for (const id of Object.keys(PRESETS)) {
    const s = selectProfile(initialSettings(), id);
    assert.equal(s.profile, id);
    assert.deepEqual(s.ears.left, PRESETS[id]);
    assert.deepEqual(s.ears.right, PRESETS[id]);
    assert.notEqual(s.ears.left, PRESETS[id]);
    assert.notEqual(s.ears.left, s.ears.right);
  }
});

test('TC-067 T-006#AC-1 the input is not mutated; other settings are kept', () => {
  const before = { ...initialSettings(), scene: 80, linkEars: false };
  const frozen = structuredClone(before);
  const s = selectProfile(before, 'noise');
  assert.deepEqual(before, frozen);
  assert.equal(s.scene, 80);
  assert.equal(s.linkEars, false);
  s.ears.left[0] = 99;
  assert.equal(PRESETS.noise[0], 5);
});

test('TC-067 T-006#AC-1 edge: an unknown profile throws RangeError', () => {
  for (const id of ['', 'nope', undefined, null, 4, '__proto__', 'toString']) {
    assert.throws(() => selectProfile(initialSettings(), id), RangeError, String(id));
  }
});

test('TC-069 T-006#AC-2 Custom returns the stored values to both ears, after a preset', () => {
  let s = { ...initialSettings(), profile: 'custom', custom: { left: CUSTOM, right: [...CUSTOM].reverse() } };
  s = selectProfile(s, 'age');
  assert.deepEqual(s.ears.left, PRESETS.age);
  assert.deepEqual(s.custom, { left: CUSTOM, right: [...CUSTOM].reverse() }, 'a preset does not drop custom');
  s = selectProfile(s, 'custom');
  assert.equal(s.profile, 'custom');
  assert.deepEqual(s.ears.left, CUSTOM);
  assert.deepEqual(s.ears.right, [...CUSTOM].reverse());
  s.ears.left[0] = 0;
  assert.equal(s.custom.left[0], 10, 'ears are copies of custom');
});

test('TC-069 T-006#AC-2 edge: with nothing stored, Custom keeps the current ears', () => {
  const s = selectProfile(selectProfile(initialSettings(), 'noise'), 'custom');
  assert.equal(s.profile, 'custom');
  assert.deepEqual(s.ears.left, PRESETS.noise);
  assert.deepEqual(s.ears.right, PRESETS.noise);
});

function fakeContext() {
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const context = {
    state: 'suspended', currentTime: 0, destination: {}, sources: [],
    resume() { context.state = 'running'; return Promise.resolve(); },
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createBuffer: (channels, length, sampleRate) => ({
      length, sampleRate, copyToChannel() {}, copyFromChannel() {},
    }),
    createBufferSource() {
      const node = {
        buffer: null, offset: 0, onended: null, connect() {}, disconnect() {},
        start(_when, offset = 0) { node.offset = offset; },
        stop() {},
      };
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
      calls.push({ mode, profile: settings.profile, left: settings.ears.left });
      return audio();
    },
    player,
    settings: initialSettings(),
  });
  controller.load(audio());
  controller.openSetup();
  controller.closeSetup(true);
  return { context, controller, calls };
}

test('TC-067 T-006#AC-1 choosing a profile while playing re-renders with it and resumes in place', async () => {
  const { context, controller, calls } = setup();
  controller.togglePlay();
  await tick();
  context.currentTime = 2;
  controller.selectProfile('noise');
  await tick();
  assert.equal(calls.at(-1).profile, 'noise');
  assert.deepEqual(calls.at(-1).left, PRESETS.noise);
  assert.equal(controller.inspector().getSettings().profile, 'noise');
  assert.ok(Math.abs(context.sources.at(-1).offset - 2.05) < 1e-9, `offset ${context.sources.at(-1).offset}`);
  assert.equal(controller.playback().playing, true);
});

test('TC-067 T-006#AC-1 choosing a profile while stopped only changes the settings', async () => {
  const { controller, calls } = setup();
  controller.selectProfile('severe');
  await tick();
  assert.equal(calls.length, 0);
  assert.deepEqual(controller.inspector().getSettings().ears.right, PRESETS.severe);
  assert.equal(controller.playback().playing, false);
});

test('TC-069 T-006#AC-2 the controller restores custom values it holds, and rejects unknown ids', async () => {
  const { controller } = setup();
  assert.throws(() => controller.selectProfile('nope'), RangeError);
  assert.equal(controller.inspector().getSettings().profile, 'age');
  controller.selectProfile('custom');
  assert.equal(controller.inspector().getSettings().profile, 'custom');
});

test('TC-067 TC-069 T-006#AC-1 T-006#AC-2 the page has the selection control with names from copy', async () => {
  const html = await buildHtml();
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  for (const id of ['kind-age', 'kind-noise', 'kind-overall', 'kind-custom', 'severity', 'profile-name', 'profile-desc']) {
    assert.match(body, new RegExp(`data-testid="${id}"`), id);
  }
  const severity = body.match(/<input[^>]*data-testid="severity"[^>]*>/)[0];
  assert.match(severity, /type="range"/);
  assert.match(severity, /min="0"/);
  assert.match(severity, /max="3"/);
  for (const kind of ['age', 'noise', 'overall', 'custom']) assert.ok(body.includes(copy.profile[kind]), kind);
  for (const step of ['normal', 'mild', 'moderate', 'severe']) assert.ok(body.includes(copy.profile[step]), step);
  assert.ok(html.includes(copy.profile.age_name) || html.includes(JSON.stringify(copy.profile.age_name)), 'names reach main.js');
});
