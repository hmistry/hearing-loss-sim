// Shared helpers for hearing-aid acceptance tests. Code under test is imported inside tests only.
import assert from 'node:assert/strict';
import { FS, BANDS, audio, flat, sine, noise, rmsDb, load } from '../simulation/audio-helpers.js';

export { FS, BANDS, audio, flat, sine, noise, rmsDb, load };
export const src = (p) => import(new URL(`../../../src/${p}`, import.meta.url).href);

const K = [-17, -17, -8, -3, 1, 1, -1, -2, -2, -2, -2];
// Hand-computed NAL-R per the tech spec (api_design, aid.js).
export function nalr(H) {
  if (H.every((h) => h <= 20)) return H.map(() => 0);
  const X = 0.05 * (H[2] + H[4] + H[6]);
  return H.map((h, i) => (h <= 0 ? 0 : Math.min(50, Math.max(0, X + 0.31 * h + K[i]))));
}
export function assertClose(actual, expected, tol, label = '') {
  assert.equal(actual.length, expected.length, `${label} length`);
  for (let i = 0; i < expected.length; i++) {
    assert.ok(Math.abs(actual[i] - expected[i]) <= tol, `${label}[${i}] ${actual[i]} != ${expected[i]}`);
  }
}
export const aidOf = (gains, ratio = 1) => ({ left: { gains: [...gains], ratio }, right: { gains: [...gains], ratio } });

// Tone at a band centre with RMS level in dB SPL (0 dBFS RMS = 100 dB SPL).
export const toneSpl = (band, spl, n = FS) => audio(sine(BANDS[band], Math.SQRT2 * 10 ** ((spl - 100) / 20), n));
// Gain in dB between input and output tones, away from the first and last 250 ms.
export const gainDb = (input, output, ch = 'left') =>
  rmsDb(output[ch], FS / 4, output[ch].length - FS / 4) - rmsDb(input[ch], FS / 4, input[ch].length - FS / 4);

export async function aidSettings(profile, patch = {}) {
  const state = await load.state();
  let s = state.selectProfile(state.initialSettings(), profile);
  s = state.setAidEnabled(s, true);
  return { ...s, ...patch };
}
export function expectedAid(gain, spl, ratio) {
  return Math.min(50, Math.max(0, gain + (65 - Math.max(spl, 50)) * (1 - 1 / ratio)));
}
export { assert };
