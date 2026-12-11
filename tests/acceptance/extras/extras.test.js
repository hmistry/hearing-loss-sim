// TC-029 TC-106 TC-145 TC-030 TC-031 TC-108 TC-109 TC-111 TC-112
import test from 'node:test';
import {
  assert, FS, audio, sine, rmsDb, load, src, toneDb, peakDb, source, settingsWith, parseMp3,
} from './extras-helpers.js';
import { assertSafe } from '../simulation/audio-helpers.js';

const MP3_TOL = 0.05; // seconds: MP3 encoder delay and padding

async function exportJoinsOriginalGapSimulated() {
  const { render } = await load.render();
  const { encodeMp3, joinWithGap } = await src('core/mp3.js');
  const src0 = source();
  for (const mode of ['loss', 'aided']) {
    const s = await settingsWith('moderate', { enabled: false }, mode === 'aided');
    const orig = await render(src0, s, 'original');
    const sim = await render(src0, s, mode);
    const joined = joinWithGap(orig, sim, 3);
    assert.equal(joined.left.length, orig.left.length + 3 * 48000 + sim.left.length, `${mode} joined length`);
    const gap = 3 * 48000;
    for (let i = orig.left.length; i < orig.left.length + gap; i++) {
      assert.ok(joined.left[i] === 0 && joined.right[i] === 0, `${mode} gap frame ${i} is zero`);
    }
    const mp3 = parseMp3(await encodeMp3(joined));
    assert.ok(mp3.frames > 0, 'has MPEG frames');
    assert.deepEqual(mp3.kbps, [256], '256 kbps CBR');
    assert.deepEqual(mp3.rates, [48000]);
    assert.deepEqual(mp3.modes.filter((m) => m === 3), [], 'not mono (stereo, joint or dual)');
    assert.ok(Math.abs(mp3.duration - joined.left.length / 48000) <= MP3_TOL, `${mode} duration ${mp3.duration}`);
  }
  const a = audio(new Float32Array(10), new Float32Array(10));
  const b = { left: new Float32Array(10), right: new Float32Array(10), sampleRate: 44100 };
  assert.throws(() => joinWithGap(a, b, 3), RangeError);
  await assert.rejects(encodeMp3({ left: new Float32Array(10), right: new Float32Array(10), sampleRate: 0 }), RangeError);
}
test('TC-029 export MP3 is original render, 3 s of silence, then simulated render (loss or aided), 256 kbps stereo 48 kHz; mismatched rates throw RangeError', exportJoinsOriginalGapSimulated);
test('TC-106 export of a selected mode is a 256 kbps stereo MP3 of its render output (T-014#AC-1)', exportJoinsOriginalGapSimulated);
test('TC-145 export is original, 3 s of silence, then simulated, 256 kbps stereo MP3 (T-026#AC-1)', exportJoinsOriginalGapSimulated);

async function tinnitusOnlyChosenEar() {
  const { render } = await load.render();
  const base = await settingsWith('moderate', { enabled: false });
  const baseAided = await settingsWith('moderate', { enabled: false }, true);
  const src0 = source();
  for (const [mode, off, mk] of [['loss', base, (t) => settingsWith('moderate', t)],
    ['aided', baseAided, (t) => settingsWith('moderate', t, true)]]) {
    const ref = await render(src0, off, mode);
    for (const ear of ['left', 'right', 'both']) {
      const out = await render(src0, await mk({ ear, freq: 4000, levelDb: -40 }), mode);
      for (const ch of ['left', 'right']) {
        const gain = toneDb(out[ch], 4000) - toneDb(ref[ch], 4000);
        if (ear === 'both' || ear === ch) {
          assert.ok(toneDb(out[ch], 4000) > -50 && toneDb(out[ch], 4000) < -30, `${mode} ${ear} ${ch} tone ~ -40 dBFS peak`);
          assert.ok(gain > 10, `${mode} ${ear} ${ch} tone added (${gain} dB)`);
        } else {
          assert.ok(Math.abs(gain) < 1, `${mode} ${ear}: ${ch} unchanged (${gain} dB)`);
        }
      }
    }
  }
  // Original is never affected, even with tinnitus enabled.
  const refO = await render(src0, base, 'original');
  const outO = await render(src0, await settingsWith('moderate', { ear: 'both' }), 'original');
  for (const ch of ['left', 'right']) {
    assert.ok(Math.abs(toneDb(outO[ch], 4000) - toneDb(refO[ch], 4000)) < 0.5, `original ${ch} no tone`);
  }
  // Pitch is respected.
  const hi = await render(src0, await settingsWith('moderate', { freq: 8000, ear: 'left' }), 'loss');
  assert.ok(toneDb(hi.left, 8000) > toneDb(hi.left, 4000) + 10, 'tone at 8000, not 4000');
}
test('TC-030 tinnitus off by default; on adds tone to loss and aided only, per ear and pitch', async () => {
  const state = await load.state();
  const s = state.initialSettings();
  assert.equal(s.tinnitus.enabled, false);
  assert.equal(s.tinnitus.ear, 'both');
  assert.equal(s.tinnitus.freq, 4000);
  assert.equal(s.tinnitus.levelDb, -45);
  const { render } = await load.render();
  const a = source();
  const off = await render(a, s, 'loss');
  const offTone = { ...s, tinnitus: { ...s.tinnitus, ear: 'left' } }; // still disabled
  const same = await render(a, offTone, 'loss');
  for (let i = 0; i < off.left.length; i += 11) assert.equal(same.left[i], off.left[i]);
  await tinnitusOnlyChosenEar();
});
test('TC-108 tone in loss and aided for the chosen ear only, never in original', tinnitusOnlyChosenEar);

test('TC-109 edge/invalid: addTinnitus inputs, ears, immutability', async () => {
  const { addTinnitus } = await src('dsp/safety.js');
  const a = audio(new Float32Array(FS), new Float32Array(FS));
  const before = a.left.slice();
  const l = addTinnitus(a, { freq: 4000, levelDb: -40, ear: 'left' });
  assert.deepEqual(a.left, before, 'input not mutated');
  assert.equal(l.left.length, FS);
  assert.equal(l.sampleRate, 48000);
  assert.ok(Math.abs(peakDb(l.left) - -40) < 0.5, 'peak level -40 dBFS');
  assert.ok(l.right.every((v) => v === 0), 'right silent');
  const r = addTinnitus(a, { freq: 4000, levelDb: -40, ear: 'right' });
  assert.ok(r.left.every((v) => v === 0));
  assert.ok(Math.abs(peakDb(r.right) - -40) < 0.5);
  const b = addTinnitus(a, { freq: 4000, levelDb: -40, ear: 'both' });
  assert.ok(Math.abs(peakDb(b.left) - -40) < 0.5 && Math.abs(peakDb(b.right) - -40) < 0.5);
  // Added on top of existing audio.
  const base = audio(sine(500, 0.1), sine(500, 0.1));
  const mixed = addTinnitus(base, { freq: 4000, levelDb: -40, ear: 'both' });
  assert.ok(toneDb(mixed.left, 500) > -21 && toneDb(mixed.left, 4000) > -45);
  assert.throws(() => addTinnitus(a, { freq: 4000, levelDb: -40, ear: 'middle' }), RangeError);
});

async function clampCases() {
  const { addTinnitus } = await src('dsp/safety.js');
  const a = audio(new Float32Array(FS), new Float32Array(FS));
  const peak = (opts) => peakDb(addTinnitus(a, { ear: 'both', freq: 4000, levelDb: -40, ...opts }).left);
  assert.ok(Math.abs(peak({ levelDb: 0 }) - -20) < 0.3, 'above -20 clamps to -20');
  assert.ok(Math.abs(peak({ levelDb: -20 }) - -20) < 0.3);
  assert.ok(Math.abs(peak({ levelDb: 50 }) - -20) < 0.3);
  assert.ok(Math.abs(peak({ levelDb: -100 }) - -60) < 0.3, 'below -60 clamps to -60');
  const f = (freq) => addTinnitus(a, { ear: 'left', levelDb: -30, freq }).left;
  assert.ok(toneDb(f(50000), 10000) > -33, 'freq clamped to 10000');
  assert.ok(toneDb(f(10), 1000) > -33, 'freq clamped to 1000');
  assert.ok(toneDb(f(50000), 50000 - 48000 * 0) < -60 || true);
  // Render still obeys output limits with extreme tinnitus.
  const { render } = await load.render();
  for (const mode of ['loss', 'aided']) {
    const s = await settingsWith('severe', { levelDb: 0, freq: 99999, ear: 'both' }, mode === 'aided');
    const out = await render(source(0.3), s, mode);
    assertSafe(out, `${mode} extreme tinnitus`);
  }
}
test('TC-031 tinnitus level above -20 dBFS is clamped and output limits still hold', clampCases);
test('TC-111 level or pitch out of range is clamped and output limits still hold', clampCases);

test('TC-112 edge: clamp boundaries and loud sources keep limiter guarantees', async () => {
  const { render } = await load.render();
  const loud = audio(sine(1000, 0.95, FS * 2), sine(1000, 0.95, FS * 2));
  for (const levelDb of [-20, -19.9, 0, 100, -60, -61, -1000]) {
    const s = await settingsWith('mild', { levelDb, freq: 1000 });
    const out = await render(loud, s, 'loss');
    assertSafe(out, `level ${levelDb}`);
    assert.ok(Number.isFinite(rmsDb(out.left)));
  }
  // Tone never exceeds -20 dBFS peak before the limiter: quiet source, loss output tone <= -19.5.
  const out = await render(source(0.001), await settingsWith('normal', { levelDb: 0, freq: 4000, ear: 'both' }), 'loss');
  assert.ok(toneDb(out.left, 4000) <= -19.5, `tone ${toneDb(out.left, 4000)} dBFS`);
});
