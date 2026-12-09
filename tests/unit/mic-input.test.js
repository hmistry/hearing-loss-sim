// T-009: AC-1 TC-077 (stop or 180 s makes the take the source, tracks stopped), AC-2 TC-080 (coded errors,
// tracks stopped), AC-3 TC-118 (one start/stop button; another sound releases the mic).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SECONDS, micErrorCode, startRecording, stopOnPageHide } from '../../src/core/recorder.js';
import { buildHtml } from '../../scripts/build.mjs';

const FS = 48000;

class FakeTrack {
  constructor() { this.readyState = 'live'; }
  stop() { this.readyState = 'ended'; }
}
const fakeStream = () => ({ tracks: [new FakeTrack()], getTracks() { return this.tracks; } });

// A recorder that emits one chunk (or none) when stopped, like MediaRecorder.
function fakeRecorderClass(chunk, log = {}) {
  return class extends EventTarget {
    constructor(stream) {
      super();
      if (log.throwOnCreate) throw new Error('NotSupportedError');
      log.stream = stream;
      this.state = 'inactive';
    }
    start() {
      if (log.throwOnStart) throw new Error('InvalidStateError');
      this.state = 'recording';
      log.started = true;
    }
    stop() {
      log.stops = (log.stops ?? 0) + 1;
      if (this.state === 'inactive') throw new Error('InvalidStateError');
      this.state = 'inactive';
      if (chunk) this.dispatchEvent(Object.assign(new Event('dataavailable'), { data: chunk }));
      this.dispatchEvent(new Event('stop'));
    }
    fail() { this.dispatchEvent(new Event('error')); }
  };
}
const media = (stream, log = {}) => ({
  getUserMedia: async (constraints) => {
    log.constraints = constraints;
    if (log.reject) throw Object.assign(new Error('mock'), { name: log.reject });
    return stream;
  },
});
const loud = (seconds, level = 0.3, channels = 1) => async () => ({
  sampleRate: FS,
  channels: Array.from({ length: channels }, () => Float32Array.from({ length: Math.round(seconds * FS) }, (_, i) => (i % 2 ? level : -level))),
});
const timers = () => {
  const t = { scheduled: null, cleared: 0 };
  t.setTimer = (fn, ms) => { t.scheduled = { fn, ms }; return 1; };
  t.clearTimer = () => { t.cleared++; };
  return t;
};
const take = (extra = {}) => {
  const stream = extra.stream ?? fakeStream();
  const log = extra.log ?? {};
  const t = timers();
  const options = {
    media: media(stream, log), Recorder: fakeRecorderClass(new Blob(['x']), log), decode: loud(1), ...t, ...extra.options,
  };
  return { stream, log, t, start: () => startRecording(options) };
};
const code = async (promise) => {
  try {
    await promise;
  } catch (e) {
    assert.ok(e instanceof RangeError, `RangeError expected, got ${e}`);
    return e.message;
  }
  return 'no error';
};
const live = (stream) => stream.getTracks().filter((t) => t.readyState === 'live').length;

test('TC-077 T-009#AC-1 the microphone is asked for raw audio: all three processing options off', async () => {
  const { log, start } = take();
  await start();
  assert.deepEqual(log.constraints, { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  assert.equal(MAX_SECONDS, 180);
});

test('TC-077 T-009#AC-1 stopping resolves a stereo 48 kHz take and stops all tracks', async () => {
  const { stream, start } = take({ options: { decode: loud(2) } });
  const session = await start();
  assert.equal(live(stream), 1);
  session.stop();
  const audio = await session.result;
  assert.equal(audio.sampleRate, FS);
  assert.equal(audio.left.length, 2 * FS);
  assert.deepEqual(audio.left, audio.right);
  assert.notEqual(audio.left, audio.right);
  assert.equal(live(stream), 0);
});

test('TC-077 T-009#AC-1 a stereo take keeps both channels and extra channels are ignored', async () => {
  const decode = async () => ({
    sampleRate: FS,
    channels: [new Float32Array(100).fill(0.2), new Float32Array(100).fill(0.4), new Float32Array(100).fill(0.9)],
  });
  const { start } = take({ options: { decode } });
  const session = await start();
  session.stop();
  const audio = await session.result;
  assert.equal(Math.fround(audio.left[5]), Math.fround(0.2));
  assert.equal(Math.fround(audio.right[5]), Math.fround(0.4));
});

test('TC-077 T-009#AC-1 a timer is set for 180 s; when it fires the recording stops, loads and releases', async () => {
  const { stream, log, t, start } = take();
  const session = await start();
  assert.equal(t.scheduled.ms, 180000);
  assert.equal(log.stops ?? 0, 0);
  t.scheduled.fn();
  const audio = await session.result;
  assert.equal(log.stops, 1);
  assert.ok(audio.left.length > 0);
  assert.equal(live(stream), 0);
});

test('TC-077 TC-079 T-009#AC-1 edge: stop twice, or stop after the auto-stop, is harmless', async () => {
  const { stream, log, t, start } = take();
  const session = await start();
  session.stop();
  session.stop();
  t.scheduled.fn();
  await session.result;
  assert.equal(log.stops, 1);
  assert.equal(live(stream), 0);
  assert.ok(t.cleared >= 1);
});

test('TC-079 T-009#AC-1 edge: elapsed counts from the start and never passes 180 s', async () => {
  let clock = 1000;
  const { start } = take({ options: { now: () => clock } });
  const session = await start();
  assert.equal(session.elapsed(), 0);
  clock += 2500;
  assert.equal(session.elapsed(), 2.5);
  clock += 400000;
  assert.equal(session.elapsed(), 180);
  session.stop();
  clock += 5000;
  assert.equal(session.elapsed(), 180);
  await session.result;
});

test('TC-079 T-009#AC-1 edge: a take that ran slightly past 180 s is cut to exactly 180 s', async () => {
  const { start } = take({ options: { decode: loud(180.4) } });
  const session = await start();
  session.stop();
  assert.equal((await session.result).left.length, 180 * FS);
});

test('TC-079 T-009#AC-1 edge: a take of exactly 180 s is kept whole', async () => {
  const { start } = take({ options: { decode: loud(180) } });
  const session = await start();
  session.stop();
  assert.equal((await session.result).left.length, 180 * FS);
});

test('TC-080 T-009#AC-2 browser errors map to codes', () => {
  const named = (name) => Object.assign(new Error('x'), { name });
  assert.equal(micErrorCode(named('NotAllowedError')), 'mic_denied');
  assert.equal(micErrorCode(named('PermissionDeniedError')), 'mic_denied');
  assert.equal(micErrorCode(named('NotFoundError')), 'mic_missing');
  assert.equal(micErrorCode(named('OverconstrainedError')), 'mic_missing');
  assert.equal(micErrorCode(named('SecurityError')), 'mic_unavailable');
  assert.equal(micErrorCode(named('TypeError')), 'mic_unavailable');
  assert.equal(micErrorCode(named('NotReadableError')), 'generic');
  assert.equal(micErrorCode(undefined), 'generic');
  assert.equal(micErrorCode(null), 'generic');
});

test('TC-080 TC-082 T-009#AC-2 denied and missing: coded error, nothing was opened', async () => {
  for (const [reject, expected] of [['NotAllowedError', 'mic_denied'], ['NotFoundError', 'mic_missing']]) {
    const { log, start } = take({ log: { reject } });
    assert.equal(await code(start()), expected);
    assert.equal(log.started, undefined);
  }
});

test('TC-080 TC-082 T-009#AC-2 unavailable: no mediaDevices, no getUserMedia or no MediaRecorder', async () => {
  const base = { decode: loud(1), ...timers() };
  assert.equal(await code(startRecording({ ...base, media: undefined, Recorder: fakeRecorderClass(null) })), 'mic_unavailable');
  assert.equal(await code(startRecording({ ...base, media: {}, Recorder: fakeRecorderClass(null) })), 'mic_unavailable');
  const log = {};
  assert.equal(await code(startRecording({ ...base, media: media(fakeStream(), log), Recorder: undefined })), 'mic_unavailable');
  assert.equal(log.constraints, undefined, 'the microphone is not even asked for');
});

test('TC-080 TC-082 T-009#AC-2 silent: no data, all zeros or peak under -60 dBFS gives mic_silent and releases', async () => {
  const cases = [
    { chunk: null, decode: loud(1) },
    { chunk: new Blob([]), decode: loud(1) },
    { chunk: new Blob(['x']), decode: loud(1, 0) },
    { chunk: new Blob(['x']), decode: loud(1, 0.0009, 2) },
  ];
  for (const { chunk, decode } of cases) {
    const stream = fakeStream();
    const t = timers();
    const session = await startRecording({ media: media(stream), Recorder: fakeRecorderClass(chunk), decode, ...t });
    session.stop();
    assert.equal(await code(session.result), 'mic_silent');
    assert.equal(live(stream), 0);
  }
});

test('TC-080 TC-082 T-009#AC-2 edge: peak just over -60 dBFS on one channel only is not silent', async () => {
  const decode = async () => ({ sampleRate: FS, channels: [new Float32Array(100), new Float32Array(100).fill(0.0011)] });
  const { start } = take({ options: { decode } });
  const session = await start();
  session.stop();
  assert.equal(await code(session.result), 'no error');
});

test('TC-080 T-009#AC-2 a take that cannot be decoded is mic_silent; memory when allocation fails; tracks released', async () => {
  for (const [message, expected] of [['EncodingError', 'mic_silent'], ['Array buffer allocation failed', 'memory_record']]) {
    const { stream, start } = take({ options: { decode: async () => { throw new Error(message); } } });
    const session = await start();
    session.stop();
    assert.equal(await code(session.result), expected);
    assert.equal(live(stream), 0);
  }
});

test('TC-080 TC-082 T-009#AC-2 a recorder that cannot be made or started releases the stream', async () => {
  for (const log of [{ throwOnCreate: true }, { throwOnStart: true }]) {
    const stream = fakeStream();
    const t = timers();
    const options = { media: media(stream), Recorder: fakeRecorderClass(new Blob(['x']), log), decode: loud(1), ...t };
    assert.equal(await code(startRecording(options)), 'generic');
    assert.equal(live(stream), 0);
    assert.equal(t.scheduled, null, 'no timer was left running');
  }
});

test('TC-080 TC-082 T-009#AC-2 a recorder error mid-take is coded and releases the stream', async () => {
  const stream = fakeStream();
  let made;
  const Recorder = class extends fakeRecorderClass(null) {
    constructor(s) { super(s); made = this; }
  };
  const session = await startRecording({ media: media(stream), Recorder, decode: loud(1), ...timers() });
  made.fail();
  assert.equal(await code(session.result), 'generic');
  assert.equal(live(stream), 0);
});

test('TC-007 TC-118 T-009#AC-3 cancel stops the recorder and releases the mic without decoding or a result', async () => {
  let decoded = false;
  const { stream, log, t, start } = take({ options: { decode: async () => { decoded = true; return loud(1)(); } } });
  const session = await start();
  session.cancel();
  assert.equal(await session.result, null);
  assert.equal(decoded, false);
  assert.equal(live(stream), 0);
  assert.equal(log.stops, 1);
  assert.ok(t.cleared >= 1);
  session.cancel();
  session.stop();
  assert.equal(log.stops, 1);
});

test('TC-118 T-009#AC-3 the page has a Record tile; the panel with its single button is made when it is chosen', async () => {
  const html = await buildHtml();
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  assert.match(body, /<button type="button"[^>]*>(<svg[^>]*>.*?<\/svg>)?Record<\/button>/);
  assert.doesNotMatch(body, /data-testid="record"/);
  for (const testid of ['record"', 'record-elapsed', 'record-level']) assert.match(html, new RegExp(`testid[^;]{0,12}${testid}`));
});

// Review cycle 1: the recorder stops first and the tracks are released once it has stopped, so the tail is kept.
function lateStopRecorder(log) {
  return class extends EventTarget {
    constructor() { super(); this.state = 'inactive'; }
    start() { this.state = 'recording'; }
    stop() {
      log.liveAtStop = log.stream ? live(log.stream) : null;
      if (log.throwOnStop) throw new Error('InvalidStateError');
      this.state = 'inactive';
      // Like MediaRecorder: the last chunk and the stop event arrive after stop() has returned.
      setTimeout(() => {
        this.dispatchEvent(Object.assign(new Event('dataavailable'), { data: new Blob(['x']) }));
        this.dispatchEvent(new Event('stop'));
      }, 0);
    }
  };
}

test('TC-077 TC-079 T-009#AC-1 the recorder is stopped before the tracks; they are released once it has stopped', async () => {
  const stream = fakeStream();
  const log = { stream };
  const session = await startRecording({ media: media(stream), Recorder: lateStopRecorder(log), decode: loud(1), ...timers() });
  session.stop();
  assert.equal(log.liveAtStop, 1, 'tracks still live when recorder.stop() is called');
  assert.equal(live(stream), 1, 'tracks stay live until the recorder has delivered its tail');
  assert.ok((await session.result).left.length > 0);
  assert.equal(live(stream), 0);
});

test('TC-077 TC-080 T-009#AC-1 a recorder whose stop() throws still releases the tracks, once', async () => {
  const stream = fakeStream();
  const log = { stream, throwOnStop: true };
  const session = await startRecording({ media: media(stream), Recorder: lateStopRecorder(log), decode: loud(1), ...timers() });
  session.stop();
  assert.equal(live(stream), 0);
  session.stop();
  assert.equal(live(stream), 0);
});

test('TC-077 T-009#AC-1 hiding the page while recording stops the session; listeners are removed after', async () => {
  for (const [target, type] of [['doc', 'visibilitychange'], ['win', 'pagehide']]) {
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    const win = new EventTarget();
    let stops = 0;
    const dispose = stopOnPageHide({ stop: () => { stops++; } }, { doc, win });
    if (type === 'visibilitychange') {
      doc.dispatchEvent(new Event(type));
      assert.equal(stops, 0, 'still visible: keeps recording');
      doc.visibilityState = 'hidden';
    }
    ({ doc, win })[target].dispatchEvent(new Event(type));
    assert.equal(stops, 1, type);
    dispose();
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('pagehide'));
    assert.equal(stops, 1, 'listeners removed');
  }
});

test('TC-118 T-009#AC-3 the page stops the recording on hide and keeps Play off while recording', async () => {
  const html = await buildHtml();
  assert.match(html, /visibilitychange/);
  assert.match(html, /"pagehide"/);
  assert.match(html, /\.disabled=!0/);
});
