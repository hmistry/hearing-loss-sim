// TC-197 (T-039#AC-1), TC-199 (T-039#AC-2), TC-201 (T-039#AC-3): the progress bar, seek in the player and the
// controller, and what a seek or the end does to a render in flight. Only AudioContext and the DOM are faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { initialSettings } from '../../src/core/state.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { positionBar } from '../../src/ui/position.js';
import { layout } from '../../src/ui/layout.js';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const FS = 8000;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const near = (actual, expected, message = '') =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message} ${actual} != ${expected}`);
const audio = (seconds) => ({
  left: new Float32Array(Math.round(seconds * FS)), right: new Float32Array(Math.round(seconds * FS)), sampleRate: FS,
});

function fakeContext() {
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    sources: [],
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createBuffer: (channels, length, sampleRate) => ({ length, sampleRate, copyToChannel() {} }),
    createBufferSource() {
      const node = {
        buffer: null, startAt: null, offset: 0, stopAt: null, onended: null, connect() {}, disconnect() {},
        start(when, offset) { Object.assign(node, { startAt: when, offset }); },
        stop(when = 0) { node.stopAt = Math.max(when, context.currentTime); },
      };
      context.sources.push(node);
      return node;
    },
  };
  return context;
}

// Renders resolve at once, until hold() is called: then each waits for finish().
function setup({ seconds = 30, passed = true } = {}) {
  const context = fakeContext();
  const calls = [];
  const waiting = [];
  const counts = { cancelled: 0 };
  let holding = false;
  let controller = null;
  const player = createPlayer({ createContext: () => context, onEnded: () => controller.ended() });
  controller = createController({
    render: (source, settings, mode) => {
      calls.push({ mode, scene: settings.scene });
      const made = audio(source.left.length / source.sampleRate);
      return holding ? new Promise((resolve) => waiting.push(() => resolve(made))) : Promise.resolve(made);
    },
    cancelRender: () => counts.cancelled++,
    player,
    settings: initialSettings(),
  });
  controller.load(audio(seconds));
  if (passed) {
    controller.openSetup();
    controller.closeSetup(true);
  }
  const play = async () => {
    controller.togglePlay();
    await tick();
  };
  const finish = async () => {
    for (const done of waiting.splice(0)) done();
    await tick();
  };
  // The source that is playing runs to its end.
  const runOut = () => {
    context.currentTime += seconds + 1;
    context.sources.at(-1).onended();
  };
  return { context, player, controller, calls, counts, play, finish, runOut, hold: () => { holding = true; } };
}

// A range input as the browser keeps it: the value stays within 0..max and on a 0.1 step.
function fakeBar() {
  const listeners = {};
  const attributes = {};
  let value = 0;
  const bar = {
    max: '0',
    get value() { return String(value); },
    set value(next) {
      const last = Math.floor(Number(bar.max) * 10 + 1e-9);
      value = Math.max(0, Math.min(last, Math.round(Number(next) * 10))) / 10;
    },
    addEventListener(type, listener) { listeners[type] = listener; },
    setAttribute(name, v) { attributes[name] = v; },
    attributes,
    fire(type, event = {}) {
      let prevented = false;
      listeners[type]?.({ preventDefault: () => { prevented = true; }, button: 0, ...event });
      return prevented;
    },
    // The browser moves the thumb, then says so.
    drag(to) {
      bar.value = to;
      bar.fire('input');
    },
  };
  return bar;
}

function wiredBar(options) {
  const world = setup(options);
  const bar = fakeBar();
  const readout = { textContent: '' };
  const seeks = [];
  const deferred = [];
  const control = positionBar({
    bar,
    readout,
    text: copy.play.position_value,
    position: () => world.controller.position(),
    duration: () => world.controller.duration(),
    seek: (seconds) => {
      seeks.push(seconds);
      world.controller.seek(seconds);
      control.draw();
    },
    defer: (action) => deferred.push(action),
  });
  control.draw();
  const flush = () => {
    for (const action of deferred.splice(0)) action();
  };
  return { ...world, bar, readout, seeks, control, flush };
}

const spoken = (time, total) => copy.play.position_value.replace('{time}', time).replace('{total}', total);

test('TC-197 T-039#AC-1 the bar is a labelled range under Play, styled like the volume', () => {
  const body = layout(copy, () => '');
  const listen = body.slice(body.indexOf('<section class="card stage">'));
  const at = (id) => listen.indexOf(`data-testid="${id}"`);
  assert.ok(at('play') < at('position') && at('position') < at('position-time') && at('position-time') < at('mode-original'));
  const input = /<input[^>]*data-testid="position"[^>]*>/.exec(listen)[0];
  for (const part of ['type="range"', 'min="0"', 'step="0.1"', `aria-label="${copy.play.position}"`, 'autocomplete="off"']) {
    assert.ok(input.includes(part), part);
  }
  assert.match(listen, /<div class="vol"><input[^>]*data-testid="position"/);
});

test('TC-197 T-039#AC-1 the total comes from the source, before any render', () => {
  const { controller, calls, bar, readout } = wiredBar({ seconds: 75 });
  assert.equal(controller.duration(), 75);
  assert.equal(controller.position(), 0);
  assert.equal(bar.max, '75');
  assert.equal(bar.value, '0');
  assert.equal(readout.textContent, '0:00 / 1:15');
  assert.equal(bar.attributes['aria-valuetext'], spoken('0:00', '1:15'));
  assert.equal(calls.length, 0);
});

test('TC-197 T-039#AC-1 the bar follows playback and holds while paused', async () => {
  const { context, controller, control, bar, readout, play } = wiredBar();
  await play();
  context.currentTime = 7.25;
  control.draw();
  assert.equal(bar.value, '7.3');
  assert.equal(readout.textContent, '0:07 / 0:30');
  assert.equal(bar.attributes['aria-valuetext'], spoken('0:07', '0:30'));
  controller.togglePlay(); // pause
  const held = controller.position();
  context.currentTime = 20;
  control.draw();
  near(controller.position(), held);
  assert.equal(readout.textContent, '0:07 / 0:30');
});

test('TC-197 T-039#AC-1 edge: no sound yet reads 0:00 / 0:00', () => {
  const controller = createController({ render: async () => {}, player: createPlayer({}), settings: initialSettings() });
  assert.equal(controller.duration(), 0);
  controller.seek(5);
  assert.equal(controller.position(), 0);
});

test('TC-199 T-039#AC-2 player.seek restarts playing audio there with a fade, one source at a time', async () => {
  const { context, player, play } = setup();
  await play();
  context.currentTime = 2;
  player.seek(12);
  const [old, next] = context.sources;
  near(old.stopAt, 2.05);
  near(next.startAt, 2.05);
  near(next.offset, 12);
  assert.equal(next.buffer, old.buffer);
  assert.equal(player.state().playing, true);
  near(player.state().position, 12);
  context.currentTime = 3.05;
  near(player.state().position, 13);
  player.seek(4);
  near(context.sources[2].offset, 4);
});

test('TC-199 T-039#AC-2 stopped or paused, seek sets where Play starts', async () => {
  const { context, controller, calls, play } = setup();
  controller.seek(5);
  assert.equal(context.sources.length, 0);
  assert.equal(calls.length, 0);
  assert.equal(controller.position(), 5);
  await play();
  near(context.sources[0].offset, 5);
  context.currentTime = 1;
  controller.togglePlay(); // pause
  controller.seek(20);
  assert.equal(context.sources.length, 1);
  assert.equal(controller.playback().playing, false);
  context.currentTime = 4;
  await play();
  near(context.sources[1].offset, 20);
  controller.seek(-3);
  near(context.sources.at(-1).offset, 0);
});

test('TC-199 T-039#AC-2 a drag only moves the readout; the seek is made on release', async () => {
  const { context, bar, readout, seeks, control, flush, play } = wiredBar();
  await play();
  bar.fire('pointerdown');
  bar.drag(24);
  assert.equal(readout.textContent, '0:24 / 0:30');
  assert.equal(bar.attributes['aria-valuetext'], spoken('0:24', '0:30'));
  context.currentTime = 3;
  control.draw(); // a playback tick
  assert.equal(bar.value, '24');
  assert.deepEqual(seeks, []);
  bar.fire('pointerup');
  bar.fire('change');
  flush();
  assert.deepEqual(seeks, [24]);
  near(context.sources.at(-1).offset, 24);
});

test('TC-199 T-039#AC-2 edge: a release with no change event still seeks; a press without a move does not', async () => {
  const { context, bar, seeks, control, flush, play } = wiredBar();
  await play();
  bar.fire('pointerdown');
  context.currentTime = 3;
  control.draw();
  assert.equal(bar.value, '0', 'a held thumb is not moved');
  bar.fire('pointerup');
  flush();
  assert.deepEqual(seeks, []);
  assert.equal(bar.value, '3', 'and follows again once let go');
  bar.fire('pointerdown');
  bar.drag(9);
  bar.drag(3);
  bar.fire('pointercancel');
  flush();
  assert.deepEqual(seeks, [3]);
});

test('TC-199 T-039#AC-2 edge: a late timer from the last click does not seek during the next drag', () => {
  const { bar, seeks, flush } = wiredBar();
  bar.fire('pointerdown');
  bar.drag(15);
  bar.fire('pointerup');
  bar.fire('change');
  bar.fire('pointerdown'); // the browser runs input events ahead of timers
  bar.drag(18);
  flush();
  assert.deepEqual(seeks, [15]);
  bar.fire('pointerup');
  bar.fire('change');
  flush();
  assert.deepEqual(seeks, [15, 18]);
});

test('TC-199 T-039#AC-2 arrow keys move 5 s and seek on keyup, however long they are held', () => {
  const { bar, readout, seeks } = wiredBar();
  assert.equal(bar.fire('keydown', { key: 'ArrowRight' }), true, 'the browser step is replaced');
  bar.fire('keydown', { key: 'ArrowRight', repeat: true });
  bar.fire('keydown', { key: 'ArrowUp' });
  assert.equal(readout.textContent, '0:15 / 0:30');
  assert.deepEqual(seeks, []);
  bar.fire('keyup', { key: 'ArrowUp' });
  assert.deepEqual(seeks, [15]);
  for (const key of ['ArrowLeft', 'ArrowDown']) {
    bar.fire('keydown', { key });
    bar.fire('keyup', { key });
  }
  assert.deepEqual(seeks, [15, 10, 5]);
});

test('TC-199 T-039#AC-2 Home, End and Page keys wait for keyup too; other keys are left alone', () => {
  const { bar, seeks } = wiredBar();
  assert.equal(bar.fire('keydown', { key: 'PageUp' }), false);
  bar.drag(3);
  bar.fire('change');
  assert.deepEqual(seeks, []);
  bar.fire('keyup', { key: 'PageUp' });
  assert.deepEqual(seeks, [3]);
  assert.equal(bar.fire('keydown', { key: 'Tab' }), false);
  assert.equal(bar.fire('keydown', { key: 'ArrowRight', altKey: true }), false);
  bar.fire('keyup', { key: 'Tab' });
  assert.deepEqual(seeks, [3]);
});

test('TC-199 T-039#AC-2 a seek during a render moves the old audio and the new render starts from there', async () => {
  const { context, controller, calls, counts, play, finish, hold } = setup();
  await play();
  hold();
  controller.setScene(50);
  context.currentTime = 1;
  controller.seek(12);
  assert.equal(calls.length, 2, 'a seek starts no render');
  assert.equal(counts.cancelled, 0);
  assert.equal(controller.busy(), true);
  near(context.sources[1].offset, 12);
  assert.equal(context.sources[1].buffer, context.sources[0].buffer);
  context.currentTime = 2;
  await finish();
  assert.notEqual(context.sources[2].buffer, context.sources[0].buffer);
  near(context.sources[2].offset, 12 + (context.sources[2].startAt - context.sources[1].startAt));
});

test('TC-199 T-039#AC-2 a seek moves the pending start of the first render', async () => {
  const { context, controller, play, finish, hold } = setup();
  hold();
  await play();
  controller.seek(8);
  assert.equal(controller.position(), 8);
  await finish();
  near(context.sources[0].offset, 8);
});

test('TC-201 T-039#AC-3 at or past the end it stops at 0, playing or paused', async () => {
  const { context, player, controller, play } = setup({ seconds: 10 });
  await play();
  controller.seek(10);
  assert.equal(context.sources.length, 1);
  assert.equal(controller.playback().playing, false);
  assert.equal(controller.position(), 0);
  context.currentTime = 1;
  await play();
  near(context.sources[1].offset, 0);
  controller.togglePlay();
  controller.seek(11);
  assert.equal(controller.position(), 0);
  context.currentTime = 2;
  await play();
  player.seek(10);
  assert.equal(player.state().playing, false);
  assert.equal(player.state().position, 0);
});

test('TC-201 T-039#AC-3 the last step of the bar is the end', () => {
  const { bar, seeks } = wiredBar({ seconds: 32.85 });
  bar.fire('keydown', { key: 'End' });
  bar.drag(40);
  bar.fire('keyup', { key: 'End' });
  assert.deepEqual(seeks, [32.85]);
  assert.equal(bar.value, '0');
  bar.drag(32.7);
  bar.fire('change');
  assert.deepEqual(seeks, [32.85, 32.7]);
  const whole = wiredBar({ seconds: 32.8 });
  whole.bar.drag(32.7);
  whole.bar.fire('change');
  assert.deepEqual(whole.seeks, [32.7]);
});

test('TC-201 T-039#AC-3 a position set before setup survives it, setup sounds and all', async () => {
  const { context, controller, play } = setup({ passed: false });
  controller.seek(6);
  await play(); // opens setup
  assert.equal(controller.setupOpen(), true);
  assert.equal(controller.position(), 6);
  controller.playSetupSound('left');
  near(context.sources[0].offset, 0, 'a setup sound starts at its start');
  assert.equal(controller.position(), 6);
  controller.openSetup(); // again, while open
  controller.closeSetup(true);
  await tick();
  assert.equal(controller.position(), 6);
  await play();
  near(context.sources.at(-1).offset, 6);
});

test('TC-201 T-039#AC-3 a render that finishes after the old audio ended is cached, not played', async () => {
  const { context, controller, calls, counts, play, finish, runOut, hold } = setup();
  await play();
  hold();
  controller.setScene(50);
  runOut();
  assert.equal(counts.cancelled, 0);
  assert.equal(controller.busy(), true, 'still processing');
  assert.equal(controller.active(), false, 'Play is not Pause');
  assert.equal(controller.position(), 0);
  await finish();
  assert.equal(controller.busy(), false);
  assert.equal(context.sources.length, 1);
  assert.ok(controller.rendered('loss'));
  await play();
  assert.equal(calls.length, 2, 'from the cache');
  near(context.sources[1].offset, 0);
});

test('TC-201 T-039#AC-3 Play while such a render still runs takes it up and plays it', async () => {
  const { context, controller, calls, counts, play, finish, runOut, hold } = setup();
  await play();
  hold();
  controller.setScene(50);
  runOut();
  await play();
  assert.equal(controller.active(), true);
  assert.equal(counts.cancelled, 0);
  assert.equal(calls.length, 2);
  await finish();
  assert.equal(context.sources.length, 2);
  near(context.sources[1].offset, 0);
});

test('TC-201 T-039#AC-3 a seek past the end during a render keeps it, unplayed', async () => {
  const { context, controller, counts, play, finish, hold } = setup();
  await play();
  hold();
  controller.setScene(80);
  controller.seek(30);
  assert.equal(counts.cancelled, 0);
  assert.equal(controller.active(), false);
  await finish();
  assert.equal(context.sources.length, 1);
  assert.equal(controller.position(), 0);
  assert.ok(controller.rendered('loss'));
});

test('TC-201 T-039#AC-3 a new sound is stopped at 0:00, also while setup is open or the bar is held', async () => {
  const { controller, bar, readout, control, play } = wiredBar();
  await play();
  controller.seek(12);
  controller.load(audio(10));
  assert.equal(controller.position(), 0);
  assert.equal(controller.playback().playing, false);
  controller.seek(4);
  controller.openSetup();
  controller.load(audio(20));
  controller.closeSetup(false);
  assert.equal(controller.position(), 0);
  bar.fire('pointerdown');
  control.reset();
  controller.load(audio(5));
  control.draw();
  assert.equal(bar.max, '5');
  assert.equal(readout.textContent, '0:00 / 0:05');
});
