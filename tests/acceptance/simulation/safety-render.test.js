// TC-017 TC-019 TC-032 TC-038 TC-039 TC-041 TC-042 TC-044 TC-045
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { FS, audio, clone, flat, sine, noise, rmsDb, assertSafe, assertSame, load } from './audio-helpers.js';

const square = (n, amp = 1) => Float32Array.from({ length: n }, (_, i) => (i % 48 < 24 ? amp : -amp));
function dirty(n) {
  const x = noise(n, 4);
  for (let i = 0; i < n; i += 97) x[i] = [NaN, Infinity, -Infinity, 1e30][(i / 97) % 4];
  return x;
}
async function settings(patch = {}) {
  const { initialSettings } = await load.state();
  return { ...initialSettings(), ...patch };
}

test('TC-017 original and loss stay within safe limits with hostile input and max settings', async () => {
  const { render } = await load.render();
  const inputs = { square: audio(square(FS, 1)), huge: audio(noise(FS, 50)), dirty: audio(dirty(FS)) };
  for (const T of [-10, 0, 120]) {
    const s = await settings({ scene: 80, ears: { left: flat(T), right: flat(T) } });
    for (const [name, input] of Object.entries(inputs)) {
      for (const mode of ['original', 'loss']) assertSafe(render(input, s, mode), `${name} ${mode} T=${T}`);
    }
  }
});

test('TC-019 NaN, Infinity, empty and shorter-than-frame audio yield safe output', async () => {
  const { render } = await load.render();
  const s = await settings({ scene: 80 });
  const inputs = [
    audio(new Float32Array(FS).fill(NaN)),
    audio(new Float32Array(FS).fill(Infinity)),
    audio(new Float32Array(0)),
    audio(Float32Array.of(1)),
    audio(square(100)),
    audio(dirty(2047)),
  ];
  for (const input of inputs) {
    for (const mode of ['original', 'loss']) {
      const out = render(input, s, mode);
      assert.equal(out.left.length, input.left.length);
      assert.equal(out.right.length, input.right.length);
      assertSafe(out, `${mode} n=${input.left.length}`);
    }
  }
});

test('TC-032 a 30 s clip renders in at most 5 s', async () => {
  const { render } = await load.render();
  const input = audio(noise(30 * FS, 0.2, 1), noise(30 * FS, 0.2, 2));
  const s = await settings();
  const start = performance.now();
  const out = render(input, s, 'loss');
  const ms = performance.now() - start;
  assert.equal(out.left.length, input.left.length);
  assert.ok(ms <= 5000, `${ms} ms`);
});

test('TC-038 limit bounds peak and every 6000-sample window, incl. NaN, full-scale, sub-window', async () => {
  const { limit } = await load.safety();
  for (const x of [dirty(FS), square(FS), sine(1000, 1, FS), square(3000), dirty(500)]) {
    const out = limit(audio(x));
    assert.equal(out.left.length, x.length);
    assertSafe(out);
  }
});

test('TC-039 limit edge input: empty, boundary lengths, late bursts, one loud channel', async () => {
  const { limit } = await load.safety();
  for (const n of [0, 1, 5999, 6000, 6001]) {
    const out = limit(audio(square(n)));
    assert.equal(out.left.length, n);
    assertSafe(out, `n=${n}`);
  }
  const burst = new Float32Array(FS);
  burst.set(square(3000), FS - 3000);
  assertSafe(limit(audio(burst)), 'burst at end');
  const spike = new Float32Array(FS);
  spike[0] = 100;
  spike[FS - 1] = -Infinity;
  assertSafe(limit(audio(spike)), 'spikes');
  const input = audio(square(FS), sine(1000, 0.1, FS));
  const before = clone(input);
  assertSafe(limit(input), 'one loud channel');
  assertSame(input.left, before.left, 0, 'input mutated');
});

test('TC-041 limit leaves quiet audio unchanged', async () => {
  const { limit } = await load.safety();
  const input = audio(sine(1000, 0.1, FS), noise(FS, 0.2));
  const out = limit(input);
  assertSame(out.left, input.left);
  assertSame(out.right, input.right);
});

test('TC-042 limit edge: silence, empty, short, just under the limit, quiet with NaN', async () => {
  const { limit } = await load.safety();
  // sine of amplitude 0.43 is about -10.3 dBFS RMS
  for (const x of [new Float32Array(FS), new Float32Array(0), Float32Array.of(0.1), sine(1000, 0.43, FS)]) {
    assertSame(limit(audio(x)).left, x);
  }
  const x = sine(1000, 0.1, FS);
  x[100] = NaN;
  const want = x.slice();
  want[100] = 0;
  assertSame(limit(audio(x)).left, want);
});

test('TC-044 render original and loss are scene-scaled and limited; input not mutated', async () => {
  const { render, MAKEUP_DB } = await load.render();
  const input = audio(sine(1000, 0.2, 2 * FS));
  const before = clone(input);
  for (const scene of [50, 65, 80]) {
    const s = await settings({ scene });
    const original = render(input, s, 'original');
    // Scene level plus the fixed makeup; the window-RMS stage caps loud results at about -10 dBFS.
    const wantDb = scene - 100 + MAKEUP_DB;
    const gotDb = rmsDb(original.left);
    if (wantDb <= -11) assert.ok(Math.abs(gotDb - wantDb) <= 0.5, `${scene}: ${gotDb} want ${wantDb}`);
    else assert.ok(gotDb <= -9.9 && gotDb >= -13, `${scene}: ${gotDb} capped near -10`);
    assertSafe(original);
    const loss = render(input, s, 'loss');
    assert.equal(loss.left.length, input.left.length);
    assertSafe(loss);
    // default 'age' profile has 15 dB HL at 1 kHz, so loss is quieter than the scaled original
    // When the original hits the RMS cap, the loss render is capped too, so only require not louder.
    if (wantDb <= -11) assert.ok(rmsDb(loss.left) < rmsDb(original.left) - 3);
    else assert.ok(rmsDb(loss.left) <= rmsDb(original.left) + 0.1);
    const none = await settings({ scene, ears: { left: flat(0), right: flat(0) } });
    assertSame(render(input, none, 'loss').left, original.left, 1e-6, 'no loss equals original');
  }
  assertSame(input.left, before.left, 0, 'input mutated');
  assertSame(input.right, before.right, 0, 'input mutated');
});

test('TC-045 render edge: silence, full scale, NaN input, invalid mode', async () => {
  const { render } = await load.render();
  const s = await settings({ scene: 80 });
  for (const mode of ['original', 'loss']) {
    const silent = render(audio(new Float32Array(FS)), s, mode);
    assertSame(silent.left, new Float32Array(FS), 0, 'silence stays silent');
    const input = audio(dirty(FS), square(FS));
    const before = clone(input);
    assertSafe(render(input, s, mode), mode);
    assertSame(input.left, before.left, 0, 'input mutated');
    assertSame(input.right, before.right, 0, 'input mutated');
  }
  assert.throws(() => render(audio(sine(1000, 0.1)), s, 'bogus'), RangeError);
});
