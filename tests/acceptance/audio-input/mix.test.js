// TC-192 (T-038#AC-1): mixBabble puts the summed talkers 20/15/10/5 dB below the unchanged voice
import test from 'node:test';
import assert from 'node:assert/strict';

const FS = 48000;
const src = (p) => import(new URL(`../../../src/${p}`, import.meta.url).href);

function noise(n, amp, seed) {
  let s = seed;
  return Float32Array.from({ length: n }, () => {
    s = (s * 48271) % 2147483647;
    return amp * ((s / 2147483647) * 2 - 1);
  });
}
const audio = (x) => ({ left: x, right: Float32Array.from(x), sampleRate: FS });

// Gated RMS per the tech spec: 400 ms back-to-back blocks, drop those 30 dB below the loudest.
function gatedDb(left, right) {
  const blocks = [];
  for (let from = 0; from + 19200 <= left.length; from += 19200) {
    let p = 0;
    for (let k = from; k < from + 19200; k++) p += left[k] ** 2 + right[k] ** 2;
    blocks.push(p / 38400);
  }
  const floor = Math.max(...blocks) / 1000;
  const kept = blocks.filter((p) => p >= floor);
  return 10 * Math.log10(kept.reduce((a, p) => a + p, 0) / kept.length);
}

test('TC-192 mixed at 20/15/10/5 dB the babble sits that far below the unchanged voice', async () => {
  const { mixBabble } = await src('dsp/mix.js');
  const n = 4 * FS;
  // voice with a silent second, so gated and ungated levels differ
  const voice = audio(noise(n, 0.1, 2).map((v, i) => (i >= FS && i < 2 * FS ? 0 : v)));
  const talkers = [11, 12, 13, 14].map((seed, i) => audio(noise(n + FS * (i + 1), 0.02 * (i + 1), seed)));
  const sum = Float32Array.from({ length: n }, (_, k) => talkers.reduce((a, t) => a + t.left[k], 0));
  const before = voice.left.slice();
  for (const snr of [20, 15, 10, 5]) {
    const out = mixBabble(voice, talkers, snr);
    assert.equal(out.sampleRate, FS);
    assert.equal(out.left.length, n);
    assert.equal(out.right.length, n);
    const left = out.left.map((v, k) => v - voice.left[k]);
    const right = out.right.map((v, k) => v - voice.right[k]);
    const got = gatedDb(voice.left, voice.right) - gatedDb(left, right);
    assert.ok(Math.abs(got - snr) <= 0.1, `snr ${snr}: ${got}`);
    // one gain for the summed talkers
    let ls = 0;
    let ss = 0;
    for (let k = 0; k < n; k++) {
      ls += left[k] * sum[k];
      ss += sum[k] * sum[k];
    }
    const gain = ls / ss;
    assert.ok(gain > 0);
    for (let k = 0; k < n; k++) assert.ok(Math.abs(left[k] - gain * sum[k]) < 1e-5, `sample ${k}`);
  }
  assert.deepEqual(voice.left, before, 'voice not mutated');
});
