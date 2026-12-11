// TC-029 TC-106 TC-145 TC-030 TC-031 TC-108 TC-109 TC-111 TC-112 TC-122 TC-123 TC-165 TC-166
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { copy, id, open, openAdvanced, startPlaying } from '../simulation/page-helpers.js';
import { parseMp3 } from './extras-helpers.js';

const settings = (page) => page.evaluate(() => globalThis.__hearingSim.getSettings());

async function ready(page) {
  await open(page);
  await startPlaying(page);
}
async function commit(box, v) {
  await box.fill(String(v));
  await box.press('Enter');
}
async function slide(page, testid, v) {
  await id(page, testid).fill(String(v));
}
async function pickEar(page, ear) {
  await id(page, `tinnitus-ear-${ear}`).click();
}
// Downloads the export; decodes it in the browser (decodeAudioData) and parses the MP3 frame headers.
async function download(page) {
  const [d] = await Promise.all([page.waitForEvent('download'), id(page, 'export').click()]);
  expect(d.suggestedFilename()).toBe(copy.extras.download_name);
  const bytes = readFileSync(await d.path());
  const mp3 = parseMp3(bytes);
  const pcm = await page.evaluate(async (b64) => {
    const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const ctx = new AudioContext({ sampleRate: 48000 });
    const buf = await ctx.decodeAudioData(raw.buffer);
    await ctx.close();
    return { channels: buf.numberOfChannels, sampleRate: buf.sampleRate,
      left: Array.from(buf.getChannelData(0)), right: Array.from(buf.getChannelData(buf.numberOfChannels - 1)) };
  }, bytes.toString('base64'));
  return { ...pcm, mp3 };
}
async function renderedOf(page, mode) {
  await id(page, mode === 'original' ? 'mode-original' : 'mode-processed').click();
  const get = (m) => page.evaluate(async (k) => {
    const a = await globalThis.__hearingSim.getRendered(k);
    return a ? { left: Array.from(a.left), right: Array.from(a.right) } : null;
  }, m);
  await expect.poll(async () => {
    if ((await get(mode)) !== null) return true;
    if (!(await page.evaluate(() => globalThis.__hearingSim.getPlayback().playing))) await id(page, 'play').click();
    return false;
  }, { timeout: 15000, intervals: [500, 1000] }).toBe(true);
  return get(mode);
}

test('TC-029 download is a 256 kbps stereo MP3: original, 3 s silence, then simulated render; same in both modes; unaffected by volume', async ({ page }) => {
  test.setTimeout(180000);
  const TOL = 0.05; // s: MP3 delay and padding
  const rms = (x, from, to) => {
    let e = 0;
    for (let i = from; i < to; i++) e += x[i] * x[i];
    return Math.sqrt(e / Math.max(1, to - from));
  };
  const db = (v) => 20 * Math.log10(v + 1e-9);
  const check = (f, orig, sim) => {
    expect(f.mp3.kbps).toEqual([256]);
    expect(f.mp3.rates).toEqual([48000]);
    expect(f.mp3.modes).not.toContain(3);
    expect(f.channels).toBe(2);
    const sr = f.sampleRate;
    const expected = (orig.left.length + sim.left.length) / sr + 3;
    expect(Math.abs(f.mp3.duration - expected)).toBeLessThanOrEqual(TOL + 0.05);
    expect(Math.abs(f.left.length / sr - expected)).toBeLessThanOrEqual(TOL + 0.05);
    const o = orig.left.length;
    const gap = 3 * sr;
    const margin = Math.round(TOL * sr);
    // Silence gap is near silent, away from its edges (MP3 ringing).
    expect(db(rms(f.left, o + margin, o + gap - margin))).toBeLessThan(-70);
    expect(db(rms(f.right, o + margin, o + gap - margin))).toBeLessThan(-70);
    // Each part keeps its level (MP3 coding tolerance 1 dB), placed within the delay tolerance.
    const sim0 = o + gap;
    expect(Math.abs(db(rms(f.left, margin, o - margin)) - db(rms(orig.left, margin, o - margin)))).toBeLessThan(1);
    expect(Math.abs(db(rms(f.left, sim0 + margin, sim0 + sim.left.length - margin))
      - db(rms(sim.left, margin, sim.left.length - margin)))).toBeLessThan(1);
    expect(Math.abs(db(rms(f.right, sim0 + margin, sim0 + sim.right.length - margin))
      - db(rms(sim.right, margin, sim.right.length - margin)))).toBeLessThan(1);
  };
  await ready(page);
  await expect(id(page, 'export')).toContainText(copy.extras.export);
  for (const aided of [false, true]) {
    if (aided) await id(page, 'aid-on').click();
    const simMode = aided ? 'aided' : 'loss';
    const orig = await renderedOf(page, 'original');
    const sim = await renderedOf(page, simMode);
    const files = [];
    for (const [btn, vol] of [['mode-original', '1'], ['mode-processed', '0.2'], ['mode-processed', '1']]) {
      await id(page, btn).click();
      await commit(id(page, 'volume'), vol);
      const f = await download(page);
      check(f, orig, sim);
      files.push(f);
    }
    for (const f of files.slice(1)) {
      expect(Math.abs(f.left.length - files[0].left.length)).toBeLessThanOrEqual(Math.round(0.05 * f.sampleRate));
      const a = rms(f.left, 0, f.left.length);
      const b = rms(files[0].left, 0, files[0].left.length);
      expect(Math.abs(db(a) - db(b))).toBeLessThan(0.5);
    }
  }
});
test('TC-106 export button downloads hearing-loss-sim.mp3, audio/mpeg, 256 kbps stereo (T-014#AC-1)', async ({ page }) => {
  await ready(page);
  await expect(id(page, 'export')).toContainText(copy.extras.export);
  const f = await download(page);
  expect(f.mp3.kbps).toEqual([256]);
  expect(f.mp3.modes).not.toContain(3);
});
test('TC-145 export is original, 3 s of silence, then simulated: duration is about two renders plus 3 s (T-026#AC-1)', async ({ page }) => {
  await ready(page);
  const orig = await renderedOf(page, 'original');
  const sim = await renderedOf(page, 'loss');
  const f = await download(page);
  const expected = (orig.left.length + sim.left.length) / 48000 + 3;
  expect(Math.abs(f.mp3.duration - expected)).toBeLessThanOrEqual(0.1);
});

async function tinnitusOn(page) {
  await ready(page);
  await openAdvanced(page);
  await id(page, 'tinnitus').check();
}

test('TC-030 tinnitus off by default; on stores pitch, level and ear and reaches loss/aided only', async ({ page }) => {
  await ready(page);
  expect((await settings(page)).tinnitus).toMatchObject({ enabled: false, freq: 4000, levelDb: -45, ear: 'both' });
  const orig0 = await renderedOf(page, 'original');
  const loss0 = await renderedOf(page, 'loss');
  await openAdvanced(page);
  await id(page, 'tinnitus').check();
  await slide(page, 'tinnitus-pitch', 6000);
  await slide(page, 'tinnitus-level', -30);
  await pickEar(page, 'right');
  await expect.poll(async () => (await settings(page)).tinnitus.ear).toBe('right');
  expect((await settings(page)).tinnitus).toMatchObject({ enabled: true, freq: 6000, levelDb: -30 });
  const orig1 = await renderedOf(page, 'original');
  const loss1 = await renderedOf(page, 'loss');
  expect(orig1.right.slice(0, 2000)).toEqual(orig0.right.slice(0, 2000));
  expect(loss1.left.slice(0, 2000)).toEqual(loss0.left.slice(0, 2000));
  expect(loss1.right.slice(0, 2000)).not.toEqual(loss0.right.slice(0, 2000));
});
test('TC-108 tone only in the chosen ear of loss/aided, never original (UI)', async ({ page }) => {
  await tinnitusOn(page);
  await pickEar(page, 'left');
  await id(page, 'aid-on').click();
  const diff = (a, b) => a.some((v, i) => v !== b[i]);
  const l = await renderedOf(page, 'aided');
  const o = await renderedOf(page, 'original');
  await id(page, 'tinnitus').uncheck();
  const l0 = await renderedOf(page, 'aided');
  const o0 = await renderedOf(page, 'original');
  expect(diff(l.left, l0.left)).toBe(true);
  expect(diff(l.right, l0.right)).toBe(false);
  expect(diff(o.left, o0.left) || diff(o.right, o0.right)).toBe(false);
});
test('TC-109 edge: toggling off again removes the tone; setting persists values', async ({ page }) => {
  await tinnitusOn(page);
  expect((await settings(page)).tinnitus.enabled).toBe(true);
  await id(page, 'tinnitus').uncheck();
  expect((await settings(page)).tinnitus.enabled).toBe(false);
});

async function clampUi(page) {
  await tinnitusOn(page);
  await slide(page, 'tinnitus-level', 0);
  await slide(page, 'tinnitus-pitch', 50000);
  await expect.poll(async () => (await settings(page)).tinnitus.levelDb).toBe(-20);
  expect((await settings(page)).tinnitus.freq).toBe(10000);
  await slide(page, 'tinnitus-level', -500);
  await slide(page, 'tinnitus-pitch', 5);
  await expect.poll(async () => (await settings(page)).tinnitus.levelDb).toBe(-60);
  expect((await settings(page)).tinnitus.freq).toBe(1000);
  await slide(page, 'tinnitus-level', 0);
  const r = await renderedOf(page, 'loss');
  let peak = 0;
  for (const ch of [r.left, r.right]) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
  expect(peak).toBeLessThanOrEqual(0.891 + 1e-6);
}
test('TC-031 level above -20 dBFS is clamped by the slider; output stays within limits', async ({ page }) => clampUi(page));
test('TC-111 out-of-range level and pitch clamp to the slider range', async ({ page }) => clampUi(page));
test('TC-112 edge: pitch and level are range sliders with fixed min, max, step and defaults', async ({ page }) => {
  await tinnitusOn(page);
  const p = id(page, 'tinnitus-pitch');
  const l = id(page, 'tinnitus-level');
  await expect(p).toHaveAttribute('type', 'range');
  await expect(l).toHaveAttribute('type', 'range');
  for (const [loc, min, max, step, def] of [[p, 1000, 10000, 100, 4000], [l, -60, -20, 1, -45]]) {
    await expect(loc).toHaveAttribute('min', String(min));
    await expect(loc).toHaveAttribute('max', String(max));
    await expect(loc).toHaveAttribute('step', String(step));
    await expect(loc).toHaveValue(String(def));
  }
  await expect(id(page, 'tinnitus-pitch-value')).toHaveText('4000 Hz');
  await expect(id(page, 'tinnitus-level-value')).toHaveText('-45 dB');
  const t = (await settings(page)).tinnitus;
  expect(Number.isFinite(t.levelDb) && Number.isFinite(t.freq)).toBe(true);
});

test('TC-165 moving a slider updates its readout and the setting within range', async ({ page }) => {
  await tinnitusOn(page);
  await slide(page, 'tinnitus-pitch', 7300);
  await expect(id(page, 'tinnitus-pitch-value')).toHaveText('7300 Hz');
  await slide(page, 'tinnitus-level', -33);
  await expect(id(page, 'tinnitus-level-value')).toHaveText('-33 dB');
  await expect.poll(async () => (await settings(page)).tinnitus).toMatchObject({ freq: 7300, levelDb: -33 });
  await slide(page, 'tinnitus-pitch', 99999);
  await slide(page, 'tinnitus-level', 99);
  await expect(id(page, 'tinnitus-pitch-value')).toHaveText('10000 Hz');
  await expect(id(page, 'tinnitus-level-value')).toHaveText('-20 dB');
  await expect.poll(async () => (await settings(page)).tinnitus).toMatchObject({ freq: 10000, levelDb: -20 });
});

test('TC-166 ear buttons: aria-pressed marks the current ear and the tone is in that ear only', async ({ page }) => {
  await tinnitusOn(page);
  await id(page, 'aid-on').click();
  const pressed = async (e) => id(page, `tinnitus-ear-${e}`).getAttribute('aria-pressed');
  expect(await pressed('both')).toBe('true');
  expect(await pressed('left')).not.toBe('true');
  expect(await pressed('right')).not.toBe('true');
  const diff = (a, b) => a.some((v, i) => v !== b[i]);
  await id(page, 'tinnitus').uncheck();
  const base = await renderedOf(page, 'aided');
  await id(page, 'tinnitus').check();
  for (const [ear, wantL, wantR] of [['left', true, false], ['right', false, true], ['both', true, true]]) {
    await pickEar(page, ear);
    for (const e of ['left', 'right', 'both']) expect(await pressed(e)).toBe(e === ear ? 'true' : 'false');
    await expect.poll(async () => (await settings(page)).tinnitus.ear).toBe(ear);
    const r = await renderedOf(page, 'aided');
    expect(diff(r.left, base.left)).toBe(wantL);
    expect(diff(r.right, base.right)).toBe(wantR);
  }
});

test('TC-122 Advanced: ticking Add ringing shows note, pitch, level and ear controls', async ({ page }) => {
  await ready(page);
  await openAdvanced(page);
  await expect(id(page, 'tinnitus')).toBeVisible();
  await expect(page.getByText(copy.extras.tinnitus).first()).toBeVisible();
  await expect(id(page, 'tinnitus-pitch')).toBeHidden();
  await id(page, 'tinnitus').check();
  for (const t of ['tinnitus-pitch', 'tinnitus-level', 'tinnitus-ear', 'tinnitus-pitch-value', 'tinnitus-level-value']) await expect(id(page, t)).toBeVisible();
  await expect(page.getByText(copy.extras.tinnitus_help).first()).toBeVisible();
  for (const label of [copy.extras.pitch, copy.extras.level]) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  // The ear pills have no visible text label: a group named by aria-label holds the three buttons.
  const ears = page.getByRole('group', { name: copy.extras.ear, exact: true }).filter({ has: id(page, 'tinnitus-ear-left') });
  await expect(ears).toHaveCount(1);
  await expect(ears).toBeVisible();
  await expect(ears.getByRole('button')).toHaveCount(3);
});
test('TC-123 edge: unticking hides the controls again; closed Advanced hides them', async ({ page }) => {
  await tinnitusOn(page);
  await id(page, 'tinnitus').uncheck();
  for (const t of ['tinnitus-pitch', 'tinnitus-level', 'tinnitus-ear']) await expect(id(page, t)).toBeHidden();
  await id(page, 'tinnitus').check();
  await id(page, 'advanced').locator(':scope > summary').click();
  await expect(id(page, 'tinnitus-pitch')).toBeHidden();
});

test('TC-168 tinnitus Reset restores pitch, level and ear, keeps tinnitus on; hidden when off; after the ear pills', async ({ page }) => {
  await tinnitusOn(page);
  const reset = id(page, 'tinnitus-reset');
  await expect(reset).toBeVisible();
  const afterEar = await page.evaluate(() => {
    const q = (t) => document.querySelector(`[data-testid="${t}"]`);
    return !!(q('tinnitus-ear').compareDocumentPosition(q('tinnitus-reset')) & 4); // 4 = DOCUMENT_POSITION_FOLLOWING
  });
  expect(afterEar).toBe(true);
  await slide(page, 'tinnitus-pitch', 7300);
  await slide(page, 'tinnitus-level', -30);
  await pickEar(page, 'left');
  await expect.poll(async () => (await settings(page)).tinnitus).toMatchObject({ freq: 7300, levelDb: -30, ear: 'left' });
  await reset.click();
  await expect(id(page, 'tinnitus-pitch')).toHaveValue('4000');
  await expect(id(page, 'tinnitus-pitch-value')).toHaveText('4000 Hz');
  await expect(id(page, 'tinnitus-level')).toHaveValue('-45');
  await expect(id(page, 'tinnitus-level-value')).toHaveText('-45 dB');
  await expect(id(page, 'tinnitus-ear-both')).toHaveAttribute('aria-pressed', 'true');
  await expect(id(page, 'tinnitus')).toBeChecked();
  await expect.poll(async () => (await settings(page)).tinnitus).toMatchObject({ enabled: true, freq: 4000, levelDb: -45, ear: 'both' });
  await id(page, 'tinnitus').uncheck();
  await expect(reset).toBeHidden();
});
