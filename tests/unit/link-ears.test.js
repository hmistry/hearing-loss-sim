// TC-207 (T-042#AC-1): ticking Same for both ears with differing curves copies the selected ear's curve to both.
// TC-209 (T-042#AC-2): with equal curves only the flag changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initialSettings, selectProfile, setThreshold, setLinkEars, setAidEnabled, setAidGain, setAidRatio,
} from '../../src/core/state.js';
import { heard, SPEECH, EVERYDAY } from '../../src/core/picture.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { BANDS } from '../../src/dsp/constants.js';

const FS = 48000;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const flat = (settings, ear, value) => BANDS.reduce((s, _hz, i) => setThreshold(s, ear, i, value), settings);

// Unlinked: left ear flat 5 dB HL, right ear flat 45 dB HL, different ratios.
function differing() {
  let s = setLinkEars(selectProfile(initialSettings(), 'normal'), false);
  s = flat(flat(s, 'left', 5), 'right', 45);
  return setAidRatio(setAidRatio(setAidEnabled(s, true), 'left', 2), 'right', 3);
}

test('TC-207 T-042#AC-1 both ears, custom, aid fit and sound picture take the selected ear\'s curve', () => {
  for (const [ear, other] of [['left', 'right'], ['right', 'left']]) {
    const before = differing();
    const frozen = structuredClone(before);
    const after = setLinkEars(before, true, ear);
    assert.equal(after.linkEars, true);
    assert.equal(after.profile, 'custom');
    for (const side of [ear, other]) {
      assert.deepEqual(after.ears[side], before.ears[ear], `${side} takes ${ear}`);
      assert.deepEqual(after.custom[side], before.ears[ear], `custom ${side} takes ${ear}`);
      assert.deepEqual(after.aid[side].gains, before.aid[ear].gains, `aid ${side} refits from ${ear}`);
      assert.equal(after.aid[side].ratio, before.aid[side].ratio, 'ratio is kept');
    }
    assert.notEqual(after.ears.left, after.ears.right, 'separate copies');
    assert.notEqual(after.ears.left, after.custom.left, 'separate copies');
    assert.deepEqual(before, frozen, 'input not mutated');
    const picture = (s) => [...SPEECH, ...EVERYDAY].map((sound) => heard(sound, s));
    const copied = { ...before, ears: { left: before.ears[ear], right: before.ears[ear] }, aid: after.aid };
    assert.deepEqual(picture(after), picture(copied));
  }
});

test('TC-207 T-042#AC-1 the ear defaults to left and must be left or right', () => {
  const before = differing();
  assert.deepEqual(setLinkEars(before, true).ears.right, before.ears.left);
  for (const bad of ['both', '', null, 'toString']) assert.throws(() => setLinkEars(before, true, bad), RangeError, String(bad));
});

test('TC-207 T-042#AC-1 unticking leaves differing curves alone', () => {
  const before = { ...differing(), linkEars: true };
  const after = setLinkEars(before, false, 'right');
  assert.deepEqual(after, { ...before, linkEars: false });
});

test('TC-209 T-042#AC-2 equal curves: only the flag changes, edited aid gains and profile stay', () => {
  let before = setLinkEars(selectProfile(initialSettings(), 'moderate'), false);
  before = setAidGain(setAidGain(before, 'left', 6, 33), 'right', 6, 17);
  for (const ear of ['left', 'right']) {
    assert.deepEqual(setLinkEars(before, true, ear), { ...before, linkEars: true });
  }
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

async function playing(settings) {
  const context = fakeContext();
  const calls = [];
  let controller = null;
  const audio = () => ({ left: new Float32Array(6 * FS), right: new Float32Array(6 * FS), sampleRate: FS });
  const player = createPlayer({ createContext: () => context, onEnded: () => controller.ended() });
  controller = createController({
    render: async (source, used) => {
      calls.push(structuredClone(used));
      return audio();
    },
    player,
    settings,
  });
  controller.load(audio());
  controller.openSetup();
  controller.closeSetup(true);
  controller.togglePlay();
  await tick();
  context.currentTime = 2;
  return { context, controller, calls };
}

test('TC-207 T-042#AC-1 the controller re-renders playback with the copied curve, in place', async () => {
  const before = differing();
  const { context, controller, calls } = await playing(before);
  const rendered = calls.length;
  controller.setLinkEars(true, 'right');
  await tick();
  assert.ok(calls.length > rendered, 're-rendered');
  assert.deepEqual(calls.at(-1).ears.left, before.ears.right);
  assert.deepEqual(calls.at(-1).ears.right, before.ears.right);
  assert.ok(Math.abs(context.sources.at(-1).offset - 2.05) < 1e-9, 'resumes in place');
  assert.equal(controller.playback().playing, true);
});

test('TC-209 T-042#AC-2 the controller does not re-render when the curves are equal', async () => {
  const { context, controller, calls } = await playing(setLinkEars(initialSettings(), false));
  const rendered = calls.length;
  const sources = context.sources.length;
  controller.setLinkEars(true, 'right');
  await tick();
  assert.equal(calls.length, rendered);
  assert.equal(context.sources.length, sources);
  assert.equal(controller.inspector().getSettings().linkEars, true);
});

test('TC-207 T-042#AC-1 the checkbox passes the selected ear', () => {
  const main = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');
  assert.match(main, /controller\.setLinkEars\(linkEars\.checked, selectedEar\)/);
});
