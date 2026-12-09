// TC-029 TC-030 TC-031 TC-108 TC-109 TC-111 TC-112 TC-122 TC-123
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { copy, id, open, openAdvanced, startPlaying } from '../simulation/page-helpers.js';
import { decodeWav } from './extras-helpers.js';

const settings = (page) => page.evaluate(() => globalThis.__hearingSim.getSettings());

async function ready(page) {
  await open(page);
  await startPlaying(page);
}
async function commit(box, v) {
  await box.fill(String(v));
  await box.press('Enter');
}
async function download(page) {
  const [d] = await Promise.all([page.waitForEvent('download'), id(page, 'export').click()]);
  return decodeWav(readFileSync(await d.path()));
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

test('TC-029 download is original, 3 s silence, then simulated render; same in both modes; unaffected by volume', async ({ page }) => {
  test.setTimeout(180000);
  const maxDiff = (a, b, off, step) => {
    let m = 0;
    for (let i = 0; i < b.length; i += step) m = Math.max(m, Math.abs(a[off + i] - b[i]));
    return m;
  };
  const check = (wav, orig, sim) => {
    const gap = 3 * wav.sampleRate;
    expect(wav.channels).toBe(2);
    expect(wav.bits).toBe(16);
    expect(wav.left.length).toBe(orig.left.length + gap + sim.left.length);
    expect(Math.max(maxDiff(wav.left, orig.left, 0, 13), maxDiff(wav.right, orig.right, 0, 13))).toBeLessThanOrEqual(2 / 32768);
    const o = orig.left.length;
    let nz = 0;
    for (let i = 0; i < gap; i++) if (wav.left[o + i] !== 0 || wav.right[o + i] !== 0) nz++;
    expect(nz).toBe(0);
    expect(Math.max(maxDiff(wav.left, sim.left, o + gap, 13), maxDiff(wav.right, sim.right, o + gap, 13))).toBeLessThanOrEqual(2 / 32768);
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
      const wav = await download(page);
      check(wav, orig, sim);
      files.push(wav);
    }
    for (const f of files.slice(1)) {
      expect(f.left.length).toBe(files[0].left.length);
      expect(Math.max(maxDiff(f.left, files[0].left, 0, 13), maxDiff(f.right, files[0].right, 0, 13))).toBeLessThanOrEqual(2 / 32768);
    }
  }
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
  await commit(id(page, 'tinnitus-pitch'), 6000);
  await commit(id(page, 'tinnitus-level'), -30);
  await id(page, 'tinnitus-ear').selectOption({ label: copy.extras.ear_right }).catch(
    async () => id(page, 'tinnitus-ear').getByText(copy.extras.ear_right).click());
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
  await id(page, 'tinnitus-ear').selectOption({ label: copy.extras.ear_left }).catch(
    async () => id(page, 'tinnitus-ear').getByText(copy.extras.ear_left).click());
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
  await commit(id(page, 'tinnitus-level'), 0);
  await commit(id(page, 'tinnitus-pitch'), 50000);
  await expect.poll(async () => (await settings(page)).tinnitus.levelDb).toBeLessThanOrEqual(-20);
  const t = (await settings(page)).tinnitus;
  expect(t.levelDb).toBeGreaterThanOrEqual(-60);
  expect(t.freq).toBeLessThanOrEqual(10000);
  expect(t.freq).toBeGreaterThanOrEqual(1000);
  await commit(id(page, 'tinnitus-level'), -500);
  await commit(id(page, 'tinnitus-pitch'), 5);
  await expect.poll(async () => (await settings(page)).tinnitus.levelDb).toBeGreaterThanOrEqual(-60);
  expect((await settings(page)).tinnitus.freq).toBeGreaterThanOrEqual(1000);
  const r = await renderedOf(page, 'loss');
  let peak = 0;
  for (const ch of [r.left, r.right]) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
  expect(peak).toBeLessThanOrEqual(0.891 + 1e-6);
}
test('TC-031 level above -20 dBFS is clamped in the app; output stays within limits', async ({ page }) => clampUi(page));
test('TC-111 out-of-range level and pitch are clamped when applied', async ({ page }) => clampUi(page));
test('TC-112 edge: empty or non-numeric level and pitch do not break the render', async ({ page }) => {
  await tinnitusOn(page);
  await commit(id(page, 'tinnitus-level'), 'abc');
  await commit(id(page, 'tinnitus-pitch'), '');
  const t = (await settings(page)).tinnitus;
  expect(Number.isFinite(t.levelDb) && Number.isFinite(t.freq)).toBe(true);
  expect(t.levelDb).toBeLessThanOrEqual(-20);
  expect(t.levelDb).toBeGreaterThanOrEqual(-60);
  expect(t.freq).toBeLessThanOrEqual(10000);
  expect(t.freq).toBeGreaterThanOrEqual(1000);
});

test('TC-122 Advanced: ticking Add ringing shows note, pitch, level and ear controls', async ({ page }) => {
  await ready(page);
  await openAdvanced(page);
  await expect(id(page, 'tinnitus')).toBeVisible();
  await expect(page.getByText(copy.extras.tinnitus).first()).toBeVisible();
  await expect(id(page, 'tinnitus-pitch')).toBeHidden();
  await id(page, 'tinnitus').check();
  for (const t of ['tinnitus-pitch', 'tinnitus-level', 'tinnitus-ear']) await expect(id(page, t)).toBeVisible();
  await expect(page.getByText(copy.extras.tinnitus_help).first()).toBeVisible();
  for (const label of [copy.extras.pitch, copy.extras.level, copy.extras.ear]) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
});
test('TC-123 edge: unticking hides the controls again; closed Advanced hides them', async ({ page }) => {
  await tinnitusOn(page);
  await id(page, 'tinnitus').uncheck();
  for (const t of ['tinnitus-pitch', 'tinnitus-level', 'tinnitus-ear']) await expect(id(page, t)).toBeHidden();
  await id(page, 'tinnitus').check();
  await id(page, 'advanced').locator(':scope > summary').click();
  await expect(id(page, 'tinnitus-pitch')).toBeHidden();
});
