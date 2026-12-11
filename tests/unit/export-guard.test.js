// TC-106 (T-014#AC-1): export shares the single render worker with playback. While a render is in flight,
// Export neither starts a second render (which would cancel the first) nor stacks a second export.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSettings } from '../../src/core/state.js';
import { createController } from '../../src/ui/controller.js';

const audio = () => ({ left: new Float32Array([0.1]), right: new Float32Array([0.1]), sampleRate: 48000 });

function harness() {
  const calls = [];
  const pending = [];
  let cancels = 0;
  const player = {
    play() {}, stop() {}, pause() {}, seek() {}, unlock() {}, setVolume() {},
    state: () => ({ playing: false, mode: 'loss', position: 0, volume: 0.25 }),
  };
  const render = (source, settings, mode) => {
    calls.push(mode);
    return new Promise((resolve, reject) => pending.push({ resolve, reject }));
  };
  const controller = createController({
    render, cancelRender: () => { cancels++; }, player, settings: initialSettings(),
  });
  controller.load(audio());
  return { controller, calls, pending, cancels: () => cancels };
}

test('TC-106 Export while a play render is in flight waits for it instead of cancelling it', async () => {
  const h = harness();
  h.controller.togglePlay(); // first play opens the setup gate
  h.controller.skipSetup(); // skipping it starts the play render
  assert.equal(h.calls.length, 1, 'play render started');
  const exported = h.controller.exportAudio();
  assert.equal(h.calls.length, 1, 'export must not start a second render');
  assert.equal(h.cancels(), 0, 'export must not cancel the play render');
  h.pending[0].resolve(audio());
  await new Promise((resolve) => setImmediate(resolve));
  // The export joins the original with the simulated sound: the play render (loss) is reused, the original is new.
  assert.deepEqual(h.calls, ['loss', 'original'], 'export reuses the play render and adds only the original');
  assert.equal(h.cancels(), 0, 'still nothing cancelled');
  h.pending[1].resolve(audio());
  const out = await exported;
  assert.ok(out, 'export gets the joined output');
  assert.equal(out.left.length, 2 + 3 * 48000, 'original, 3 s gap, loss');
  assert.equal(h.calls.length, 2, 'no further render');
});

test('TC-106 a second Export while one is running is ignored', async () => {
  const h = harness();
  const first = h.controller.exportAudio();
  const second = h.controller.exportAudio();
  assert.equal(h.calls.length, 1, 'only one export render at a time');
  h.pending[0].resolve(audio());
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.calls.length, 2, 'the second render of the one export');
  h.pending[1].resolve(audio());
  assert.ok(await first);
  assert.equal(await second, null);
});
