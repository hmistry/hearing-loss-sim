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

// Parse MPEG audio frame headers (ArrayBuffer or Uint8Array). Skips an ID3v2 tag. No decoder needed.
export function parseMp3(buf) {
  const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
  const BR = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  let o = 0;
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) o = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
  const kbps = new Set();
  const rates = new Set();
  const modes = new Set();
  let frames = 0;
  let samples = 0;
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff || (b[o + 1] & 0xe0) !== 0xe0) { o++; continue; }
    const version = (b[o + 1] >> 3) & 3;
    const layer = (b[o + 1] >> 1) & 3;
    const br = BR[b[o + 2] >> 4];
    const sr = SR[version]?.[(b[o + 2] >> 2) & 3];
    if (layer !== 1 || !br || !sr) { o++; continue; }
    const pad = (b[o + 2] >> 1) & 1;
    const size = Math.floor((version === 3 ? 144 : 72) * br * 1000 / sr) + pad;
    if (size < 4) { o++; continue; }
    kbps.add(br);
    rates.add(sr);
    modes.add(b[o + 3] >> 6); // 3 = mono
    frames++;
    samples += version === 3 ? 1152 : 576;
    o += size;
  }
  const sampleRate = [...rates][0];
  return { frames, kbps: [...kbps], rates: [...rates], modes: [...modes], sampleRate, duration: samples / sampleRate };
}
