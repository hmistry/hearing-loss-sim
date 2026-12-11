// TC-052 (T-004#AC-1), TC-055 (T-004#AC-2), TC-058 (T-004#AC-3): the player, controller, renderer and
// real worker script. Only Worker and AudioContext are faked; AudioParam automation is evaluated.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSettings } from '../../src/core/state.js';
import { PRESETS } from '../../src/dsp/constants.js';
import { syntheticSample } from '../helpers/synthetic-voice.js';
import { render } from '../../src/dsp/render.js';
import { createRenderer } from '../../src/ui/renderer.js';
import { createPlayer } from '../../src/ui/player.js';
import * as controls from '../../src/ui/controller.js';
import { assertSameAudio } from './helpers/same-audio.js';

const { createController } = controls;
const scope = { postMessage: null };
globalThis.self = scope;
await import('../../src/ui/worker.js');

const FS = 48000;
const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} != ${expected}`);
const tick = () => new Promise((resolve) => setImmediate(resolve));

function fakeParam(context, initial) {
  const param = {
    value: initial,
    events: [],
    cancelScheduledValues(time) { param.events = param.events.filter((e) => e.time < time); },
    setValueAtTime(value, time) { param.events.push({ type: 'set', value, time }); },
    linearRampToValueAtTime(value, time) { param.events.push({ type: 'ramp', value, time }); },
    at(t) {
      let value = param.value;
      let time = 0;
      for (const e of param.events) {
        if (e.time <= t) ({ value, time } = e);
        else return e.type === 'ramp' ? value + ((e.value - value) * (t - time)) / (e.time - time) : value;
      }
      return value;
    },
    peak: () => Math.max(param.value, ...param.events.map((e) => e.value)),
  };
  return param;
}

function fakeContext() {
  const context = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    sources: [],
    gains: [],
    resume() { context.state = 'running'; return Promise.resolve(); },
    createGain() {
      const node = { to: null, connect(to) { node.to = to; }, disconnect() { node.to = null; } };
      node.gain = fakeParam(context, 1);
      context.gains.push(node);
      return node;
    },
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        length, sampleRate, data,
        copyToChannel: (x, c) => data[c].set(x),
        copyFromChannel: (out, c, from = 0) => out.set(data[c].subarray(from, from + out.length)),
      };
    },
    createBufferSource() {
      const node = {
        buffer: null, to: null, startAt: null, offset: 0, stopAt: null, onended: null,
        connect(to) { node.to = to; },
        disconnect() { node.to = null; },
        start(when = 0, offset = 0) {
          node.startAt = Math.max(when, context.currentTime);
          node.offset = offset;
        },
        stop(when = 0) { node.stopAt = Math.max(when, context.currentTime); },
      };
      context.sources.push(node);
      return node;
    },
  };
  return context;
}

// The times each source is heard must not overlap.
function assertOneAtATime(context) {
  const heard = context.sources
    .map((s) => [s.startAt, s.stopAt ?? s.startAt + s.buffer.length / s.buffer.sampleRate - s.offset])
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < heard.length; i++) {
    assert.ok(heard[i][0] >= heard[i - 1][1] - 1e-9, `overlap: ${JSON.stringify(heard)}`);
  }
}

const tone = (seconds, amp = 0.1) => {
  const left = Float32Array.from({ length: seconds * FS }, (_, i) => amp * Math.sin((2 * Math.PI * 1000 * i) / FS));
  return { left, right: left.slice(), sampleRate: FS };
};

// A controller whose renders resolve at once, one distinct buffer per call.
function direct({ seconds = 6, audio } = {}) {
  const context = fakeContext();
  const calls = [];
  const errors = [];
  let controller = null;
  const player = createPlayer({ createContext: () => context, onEnded: () => controller.ended() });
  controller = createController({
    render: async (source, settings, mode) => {
      calls.push({ mode, scene: settings.scene });
      return audio ? audio(mode, settings) : tone(seconds, 0.01 * calls.length);
    },
    player,
    settings: initialSettings(),
    onError: (e) => errors.push(e),
  });
  controller.load(tone(seconds));
  controller.openSetup();
  controller.closeSetup(true);
  const play = async () => {
    controller.togglePlay();
    await tick();
  };
  return { context, player, controller, calls, errors, play };
}

// A controller with the real renderer and worker script. Each fake worker queues its messages until flush().
function wired() {
  const context = fakeContext();
  const workers = [];
  const progress = [];
  const errors = [];
  const createWorker = () => {
    const queue = [];
    const worker = {
      onmessage: null,
      onerror: null,
      terminated: false,
      postMessage(message) { queue.push(structuredClone(message)); },
      terminate() { worker.terminated = true; },
      async flush() {
        while (queue.length) {
          scope.postMessage = (data) => {
            if (!worker.terminated) worker.onmessage({ data: structuredClone(data) });
          };
          scope.onmessage({ data: queue.shift() });
          await tick();
        }
      },
    };
    workers.push(worker);
    return worker;
  };
  const renderer = createRenderer(createWorker);
  let controller = null;
  const player = createPlayer({ createContext: () => context, onEnded: () => controller.ended() });
  controller = createController({
    render: renderer.render,
    cancelRender: renderer.cancel,
    player,
    settings: initialSettings(),
    onProgress: (f) => progress.push(f),
    onError: (e) => errors.push(e),
  });
  controller.load(syntheticSample('voice'));
  controller.openSetup();
  controller.closeSetup(true);
  // Every worker is flushed, terminated ones too: a late answer must be harmless.
  const flush = async () => {
    for (const worker of workers) await worker.flush();
  };
  return { context, workers, progress, errors, controller, renderer, flush };
}

const rendered = (mode, scene = 65, ears) => {
  const s = { ...initialSettings(), scene };
  if (ears) s.ears = { left: ears, right: ears };
  return render(syntheticSample('voice'), s, mode);
};

test('TC-052 T-004#AC-1 play fades in over 50 ms through its own gain, then the volume', async () => {
  const { context, play } = direct();
  await play();
  const [source] = context.sources;
  const fade = source.to;
  const volume = fade.to;
  assert.equal(volume.to, context.destination);
  near(fade.gain.at(0), 0);
  near(fade.gain.at(0.025), 0.5);
  near(fade.gain.at(0.05), 1);
});

test('TC-052 T-004#AC-1 a mode change fades out, then resumes at the same position with a fade in', async () => {
  const { context, controller, play } = direct();
  await play();
  context.currentTime = 2;
  controller.setMode('original');
  await tick();
  const [old, next] = context.sources;
  near(old.stopAt, 2.05, 'old stops after the fade');
  near(old.to.gain.at(2), 1);
  near(old.to.gain.at(2.025), 0.5);
  near(old.to.gain.at(2.05), 0);
  near(next.startAt, 2.05, 'new starts when the old ends');
  near(next.offset, 2.05, 'at the position the old one reached');
  near(next.to.gain.at(2.05), 0);
  near(next.to.gain.at(2.1), 1);
  assertOneAtATime(context);
  context.currentTime = 3;
  near(controller.playback().position, 3);
  assert.equal(controller.playback().mode, 'original');
});

test('TC-052 T-004#AC-1 a scene change re-renders and resumes at the same position', async () => {
  const { context, controller, calls, play } = direct();
  await play();
  context.currentTime = 1.5;
  controller.setScene(50);
  await tick();
  assert.deepEqual(calls.at(-1), { mode: 'loss', scene: 50 });
  assert.equal(controller.inspector().getSettings().scene, 50);
  near(context.sources.at(-1).offset, 1.55);
  assertOneAtATime(context);
});

test('TC-052 T-004#AC-1 pause keeps the position, stop returns to the start', async () => {
  const { context, controller, play } = direct();
  await play();
  context.currentTime = 2;
  controller.togglePlay();
  assert.equal(controller.playback().playing, false);
  near(controller.playback().position, 2.05);
  near(context.sources[0].stopAt, 2.05, 'pause fades too');
  context.currentTime = 5;
  controller.setMode('original');
  assert.equal(context.sources.length, 1, 'a change while paused starts nothing');
  await play();
  near(context.sources[1].offset, 2.05);
  near(context.sources[1].startAt, 5);
  context.currentTime = 6;
  controller.stop();
  near(context.sources[1].stopAt, 6.05, 'stop fades too');
  assert.equal(controller.playback().playing, false);
  assert.equal(controller.playback().position, 0);
  context.currentTime = 7;
  await play();
  assert.equal(context.sources[2].offset, 0);
});

test('TC-052 T-004#AC-1 edge: changes inside one fade never overlap sources', async () => {
  const { context, controller, play } = direct();
  await play();
  context.currentTime = 1;
  controller.setMode('original');
  await tick();
  context.currentTime = 1.01;
  controller.setMode('loss');
  await tick();
  context.currentTime = 1.02;
  controller.setScene(80);
  await tick();
  context.currentTime = 1.03;
  controller.togglePlay(); // pause
  context.currentTime = 1.035;
  await play(); // resume while the first source is still fading out
  const last = context.sources.at(-1);
  near(last.startAt, 1.05);
  near(last.offset, 1.05);
  assertOneAtATime(context);
  context.currentTime = 2;
  near(controller.playback().position, 2);
});

test('TC-052 T-004#AC-1 edge: a change as the clip ends plays nothing more', async () => {
  const { context, controller, play } = direct({ seconds: 1 });
  await play();
  context.currentTime = 0.98;
  controller.setMode('original');
  await tick();
  assert.equal(context.sources.length, 1);
  assert.equal(controller.playback().playing, false);
  assert.equal(controller.playback().position, 0);
});

test('TC-052 T-004#AC-1 edge: the end of the clip resets the position; a waiting render is not played', async () => {
  const context = fakeContext();
  let resolve = null;
  let cancelled = 0;
  let controller = null;
  controller = createController({
    render: (source, settings, mode) => (mode === 'loss' ? Promise.resolve(tone(1)) : new Promise((r) => { resolve = r; })),
    cancelRender: () => cancelled++,
    player: createPlayer({ createContext: () => context, onEnded: () => controller.ended() }),
    settings: initialSettings(),
  });
  controller.load(tone(1));
  controller.openSetup();
  controller.closeSetup(true);
  controller.togglePlay();
  await tick();
  controller.setMode('original');
  context.currentTime = 1;
  context.sources[0].onended();
  assert.equal(cancelled, 0);
  assert.equal(controller.active(), false);
  resolve(tone(1));
  await tick();
  assert.equal(controller.busy(), false);
  assert.ok(controller.rendered('original'), 'kept');
  assert.equal(context.sources.length, 1);
});

test('TC-052 T-004#AC-1 edge: invalid scenes are rejected; the same scene does nothing', async () => {
  const { context, controller, play } = direct();
  await play();
  for (const scene of [0, 64, 100, '50', NaN, undefined]) {
    assert.throws(() => controller.setScene(scene), RangeError);
  }
  controller.setScene(65);
  await tick();
  assert.equal(context.sources.length, 1);
});

test('TC-052 T-004#AC-1 only two renders are kept, the least recently used dropped', async () => {
  const { controller, calls, play } = direct();
  await play(); // loss 65
  controller.setMode('original');
  await tick();
  controller.setMode('loss');
  await tick();
  assert.equal(calls.length, 2, 'toggling back uses the cache');
  controller.setScene(50);
  await tick();
  assert.equal(calls.length, 3);
  assert.equal(controller.rendered('original'), null, 'original 65 was used longest ago');
  assert.ok(controller.rendered('loss'));
  controller.setScene(65);
  await tick();
  assert.equal(calls.length, 3, 'loss 65 is still cached');
  controller.setMode('original');
  await tick();
  assert.equal(calls.length, 4);
});

test('TC-052 T-004#AC-1 original is not rendered again when only the hearing loss would differ', async () => {
  const { controller, calls, play } = direct();
  controller.setMode('original');
  await play();
  assert.equal(calls.length, 1);
  assert.ok(controller.rendered('original'));
  assert.equal(controller.rendered('loss'), null);
  assert.equal(controller.rendered('aided'), null);
});

test('TC-055 T-004#AC-2 volume is the slider value, ramped over 50 ms', async () => {
  const { context, controller, play } = direct();
  await play();
  const { gain } = context.gains[0];
  near(gain.value, 0.25);
  context.currentTime = 1;
  controller.setVolume(0.6);
  near(gain.at(1), 0.25);
  near(gain.at(1.025), (0.25 + 0.6) / 2);
  near(gain.at(1.05), 0.6);
  assert.equal(controller.playback().volume, 0.6);
  context.currentTime = 2;
  controller.setVolume(0);
  near(gain.at(2.05), 0);
  context.currentTime = 3;
  controller.setVolume(1);
  near(gain.at(3.05), 1);
});

test('TC-055 T-004#AC-2 fast movement ramps on from the level reached', async () => {
  const { context, controller, play } = direct();
  await play();
  const { gain } = context.gains[0];
  context.currentTime = 1;
  controller.setVolume(1);
  context.currentTime = 1.025;
  controller.setVolume(0);
  near(gain.at(1.025), (0.25 + 1) / 2);
  near(gain.at(1.075), 0);
  assert.ok(gain.peak() <= 1);
});

test('TC-055 T-004#AC-2 edge: out-of-range values are clamped, non-numbers ignored', async () => {
  const { context, controller, play } = direct();
  await play();
  const { gain } = context.gains[0];
  for (const [value, volume] of [[5, 1], [-3, 0], [1.0001, 1], [Infinity, 1], [NaN, 1], [undefined, 1], ['0.2', 1]]) {
    context.currentTime += 1;
    controller.setVolume(value);
    assert.equal(controller.playback().volume, volume, String(value));
    near(gain.at(context.currentTime + 0.05), volume, String(value));
  }
  assert.ok(gain.peak() <= 1);
  assert.ok(gain.events.every((e) => Number.isFinite(e.value) && e.value >= 0));
});

test('TC-055 T-004#AC-2 volume set before the first play is used from the start', async () => {
  const { context, controller, play } = direct();
  controller.setVolume(0.5);
  assert.equal(context.gains.length, 0);
  await play();
  near(context.gains[0].gain.at(0), 0.5); // linear: the gain is the slider value
});

test('TC-058 T-004#AC-3 cancel stops playback, ends the worker and never plays the stale or late audio', async () => {
  const { context, workers, controller, flush } = wired();
  controller.togglePlay();
  await flush();
  context.currentTime = 1;
  controller.setScene(50);
  assert.equal(controller.busy(), true);
  assert.equal(context.sources[0].stopAt, null, 'old audio plays until the new one is ready');
  controller.stop(); // the Cancel button
  assert.equal(controller.busy(), false);
  assert.equal(controller.playback().playing, false);
  near(context.sources[0].stopAt, 1.05);
  assert.equal(workers[0].terminated, true);
  await flush();
  assert.equal(context.sources.length, 1);
  assert.equal(controller.rendered('loss'), null, 'nothing is offered for the new setting yet');
  context.currentTime = 2;
  controller.togglePlay();
  await flush();
  assert.equal(workers.length, 2, 'a new worker takes over');
  assertSameAudio(context.sources[1].buffer.data[0], rendered('loss', 50).left, 'loss 50');
});

test('TC-058 T-004#AC-3 a newer change supersedes the waiting render', async () => {
  const { context, workers, controller, errors, flush } = wired();
  controller.togglePlay();
  await flush();
  controller.setScene(50);
  controller.setScene(80);
  assert.equal(workers[0].terminated, true);
  await flush();
  await tick();
  assert.deepEqual(errors, []);
  assert.equal(context.sources.length, 2);
  assertSameAudio(context.sources[1].buffer.data[0], rendered('loss', 80).left, 'loss 80');
  assert.equal(controller.busy(), false);
});

test('TC-058 T-004#AC-3 edge: going back to a cached setting drops the waiting render', async () => {
  const { context, workers, controller, flush } = wired();
  controller.togglePlay();
  await flush();
  controller.setScene(50);
  controller.setScene(65);
  assert.equal(controller.busy(), false);
  assert.equal(workers[0].terminated, true);
  await flush();
  assertSameAudio(context.sources.at(-1).buffer.data[0], rendered('loss').left, 'loss');
  assertOneAtATime(context);
});

test('TC-058 T-004#AC-3 edge: asking again for the waiting render does not restart it', async () => {
  const { context, workers, controller, flush } = wired();
  controller.togglePlay();
  await flush();
  controller.setMode('original'); // waiting
  controller.setScene(80); // original 80 supersedes original 65
  controller.setScene(65);
  controller.setScene(80);
  assert.equal(workers.filter((w) => !w.terminated).length, 1);
  await flush();
  assertSameAudio(context.sources.at(-1).buffer.data[0], rendered('original', 80).left, 'original 80');
});

test('TC-058 T-004#AC-3 edge: play during the first render cancels it; stop twice is harmless', async () => {
  const { context, controller, errors, flush } = wired();
  controller.togglePlay();
  assert.equal(controller.active(), true);
  controller.togglePlay();
  assert.equal(controller.active(), false);
  controller.stop();
  controller.stop();
  await flush();
  assert.equal(context.sources.length, 0);
  assert.deepEqual(errors, []);
});

test('TC-058 T-004#AC-3 edge: loading another source cancels the waiting render', async () => {
  const { context, workers, controller, flush } = wired();
  controller.togglePlay();
  controller.load(syntheticSample('voice'));
  assert.equal(controller.busy(), false);
  assert.equal(workers[0].terminated, true);
  await flush();
  assert.equal(context.sources.length, 0);
});

test('TC-058 T-004#AC-3 the worker reports progress while it renders', async () => {
  const { progress, controller, flush } = wired();
  controller.togglePlay();
  await flush();
  assert.ok(progress.length > 3);
  assert.ok(progress.every((f, i) => f >= 0 && f <= 1 && (i === 0 || f >= progress[i - 1])));
  assert.equal(progress.at(-1), 1);
});

test('TC-058 T-004#AC-3 edge: a crashed worker is replaced for the next render', async () => {
  const { context, workers, controller, errors, flush } = wired();
  controller.togglePlay();
  workers[0].onerror({ message: 'gone' });
  await tick();
  assert.equal(errors.length, 1);
  assert.equal(workers[0].terminated, true);
  assert.equal(controller.busy(), false);
  controller.togglePlay();
  await flush();
  assert.equal(context.sources.length, 1);
});

test('TC-058 T-004#AC-3 edge: allocation failures are reported as memory, others as generic', () => {
  for (const message of ['RangeError: Array buffer allocation failed', 'RangeError: Out of memory',
    'InternalError: allocation size overflow', 'DataCloneError: Data cannot be cloned, out of memory.']) {
    assert.equal(controls.errorCode(new Error(message)), 'memory', message);
  }
  for (const error of [new Error('boom'), new RangeError('mode x'), undefined]) {
    assert.equal(controls.errorCode(error), 'generic');
  }
});

// FR-6 AC-3: the level indicator and the quiet note.
test('TC-052 T-004#AC-1 the quiet note applies only while a nearly silent loss render plays', async () => {
  const quiet = direct({ audio: (mode) => ({ ...tone(6), quiet: mode === 'loss' }) });
  assert.equal(quiet.controller.quiet(), false);
  await quiet.play();
  assert.equal(quiet.controller.quiet(), true);
  quiet.controller.setMode('original');
  await tick();
  assert.equal(quiet.controller.quiet(), false);
  quiet.controller.setMode('loss');
  await tick();
  quiet.controller.stop();
  assert.equal(quiet.controller.quiet(), false);
});

test('TC-052 T-004#AC-1 the worker marks a loss render more than 30 dB below the original as quiet', async () => {
  const run = async (scene, thresholds) => {
    let reply = null;
    scope.postMessage = (data) => { if (data.audio) reply = data.audio; };
    const settings = { ...initialSettings(), scene, ears: { left: thresholds, right: thresholds } };
    scope.onmessage({ data: { id: 1, source: syntheticSample('voice'), settings, mode: 'loss' } });
    return reply.quiet;
  };
  assert.equal(await run(50, PRESETS.severe), true);
  assert.equal(await run(65, PRESETS.age), false);
  assert.equal(await run(65, PRESETS.normal), false);
});

test('TC-052 T-004#AC-1 the meter level follows what is playing, independent of volume', async () => {
  const { context, player, controller, play } = direct({
    audio: () => {
      const a = tone(2, 0.1);
      a.left.fill(0, FS);
      a.right.fill(0, FS);
      return a;
    },
  });
  assert.equal(player.level(), 0);
  await play();
  context.currentTime = 0.5;
  const loud = player.level();
  assert.ok(loud > 0.3 && loud <= 1, String(loud));
  controller.setVolume(0);
  assert.equal(player.level(), loud);
  context.currentTime = 1.5;
  assert.equal(player.level(), 0, 'silent part');
  context.currentTime = 1.99999;
  assert.equal(player.level(), 0, 'edge: window past the end');
  controller.stop();
  assert.equal(player.level(), 0);
});
