// TC-148 (T-026#AC-1): joinWithGap lays out first, a zero gap, then second; it rejects mismatched sample rates
// and does not mutate its inputs.
// TC-149 (T-026#AC-1): export renders the original, then the simulated render (aided when the aid is on, else
// loss), whatever mode is selected, and returns them joined with a 3 s gap of silence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { joinWithGap } from '../../src/core/mp3.js';
import { initialSettings, setAidEnabled } from '../../src/core/state.js';
import { createController } from '../../src/ui/controller.js';
import { assertSameAudio } from './helpers/same-audio.js';

const RATE = 48000;
const clip = (n, value, sampleRate = RATE) => ({
  left: new Float32Array(n).fill(value), right: new Float32Array(n).fill(-value), sampleRate,
});

test('TC-148 joinWithGap puts first, then zeros for the gap, then second', () => {
  const first = clip(3, 0.5);
  const second = clip(2, 0.25);
  const out = joinWithGap(first, second, 0.001); // 48 samples at 48 kHz
  assert.equal(out.sampleRate, RATE);
  assert.equal(out.left.length, 3 + 48 + 2);
  assert.equal(out.right.length, 3 + 48 + 2);
  assertSameAudio(out, {
    left: Float32Array.of(0.5, 0.5, 0.5, ...new Array(48).fill(0), 0.25, 0.25),
    right: Float32Array.of(-0.5, -0.5, -0.5, ...new Array(48).fill(0), -0.25, -0.25),
    sampleRate: RATE,
  }, 'layout');
});

test('TC-148 joinWithGap makes a 3 s gap of zeros at the sample rate', () => {
  const out = joinWithGap(clip(10, 0.1), clip(10, 0.2), 3);
  assert.equal(out.left.length, 10 + 3 * RATE + 10);
  for (let i = 10; i < 10 + 3 * RATE; i++) {
    if (out.left[i] !== 0 || out.right[i] !== 0) assert.fail(`gap not silent at ${i}`);
  }
});

test('TC-148 joinWithGap does not mutate its inputs', () => {
  const first = clip(4, 0.5);
  const second = clip(4, 0.25);
  const before = [first.left.slice(), second.left.slice()];
  const out = joinWithGap(first, second, 0.001);
  assertSameAudio(first.left, before[0], 'first unchanged');
  assertSameAudio(second.left, before[1], 'second unchanged');
  assert.notEqual(out.left, first.left);
  assert.notEqual(out.left.buffer, second.left.buffer);
});

test('TC-148 joinWithGap throws RangeError on a sample rate mismatch', () => {
  assert.throws(
    () => joinWithGap(clip(2, 0.1, RATE), clip(2, 0.1, 44100), 3),
    (e) => e instanceof RangeError && /sample rate/.test(e.message),
  );
});

// Each render returns a clip whose level says which mode produced it, so the join order can be checked.
const LEVEL = { original: 0.1, loss: 0.2, aided: 0.3 };
const LENGTH = { original: 1000, loss: 500, aided: 700 };

function harness(settings) {
  const calls = [];
  const player = {
    play() {}, stop() {}, pause() {}, unlock() {}, setVolume() {},
    state: () => ({ playing: false, mode: 'loss', position: 0, volume: 0.25 }),
  };
  const render = async (source, current, mode) => {
    calls.push(mode);
    return clip(LENGTH[mode], LEVEL[mode]);
  };
  const controller = createController({ render, player, settings });
  controller.load(clip(1000, 0.05));
  return { controller, calls };
}

for (const selected of ['original', 'loss']) { // the selectable MODES
  for (const aidOn of [false, true]) {
    test(`TC-149 export with mode ${selected}, aid ${aidOn ? 'on' : 'off'}: original, then simulated, with a 3 s gap`, async () => {
      const settings = setAidEnabled(initialSettings(), aidOn);
      const { controller, calls } = harness(settings);
      if (selected !== 'loss') controller.setMode(selected);
      const out = await controller.exportAudio();
      const simulated = aidOn ? 'aided' : 'loss';
      assert.deepEqual(calls, ['original', simulated], 'render order');
      const gap = 3 * RATE;
      assert.equal(out.sampleRate, RATE);
      assert.equal(out.left.length, LENGTH.original + gap + LENGTH[simulated], 'length');
      assert.equal(out.right.length, out.left.length, 'channels same length');
      assert.equal(out.left[0], Math.fround(LEVEL.original), 'starts with the original render');
      assert.equal(out.left[LENGTH.original + gap], Math.fround(LEVEL[simulated]), 'simulated render follows the gap');
      for (let i = LENGTH.original; i < LENGTH.original + gap; i++) {
        if (out.left[i] !== 0 || out.right[i] !== 0) assert.fail(`gap not silent at ${i}`);
      }
    });
  }
}

// A render the test finishes by hand, to change things while an export is part way through.
function gated() {
  const calls = [];
  const waiting = [];
  const player = {
    play() {}, stop() {}, pause() {}, unlock() {}, setVolume() {},
    state: () => ({ playing: false, mode: 'loss', position: 0, volume: 0.25 }),
  };
  const render = (source, current, mode) => {
    calls.push({ mode, scene: current.scene });
    return new Promise((resolve) => waiting.push(() => resolve(clip(LENGTH[mode], LEVEL[mode]))));
  };
  const controller = createController({ render, player, settings: initialSettings() });
  controller.load(clip(1000, 0.05));
  const next = async (n) => {
    while (waiting.length < n) await new Promise((resolve) => setImmediate(resolve));
    waiting[n - 1]();
  };
  return { controller, calls, next };
}

test('TC-149 a setting changed mid-export does not mix settings in the file', async () => {
  const { controller, calls, next } = gated();
  const exported = controller.exportAudio();
  controller.setScene(50); // while the original renders
  await next(1);
  await next(2);
  const out = await exported;
  assert.ok(out, 'the export finishes');
  assert.equal(new Set(calls.map((c) => c.scene)).size, 1, `both parts use one scene: ${JSON.stringify(calls)}`);
});

test('TC-149 a new source mid-export gives no file', async () => {
  const { controller, next } = gated();
  const exported = controller.exportAudio();
  controller.load(clip(1000, 0.07));
  await next(1);
  assert.equal(await exported, null);
});

test('TC-148 joinWithGap throws RangeError on a negative or non-finite gap', () => {
  for (const seconds of [-1, NaN, Infinity]) assert.throws(() => joinWithGap(clip(10, 0.1), clip(10, 0.1), seconds), RangeError, String(seconds));
});
