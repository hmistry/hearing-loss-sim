// TC-025 TC-026 TC-028 TC-092 TC-093 TC-095 TC-096 TC-098 TC-099 TC-101 TC-102 TC-125 TC-126
import test from 'node:test';
import {
  assert, BANDS, FS, audio, flat, sine, noise, rmsDb, load, src, nalr, assertClose, aidOf, toneSpl, gainDb,
  aidSettings, expectedAid,
} from './aid-helpers.js';
import { assertSafe, assertSame } from '../simulation/audio-helpers.js';

const AUDIOGRAMS = {
  mild: [10, 10, 15, 20, 25, 25, 30, 35, 40, 40, 45],
  moderate: [30, 35, 40, 45, 50, 50, 55, 60, 65, 70, 70],
  severe: [60, 65, 70, 75, 80, 80, 85, 90, 95, 100, 100],
  sloping: [0, 5, 20, 30, 40, 50, 60, 70, 80, 90, 120],
  mixed: [-10, 0, 25, 15, 20, 30, 20, 0, 45, 5, 60],
};

async function nalrCases() {
  const { nalrGains } = await src('dsp/aid.js');
  const { PRESETS } = await load.render().then(() => src('dsp/constants.js'));
  for (const [name, H] of [...Object.entries(AUDIOGRAMS), ...Object.entries(PRESETS)]) {
    const before = [...H];
    const got = nalrGains(H);
    assertClose(got, nalr(H), 1e-6, name);
    assert.deepEqual(H, before, `${name} input not mutated`);
    for (const g of got) assert.ok(g >= 0 && g <= 50, `${name} gain ${g} in 0..50`);
  }
  // Clamp at 50: very high thresholds (hand value above 50) give exactly 50.
  assert.ok(nalrGains(flat(120)).includes(50));
  assert.ok(nalr(flat(120)).every((g) => g === 50 || g < 50));
  // Normal ears and ears with all thresholds <= 20 get 0 everywhere.
  assert.deepEqual(nalrGains(flat(0)), flat(0));
  assert.deepEqual(nalrGains(flat(20)), flat(0));
  assert.deepEqual(nalrGains(flat(-10)), flat(0));
  // A band with H <= 0 gets 0 while others are fitted.
  const g = nalrGains([0, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40]);
  assert.equal(g[0], 0);
  assert.ok(g[1] > 0);
  // One band above 20 makes the ear non-normal.
  assert.ok(nalrGains([20, 20, 20, 20, 25, 20, 20, 20, 20, 20, 20]).some((v) => v > 0));
}

test('TC-026 nalrGains matches hand-computed values; clamps 0..50; normal ear gets 0', nalrCases);
test('TC-092 nalrGains follows the formula, clamps 0..50 and gives normal ears 0 (T-012#AC-1)', nalrCases);

test('TC-093 nalrGains edge and invalid input: bounds, constants for 125/8000 Hz, RangeError (T-012#AC-1)', async () => {
  const { nalrGains } = await src('dsp/aid.js');
  // 125 Hz uses the 250 Hz constant (-17) and 8000 Hz the 6000 Hz constant (-2).
  const H = flat(40);
  const g = nalrGains(H);
  assert.ok(Math.abs(g[0] - g[1]) < 1e-9);
  assert.ok(Math.abs(g[10] - g[9]) < 1e-9);
  assertClose(g, nalr(H), 1e-6);
  // Extremes of the legal range.
  for (const T of [-10, 0, 20, 21, 120]) assertClose(nalrGains(flat(T)), nalr(flat(T)), 1e-6, `flat ${T}`);
  for (const bad of [[], [1, 2, 3], flat(0).slice(0, 10), [...flat(0), 0], null, undefined, 'abc', {}]) {
    assert.throws(() => nalrGains(bad), RangeError, JSON.stringify(bad));
  }
});

async function applyAidCases() {
  const { applyAid } = await src('dsp/aid.js');
  const bad = [];
  for (const band of [0, 4, 6, 10]) {
    for (const [G, ratio] of [[20, 1], [20, 2], [30, 3], [10, 2]]) {
      for (const spl of [40, 50, 65, 80]) {
        const input = toneSpl(band, spl);
        const out = applyAid(input, aidOf(flat(G), ratio));
        assert.equal(out.left.length, input.left.length);
        const got = gainDb(input, out);
        const want = expectedAid(G, spl, ratio);
        if (!(Math.abs(got - want) <= 2)) bad.push(`${BANDS[band]} Hz G=${G} r=${ratio} L=${spl}: ${got} want ${want}`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
  // Ears are independent: left ratio 1, right ratio 3 at 40 dB SPL.
  const input = toneSpl(4, 40);
  const out = applyAid(input, { left: { gains: flat(20), ratio: 1 }, right: { gains: flat(20), ratio: 3 } });
  assert.ok(Math.abs(gainDb(input, out, 'left') - expectedAid(20, 40, 1)) <= 2);
  assert.ok(Math.abs(gainDb(input, out, 'right') - expectedAid(20, 40, 3)) <= 2);
}
test('TC-095 applyAid on a band-centre tone follows the compression formula within 2 dB (T-012#AC-2)', applyAidCases);

test('TC-096 applyAid edge: G=0 is 0 dB, gain capped at 50, silence silent, input intact, bad args throw (T-012#AC-2)', async () => {
  const { applyAid } = await src('dsp/aid.js');
  const input = toneSpl(4, 50);
  const copy = { left: input.left.slice(), right: input.right.slice() };
  const out = applyAid(input, aidOf(flat(0), 3));
  assert.ok(Math.abs(gainDb(input, out)) <= 2, 'G = 0 gives 0 dB');
  assertSame(input.left, copy.left, 0, 'input left not mutated');
  assertSame(input.right, copy.right, 0, 'input right not mutated');
  const quiet = toneSpl(4, 30);
  const loud = applyAid(quiet, aidOf(flat(50), 3));
  assert.ok(gainDb(quiet, loud) <= 52, 'gain never exceeds 50 dB (+2 tolerance)');
  const silent = applyAid(audio(new Float32Array(FS)), aidOf(flat(40), 2));
  assert.ok(silent.left.every((v) => v === 0) && silent.right.every((v) => v === 0));
  for (const bad of [aidOf(flat(10).slice(0, 5)), aidOf(flat(10), 0), aidOf(flat(10), 4), aidOf(flat(10), NaN)]) {
    assert.throws(() => applyAid(input, bad), RangeError);
  }
});

async function chain(source, s) {
  const { scaleToScene } = await load.level();
  const { applyAid } = await src('dsp/aid.js');
  const { simulateLoss } = await load.loss();
  const { limit } = await load.safety();
  const scaled = scaleToScene(source, s.scene);
  const { MAKEUP_DB } = await load.render();
  const g = 10 ** (MAKEUP_DB / 20);
  const lossOut = simulateLoss(applyAid(scaled, s.aid), s.ears);
  return limit({ ...lossOut, left: lossOut.left.map((v) => v * g), right: lossOut.right.map((v) => v * g) });
}

test('TC-025 aided render equals loss simulation applied to the aided original', async () => {
  const { render } = await load.render();
  const { makeSample } = await src('dsp/samples.js');
  const voice = makeSample('voice');
  for (const profile of ['moderate', 'age']) {
    const s = await aidSettings(profile);
    assertSame(render(voice, s, 'aided').left, (await chain(voice, s)).left, 1e-5, `${profile} left`);
    assertSame(render(voice, s, 'aided').right, (await chain(voice, s)).right, 1e-5, `${profile} right`);
  }
});

test('TC-098 aided mode runs original, aid, loss, limit; original and loss modes ignore the aid (T-012#AC-3)', async () => {
  const { render } = await load.render();
  const { makeSample } = await src('dsp/samples.js');
  const voice = makeSample('voice');
  const s = await aidSettings('moderate');
  const aided = render(voice, s, 'aided');
  const want = await chain(voice, s);
  assertSame(aided.left, want.left, 1e-5, 'aided left');
  const off = { ...s, aid: { ...s.aid, enabled: false } };
  // Loss and original renders do not depend on the aid settings.
  assertSame(render(voice, s, 'loss').left, render(voice, off, 'loss').left, 1e-6, 'loss unchanged by aid');
  assertSame(render(voice, s, 'original').left, render(voice, off, 'original').left, 1e-6, 'original unchanged');
  // The aid raises the loss output: aided is louder than loss for a moderate loss.
  const loss = render(voice, s, 'loss');
  assert.ok(rmsDb(aided.left) > rmsDb(loss.left) + 1, 'aided louder than loss');
  assertSafe(aided, 'aided');
});

test('TC-099 aided edge: normal ears equal loss render; silent and tiny input safe; progress reported (T-012#AC-3)', async () => {
  const { render } = await load.render();
  const { makeSample } = await src('dsp/samples.js');
  const voice = makeSample('voice');
  const s = await aidSettings('normal');
  assertSame(render(voice, s, 'aided').left, render(voice, s, 'loss').left, 1e-5, 'zero gains = loss render');
  const silent = audio(new Float32Array(FS));
  const out = render(silent, await aidSettings('severe'), 'aided');
  assert.ok(out.left.every((v) => v === 0) && out.right.every((v) => v === 0), 'silent stays silent');
  for (const n of [0, 1, 100, 2047]) {
    const o = render(audio(new Float32Array(n).fill(0.5)), await aidSettings('severe'), 'aided');
    assert.equal(o.left.length, n);
    assertSafe(o, `n=${n}`);
  }
  const fractions = [];
  render(voice, s, 'aided', (f) => fractions.push(f));
  assert.ok(fractions.length > 0 && fractions.every((f) => f >= 0 && f <= 1));
});

// Aid edits: setAidGain(settings, ear, bandIndex, value), setAidRatio(settings, ear, value), resetAid(settings).
async function editCases() {
  const state = await load.state();
  const { nalrGains } = await src('dsp/aid.js');
  let s = state.setLinkEars(state.selectProfile(state.initialSettings(), 'moderate'), false);
  s = state.setAidEnabled(s, true);
  const fit = nalrGains(s.ears.left);
  assertClose(s.aid.left.gains, fit, 0.5, 'automatic fit left');
  assert.deepEqual(s.aid.left.gains.map(Math.round), s.aid.left.gains, 'whole dB');
  assertClose(s.aid.right.gains, nalrGains(s.ears.right), 0.5, 'automatic fit right');
  assert.equal(s.aid.left.ratio, 1, 'default ratio 1');
  // In-range edits apply to the chosen ear only.
  const b = BANDS.indexOf(2000);
  let e = state.setAidGain(s, 'left', b, 33);
  assert.equal(e.aid.left.gains[b], 33);
  assertClose(e.aid.right.gains, s.aid.right.gains, 1e-9, 'other ear untouched');
  e = state.setAidRatio(e, 'left', 2);
  assert.equal(e.aid.left.ratio, 2);
  assert.equal(e.aid.right.ratio, 1);
  assert.equal(state.setAidGain(s, 'left', b, 0).aid.left.gains[b], 0);
  assert.equal(state.setAidGain(s, 'left', b, 50).aid.left.gains[b], 50);
  assert.equal(state.setAidRatio(s, 'left', 3).aid.left.ratio, 3);
  assert.equal(s.aid.left.gains[b], Math.round(fit[b]), 'input not mutated');
  // Reset restores the automatic fit (gains and ratio).
  const r = state.resetAid(e);
  assertClose(r.aid.left.gains, fit, 0.5, 'reset gains');
  assert.equal(r.aid.left.ratio, 1, 'reset ratio');
  // A threshold change refits and drops edits.
  const refit = state.setThreshold(e, 'left', b, 80);
  assertClose(refit.aid.left.gains, nalrGains(refit.ears.left), 0.5, 'refit after threshold change');
}
test('TC-027 gain and ratio edits apply within limits and reset restores the fit', editCases);
test('TC-101 aid edits commit within limits and reset restores the automatic fit (T-013#AC-1)', editCases);

test('TC-102 aid edit edge: out-of-range gain/ratio are rejected or clamped, never stored outside limits (T-013#AC-1)', async () => {
  const state = await load.state();
  const s = state.setAidEnabled(state.selectProfile(state.initialSettings(), 'severe'), true);
  const b = 4;
  const attempt = (fn) => { try { return fn(); } catch (err) { assert.ok(err instanceof RangeError); return s; } };
  for (const v of [-5, 51, 100, NaN, 'abc']) {
    const r = attempt(() => state.setAidGain(s, 'left', b, v));
    assert.ok(r.aid.left.gains[b] >= 0 && r.aid.left.gains[b] <= 50, `gain ${v}`);
    assert.ok(Number.isFinite(r.aid.left.gains[b]));
  }
  for (const v of [0, 0.5, 3.5, 10, NaN, 'abc']) {
    const r = attempt(() => state.setAidRatio(s, 'left', v));
    assert.ok(r.aid.left.ratio >= 1 && r.aid.left.ratio <= 3, `ratio ${v}`);
  }
  // Reset with no edits changes nothing; repeated reset is stable.
  const r1 = state.resetAid(s);
  assert.deepEqual(state.resetAid(r1).aid, r1.aid);
  assert.deepEqual(r1.aid.left, s.aid.left);
  // Profile change refits and drops edits.
  const edited = state.setAidGain(s, 'left', b, 1);
  const { nalrGains } = await src('dsp/aid.js');
  const p = state.selectProfile(edited, 'mild');
  assertClose(p.aid.left.gains, nalrGains(p.ears.left), 0.5, 'profile change refits');
});

test('TC-028 maximum gain with a loud scene stays within the FR-7 limits', async () => {
  const { render } = await load.render();
  const { makeSample } = await src('dsp/samples.js');
  const s = await aidSettings('severe', { scene: 80 });
  const max = { gains: flat(50), ratio: 3 };
  s.aid = { enabled: true, left: max, right: max };
  const inputs = [makeSample('voice'), makeSample('noise'), makeSample('sweep'), audio(noise(FS, 4)), audio(sine(1000, 1, FS))];
  for (const [i, input] of inputs.entries()) {
    for (const profile of ['severe', 'normal', 'moderate']) {
      const ss = { ...s, ...(await aidSettings(profile, { scene: 80 })), aid: s.aid };
      assertSafe(render(input, ss, 'aided'), `input ${i} ${profile}`);
    }
  }
});

test('TC-125 with the aid enabled, fitted gains bring back sounds without losing any (T-012#AC-4)', async () => {
  const { SPEECH, EVERYDAY, heard } = await src('core/picture.js');
  const state = await load.state();
  const sounds = [...SPEECH, ...EVERYDAY];
  for (const profile of ['mild', 'moderate', 'severe', 'age']) {
    const off = state.selectProfile(state.initialSettings(), profile);
    const on = state.setAidEnabled(off, true);
    let back = 0;
    for (const x of sounds) {
      if (heard(x, off)) assert.equal(heard(x, on), true, `${profile} ${x.id} stays heard`);
      else if (heard(x, on)) back++;
    }
    if (profile === 'moderate') assert.ok(back > 0, 'fitted gains bring sounds back');
  }
  // Turning the aid off again restores the unaided result.
  const base = state.selectProfile(state.initialSettings(), 'moderate');
  const round = state.setAidEnabled(state.setAidEnabled(base, true), false);
  for (const x of sounds) assert.equal(heard(x, round), heard(x, base), x.id);
  // Gain edits matter: zeroing every gain equals no aid; maximum gain hears at least as much as the fit.
  let zero = state.setAidEnabled(base, true);
  let max = zero;
  for (const ear of ['left', 'right']) {
    for (let b = 0; b < 11; b++) { zero = state.setAidGain(zero, ear, b, 0); max = state.setAidGain(max, ear, b, 50); }
  }
  for (const x of sounds) {
    assert.equal(heard(x, zero), heard(x, base), `${x.id} zero gain`);
    if (heard(x, state.setAidEnabled(base, true))) assert.equal(heard(x, max), true, `${x.id} max gain`);
  }
});

test('TC-126 aid heard edge: normal ears unchanged; deaf ears stay deaf; ear with the aid counts (T-012#AC-4)', async () => {
  const { SPEECH, EVERYDAY, heard } = await src('core/picture.js');
  const state = await load.state();
  const sounds = [...SPEECH, ...EVERYDAY];
  const normal = state.selectProfile(state.initialSettings(), 'normal');
  for (const x of sounds) assert.equal(heard(x, state.setAidEnabled(normal, true)), heard(x, normal), `normal ${x.id}`);
  // All thresholds 120: gain tops out at 50 so sounds at levels below 70 dB HL are still missed.
  let deaf = state.setAidEnabled(state.selectProfile(state.initialSettings(), 'normal'), true);
  for (let b = 0; b < 11; b++) deaf = state.setThreshold(deaf, 'left', b, 120);
  for (const x of sounds) if (x.level + 50 <= 120) assert.equal(heard(x, deaf), false, `deaf ${x.id}`);
  // Aid on one ear only (the other ear normal): result still follows the either-ear rule.
  let one = state.setAidEnabled(state.setLinkEars(normal, false), true);
  for (let b = 0; b < 11; b++) one = state.setThreshold(one, 'left', b, 60);
  for (const x of sounds) assert.equal(heard(x, one), x.level > 0, `better ear ${x.id}`);
});
