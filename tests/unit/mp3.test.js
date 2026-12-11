// TC-215 (T-044#AC-1): encodeMp3 gives a valid 256 kbps CBR stereo MP3 at the audio's sample rate and length,
// with real (not silent) content, clipping out-of-range floats, and a RangeError for a bad sample rate.
// TC-216 (T-044#AC-2): encoding reports progress (rising, ending at 1) and yields to the page between batches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setInterval, clearInterval } from 'node:timers';
import { encodeMp3 } from '../../src/core/mp3.js';

const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const RATES = [44100, 48000, 32000];

// Walks MPEG-1 Layer III frames from the first sync word.
function frames(buf) {
  const b = new Uint8Array(buf);
  const out = [];
  let o = 0;
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) { // ID3v2
    o = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
  }
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff || (b[o + 1] & 0xfe) !== 0xfa) break; // sync, MPEG-1, layer III
    const bitrate = BITRATES[b[o + 2] >> 4];
    const sampleRate = RATES[(b[o + 2] >> 2) & 3];
    const padding = (b[o + 2] >> 1) & 1;
    const channels = (b[o + 3] >> 6) === 3 ? 1 : 2;
    const size = Math.floor((144 * bitrate * 1000) / sampleRate) + padding;
    out.push({ bitrate, sampleRate, channels, offset: o, size });
    o += size;
  }
  return out;
}

const tone = (n, f, rate, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / rate));

test('TC-215 T-044#AC-1 valid 256 kbps stereo frames at 48000 Hz, length within 0.2 s', async () => {
  const rate = 48000;
  const n = rate * 2;
  const buf = await encodeMp3({ left: tone(n, 440, rate), right: tone(n, 660, rate), sampleRate: rate });
  assert.ok(buf instanceof ArrayBuffer);
  const f = frames(buf);
  assert.ok(f.length > 10);
  assert.ok(f.every((x) => x.bitrate === 256 && x.sampleRate === 48000 && x.channels === 2));
  const last = f[f.length - 1];
  assert.ok(last.offset + last.size <= buf.byteLength);
  const seconds = (f.length * 1152) / rate;
  assert.ok(Math.abs(seconds - 2) <= 0.2, String(seconds));
});

test('TC-215 T-044#AC-1 content is not silent: a tone differs from silence in its frames', async () => {
  const rate = 48000;
  const n = rate;
  let seed = 1;
  const noise = () => Float32Array.from({ length: n }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.6);
  const loud = new Uint8Array(await encodeMp3({ left: noise(), right: noise(), sampleRate: rate }));
  const quiet = new Uint8Array(await encodeMp3({ left: new Float32Array(n), right: new Float32Array(n), sampleRate: rate }));
  const from = Math.floor(loud.length / 4);
  const to = Math.floor(loud.length / 2);
  let differ = 0;
  for (let i = from; i < to; i++) if (loud[i] !== quiet[i]) differ++;
  assert.ok(differ > 0.5 * (to - from), `${differ} of ${to - from}`);
});

test('TC-215 T-044#AC-1 out-of-range samples are clipped, not thrown', async () => {
  const rate = 48000;
  const wild = Float32Array.from({ length: 4800 }, (_, i) => (i % 2 ? 3 : -3));
  const buf = await encodeMp3({ left: wild, right: wild, sampleRate: rate });
  assert.ok(frames(buf).length > 0);
});

test('TC-215 T-044#AC-1 empty audio resolves; bad sample rate rejects with RangeError', async () => {
  const empty = await encodeMp3({ left: new Float32Array(0), right: new Float32Array(0), sampleRate: 48000 });
  assert.ok(empty instanceof ArrayBuffer);
  for (const sampleRate of [0, NaN, Infinity]) {
    await assert.rejects(encodeMp3({ left: new Float32Array(10), right: new Float32Array(10), sampleRate }), RangeError);
  }
});

test('TC-216 T-044#AC-2 progress rises to 1 and the page is yielded to between batches', async () => {
  const rate = 48000;
  const n = rate * 5;
  const seen = [];
  let ticks = 0;
  const timer = setInterval(() => { ticks++; }, 0);
  await encodeMp3({ left: tone(n, 300, rate), right: tone(n, 500, rate), sampleRate: rate }, (x) => seen.push(x));
  clearInterval(timer);
  assert.ok(seen.length >= 3, String(seen.length));
  assert.ok(seen.every((x, i) => x >= 0 && x <= 1 && (i === 0 || x >= seen[i - 1])));
  assert.equal(seen[seen.length - 1], 1);
  assert.ok(ticks > 0, 'timers ran during encoding');
});

test('TC-216 T-044#AC-2 an aborted signal stops encoding with an AbortError', async () => {
  const rate = 48000;
  const audio = { left: tone(rate * 3, 440, rate), right: tone(rate * 3, 440, rate), sampleRate: rate };
  const controller = new AbortController();
  await assert.rejects(encodeMp3(audio, () => controller.abort(), controller.signal), { name: 'AbortError' });
});
