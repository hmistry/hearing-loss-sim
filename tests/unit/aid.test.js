// T-012 unit tests. TC-091 (AC-1), TC-093 (AC-1 edge), TC-094 (AC-2), TC-096 (AC-2 edge),
// TC-097 (AC-3), TC-099 (AC-3 edge).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, PRESETS } from '../../src/dsp/constants.js';
import { nalrGains, applyAid } from '../../src/dsp/aid.js';
import { scaleToScene } from '../../src/dsp/level.js';
import { simulateLoss } from '../../src/dsp/loss.js';
import { limit } from '../../src/dsp/safety.js';
import { render } from '../../src/dsp/render.js';
import { assertSameAudio, makeup } from './helpers/same-audio.js';

const FS = 48000;
const K = [-17, -17, -8, -3, 1, 1, -1, -2, -2, -2, -2];
const flat = (v) => new Array(11).fill(v);
const audio = (left, right = Float32Array.from(left)) => ({ left, right, sampleRate: FS });
const sine = (hz, amp, n = FS) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / FS));
const toneSpl = (band, spl, n = FS) => audio(sine(BANDS[band], Math.SQRT2 * 10 ** ((spl - 100) / 20), n));
const rmsDb = (x, from = 0, to = x.length) => {
  let p = 0;
  for (let i = from; i < to; i++) p += x[i] * x[i];
  return 10 * Math.log10(p / (to - from));
};
const gainDb = (a, b, ch = 'left') => rmsDb(b[ch], FS / 4, b[ch].length - FS / 4) - rmsDb(a[ch], FS / 4, a[ch].length - FS / 4);
const aidOf = (gains, ratio = 1) => ({ left: { gains: [...gains], ratio }, right: { gains: [...gains], ratio } });
const expected = (G, spl, ratio) => (G <= 0 ? 0 : Math.min(50, Math.max(0, G + (65 - Math.max(spl, 50)) * (1 - 1 / ratio))));
const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const maxDiff = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
const nalr = (H) => {
  if (H.every((h) => h <= 20)) return flat(0);
  const X = 0.05 * (H[2] + H[4] + H[6]);
  return H.map((h, i) => (h <= 0 ? 0 : Math.min(50, Math.max(0, X + 0.31 * h + K[i]))));
};

test('TC-091 T-012#AC-1 nalrGains follows the formula for hand-computed audiograms', () => {
  // Hand value: age, X = 0.05*(10+15+30) = 2.75; 125 Hz: 2.75 + 3.1 - 17 < 0 -> 0; 4 kHz: 2.75 + 17.05 - 2 = 17.8.
  const age = nalrGains(PRESETS.age);
  assert.equal(age[0], 0);
  assert.ok(Math.abs(age[8] - 17.8) < 1e-9);
  for (const H of Object.values(PRESETS)) assert.deepEqual(nalrGains(H), nalr(H));
  const H = [...PRESETS.moderate];
  const before = [...H];
  nalrGains(H);
  assert.deepEqual(H, before, 'input not mutated');
});

test('TC-091 T-012#AC-1 clamp 0..50; normal ears and ears with every threshold <= 20 get 0', () => {
  assert.ok(nalrGains(flat(120)).every((g) => g >= 0 && g <= 50));
  assert.ok(nalrGains(flat(120)).includes(50));
  assert.deepEqual(nalrGains(flat(0)), flat(0));
  assert.deepEqual(nalrGains(flat(20)), flat(0));
  assert.deepEqual(nalrGains(flat(-10)), flat(0));
  const g = nalrGains([0, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40]);
  assert.equal(g[0], 0, 'a band at 0 dB HL gets 0 while others are fitted');
  assert.ok(g[1] > 0);
  assert.ok(nalrGains([20, 20, 20, 20, 25, 20, 20, 20, 20, 20, 20]).some((v) => v > 0), 'one band above 20 fits the ear');
});

test('TC-093 T-012#AC-1 edge: 125 and 8000 Hz reuse constants, boundaries, invalid input throws', () => {
  const g = nalrGains(flat(40));
  assert.ok(Math.abs(g[0] - g[1]) < 1e-9);
  assert.ok(Math.abs(g[10] - g[9]) < 1e-9);
  for (const T of [-10, 0, 20, 21, 120]) assert.deepEqual(nalrGains(flat(T)), nalr(flat(T)), `flat ${T}`);
  for (const bad of [[], [1, 2, 3], flat(0).slice(0, 10), [...flat(0), 0], null, undefined, 'abc', {}, [...flat(0).slice(1), NaN]]) {
    assert.throws(() => nalrGains(bad), RangeError, String(bad));
  }
});

test('TC-094 T-012#AC-2 applyAid on a band-centre tone follows the compression formula within 2 dB', () => {
  const bad = [];
  for (const band of [0, 4, 6, 10]) {
    for (const [G, ratio] of [[20, 1], [20, 2], [30, 3], [10, 2]]) {
      for (const spl of [40, 50, 65, 80]) {
        const input = toneSpl(band, spl);
        const out = applyAid(input, aidOf(flat(G), ratio));
        assert.equal(out.left.length, input.left.length);
        const got = gainDb(input, out);
        const want = expected(G, spl, ratio);
        if (!(Math.abs(got - want) <= 2)) bad.push(`${BANDS[band]} Hz G=${G} r=${ratio} L=${spl}: ${got} want ${want}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('TC-094 T-012#AC-2 the ears are independent', () => {
  const input = toneSpl(4, 40);
  const out = applyAid(input, { left: { gains: flat(20), ratio: 1 }, right: { gains: flat(20), ratio: 3 } });
  assert.ok(Math.abs(gainDb(input, out, 'left') - expected(20, 40, 1)) <= 2);
  assert.ok(Math.abs(gainDb(input, out, 'right') - expected(20, 40, 3)) <= 2);
});

test('TC-096 T-012#AC-2 edge: G=0 is 0 dB, cap 50 dB, silence silent, input intact, bad arguments throw', () => {
  const input = toneSpl(4, 50);
  const copy = { left: input.left.slice(), right: input.right.slice() };
  const out = applyAid(input, aidOf(flat(0), 3));
  assert.ok(Math.abs(gainDb(input, out)) <= 0.5, 'G = 0 gives 0 dB even with compression');
  assertSameAudio(input.left, copy.left, 'input left');
  assertSameAudio(input.right, copy.right, 'input right');
  const quiet = toneSpl(4, 30);
  assert.ok(gainDb(quiet, applyAid(quiet, aidOf(flat(50), 3))) <= 52, 'never above 50 dB');
  const silent = applyAid(audio(new Float32Array(FS)), aidOf(flat(40), 2));
  assert.ok(silent.left.every((v) => v === 0) && silent.right.every((v) => v === 0));
  const short = applyAid(audio(new Float32Array(0)), aidOf(flat(40), 2));
  assert.equal(short.left.length, 0);
  for (const bad of [
    aidOf(flat(10).slice(0, 5)), aidOf(flat(10), 0), aidOf(flat(10), 4), aidOf(flat(10), NaN),
    aidOf([...flat(10).slice(1), NaN]), { left: aidOf(flat(1)).left }, null,
  ]) assert.throws(() => applyAid(input, bad), RangeError);
});

const settings = (profile, scene = 65) => {
  const ears = { left: PRESETS[profile], right: PRESETS[profile] };
  const fit = { gains: nalrGains(PRESETS[profile]), ratio: 2 };
  return { scene, ears, aid: { enabled: true, left: fit, right: { ...fit } } };
};
const voiceLike = () => audio(Float32Array.from({ length: FS }, (_, i) => 0.05 * Math.sin((2 * Math.PI * 500 * i) / FS) * (1 + Math.sin(i / 3000))));

test('TC-097 T-012#AC-3 aided is scene scaling, aid, loss, limit; other modes ignore the aid', () => {
  const input = voiceLike();
  const s = settings('moderate');
  const want = limit(makeup(simulateLoss(applyAid(scaleToScene(input, s.scene), s.aid), s.ears)));
  const got = render(input, s, 'aided');
  assert.ok(maxDiff(got.left, want.left) < 1e-6 && maxDiff(got.right, want.right) < 1e-6);
  const off = { ...s, aid: { ...s.aid, enabled: false } };
  assertSameAudio(render(input, s, 'loss'), render(input, off, 'loss'), 'loss');
  assertSameAudio(render(input, s, 'original'), render(input, off, 'original'), 'original');
  assert.ok(rmsDb(got.left) > rmsDb(render(input, s, 'loss').left) + 1, 'the aid makes the loss output louder');
  assert.throws(() => render(input, s, 'bogus'), RangeError);
});

test('TC-099 T-012#AC-3 edge: normal ears equal loss, silence and tiny input are safe, progress is 0..1', () => {
  const input = voiceLike();
  const s = settings('normal');
  assertSameAudio(render(input, s, 'aided'), render(input, s, 'loss'), 'aided');
  const silent = render(audio(new Float32Array(FS)), settings('severe'), 'aided');
  assert.ok(silent.left.every((v) => v === 0) && silent.right.every((v) => v === 0));
  for (const n of [0, 1, 100, 2047]) {
    const o = render(audio(new Float32Array(n).fill(0.5)), settings('severe', 80), 'aided');
    assert.equal(o.left.length, n);
    assert.ok(peak(o.left) <= 0.891 && Array.from(o.left).every(Number.isFinite));
  }
  const fractions = [];
  render(input, settings('moderate'), 'aided', (f) => fractions.push(f));
  assert.equal(fractions[0], 0);
  assert.equal(fractions.at(-1), 1);
  assert.ok(fractions.every((f, i) => f >= 0 && f <= 1 && (i === 0 || f >= fractions[i - 1])), 'monotonic in 0..1');
  const max = { gains: flat(50), ratio: 3 };
  const loud = render(Object.assign(voiceLike(), {}), { ...settings('severe', 80), aid: { enabled: true, left: max, right: max } }, 'aided');
  assert.ok(peak(loud.left) <= 0.891 && peak(loud.right) <= 0.891, 'maximum gain stays limited');
});
