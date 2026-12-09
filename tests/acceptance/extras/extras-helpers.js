// Shared helpers for extras acceptance tests. Code under test is imported inside tests only.
import assert from 'node:assert/strict';
import { FS, BANDS, audio, flat, sine, noise, rmsDb, load } from '../simulation/audio-helpers.js';

export { assert, FS, BANDS, audio, flat, sine, noise, rmsDb, load };
export const src = (p) => import(new URL(`../../../src/${p}`, import.meta.url).href);

// Power (dBFS RMS equivalent) of one frequency over a channel, away from the first and last 250 ms.
export function toneDb(x, freq, from = FS / 4, to = x.length - FS / 4) {
  let re = 0;
  let im = 0;
  for (let i = from; i < to; i++) {
    const w = (2 * Math.PI * freq * i) / FS;
    re += x[i] * Math.cos(w);
    im += x[i] * Math.sin(w);
  }
  const amp = (2 * Math.hypot(re, im)) / (to - from); // peak amplitude
  return 20 * Math.log10(amp + 1e-12);
}
export function peakDb(x) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  return 20 * Math.log10(m + 1e-12);
}

// Quiet broadband source, 2 s.
export const source = (amp = 0.05) => audio(noise(FS * 2, amp, 7), noise(FS * 2, amp, 11));

export async function settingsWith(profile, tinnitus, aid = false) {
  const state = await load.state();
  let s = state.selectProfile(state.initialSettings(), profile);
  if (aid) s = state.setAidEnabled(s, true);
  return { ...s, tinnitus: { enabled: true, freq: 4000, levelDb: -40, ear: 'both', ...tinnitus } };
}

// Decode a 16-bit PCM stereo WAV (ArrayBuffer or Uint8Array).
export function decodeWav(buf) {
  const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  assert.equal(tag(0), 'RIFF');
  assert.equal(tag(8), 'WAVE');
  let o = 12;
  let fmt = null;
  while (o + 8 <= v.byteLength) {
    const name = tag(o);
    const size = v.getUint32(o + 4, true);
    if (name === 'fmt ') {
      fmt = { format: v.getUint16(o + 8, true), channels: v.getUint16(o + 10, true),
        sampleRate: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) };
    } else if (name === 'data') {
      assert.ok(fmt, 'fmt chunk before data');
      const n = size / 4;
      const left = new Float32Array(n);
      const right = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        left[i] = v.getInt16(o + 8 + i * 4, true) / 32768;
        right[i] = v.getInt16(o + 10 + i * 4, true) / 32768;
      }
      return { ...fmt, left, right };
    }
    o += 8 + size + (size % 2);
  }
  throw new Error('no data chunk');
}
