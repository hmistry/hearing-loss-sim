// T-037: AC-1 TC-183 (recordings embedded once, Voice loads), AC-2 TC-185 (10 s sweep), AC-3 TC-187 (setup
// reference), AC-4 TC-189 (decoding pending or failed). Browser behaviour is in tests/acceptance/audio-input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { buildHtml, checkSize } from '../../scripts/build.mjs';
import { decodeVoice, soundControls } from '../../src/ui/clips.js';
import { makeSample } from '../../src/dsp/samples.js';
import { setupSound } from '../../src/dsp/render.js';
import { scaleToScene } from '../../src/dsp/level.js';
import { limit } from '../../src/dsp/safety.js';
import { initialSettings } from '../../src/core/state.js';
import { createPlayer } from '../../src/ui/player.js';
import { createController } from '../../src/ui/controller.js';
import { syntheticSample } from '../helpers/synthetic-voice.js';
import { assertSameAudio, makeup } from './helpers/same-audio.js';

const FS = 48000;
const asset = (name) => readFileSync(new URL(`../../src/assets/audio/${name}.mp3`, import.meta.url));
const VOICE = 'hearing-sentences-female';
const NAMES = [VOICE, 'talker-1-female', 'talker-2-male', 'talker-3-female', 'talker-4-female'];

// Duration of a constant-header MPEG-2 layer III file at 24 kHz (what the recordings are), frame by frame.
function mp3Seconds(bytes) {
  const KBPS = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  let at = 0;
  let frames = 0;
  while (at + 4 <= bytes.length) {
    assert.equal(bytes.readUInt16BE(at) & 0xfffe, 0xfff2, `frame at ${at}`);
    assert.equal((bytes[at + 2] >> 2) & 3, 1, '24 kHz');
    at += Math.floor((72 * KBPS[bytes[at + 2] >> 4] * 1000) / 24000) + ((bytes[at + 2] >> 1) & 1);
    frames++;
  }
  return (frames * 576) / 24000;
}

const decoder = (channels, sampleRate = FS) => {
  const seen = [];
  const decode = async (bytes) => {
    seen.push(Buffer.from(bytes.slice(0)));
    return { sampleRate, channels };
  };
  return { decode, seen };
};

test('TC-183 T-037#AC-1 each recording is embedded once, and the page stays under 3 MB', async () => {
  const html = await buildHtml();
  assert.doesNotThrow(() => checkSize(html));
  for (const name of NAMES) {
    assert.equal(html.split(asset(name).toString('base64')).length - 1, 1, name);
  }
});

test('TC-183 T-037#AC-1 the Voice recording is 32.8 s', () => {
  assert.ok(Math.abs(mp3Seconds(asset(VOICE)) - 32.8) <= 0.2, String(mp3Seconds(asset(VOICE))));
});

test('TC-183 T-037#AC-1 the original bytes are decoded; mono is copied to both ears', async () => {
  const mono = Float32Array.from([0.1, -0.2, 0.3]);
  const { decode, seen } = decoder([mono]);
  const bytes = asset(VOICE);
  const audio = await decodeVoice(decode, { voice: bytes.toString('base64') });
  assert.equal(seen.length, 1);
  assert.ok(seen[0].equals(bytes), 'bytes');
  assert.equal(audio.sampleRate, FS);
  assertSameAudio(audio.left, mono, 'left');
  assertSameAudio(audio.right, mono, 'right');
  assert.notEqual(audio.right.buffer, audio.left.buffer);
});

test('TC-183 T-037#AC-1 a stereo recording keeps both channels', async () => {
  const channels = [Float32Array.from([0.1]), Float32Array.from([0.2])];
  const audio = await decodeVoice(decoder(channels).decode, { voice: 'AAAA' });
  assertSameAudio(audio.left, channels[0], 'left');
  assertSameAudio(audio.right, channels[1], 'right');
});

test('TC-185 T-037#AC-2 the sweep is 10 s, identical on every call, and the only sample', () => {
  const a = makeSample('sweep');
  assert.equal(a.sampleRate, FS);
  assert.equal(a.left.length, 10 * FS);
  assert.equal(a.right.length, 10 * FS);
  assertSameAudio(makeSample('sweep'), a, 'repeat');
  assert.ok(a.left.slice(-FS).some((v) => Math.abs(v) > 0.1), 'sounds to the end');
  for (const other of ['voice', 'noise', '', undefined]) assert.throws(() => makeSample(other), RangeError);
});

const reference = (voice) => limit(makeup(scaleToScene(voice, 65)));
const first6s = ({ left, right }) => ({ left: left.slice(0, 6 * FS), right: right.slice(0, 6 * FS), sampleRate: FS });
// Long enough that the part after 6 s would change the level if it were counted.
const longVoice = () => {
  const { left } = syntheticSample('voice');
  const long = new Float32Array(9 * FS);
  long.set(left);
  long.set(left.subarray(0, 3 * FS).map((v) => v * 1.8), 6 * FS);
  return { left: long, right: long.slice(), sampleRate: FS };
};

test('TC-187 T-037#AC-3 the reference is the first 6 s of the voice at the fixed level', () => {
  const voice = longVoice();
  const before = voice.left.slice();
  const out = setupSound('reference', voice);
  assert.equal(out.left.length, 6 * FS);
  assert.equal(out.right.length, 6 * FS);
  assertSameAudio(out, reference(first6s(voice)), 'reference');
  assertSameAudio(voice.left, before, 'the voice is not changed');
  assert.throws(() => setupSound('reference'), RangeError);
});

function fakeContext() {
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    sources: [],
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate, data, copyToChannel: (x, c) => data[c].set(x) };
    },
    createBufferSource() {
      const node = { buffer: null, onended: null, connect() {}, disconnect() {}, start() {}, stop() {} };
      context.sources.push(node);
      return node;
    },
  };
  return context;
}

const setup = () => {
  const context = fakeContext();
  const controller = createController({
    render: () => assert.fail('no render'),
    player: createPlayer({ createContext: () => context }),
    settings: initialSettings(),
  });
  return { context, controller };
};

test('TC-187 T-037#AC-3 setup plays the reference from the decoded voice, whatever the source', () => {
  const { context, controller } = setup();
  const voice = longVoice();
  controller.setReference(voice);
  controller.load(makeSample('sweep'));
  controller.openSetup();
  controller.playSetupSound('reference');
  assertSameAudio(context.sources[0].buffer.data[0], reference(first6s(voice)).left, 'reference');
});

test('TC-189 T-037#AC-4 while decoding, voice tiles, Play and reference are disabled; busy has no Cancel', () => {
  assert.deepEqual(soundControls({ voice: false, decoding: true, chosen: false, taking: false, rendering: false }),
    { voiceDisabled: true, referenceDisabled: true, playDisabled: true, busy: true, cancel: false });
});

test('TC-189 T-037#AC-4 another choice enables Play while decoding goes on; a render can be cancelled', () => {
  const choosing = { voice: false, decoding: true, chosen: true, taking: false, rendering: false };
  assert.deepEqual(soundControls(choosing),
    { voiceDisabled: true, referenceDisabled: true, playDisabled: false, busy: true, cancel: false });
  assert.equal(soundControls({ ...choosing, rendering: true }).cancel, true);
});

test('TC-189 T-037#AC-4 after decoding, or after it failed, only the voice parts depend on the voice', () => {
  const done = { voice: true, decoding: false, chosen: true, taking: false, rendering: false };
  assert.deepEqual(soundControls(done),
    { voiceDisabled: false, referenceDisabled: false, playDisabled: false, busy: false, cancel: false });
  assert.deepEqual(soundControls({ ...done, voice: false, chosen: false }),
    { voiceDisabled: true, referenceDisabled: true, playDisabled: true, busy: false, cancel: false });
  assert.equal(soundControls({ ...done, voice: false }).playDisabled, false, 'sweep, file or take');
  assert.equal(soundControls({ ...done, taking: true }).playDisabled, true, 'recording');
  assert.equal(soundControls({ ...done, rendering: true }).busy, true);
});

test('TC-189 T-037#AC-4 a decoding failure rejects, and the page has its message', async () => {
  const clips = { voice: 'AAAA' };
  await assert.rejects(decodeVoice(async () => { throw new Error('EncodingError'); }, clips));
  await assert.rejects(decodeVoice(decoder([]).decode, clips));
  await assert.rejects(decodeVoice(decoder([new Float32Array(0)]).decode, clips));
  await assert.rejects(decodeVoice(decoder([new Float32Array(3)], 44100).decode, clips));
  const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
  assert.ok((await buildHtml()).includes(copy.errors.recordings_failed));
});

test('TC-189 T-037#AC-4 with no sound loaded, Play does nothing and there is no source', () => {
  const { context, controller } = setup();
  controller.togglePlay();
  assert.equal(controller.setupOpen(), false);
  assert.equal(context.sources.length, 0);
  assert.equal(controller.inspector().getSource(), null);
});
