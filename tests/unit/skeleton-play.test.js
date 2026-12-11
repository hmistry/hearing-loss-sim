// TC-049 (T-003#AC-2): what reaches the audio output is render() output, through the real worker script,
// renderer, controller and player. Only Worker and AudioContext are faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSettings } from '../../src/core/state.js';
import { syntheticSample } from '../helpers/synthetic-voice.js';
import { render } from '../../src/dsp/render.js';
import { createRenderer } from '../../src/ui/renderer.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { assertSameAudio } from './helpers/same-audio.js';

const scope = { postMessage: null };
globalThis.self = scope;
await import('../../src/ui/worker.js');

// A worker that runs the real worker script. Messages are delivered by flush().
function fakeWorker() {
  const queue = [];
  const worker = {
    onmessage: null,
    onerror: null,
    postMessage(message) {
      queue.push(structuredClone(message));
    },
    terminate() {},
    async flush() {
      while (queue.length) {
        scope.postMessage = (data) => worker.onmessage({ data: structuredClone(data) });
        scope.onmessage({ data: queue.shift() });
        await new Promise((resolve) => setImmediate(resolve));
      }
    },
  };
  return worker;
}

function fakeContext() {
  const context = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    sources: [],
    gains: [],
    resumed: 0,
    resume() {
      context.resumed++;
      context.state = 'running';
      return Promise.resolve();
    },
    createGain() {
      const gain = { value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} };
      const node = { gain, to: null, connect(to) { node.to = to; }, disconnect() { node.to = null; } };
      context.gains.push(node);
      return node;
    },
    createBuffer(channels, length, sampleRate) {
      if (!length) throw new Error('NotSupportedError');
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate, data, copyToChannel: (x, c) => data[c].set(x) };
    },
    createBufferSource() {
      const node = {
        buffer: null, to: null, started: false, stopped: false, onended: null,
        connect(to) { node.to = to; },
        disconnect() { node.to = null; },
        start() { node.started = true; },
        stop() { node.stopped = true; },
      };
      context.sources.push(node);
      return node;
    },
  };
  return context;
}

function setup({ worker = fakeWorker() } = {}) {
  const context = fakeContext();
  const errors = [];
  let controller = null;
  const player = createPlayer({ createContext: () => context, onEnded: () => {} });
  const renderer = createRenderer(() => worker);
  controller = createController({
    render: renderer.render, player, settings: initialSettings(), onError: (e) => errors.push(e),
  });
  controller.load(syntheticSample('voice'));
  controller.openSetup();
  controller.closeSetup(true);
  const live = () => context.sources.filter((s) => s.started && !s.stopped);
  return { worker, context, controller, errors, live };
}

const expected = (mode) => render(syntheticSample('voice'), initialSettings(), mode);
const assertPlays = (source, mode) => {
  const want = expected(mode);
  assertSameAudio(source.buffer.data[0], want.left, `${mode} left`);
  assertSameAudio(source.buffer.data[1], want.right, `${mode} right`);
  assert.equal(source.buffer.sampleRate, 48000);
};

test('TC-049 T-003#AC-2 nothing sounds until play; loading renders and starts nothing', () => {
  const { context, controller } = setup();
  assert.equal(context.sources.length, 0);
  assert.deepEqual(controller.playback(), { playing: false, mode: 'loss', position: 0, volume: 0.25 });
});

test('TC-049 T-003#AC-2 play sends render(loss) to the output at gain 0.25', async () => {
  const { worker, context, controller, errors } = setup();
  controller.togglePlay();
  assert.equal(context.resumed, 1, 'context unlocked inside the click, before the render');
  assert.equal(context.sources.length, 0);
  await worker.flush();
  assert.deepEqual(errors, []);
  assert.equal(context.sources.length, 1);
  const [source] = context.sources;
  assertPlays(source, 'loss');
  assert.equal(source.started, true);
  assert.equal(context.gains.length, 2);
  assert.equal(source.to, context.gains[1], 'source goes through its fade gain');
  assert.equal(source.to.to, context.gains[0], 'then through the volume gain');
  assert.equal(context.gains[0].to, context.destination);
  assert.equal(context.gains[0].gain.value, 0.25);
  context.currentTime = 1.5;
  assert.deepEqual(controller.playback(), { playing: true, mode: 'loss', position: 1.5, volume: 0.25 });
});

test('TC-049 T-003#AC-2 toggle plays render(original) and back, one source at a time', async () => {
  const { worker, context, controller, live } = setup();
  controller.togglePlay();
  await worker.flush();
  controller.setMode('original');
  assert.equal(live().length, 1, 'old audio plays until the new one is ready');
  assert.equal(controller.playback().mode, 'loss');
  await worker.flush();
  assert.equal(live().length, 1);
  assertPlays(live()[0], 'original');
  assert.equal(controller.playback().mode, 'original');
  controller.setMode('loss');
  await worker.flush();
  assert.equal(live().length, 1);
  assertPlays(live()[0], 'loss');
  assert.equal(context.sources.length, 3);
});

test('TC-049 T-003#AC-2 toggle while stopped only selects the mode', async () => {
  const { worker, context, controller } = setup();
  controller.setMode('original');
  await worker.flush();
  assert.equal(context.sources.length, 0);
  assert.equal(controller.playback().mode, 'original');
  controller.togglePlay();
  await worker.flush();
  assertPlays(context.sources[0], 'original');
});

test('TC-049 T-003#AC-2 play again stops; the end of the clip ends playback', async () => {
  const { worker, context, controller, live } = setup();
  controller.togglePlay();
  await worker.flush();
  controller.togglePlay();
  assert.equal(live().length, 0);
  assert.equal(controller.playback().playing, false);
  controller.togglePlay();
  await worker.flush();
  context.sources.at(-1).onended();
  assert.equal(controller.playback().playing, false);
  assert.equal(controller.playback().position, 0);
});

test('TC-049 T-003#AC-2 edge: stop or reload before the render arrives plays nothing', async () => {
  const { worker, context, controller } = setup();
  controller.togglePlay();
  controller.togglePlay();
  await worker.flush();
  assert.equal(context.sources.length, 0);
  controller.setMode('original');
  controller.togglePlay();
  controller.load(syntheticSample('voice'));
  await worker.flush();
  assert.equal(context.sources.length, 0);
  assert.equal(controller.rendered('original'), null, 'a render of the old source is not kept');
});

test('TC-049 T-003#AC-2 edge: rapid toggles play only the last choice', async () => {
  const { worker, context, controller, live } = setup();
  controller.togglePlay();
  for (const mode of ['original', 'loss', 'original']) controller.setMode(mode);
  await worker.flush();
  assert.equal(context.sources.length, 1);
  assertPlays(live()[0], 'original');
});

test('TC-049 T-003#AC-2 edge: invalid mode is rejected and play without a source does nothing', async () => {
  const { controller } = setup();
  for (const mode of ['', 'bogus', 'aided', undefined]) {
    assert.throws(() => controller.setMode(mode), RangeError);
  }
  const context = fakeContext();
  const empty = createController({
    render: () => assert.fail('no render'),
    player: createPlayer({ createContext: () => context }),
    settings: initialSettings(),
  });
  empty.togglePlay();
  assert.equal(context.sources.length, 0);
});

test('TC-049 T-003#AC-2 edge: a failed render plays nothing, never the unprocessed source', async () => {
  const worker = fakeWorker();
  const { context, controller, errors, live } = setup({ worker });
  controller.togglePlay();
  await worker.flush();
  controller.load({ left: new Float32Array(10), right: new Float32Array(9), sampleRate: 48000 });
  controller.togglePlay();
  await worker.flush();
  assert.equal(errors.length, 1);
  assert.equal(live().length, 0);
  assert.equal(context.sources.length, 1);
  assert.equal(controller.playback().playing, false);
});

test('TC-049 T-003#AC-2 edge: a failed switch stops the old audio', async () => {
  const context = fakeContext();
  const errors = [];
  const controller = createController({
    render: async (source, settings, mode) => {
      if (mode === 'original') throw new Error('boom');
      return render(source, settings, mode);
    },
    player: createPlayer({ createContext: () => context }),
    settings: initialSettings(),
    onError: (e) => errors.push(e),
  });
  controller.load(syntheticSample('voice'));
  controller.openSetup();
  controller.closeSetup(true);
  controller.togglePlay();
  await new Promise((resolve) => setImmediate(resolve));
  controller.setMode('original');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(errors.length, 1);
  assert.equal(context.sources[0].stopped, true);
  assert.equal(controller.playback().playing, false);
});

test('TC-049 T-003#AC-2 edge: a crashed worker rejects waiting and later renders', async () => {
  const worker = fakeWorker();
  const renderer = createRenderer(() => worker);
  const waiting = renderer.render(syntheticSample('voice'), initialSettings(), 'loss');
  worker.onerror({ message: 'blocked' });
  await assert.rejects(waiting);
  const later = renderer.render(syntheticSample('voice'), initialSettings(), 'loss');
  worker.onerror({ message: 'blocked' });
  await assert.rejects(later);
});

test('TC-049 T-003#AC-2 edge: empty audio starts no source', () => {
  const context = fakeContext();
  const player = createPlayer({ createContext: () => context });
  player.play({ left: new Float32Array(0), right: new Float32Array(0), sampleRate: 48000 }, 'loss');
  assert.equal(context.sources.length, 0);
  assert.equal(player.state().playing, false);
});

test('TC-049 T-003#AC-2 the test hook is read-only: changing what it returns changes nothing played', async () => {
  const { worker, context, controller } = setup();
  const hook = controller.inspector();
  assert.deepEqual(Object.keys(hook).sort(), ['getPlayback', 'getRendered', 'getSettings', 'getSource']);
  assert.ok(Object.isFrozen(hook));
  assert.equal(hook.getRendered('loss'), null);
  controller.togglePlay();
  await worker.flush();
  hook.getRendered('loss').left.fill(1);
  hook.getSource().left.fill(1);
  hook.getSettings().scene = 80;
  hook.getPlayback().volume = 1;
  assertSameAudio(hook.getRendered('loss'), expected('loss'), 'rendered');
  assertSameAudio(hook.getSource(), syntheticSample('voice'), 'source');
  assert.equal(hook.getSettings().scene, 65);
  assert.equal(hook.getPlayback().volume, 0.25);
  controller.togglePlay();
  controller.togglePlay();
  await worker.flush();
  assertPlays(context.sources.at(-1), 'loss');
});
