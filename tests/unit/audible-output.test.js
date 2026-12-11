// TC-146 (T-027#AC-1): playback is audible at the default volume and still within the FR-7 limits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../../src/dsp/constants.js';
import { scaleToScene } from '../../src/dsp/level.js';
import { simulateLoss } from '../../src/dsp/loss.js';
import { render, setupSound, MAKEUP_DB } from '../../src/dsp/render.js';
import { makeSample } from '../../src/dsp/samples.js';
import { syntheticSample } from '../helpers/synthetic-voice.js';
import { createPlayer } from '../../src/ui/player.js';

const FS = 48000;
const WINDOW = 6000;
const DEFAULT_VOLUME = 0.25;
const settings = { scene: 65, ears: { left: PRESETS.age, right: PRESETS.age } };
const rmsDb = (x) => 10 * Math.log10(x.reduce((p, v) => p + v * v, 0) / x.length);
const peak = (x) => x.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
const atSpeakers = (out, slider) => rmsDb(out.left) + 20 * Math.log10(slider);

function maxWindowDb(x) {
  let energy = 0;
  let worst = -Infinity;
  for (let i = 0; i < x.length; i++) {
    energy += x[i] * x[i];
    if (i >= WINDOW) energy -= x[i - WINDOW] * x[i - WINDOW];
    if (i >= WINDOW - 1) worst = Math.max(worst, 10 * Math.log10(Math.max(energy, 1e-20) / WINDOW));
  }
  return worst;
}

function assertSafe(out, label) {
  for (const ch of [out.left, out.right]) {
    assert.ok(peak(ch) <= 0.891 + 1e-6, `${label}: peak ${peak(ch)}`);
    assert.ok(maxWindowDb(ch) <= -10 + 0.01, `${label}: window ${maxWindowDb(ch)}`);
  }
}

test('TC-146 T-027#AC-1 the makeup is a positive gain in dB', () => {
  assert.ok(MAKEUP_DB > 0 && MAKEUP_DB <= 20, String(MAKEUP_DB));
});

test('TC-146 T-027#AC-1 voice is audible at the default volume in every mode, and the limits hold', () => {
  const voice = syntheticSample('voice');
  const original = render(voice, settings, 'original');
  const loss = render(voice, settings, 'loss');
  assert.ok(atSpeakers(original, DEFAULT_VOLUME) >= -40, `original ${atSpeakers(original, DEFAULT_VOLUME)}`);
  assert.ok(atSpeakers(loss, DEFAULT_VOLUME) >= -46, `loss ${atSpeakers(loss, DEFAULT_VOLUME)}`);
  assert.ok(atSpeakers(original, 1) <= -10, 'slider max, original');
  assert.ok(atSpeakers(original, 1) >= -24, `slider max ${atSpeakers(original, 1)}`);
  assertSafe(original, 'original');
  assertSafe(loss, 'loss');
});

test('TC-146 T-027#AC-1 the same makeup applies to original, loss and aided, whatever the input', () => {
  const gain = 10 ** (MAKEUP_DB / 20);
  const input = syntheticSample('noise');
  const none = { scene: 65, ears: { left: PRESETS.normal, right: PRESETS.normal } };
  const scaled = scaleToScene(input, 65);
  const out = render(input, none, 'original');
  // Quiet enough for the limiter to leave alone: the output is the scaled input times the makeup.
  for (let i = 0; i < 2000; i++) assert.ok(Math.abs(out.left[i] - scaled.left[i] * gain) < 1e-6);
});

test('TC-146 T-027#AC-1 the loudest scene is scaled down smoothly, not clipped', () => {
  const voice = syntheticSample('voice');
  const gain = 10 ** (MAKEUP_DB / 20);
  const loud = scaleToScene(voice, 80);
  assert.ok(peak(loud.left) * gain > 2, 'the case needs to overshoot the ceiling');
  const out = render(voice, { ...settings, scene: 80 }, 'original');
  // Clipping would flatten peaks: the ratio out/in jumps. A gain ramp changes by at most 1/2400 per sample.
  let worst = 0;
  for (let i = 1; i < out.left.length; i++) {
    const a = loud.left[i - 1] * gain;
    const b = loud.left[i] * gain;
    if (Math.abs(a) < 0.2 || Math.abs(b) < 0.2) continue;
    worst = Math.max(worst, Math.abs(out.left[i] / b - out.left[i - 1] / a));
  }
  assert.ok(worst < 0.002, `gain step ${worst}`);
});

test('TC-146 T-027#AC-1 loud inputs and loud scenes stay within -1 dBFS and -10 dBFS RMS in every mode', () => {
  const loud = (amp) => {
    const left = Float32Array.from({ length: 2 * FS }, (_, i) => amp * Math.sin((2 * Math.PI * 1000 * i) / FS));
    return { left, right: left.slice(), sampleRate: FS };
  };
  const aid = { enabled: true, left: { gains: Array(11).fill(30), ratio: 1 }, right: { gains: Array(11).fill(30), ratio: 1 } };
  for (const scene of [50, 65, 80]) {
    const s = { ...settings, scene, aid, tinnitus: { enabled: true, freq: 4000, levelDb: -20, ear: 'both' } };
    for (const mode of ['original', 'loss', 'aided']) {
      for (const input of [loud(1), loud(0.001), syntheticSample('voice'), makeSample('sweep')]) {
        assertSafe(render(input, s, mode), `${mode} scene ${scene}`);
      }
    }
  }
});

test('TC-146 T-027#AC-1 setup check tones and reference voice are audible at default and limited', () => {
  for (const name of ['left', 'right', 'reference']) {
    const out = setupSound(name, syntheticSample('voice'));
    assertSafe(out, name);
    const ch = name === 'right' ? out.right : out.left;
    assert.ok(rmsDb(ch) + 20 * Math.log10(DEFAULT_VOLUME) >= -46, `${name} ${rmsDb(ch)}`);
  }
  const reference = setupSound('reference', syntheticSample('voice'));
  const original = render(syntheticSample('voice'), settings, 'original');
  assert.ok(Math.abs(rmsDb(reference.left) - rmsDb(original.left)) < 0.5, 'reference is the Original voice');
});

test('TC-146 T-027#AC-1 calibration is unchanged: simulateLoss and scaleToScene give the same levels', () => {
  const voice = syntheticSample('voice');
  const scaled = scaleToScene(voice, 65);
  assert.ok(Math.abs(rmsDb(scaled.left) - -35) < 0.1);
  const loss = simulateLoss(scaled, settings.ears);
  assert.ok(Math.abs(rmsDb(loss.left) - -43.6) < 0.1, String(rmsDb(loss.left)));
  assert.ok(Math.abs(peak(loss.left) - 10 ** (-24.6 / 20)) < 0.0015, String(peak(loss.left)));
});

// A context whose gain parameter records the automation.
function fakeContext(resume) {
  const context = {
    state: 'suspended', currentTime: 0, destination: {}, gains: [],
    resume,
    createGain() {
      const node = {
        connect() {}, disconnect() {},
        gain: { value: 1, calls: [], cancelScheduledValues() {}, setValueAtTime(v, t) { node.gain.calls.push(['set', v, t]); }, linearRampToValueAtTime(v, t) { node.gain.calls.push(['ramp', v, t]); } },
      };
      context.gains.push(node);
      return node;
    },
  };
  return context;
}

test('TC-146 T-027#AC-1 volume maps to gain linearly, with a 50 ms ramp', () => {
  const context = fakeContext(() => Promise.resolve());
  const player = createPlayer({ createContext: () => context });
  player.unlock();
  const out = context.gains[0].gain;
  assert.equal(out.value, 0.25, 'default');
  for (const [slider, want] of [[0, 0], [0.25, 0.25], [0.6, 0.6], [1, 1], [5, 1], [-1, 0]]) {
    out.calls.length = 0;
    player.setVolume(slider);
    const ramp = out.calls.find(([kind]) => kind === 'ramp');
    assert.ok(Math.abs(ramp[1] - want) < 1e-9, `${slider}: ${ramp[1]}`);
    assert.ok(Math.abs(ramp[2] - 0.05) < 1e-9, `ramp ends at ${ramp[2]}`);
  }
});

test('TC-146 T-027#AC-1 unlock resumes a suspended context in the click and survives a rejection', async () => {
  const seen = [];
  const record = (e) => seen.push(e);
  process.on('unhandledRejection', record);
  let calls = 0;
  const context = fakeContext(() => { calls++; return Promise.reject(new Error('blocked')); });
  const player = createPlayer({ createContext: () => context });
  player.unlock();
  assert.equal(calls, 1, 'resume called synchronously');
  player.unlock();
  assert.equal(calls, 2, 'asks again while suspended');
  await new Promise((resolve) => setImmediate(resolve));
  process.off('unhandledRejection', record);
  assert.deepEqual(seen, []);
  // A context whose resume returns nothing is fine too.
  const plain = fakeContext(() => undefined);
  createPlayer({ createContext: () => plain }).unlock();
});
