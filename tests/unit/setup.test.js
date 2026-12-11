// TC-061 (T-005#AC-1), TC-064 (T-005#AC-2): the setup gate and the setup sounds, through the real controller
// and player. Only AudioContext is faked. The dialog markup is checked on the layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { initialSettings } from '../../src/core/state.js';
import * as samples from '../../src/dsp/samples.js';
import * as renders from '../../src/dsp/render.js';
import { scaleToScene } from '../../src/dsp/level.js';
import { limit } from '../../src/dsp/safety.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { layout } from '../../src/ui/layout.js';
import { syntheticSample } from '../helpers/synthetic-voice.js';
import { assertSameAudio, makeup } from './helpers/same-audio.js';

const FS = 48000;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const rmsDb = (x) => 10 * Math.log10(x.reduce((p, v) => p + v * v, 0) / x.length);
const peak = (x) => x.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

function fakeContext() {
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const context = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    sources: [],
    resume() { context.state = 'running'; return Promise.resolve(); },
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate, data, copyToChannel: (x, c) => data[c].set(x) };
    },
    createBufferSource() {
      const node = {
        buffer: null, startAt: null, offset: 0, stopAt: null, onended: null,
        connect() {},
        disconnect() {},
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

const program = () => ({ left: new Float32Array(6 * FS).fill(0.01), right: new Float32Array(6 * FS), sampleRate: FS });

// A fresh page: a source is loaded and setup has never been seen.
function fresh({ render = async () => program(), settings = initialSettings() } = {}) {
  const context = fakeContext();
  let contexts = 0;
  let controller = null;
  const calls = [];
  const player = createPlayer({
    createContext: () => { contexts++; return context; },
    onEnded: () => controller.ended(),
  });
  controller = createController({
    render: (...args) => { calls.push(args); return render(...args); },
    player,
    settings,
  });
  controller.load(program());
  return { context, controller, calls, contexts: () => contexts };
}

test('TC-061 T-005#AC-1 play on a fresh page opens setup and sounds nothing', async () => {
  const { context, controller, calls, contexts } = fresh();
  assert.equal(controller.setupOpen(), false);
  controller.togglePlay();
  await tick();
  assert.equal(controller.setupOpen(), true);
  assert.equal(contexts(), 0);
  assert.equal(context.sources.length, 0);
  assert.equal(calls.length, 0);
  assert.equal(controller.playback().playing, false);
  assert.equal(controller.active(), false);
});

test('TC-061 T-005#AC-1 completing or skipping setup starts the play that was asked for, once for all', async () => {
  const { context, controller } = fresh();
  controller.togglePlay();
  controller.closeSetup(true);
  await tick();
  assert.equal(controller.setupOpen(), false);
  assert.equal(context.sources.length, 1);
  assert.equal(controller.playback().playing, true);
  assert.equal(controller.playback().volume, 0.25, 'volume stays 0.25 on skip');
  controller.stop();
  controller.togglePlay();
  await tick();
  assert.equal(controller.setupOpen(), false, 'not asked again');
  assert.equal(context.sources.length, 2);
});

test('TC-061 T-005#AC-1 opening setup stops playback; closing a reopened setup starts nothing', async () => {
  const { context, controller } = fresh();
  controller.togglePlay();
  controller.closeSetup(true);
  await tick();
  context.currentTime = 2;
  controller.openSetup();
  assert.ok(Math.abs(context.sources[0].stopAt - 2.05) < 1e-9);
  assert.equal(controller.playback().playing, false);
  assert.equal(controller.playback().position, 0);
  controller.closeSetup(true);
  await tick();
  assert.equal(context.sources.length, 1);
  assert.equal(controller.active(), false);
});

test('TC-061 T-005#AC-1 edge: dismissing setup passes nothing, and play asks again', async () => {
  const { context, controller } = fresh();
  for (const passed of [false, undefined, 'yes', 1]) {
    controller.togglePlay();
    assert.equal(controller.setupOpen(), true, String(passed));
    controller.closeSetup(passed);
    await tick();
    assert.equal(controller.setupOpen(), false);
    assert.equal(context.sources.length, 0, String(passed));
  }
});

test('TC-061 T-005#AC-1 edge: closing a setup that is not open does not pass it', async () => {
  const { context, controller } = fresh();
  controller.closeSetup(true);
  controller.togglePlay();
  await tick();
  assert.equal(controller.setupOpen(), true);
  assert.equal(context.sources.length, 0);
});

test('TC-061 T-005#AC-1 edge: while setup is open no control starts the program', async () => {
  const { context, controller, calls } = fresh();
  controller.openSetup();
  controller.togglePlay();
  controller.setMode('original');
  controller.setScene(80);
  controller.playSetupSound('left');
  controller.togglePlay();
  controller.setMode('loss');
  controller.setScene(50);
  await tick();
  assert.equal(calls.length, 0);
  assert.equal(context.sources.length, 1, 'only the check tone');
  assert.equal(context.sources[0].stopAt, null);
});

test('TC-061 T-005#AC-1 edge: a render still waiting when setup opens never plays', async () => {
  let resolve = null;
  const { context, controller } = fresh({ render: () => new Promise((r) => { resolve = r; }) });
  controller.togglePlay();
  controller.closeSetup(true);
  assert.equal(controller.busy(), true);
  controller.openSetup();
  assert.equal(controller.busy(), false);
  resolve(program());
  await tick();
  assert.equal(context.sources.length, 0);
});

test('TC-064 T-005#AC-2 check tone: 1 s of 1 kHz at -35 dBFS in one ear only', () => {
  for (const [ear, other] of [['left', 'right'], ['right', 'left']]) {
    const tone = samples.checkTone(ear);
    assert.equal(tone.sampleRate, FS);
    assert.equal(tone.left.length, FS);
    assert.equal(tone.right.length, FS);
    assert.ok(Math.abs(rmsDb(tone[ear]) + 35) < 0.01, String(rmsDb(tone[ear])));
    assert.equal(peak(tone[other]), 0);
    let crossings = 0;
    for (let i = 1; i < FS; i++) if (tone[ear][i - 1] < 0 && tone[ear][i] >= 0) crossings++;
    assert.ok(Math.abs(crossings - 1000) <= 1, String(crossings));
  }
});

test('TC-064 T-005#AC-2 edge: other ear names are rejected', () => {
  for (const name of ['both', 'LEFT', '', undefined, null, 0]) {
    assert.throws(() => samples.checkTone(name), RangeError, String(name));
    assert.throws(() => renders.setupSound(name), RangeError, String(name));
  }
});

test('TC-064 T-005#AC-2 setup sounds are the tones and the 65 dB voice, through limit', () => {
  assertSameAudio(renders.setupSound('left'), limit(makeup(samples.checkTone('left'))), 'left');
  assertSameAudio(renders.setupSound('right'), limit(makeup(samples.checkTone('right'))), 'right');
  const voice = syntheticSample('voice');
  assertSameAudio(renders.setupSound('reference', voice), limit(makeup(scaleToScene(voice, 65))), 'reference');
});

test('TC-064 T-005#AC-2 setup plays the same buffers whatever the settings', async () => {
  const loud = initialSettings();
  loud.scene = 80;
  loud.tinnitus = { enabled: true, freq: 4000, levelDb: -20, ear: 'both' };
  for (const settings of [initialSettings(), loud]) {
    const { context, controller, calls } = fresh({ settings });
    controller.setReference(syntheticSample('voice'));
    controller.setVolume(1);
    controller.setMode('original');
    controller.openSetup();
    for (const [i, name] of ['left', 'right', 'reference'].entries()) {
      context.currentTime = i * 10;
      controller.playSetupSound(name);
      const { buffer, offset } = context.sources[i];
      const expected = renders.setupSound(name, syntheticSample('voice'));
      assertSameAudio(buffer.data[0], expected.left, `${name} left`);
      assertSameAudio(buffer.data[1], expected.right, `${name} right`);
      assert.equal(offset, 0);
    }
    assert.equal(calls.length, 0, 'not rendered with the settings');
    assert.equal(controller.playback().playing, false, 'not the program');
  }
});

test('TC-064 T-005#AC-2 edge: repeated presses start over, one sound at a time; closing ends it', async () => {
  const { context, controller } = fresh();
  controller.openSetup();
  controller.setReference(syntheticSample('voice'));
  controller.playSetupSound('reference');
  context.currentTime = 1;
  controller.playSetupSound('reference');
  const [first, second] = context.sources;
  assert.ok(second.startAt >= first.stopAt);
  assert.equal(second.offset, 0);
  context.currentTime = 2;
  controller.closeSetup(false);
  assert.ok(Math.abs(second.stopAt - 2.05) < 1e-9);
});

test('TC-064 T-005#AC-2 edge: no setup sound outside setup; bad names throw', () => {
  const { context, controller } = fresh();
  controller.playSetupSound('left');
  assert.equal(context.sources.length, 0);
  controller.openSetup();
  assert.throws(() => controller.playSetupSound('both'), RangeError);
  assert.equal(context.sources.length, 0);
});

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const body = layout(copy, () => '');
const dialog = body.match(/<dialog[\s\S]*<\/dialog>/)?.[0] ?? '';

test('TC-061 T-005#AC-1 the setup dialog starts closed, can be skipped and reopened, and helps with silence', () => {
  assert.match(dialog, /^<dialog [^>]*data-testid="setup"/);
  assert.doesNotMatch(dialog.slice(0, dialog.indexOf('>')), /\sopen\b/);
  for (const id of ['check-left', 'check-right', 'reference', 'no-sound-help', 'setup-skip', 'setup-done']) {
    assert.ok(dialog.includes(`data-testid="${id}"`), id);
  }
  for (const key of ['title', 'device', 'headphones', 'check_left', 'check_right', 'volume', 'reference',
    'no_sound', 'skip', 'done']) {
    assert.ok(dialog.includes(copy.setup[key]), key);
  }
  assert.match(dialog, /type="range"[^>]*value="0\.25"/);
  assert.ok(body.includes('data-testid="setup-reopen"'));
  assert.equal(body.match(/data-testid="volume"/g).length, 1);
});

test('TC-135 T-019#AC-1 Skip resets a raised volume to 0.25, Ready keeps it', async () => {
  for (const [name, close, expected] of [['skip', (c) => c.skipSetup(), 0.25], ['ready', (c) => c.closeSetup(true), 0.8]]) {
    const { context, controller } = fresh();
    controller.togglePlay();
    await tick();
    controller.setVolume(0.8);
    assert.equal(controller.playback().volume, 0.8, `${name}: raised in setup`);
    close(controller);
    await tick();
    assert.equal(controller.setupOpen(), false, name);
    assert.equal(controller.playback().volume, expected, name);
    assert.equal(context.sources.length, 1, `${name}: the asked-for play still starts`);
  }
});
