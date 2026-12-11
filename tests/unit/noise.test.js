// T-038: AC-1 TC-172 TC-173 TC-191 (mixBabble), AC-2 TC-193 (Background noise slider), AC-3 TC-195
// (controller.replace). Browser behaviour is in tests/acceptance/audio-input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { buildHtml } from '../../scripts/build.mjs';
import { mixBabble, NOISE_SNR_DB } from '../../src/dsp/mix.js';
import { gatedRms, scaleToScene } from '../../src/dsp/level.js';
import { decodeRecordings } from '../../src/ui/clips.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { initialSettings } from '../../src/core/state.js';
import { assertSameAudio } from './helpers/same-audio.js';

const FS = 48000;
const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const main = readFileSync(new URL('../../src/ui/main.js', import.meta.url), 'utf8');

const stereo = (left, right = left.slice()) => ({ left, right, sampleRate: FS });
const tone = (seconds, amp, hz) => Float32Array.from({ length: Math.round(seconds * FS) },
  (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / FS));
const db = (x) => 20 * Math.log10(x);
// A voice with three silent 400 ms blocks, so gated and ungated levels differ.
const voiceSignal = () => stereo(tone(4, 0.1, 220).fill(0, 0.8 * FS, 2 * FS));
const talkerSignals = () => [330, 440, 550, 660].map((hz, i) => stereo(tone(5 + i, 0.02 * (i + 1), hz)));
const minus = (a, b) => stereo(a.left.map((v, i) => v - b.left[i]), a.right.map((v, i) => v - b.right[i]));

test('TC-172 T-038#AC-1 gatedRms is the level scaleToScene works to', () => {
  const voice = voiceSignal();
  assert.ok(Math.abs(db(gatedRms(voice)) - db(0.1 / Math.SQRT2)) < 0.1);
  assert.ok(Math.abs(db(gatedRms(scaleToScene(voice, 65))) - -35) < 0.01);
});

test('TC-172 TC-191 T-038#AC-1 at 20/15/10/5 dB the babble sits that far below the unchanged voice', () => {
  assert.deepEqual(NOISE_SNR_DB, [20, 15, 10, 5]);
  const voice = voiceSignal();
  const talkers = talkerSignals();
  const before = voice.left.slice();
  const first = talkers[0].left.slice();
  const sum = voice.left.map((_, i) => talkers.reduce((a, t) => a + t.left[i], 0));
  for (const snr of NOISE_SNR_DB) {
    const out = mixBabble(voice, talkers, snr);
    assert.equal(out.sampleRate, FS);
    assert.equal(out.left.length, voice.left.length);
    assert.equal(out.right.length, voice.left.length);
    const babble = minus(out, voice);
    const got = db(gatedRms(voice)) - db(gatedRms(babble));
    assert.ok(Math.abs(got - snr) < 0.01, `snr ${snr}: ${got}`);
    const gain = babble.left[100] / sum[100];
    assert.ok(gain > 0);
    assert.ok(babble.left.every((v, i) => Math.abs(v - gain * sum[i]) < 1e-5), 'one gain for the sum');
  }
  assert.deepEqual(voice.left, before, 'the voice is not changed');
  assert.deepEqual(talkers[0].left, first, 'the talkers are not changed');
});

test('TC-191 T-038#AC-1 quiet talkers are boosted without a cap', () => {
  const voice = voiceSignal();
  const out = mixBabble(voice, [stereo(tone(4, 1e-5, 500))], 5);
  assert.ok(Math.abs(db(gatedRms(voice)) - db(gatedRms(minus(out, voice))) - 5) < 0.01);
});

test('TC-173 T-038#AC-1 no talkers, a short talker, another rate or a bad SNR throw', () => {
  const voice = voiceSignal();
  const talkers = talkerSignals();
  assert.throws(() => mixBabble(voice, [], 10), RangeError);
  assert.throws(() => mixBabble(voice, [...talkers, stereo(tone(3.9, 0.1, 100))], 10),
    { name: 'RangeError', message: 'talker_short' });
  assert.throws(() => mixBabble(voice, [{ ...talkers[0], sampleRate: 44100 }], 10), RangeError);
  for (const snr of [NaN, Infinity, undefined]) assert.throws(() => mixBabble(voice, talkers, snr), RangeError);
});

test('TC-173 T-038#AC-1 a silent voice or silent talkers give back the voice', () => {
  const silent = stereo(new Float32Array(4 * FS));
  assertSameAudio(mixBabble(silent, talkerSignals(), 10), silent, 'silent voice');
  const voice = voiceSignal();
  const out = mixBabble(voice, [silent], 10);
  assertSameAudio(out, voice, 'silent talkers');
  assert.notEqual(out.left.buffer, voice.left.buffer);
});

test('TC-193 T-038#AC-2 the page has the Overall style slider: 4 labelled steps, default Moderate, hidden', async () => {
  const html = await buildHtml();
  const box = html.match(/<div class="amount" data-noise hidden>(.*?<div class="ticks"[^>]*>.*?<\/div>)<\/div>/s);
  assert.ok(box, 'the slider box');
  const input = box[1].match(/<input[^>]*>/)[0];
  for (const attr of ['type="range"', 'data-testid="noise-level"', 'min="0"', 'max="3"', 'step="1"', 'value="1"',
    `aria-label="${copy.input.noise_level}"`, 'autocomplete="off"']) assert.ok(input.includes(attr), attr);
  const labels = [...box[1].matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['easy', 'moderate', 'challenging', 'difficult'].map((name) => copy.input[name]));
});

test('TC-193 T-038#AC-2 the slider shows for Voice in noise only, and no tile switch resets its step', () => {
  assert.match(main, /noiseBox\.hidden = pressed !== 'noise'/);
  // The file and record tiles open a panel without loading a sound.
  assert.equal(main.match(/noiseBox\.hidden = true/g)?.length, 2);
  assert.doesNotMatch(main, /noise\.value = /);
  assert.match(main, /noise\.addEventListener\('change'/);
});

test('TC-193 T-038#AC-2 the talkers are decoded with the voice', async () => {
  const decode = async (bytes) => ({ sampleRate: FS, channels: [Float32Array.from(new Uint8Array(bytes))] });
  const clip = (n) => Buffer.from([n]).toString('base64');
  const { voice, talkers } = await decodeRecordings(decode, { voice: clip(9), talkers: [1, 2, 3, 4].map(clip) });
  assert.deepEqual([...voice.left], [9]);
  assert.deepEqual(talkers.map((t) => t.right[0]), [1, 2, 3, 4]);
  await assert.rejects(decodeRecordings(async () => ({ sampleRate: FS, channels: [] }),
    { voice: clip(9), talkers: [clip(1)] }));
});

function fakeContext() {
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    sources: [],
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createBuffer: (channels, length, sampleRate) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate, data, copyToChannel: (x, c) => data[c].set(x) };
    },
    createBufferSource() {
      const node = {
        buffer: null, onended: null, offset: null, connect() {}, disconnect() {}, stop() {},
        start(at, offset) { node.offset = offset; },
      };
      context.sources.push(node);
      return node;
    },
  };
  return context;
}

// A render that finishes when told to; its output is the source itself, so what plays tells which it was.
function setup() {
  const context = fakeContext();
  const renders = [];
  const controller = createController({
    render: (source, settings, mode) => new Promise((resolve, reject) => {
      renders.push({ source, mode, reject, done: () => resolve({ ...source }) });
    }),
    cancelRender: () => renders.at(-1)?.reject(new Error('cancelled')),
    player: createPlayer({ createContext: () => context }),
    settings: initialSettings(),
    onError: (e) => assert.fail(e),
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const finish = async () => {
    renders.at(-1).done();
    await settle();
  };
  const heard = () => context.sources.at(-1).buffer.data[0][0];
  const position = () => controller.inspector().getPlayback().position;
  return { context, renders, controller, finish, settle, heard, position };
}
const mix = (value) => stereo(new Float32Array(20 * FS).fill(value));

async function playing() {
  const s = setup();
  s.controller.load(mix(0.1));
  s.controller.openSetup();
  s.controller.skipSetup();
  s.controller.togglePlay();
  await s.finish();
  s.context.currentTime = 5;
  return s;
}

test('TC-195 T-038#AC-3 while playing, the old audio plays until the new render, which starts at the position', async () => {
  const { context, renders, controller, finish, heard, position } = await playing();
  controller.replace(mix(0.2));
  assert.equal(controller.busy(), true);
  assert.equal(controller.inspector().getPlayback().playing, true);
  assert.equal(context.sources.length, 1, 'old audio still plays');
  assert.equal(controller.inspector().getRendered('loss'), null, 'no stale render');
  assert.equal(renders.at(-1).source.left[0], Math.fround(0.2));
  context.currentTime = 7;
  await finish();
  assert.equal(heard(), Math.fround(0.2));
  assert.ok(Math.abs(context.sources.at(-1).offset - 7) < 0.1, String(context.sources.at(-1).offset));
  assert.ok(Math.abs(position() - 7) < 0.1);
});

test('TC-195 T-038#AC-3 while paused, position and state stay and Play starts there with the new sound', async () => {
  const { context, renders, controller, finish, heard, position } = await playing();
  controller.togglePlay();
  const at = position();
  controller.replace(mix(0.2));
  assert.equal(controller.inspector().getPlayback().playing, false);
  assert.equal(position(), at);
  assert.equal(renders.length, 1, 'nothing renders until Play');
  assert.equal(controller.inspector().getSource().left[0], Math.fround(0.2));
  context.currentTime = 9;
  controller.togglePlay();
  await finish();
  assert.equal(heard(), Math.fround(0.2));
  assert.equal(context.sources.at(-1).offset, at);
});

test('TC-195 T-038#AC-3 a render in flight for the old source is dropped, not reused', async () => {
  const { context, renders, controller, finish, settle, heard } = await playing();
  controller.replace(mix(0.2));
  controller.replace(mix(0.3));
  await settle();
  assert.equal(renders.length, 3);
  assert.equal(controller.busy(), true);
  await finish();
  assert.equal(heard(), Math.fround(0.3));
  assert.equal(context.sources.length, 2);
});

test('TC-195 T-038#AC-3 a mode toggle during the step waits for the new render', async () => {
  const { context, renders, controller, finish, settle, heard } = await playing();
  controller.replace(mix(0.2));
  controller.setMode('original');
  await settle();
  assert.equal(context.sources.length, 1);
  assert.equal(renders.at(-1).mode, 'original');
  assert.equal(renders.at(-1).source.left[0], Math.fround(0.2));
  await finish();
  assert.equal(heard(), Math.fround(0.2));
});

test('TC-195 T-038#AC-3 Cancel during the step stops at 0:00 and keeps the new source', async () => {
  const { context, controller, settle, position } = await playing();
  controller.replace(mix(0.2));
  controller.stop();
  await settle();
  assert.equal(controller.busy(), false);
  assert.equal(controller.inspector().getPlayback().playing, false);
  assert.equal(position(), 0);
  assert.equal(context.sources.length, 1);
  assert.equal(controller.inspector().getSource().left[0], Math.fround(0.2));
});
