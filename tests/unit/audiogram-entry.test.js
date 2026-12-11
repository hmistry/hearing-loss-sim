// TC-083 (T-010#AC-1): entry rounds to 5, rejects out-of-range or non-numeric, sets Custom.
// TC-085 (T-010#AC-2): linked edits change both ears, unlinked only the selected ear.
// TC-087 (T-010#AC-3): a threshold above 90 shows the cap note.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { initialSettings, selectProfile, setThreshold, setLinkEars, exceedsCap } from '../../src/core/state.js';
import { BANDS, PRESETS } from '../../src/dsp/constants.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { buildHtml } from '../../scripts/build.mjs';

const FS = 48000;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const I = BANDS.indexOf(1000);

test('TC-083 T-010#AC-1 values round to the nearest 5 and set Custom with the stored values', () => {
  const cases = [[52, 50], ['52', 50], [53, 55], [57.4, 55], [52.5, 55], [0, 0], [-10, -10], [-9, -10], [120, 120], [118, 120], [' 40 ', 40]];
  for (const [input, want] of cases) {
    const s = setThreshold(initialSettings(), 'left', I, input);
    assert.equal(s.ears.left[I], want, String(input));
    assert.equal(s.profile, 'custom');
    assert.equal(s.custom.left[I], want);
    assert.deepEqual(s.custom.right, s.ears.right);
  }
});

test('TC-083 T-010#AC-1 edge: out of range or non-numeric throws RangeError value_range and changes nothing', () => {
  const base = initialSettings();
  const frozen = structuredClone(base);
  for (const bad of [-11, -15, 121, 125, 200, 'abc', '', '  ', '5x', '1e2', NaN, Infinity, undefined, null, {}, [], true]) {
    assert.throws(() => setThreshold(base, 'left', I, bad), { name: 'RangeError', message: 'value_range' }, String(bad));
  }
  assert.deepEqual(base, frozen, 'input not mutated');
  for (const bad of [-1, 11, 1.5, NaN, undefined]) assert.throws(() => setThreshold(base, 'left', bad, 40), RangeError, `band ${bad}`);
  for (const bad of ['both', '', undefined, 'toString']) assert.throws(() => setThreshold(base, bad, I, 40), RangeError, `ear ${bad}`);
});

test('TC-083 T-010#AC-1 an edit after a preset keeps the preset values and never reaches PRESETS', () => {
  const s = setThreshold(selectProfile(initialSettings(), 'severe'), 'left', 0, 5);
  assert.equal(s.profile, 'custom');
  assert.deepEqual(s.ears.left.slice(1), PRESETS.severe.slice(1));
  assert.equal(PRESETS.severe[0], 60);
  s.ears.left[1] = 0;
  assert.equal(s.custom.left[1], 65, 'ears and custom are separate copies');
});

test('TC-085 T-010#AC-2 linked: both ears change at that band only', () => {
  const base = selectProfile(initialSettings(), 'normal');
  assert.equal(base.linkEars, true);
  for (const ear of ['left', 'right']) {
    const s = setThreshold(base, ear, 6, 60);
    assert.equal(s.ears.left[6], 60);
    assert.equal(s.ears.right[6], 60);
    assert.equal(s.ears.left.filter((v) => v !== 0).length, 1);
    assert.deepEqual(s.custom, s.ears);
  }
});

test('TC-085 T-010#AC-2 unlinked: only the selected ear changes; setLinkEars is a copy-on-write flag', () => {
  const base = selectProfile(initialSettings(), 'normal');
  const off = setLinkEars(base, false);
  assert.equal(off.linkEars, false);
  assert.equal(base.linkEars, true, 'input not mutated');
  assert.equal(off.profile, 'normal', 'linking does not change the profile');
  let s = setThreshold(off, 'left', 6, 45);
  assert.equal(s.ears.left[6], 45);
  assert.equal(s.ears.right[6], 0);
  s = setThreshold(s, 'right', 2, 30);
  assert.equal(s.ears.right[2], 30);
  assert.equal(s.ears.left[2], 0);
  s = setLinkEars(s, true);
  s = setThreshold(s, 'left', 9, 30);
  assert.equal(s.ears.right[9], 30);
  for (const bad of ['yes', 1, undefined]) assert.throws(() => setLinkEars(base, bad), RangeError, String(bad));
});

test('TC-087 T-010#AC-3 exceedsCap is true when either ear is above 90 and false at 90', () => {
  const base = selectProfile(initialSettings(), 'severe');
  assert.equal(exceedsCap(base), false, 'severe tops out at 90');
  assert.equal(exceedsCap(setThreshold(base, 'left', 3, 95)), true);
  assert.equal(exceedsCap(setThreshold(setLinkEars(base, false), 'right', 3, 95)), true);
  assert.equal(exceedsCap(setThreshold(setThreshold(base, 'left', 3, 120), 'left', 3, 90)), false);
});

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
    render: async (source, settings) => {
      calls.push(structuredClone(settings));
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

test('TC-083 TC-085 T-010#AC-1 T-010#AC-2 the controller applies edits, resumes playback and rejects bad entries', async () => {
  const { context, controller, calls } = setup();
  controller.setThreshold('left', I, 53);
  let s = controller.inspector().getSettings();
  assert.equal(s.ears.left[I], 55);
  assert.equal(s.ears.right[I], 55, 'linked');
  assert.equal(s.profile, 'custom');
  assert.equal(calls.length, 0, 'stopped: only the settings change');

  assert.throws(() => controller.setThreshold('left', I, 130), { name: 'RangeError', message: 'value_range' });
  assert.equal(controller.inspector().getSettings().ears.left[I], 55);

  controller.setLinkEars(false);
  controller.togglePlay();
  await tick();
  context.currentTime = 2;
  controller.setThreshold('right', 2, 70);
  await tick();
  s = controller.inspector().getSettings();
  assert.equal(s.linkEars, false);
  assert.equal(s.ears.right[2], 70);
  assert.notEqual(s.ears.left[2], 70);
  assert.equal(calls.at(-1).ears.right[2], 70, 're-rendered with the edit');
  assert.ok(Math.abs(context.sources.at(-1).offset - 2.05) < 1e-9, 'resumes in place');
  assert.equal(controller.playback().playing, true);
});

test('TC-083 TC-085 TC-087 T-010#AC-1 T-010#AC-2 T-010#AC-3 the page has the entry controls inside Advanced', async () => {
  const html = await buildHtml();
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  const advanced = body.slice(body.indexOf('data-testid="advanced"'), body.lastIndexOf('</details>'));
  for (const hz of BANDS) {
    const input = advanced.match(new RegExp(`<input[^>]*data-testid="band-${hz}"[^>]*>`))?.[0];
    assert.ok(input, `band-${hz}`);
    assert.doesNotMatch(input, /type="number"/, 'text entry, so non-numeric input reaches the coded error');
  }
  assert.match(advanced, /<input[^>]*type="checkbox"[^>]*data-testid="link-ears"|<input[^>]*data-testid="link-ears"[^>]*type="checkbox"/);
  for (const id of ['ear-left', 'ear-right', 'cap-note']) assert.match(advanced, new RegExp(`data-testid="${id}"`), id);
  assert.match(advanced, /data-testid="cap-note"[^>]*hidden/);
  for (const text of [copy.audiogram.link, copy.extras.ear_left, copy.extras.ear_right, copy.audiogram.capped, copy.audiogram.title]) {
    assert.ok(advanced.includes(text), text);
  }
  assert.ok(html.includes('value_range'), 'the coded error reaches main.js through copy');
  assert.equal(copy.errors.value_range, 'That value is outside the range. Enter a number from {lo} to {hi} dB HL.');
});
