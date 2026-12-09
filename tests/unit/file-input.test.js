// T-008: AC-1 TC-003 TC-074 (a WAV loads: name, duration, stereo 48 kHz), AC-2 TC-004 TC-076 (coded errors),
// AC-3 TC-117 (Your file tile, picker and drop target in the page).
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkClip } from '../../src/core/state.js';
import { describeSource, loadAudioFile, MAX_FILE_BYTES } from '../../src/core/source.js';
import { buildHtml } from '../../scripts/build.mjs';

const fakeFile = (name, size = 1000) => ({ name, size, arrayBuffer: async () => new ArrayBuffer(8) });
const decoded = (seconds, channels = 1, sampleRate = 48000) => async () => ({
  sampleRate,
  channels: Array.from({ length: channels }, (_, c) => Float32Array.from({ length: Math.round(seconds * sampleRate) }, (__, i) => (i + c) / 1e6)),
});
const code = async (promise) => {
  try {
    await promise;
  } catch (e) {
    assert.ok(e instanceof RangeError, `RangeError expected, got ${e}`);
    return e.message;
  }
  return 'no error';
};

test('TC-004 TC-076 T-008#AC-2 checkClip allows up to 180 s and throws file_long above', () => {
  checkClip(0.5);
  checkClip(180);
  assert.throws(() => checkClip(180.01), (e) => e instanceof RangeError && e.message === 'file_long');
  assert.throws(() => checkClip(Number.NaN), RangeError);
});

test('TC-003 TC-074 T-008#AC-1 a decoded mono file becomes 48 kHz stereo with the same samples in both', async () => {
  const { name, audio } = await loadAudioFile(fakeFile('hello-clip.wav'), decoded(2));
  assert.equal(name, 'hello-clip.wav');
  assert.equal(audio.sampleRate, 48000);
  assert.equal(audio.left.length, 96000);
  assert.deepEqual(audio.left, audio.right);
  assert.notEqual(audio.left, audio.right);
  assert.ok(audio.left instanceof Float32Array);
  assert.equal(describeSource(name, audio.left.length / audio.sampleRate), 'hello-clip.wav, 0:02');
});

test('TC-003 T-008#AC-1 a stereo file keeps its channels; extra channels are ignored', async () => {
  const { audio } = await loadAudioFile(fakeFile('a.mp3'), decoded(1, 3));
  assert.equal(audio.left[10], Math.fround(10 / 1e6));
  assert.equal(audio.right[10], Math.fround(11 / 1e6));
});

test('TC-004 TC-076 T-008#AC-2 an unreadable file is file_read', async () => {
  const bad = async () => { throw new Error('EncodingError'); };
  assert.equal(await code(loadAudioFile(fakeFile('broken.wav'), bad)), 'file_read');
  assert.equal(await code(loadAudioFile(fakeFile('empty.wav', 0), decoded(1))), 'file_read');
  assert.equal(await code(loadAudioFile(fakeFile('none.wav'), async () => ({ sampleRate: 48000, channels: [] }))), 'file_read');
  const unreadable = { name: 'u.wav', size: 10, arrayBuffer: async () => { throw new Error('read failed'); } };
  assert.equal(await code(loadAudioFile(unreadable, decoded(1))), 'file_read');
});

test('TC-004 TC-076 T-008#AC-2 a file over 180 s is file_long; 180 s is accepted', async () => {
  assert.equal(await code(loadAudioFile(fakeFile('long.wav'), decoded(181))), 'file_long');
  assert.equal(await code(loadAudioFile(fakeFile('edge.wav'), decoded(180))), 'no error');
});

test('TC-076 T-008#AC-2 a too-large file is memory, before it is read; allocation failures are memory', async () => {
  let read = false;
  const big = { name: 'big.wav', size: MAX_FILE_BYTES + 1, arrayBuffer: async () => { read = true; return new ArrayBuffer(8); } };
  assert.equal(await code(loadAudioFile(big, decoded(1))), 'memory');
  assert.equal(read, false);
  const oom = async () => { throw new RangeError('Array buffer allocation failed'); };
  assert.equal(await code(loadAudioFile(fakeFile('m.wav'), oom)), 'memory');
});

test('TC-004 TC-076 T-008#AC-2 an allocation failure while copying the decoded samples is memory', async () => {
  class Failing extends Float32Array {
    slice() { throw new RangeError('Array buffer allocation failed'); }
  }
  const mono = async () => ({ sampleRate: 48000, channels: [new Failing(48000)] });
  assert.equal(await code(loadAudioFile(fakeFile('m.wav'), mono)), 'memory');
});

test('TC-117 T-008#AC-3 the page has a Your file tile; the picker is created when it is chosen', async () => {
  const html = await buildHtml();
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  assert.match(body, /<button type="button"[^>]*>(<svg[^>]*>.*?<\/svg>)?Your file<\/button>/);
  assert.doesNotMatch(body, /data-testid="file-input"/);
  assert.match(html, /file-input/);
});
