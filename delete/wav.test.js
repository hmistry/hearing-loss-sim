// TC-106 (T-014#AC-1): encodeWav writes a 16-bit stereo PCM WAV of the render output, with clamping,
// interleaving and a correct RIFF header for empty and odd-length audio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav } from '../../src/core/wav.js';

function decode(buf) {
  const v = new DataView(buf);
  const tag = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  const out = { riff: tag(0), riffSize: v.getUint32(4, true), wave: tag(8) };
  let o = 12;
  while (o + 8 <= v.byteLength) {
    const name = tag(o);
    const size = v.getUint32(o + 4, true);
    if (name === 'fmt ') {
      out.format = v.getUint16(o + 8, true);
      out.channels = v.getUint16(o + 10, true);
      out.sampleRate = v.getUint32(o + 12, true);
      out.byteRate = v.getUint32(o + 16, true);
      out.blockAlign = v.getUint16(o + 20, true);
      out.bits = v.getUint16(o + 22, true);
    } else if (name === 'data') {
      out.dataSize = size;
      out.samples = [];
      for (let i = 0; i < size / 2; i++) out.samples.push(v.getInt16(o + 8 + i * 2, true));
    }
    o += 8 + size + (size % 2);
  }
  return out;
}

test('TC-106 header is 16-bit PCM stereo with the sample rate and sizes', () => {
  const left = new Float32Array([0, 0.5, -0.5]);
  const right = new Float32Array([0.25, -0.25, 0]);
  const buf = encodeWav({ left, right, sampleRate: 48000 });
  assert.ok(buf instanceof ArrayBuffer);
  assert.equal(buf.byteLength, 44 + 3 * 4);
  const w = decode(buf);
  assert.equal(w.riff, 'RIFF');
  assert.equal(w.wave, 'WAVE');
  assert.equal(w.riffSize, buf.byteLength - 8);
  assert.equal(w.format, 1);
  assert.equal(w.channels, 2);
  assert.equal(w.sampleRate, 48000);
  assert.equal(w.byteRate, 48000 * 2 * 2);
  assert.equal(w.blockAlign, 4);
  assert.equal(w.bits, 16);
  assert.equal(w.dataSize, 12);
});

test('TC-106 samples are interleaved left then right, scaled by 32768', () => {
  const left = new Float32Array([0.5, -0.5]);
  const right = new Float32Array([0.25, 0]);
  const w = decode(encodeWav({ left, right, sampleRate: 44100 }));
  assert.equal(w.sampleRate, 44100);
  assert.deepEqual(w.samples, [16384, 8192, -16384, 0]);
});

test('TC-106 clipping: values beyond full scale clamp to int16 limits', () => {
  const left = new Float32Array([1.5, -1.5, 1, -1]);
  const right = new Float32Array([2, -2, 0.99999, 0]);
  const w = decode(encodeWav({ left, right, sampleRate: 48000 }));
  // Frames: (1.5, 2), (-1.5, -2), (1, 0.99999), (-1, 0)
  assert.deepEqual(w.samples, [32767, 32767, -32768, -32768, 32767, 32767, -32768, 0]);
});

test('TC-106 empty audio gives a valid header with no data', () => {
  const buf = encodeWav({ left: new Float32Array(0), right: new Float32Array(0), sampleRate: 48000 });
  assert.equal(buf.byteLength, 44);
  const w = decode(buf);
  assert.equal(w.dataSize, 0);
  assert.equal(w.riffSize, 36);
  assert.deepEqual(w.samples, []);
});

test('TC-106 odd-length input keeps every frame and the header matches the data size', () => {
  const left = new Float32Array([0.1, 0.2, 0.3, 0.4, 0.5]);
  const right = new Float32Array([-0.1, -0.2, -0.3, -0.4, -0.5]);
  const buf = encodeWav({ left, right, sampleRate: 48000 });
  assert.equal(buf.byteLength, 44 + 5 * 4);
  const w = decode(buf);
  assert.equal(w.dataSize, 20);
  assert.equal(w.samples.length, 10);
  assert.equal(w.samples[8], Math.round(0.5 * 32768));
  assert.equal(w.samples[9], Math.round(-0.5 * 32768));
});

test('TC-106 sample rate defaults are not guessed: sampleRate is written as given', () => {
  const w = decode(encodeWav({ left: new Float32Array([0]), right: new Float32Array([0]), sampleRate: 22050 }));
  assert.equal(w.sampleRate, 22050);
  assert.equal(w.byteRate, 22050 * 4);
});
