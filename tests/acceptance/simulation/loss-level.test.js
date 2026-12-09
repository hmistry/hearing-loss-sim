// TC-010 TC-011 TC-012 TC-013 TC-014 TC-034 TC-036
import test from 'node:test';
import assert from 'node:assert/strict';
import { FS, audio, clone, flat, sine, toneAt, levelHL, rmsDb, assertSame, load, BANDS } from './audio-helpers.js';

async function checkFormula(thresholds, fractions) {
  const { simulateLoss } = await load.loss();
  const bad = [];
  for (let b = 0; b < BANDS.length; b++) {
    for (const T of thresholds) {
      for (const f of fractions) {
        const L = T + (100 - T) * f;
        const input = toneAt(b, L);
        const out = simulateLoss(input, { left: flat(T), right: flat(T) });
        assert.equal(out.left.length, input.left.length);
        const want = ((L - T) * 100) / (100 - T);
        for (const ch of ['left', 'right']) {
          const got = levelHL(out[ch], b);
          if (!(Math.abs(got - want) <= 5)) bad.push(`${BANDS[b]} Hz T=${T} L=${L} ${ch}: ${got} want ${want}`);
        }
      }
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
}

test('TC-010 output level matches the FR-5 formula within 5 dB for T 20..90', async () => {
  await checkFormula([20, 30, 40, 50, 60, 70, 80, 90], [0.25, 0.5, 0.9]);
});

test('TC-034 simulateLoss follows lossOutputHL within 5 dB for T 5..90 at all bands', async () => {
  await checkFormula([5, 15, 35, 55, 75, 85, 90], [0.4, 0.75]);
});

test('TC-011 a tone at or below T comes out at or below 5 dB HL', async () => {
  const { simulateLoss } = await load.loss();
  for (let b = 0; b < BANDS.length; b++) {
    for (const T of [20, 50, 90]) {
      for (const L of [T, T - 10]) {
        const out = simulateLoss(toneAt(b, L), { left: flat(T), right: flat(T) });
        assert.ok(levelHL(out.left, b) <= 5, `${BANDS[b]} Hz T=${T} L=${L}: ${levelHL(out.left, b)}`);
        assert.ok(levelHL(out.right, b) <= 5);
      }
    }
  }
});

test('TC-012 T<=0 or L>=100 leaves the level within 1 dB', async () => {
  const { simulateLoss } = await load.loss();
  const cases = [[0, 30], [-10, 30], [0, 70], [20, 100], [60, 100], [90, 105]];
  for (let b = 0; b < BANDS.length; b++) {
    for (const [T, L] of cases) {
      const out = simulateLoss(toneAt(b, L), { left: flat(T), right: flat(T) });
      for (const ch of ['left', 'right']) {
        assert.ok(Math.abs(levelHL(out[ch], b) - L) <= 1, `${BANDS[b]} Hz T=${T} L=${L}: ${levelHL(out[ch], b)}`);
      }
    }
  }
});

test('TC-013 ears are independent and T above 90 behaves as 90', async () => {
  const { simulateLoss } = await load.loss();
  const input = toneAt(4, 80);
  const before = clone(input);
  const out = simulateLoss(input, { left: flat(60), right: flat(0) });
  assert.ok(Math.abs(levelHL(out.left, 4) - 50) <= 5);
  assertSame(out.right, input.right, 1e-6, 'right ear with no loss');
  const swapped = simulateLoss(input, { left: flat(0), right: flat(60) });
  assertSame(swapped.right, out.left, 1e-6, 'swapped ears');
  const loud = toneAt(4, 96);
  const at90 = simulateLoss(loud, { left: flat(90), right: flat(90) });
  for (const T of [95, 120]) {
    const above = simulateLoss(loud, { left: flat(T), right: flat(T) });
    assertSame(above.left, at90.left, 1e-6, `T=${T}`);
    assertSame(above.right, at90.right, 1e-6, `T=${T}`);
  }
  assertSame(input.left, before.left, 0, 'input mutated');
});

test('TC-014 scaleToScene reaches 50, 65, 80 SPL with one gain and at most 40 dB boost', async () => {
  const { scaleToScene } = await load.level();
  const input = audio(sine(1000, 0.1, 2 * FS));
  for (const spl of [50, 65, 80]) {
    const out = scaleToScene(input, spl);
    const gain = out.left[12] / input.left[12];
    for (const ch of ['left', 'right']) {
      assert.ok(Math.abs(rmsDb(out[ch]) - (spl - 100)) <= 0.5, `${spl}: ${rmsDb(out[ch])}`);
      assertSame(out[ch], input[ch].map((v) => v * gain), 1e-6, 'one gain');
    }
  }
  const faint = audio(sine(1000, 1e-5, 2 * FS));
  const out = scaleToScene(faint, 80);
  assert.ok(Math.abs(rmsDb(out.left) - rmsDb(faint.left) - 40) <= 0.1, 'boost capped at 40 dB');
});

test('TC-036 one gain for both channels reaches spl-100 dBFS gated RMS; input unchanged', async () => {
  const { scaleToScene } = await load.level();
  // 2 s of tone then 8 s of silence: the silence is gated out.
  const x = new Float32Array(10 * FS);
  x.set(sine(1000, 0.05, 2 * FS));
  const gated = audio(x);
  const before = clone(gated);
  const out = scaleToScene(gated, 65);
  assert.ok(Math.abs(rmsDb(out.left, 0, 2 * FS) + 35) <= 1.5, `${rmsDb(out.left, 0, 2 * FS)}`);
  assertSame(gated.left, before.left, 0, 'input mutated');
  const uneven = audio(sine(1000, 0.1, 2 * FS), sine(1000, 0.01, 2 * FS));
  const scaled = scaleToScene(uneven, 65);
  assert.ok(Math.abs(scaled.left[12] / uneven.left[12] - scaled.right[12] / uneven.right[12]) <= 1e-4);
});
