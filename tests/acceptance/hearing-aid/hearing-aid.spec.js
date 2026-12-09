// TC-027 TC-101 TC-102 TC-104 TC-105 TC-156 TC-157 TC-160 TC-161
import { test, expect } from '@playwright/test';
import {
  copy, id, open, playback, waitPlaying, startPlaying, openAdvanced,
} from '../simulation/page-helpers.js';
import { settings, BANDS, soundStates, expectPictureMatchesHeard, setBand } from '../profiles/profile-helpers.js';

const nalr = async (ears) => (await import('../../../src/dsp/aid.js')).nalrGains(ears);
const gainBox = (page, hz) => id(page, `aid-gain-${hz}`);
// Gain sliders (TC-156) commit on change; Playwright fill sets the value and fires input + change.
async function setGain(page, hz, v) {
  await gainBox(page, hz).fill(String(v));
}
// Compression is a group of pill buttons aid-ratio-1..3 (TC-157, TC-161).
async function setRatio(page, v) {
  await id(page, `aid-ratio-${v}`).click();
}
async function aidOn(page) {
  await open(page);
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('2');
  await id(page, 'aid-on').click();
  await openAdvanced(page);
  await id(page, 'link-ears').uncheck();
  await id(page, 'ear-left').click();
}

async function editsAndReset(page) {
  await aidOn(page);
  let s = await settings(page);
  expect(s.aid.enabled).toBe(true);
  const fit = await nalr(s.ears.left);
  for (let i = 0; i < 11; i++) {
    await expect.poll(async () => parseFloat(await id(page, `aid-gain-value-${BANDS[i]}`).innerText()), { timeout: 2000 })
      .toBe(Math.round(fit[i]));
  }
  const hz = 2000;
  const b = BANDS.indexOf(hz);
  await setGain(page, hz, 33);
  s = await settings(page);
  expect(s.aid.left.gains[b]).toBe(33);
  expect(s.aid.right.gains[b], 'right ear untouched').toBe(Math.round(fit[b]));
  await setRatio(page, 2);
  expect((await settings(page)).aid.left.ratio).toBe(2);
  expect((await settings(page)).aid.right.ratio).toBe(1);
  await expect(id(page, 'aid-note')).toContainText(copy.aid.compression_help);
  await expect(page.getByText(copy.aid.limits).first()).toBeVisible();
  await id(page, 'aid-reset').click();
  s = await settings(page);
  const refit = await nalr(s.ears.left);
  expect(s.aid.left.gains.map((g) => Math.round(g))).toEqual(refit.map((g) => Math.round(g)));
  expect(s.aid.left.ratio).toBe(1);
}

test('TC-027 gain and ratio edits apply within limits; reset restores the fit; limits text shows', async ({ page }) => {
  await editsAndReset(page);
});
test('TC-101 gain and ratio edits commit within limits and reset restores the automatic fit (T-013#AC-1)', async ({ page }) => {
  await editsAndReset(page);
  // Editing a threshold refits and drops edits.
  await setGain(page, 1000, 12);
  await setBand(page, 1000, 85);
  const s = await settings(page);
  const fit = await nalr(s.ears.left);
  expect(s.aid.left.gains[BANDS.indexOf(1000)]).toBe(Math.round(fit[BANDS.indexOf(1000)]));
});

test('TC-102 aid gain sliders and ratio pills cannot store gain outside 0..50 or ratio outside 1..3 (T-013#AC-1, T-030#AC-1)', async ({ page }) => {
  await aidOn(page);
  const b = BANDS.indexOf(1000);
  const slider = gainBox(page, 1000);
  await expect(slider).toHaveAttribute('min', '0');
  await expect(slider).toHaveAttribute('max', '50');
  // Beyond-range fills clamp to the slider range (browser value sanitising).
  for (const v of ['-5', '51', '99']) {
    await setGain(page, 1000, v);
    const g = (await settings(page)).aid.left.gains[b];
    expect(g, `gain ${v}`).toBeGreaterThanOrEqual(0);
    expect(g, `gain ${v}`).toBeLessThanOrEqual(50);
    expect(Number.isFinite(g)).toBe(true);
  }
  await setGain(page, 1000, 99);
  expect((await settings(page)).aid.left.gains[b]).toBe(50);
  await setGain(page, 1000, -5);
  expect((await settings(page)).aid.left.gains[b]).toBe(0);
  await setGain(page, 1000, 50);
  expect((await settings(page)).aid.left.gains[b]).toBe(50);
  await setGain(page, 1000, 0);
  expect((await settings(page)).aid.left.gains[b]).toBe(0);
  // Ratio: only 1, 2, 3 can be chosen; selecting any other value fails.
  await expect(id(page, 'aid-ratio').locator('button')).toHaveCount(3);
  for (const v of [0, 4, 5]) {
    await expect(id(page, `aid-ratio-${v}`)).toHaveCount(0);
  }
  for (const v of [1, 2, 3]) {
    await setRatio(page, v);
    const r = (await settings(page)).aid.left.ratio;
    expect(r, `ratio ${v}`).toBe(v);
  }
  // Page still works: reset restores the fit.
  await id(page, 'aid-reset').click();
  const s = await settings(page);
  expect(s.aid.left.gains[b]).toBe(Math.round((await nalr(s.ears.left))[b]));
});

test('TC-156 aid fit shows 11 vertical range sliders 0..50 step 1 with a value readout above each (T-030#AC-1)', async ({ page }) => {
  await aidOn(page);
  const s = await settings(page);
  const fit = await nalr(s.ears.left);
  for (let i = 0; i < 11; i++) {
    const hz = BANDS[i];
    const slider = gainBox(page, hz);
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute('type', 'range');
    await expect(slider).toHaveAttribute('min', '0');
    await expect(slider).toHaveAttribute('max', '50');
    await expect(slider).toHaveAttribute('step', '1');
    const readout = id(page, `aid-gain-value-${hz}`);
    await expect(readout).toBeVisible();
    await expect.poll(async () => (await readout.innerText()).trim()).toMatch(/^\d+(\s*dB)?$/);
    expect(parseFloat(await readout.innerText())).toBe(Math.round(fit[i]));
    const rb = await readout.boundingBox();
    const sb = await slider.boundingBox();
    expect(rb.y + rb.height, `readout ${hz} above slider`).toBeLessThanOrEqual(sb.y + 1);
    expect(sb.height, `slider ${hz} vertical`).toBeGreaterThan(sb.width);
  }
  // Readout follows a committed change.
  await setGain(page, 2000, 33);
  await expect(id(page, 'aid-gain-value-2000')).toContainText('33');
  expect((await settings(page)).aid.left.gains[BANDS.indexOf(2000)]).toBe(33);
});

test('TC-157 compression is three pills for the selected ear and Reset restores the fit and ratio 1 (T-030#AC-2, T-032#AC-2)', async ({ page }) => {
  await aidOn(page);
  const group = id(page, 'aid-ratio');
  await expect(group.locator('button')).toHaveCount(3);
  await expect(group.locator('select')).toHaveCount(0);
  await expect(id(page, 'aid-ratio-1')).toHaveAttribute('aria-pressed', 'true');
  for (const v of [2, 3, 1]) {
    await setRatio(page, v);
    const s = await settings(page);
    expect(s.aid.left.ratio).toBe(v);
    expect(s.aid.right.ratio, 'other ear untouched').toBe(1);
  }
  await setRatio(page, 3);
  await setGain(page, 2000, 33);
  await id(page, 'aid-reset').click();
  const s = await settings(page);
  expect(s.aid.left.ratio).toBe(1);
  await expect(id(page, 'aid-ratio-1')).toHaveAttribute('aria-pressed', 'true');
  expect((await nalr(s.ears.left)).map(Math.round)).toEqual(s.aid.left.gains);
});

test('TC-160 aid fit gains are whole dB equal to the rounded NAL-R, in 0..50, in readouts and settings (T-032#AC-1)', async ({ page }) => {
  await aidOn(page);
  const check = async () => {
    const s = await settings(page);
    for (const ear of ['left', 'right']) {
      const fit = await nalr(s.ears[ear]);
      for (let i = 0; i < 11; i++) {
        const g = s.aid[ear].gains[i];
        expect(Number.isInteger(g), `${ear} ${BANDS[i]} integer`).toBe(true);
        expect(g).toBeGreaterThanOrEqual(0);
        expect(g).toBeLessThanOrEqual(50);
        expect(g, `${ear} ${BANDS[i]}`).toBe(Math.round(fit[i]));
      }
    }
    const fit = await nalr(s.ears.left);
    for (let i = 0; i < 11; i++) {
      await expect.poll(async () => (await id(page, `aid-gain-value-${BANDS[i]}`).innerText()).trim())
        .toMatch(/^\d+(\s*dB)?$/);
      expect(parseFloat(await id(page, `aid-gain-value-${BANDS[i]}`).innerText())).toBe(Math.round(fit[i]));
    }
  };
  await check();
  // Reset and a profile change apply the fit again, still whole numbers.
  await setGain(page, 2000, 33);
  await id(page, 'aid-reset').click();
  await check();
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('3');
  await check();
});

test('TC-161 compression pills press, Reset and ears are independent; the note sits in Advanced after the pills, not in step 3 (T-032#AC-2)', async ({ page }) => {
  await aidOn(page);
  const pressed = async () => Promise.all([1, 2, 3].map((v) => id(page, `aid-ratio-${v}`).getAttribute('aria-pressed')));
  expect(await pressed()).toEqual(['true', 'false', 'false']);
  await setRatio(page, 2);
  expect(await pressed()).toEqual(['false', 'true', 'false']);
  expect((await settings(page)).aid.left.ratio).toBe(2);
  expect((await settings(page)).aid.right.ratio).toBe(1);
  // Right ear shows its own ratio.
  await id(page, 'ear-right').click();
  expect(await pressed()).toEqual(['true', 'false', 'false']);
  await setRatio(page, 3);
  await id(page, 'ear-left').click();
  expect(await pressed()).toEqual(['false', 'true', 'false']);
  const s = await settings(page);
  expect([s.aid.left.ratio, s.aid.right.ratio]).toEqual([2, 3]);
  await id(page, 'aid-reset').click();
  expect(await pressed()).toEqual(['true', 'false', 'false']);
  expect((await settings(page)).aid.left.ratio).toBe(1);
  // Note placement.
  const note = id(page, 'aid-note');
  await expect(note).toBeVisible();
  await expect(note).toContainText(copy.aid.compression_help);
  const where = await page.evaluate(() => {
    const q = (t) => document.querySelector(`[data-testid="${t}"]`);
    const adv = q('advanced');
    const note = q('aid-note');
    const pills = q('aid-ratio');
    const on = q('aid-on');
    let step3 = on;
    while (step3.parentElement && !step3.parentElement.contains(adv)) step3 = step3.parentElement;
    return {
      inAdvanced: adv.contains(note),
      after: !!(pills.compareDocumentPosition(note) & 4 /* DOCUMENT_POSITION_FOLLOWING */),
      inStep3: step3.contains(note),
    };
  });
  expect(where.inAdvanced, 'note inside Advanced').toBe(true);
  expect(where.after, 'note after the pills').toBe(true);
  expect(where.inStep3, 'note not in step 3').toBe(false);
});

async function toggleFollows(page) {
  await open(page);
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('2');
  const off = await soundStates(page);
  await expect(id(page, 'mode-processed')).toContainText(copy.player.loss);
  await expect(id(page, 'mode-processed')).not.toContainText(copy.player.aided);
  await openAdvanced(page); // the note now lives in Advanced (T-032)
  await expect(id(page, 'aid-note')).toBeVisible();
  await startPlaying(page);
  await id(page, 'mode-processed').click();
  await expect.poll(async () => (await playback(page)).mode).toBe('loss');
  await id(page, 'aid-on').click();
  expect((await settings(page)).aid.enabled).toBe(true);
  await expect(id(page, 'mode-processed')).toContainText(copy.player.aided);
  await waitPlaying(page);
  await expect.poll(async () => (await playback(page)).mode).toBe('aided');
  const aidedAudio = await page.evaluate(async () => !!(await globalThis.__hearingSim.getRendered('aided')));
  expect(aidedAudio).toBe(true);
  const on = await soundStates(page);
  expect(Object.values(on).filter(Boolean).length).toBeGreaterThan(Object.values(off).filter(Boolean).length);
  await expectPictureMatchesHeard(page);
  await id(page, 'aid-off').click();
  expect((await settings(page)).aid.enabled).toBe(false);
  await expect(id(page, 'mode-processed')).toContainText(copy.player.loss);
  await waitPlaying(page);
  await expect.poll(async () => (await playback(page)).mode).toBe('loss');
  expect(await soundStates(page)).toEqual(off);
}
test('TC-104 toggling the aid changes the second mode label, the audio and the sound picture (T-013#AC-2)', async ({ page }) => {
  await toggleFollows(page);
});

test('TC-105 aid toggle edge: repeated toggling, normal hearing and Original mode stay consistent (T-013#AC-2)', async ({ page }) => {
  await open(page);
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('0');
  const before = await soundStates(page);
  for (let i = 0; i < 3; i++) {
    await id(page, 'aid-on').click();
    await id(page, 'aid-off').click();
  }
  expect((await settings(page)).aid.enabled).toBe(false);
  expect(await soundStates(page)).toEqual(before);
  // Normal hearing: aid has zero gain, so the picture is unchanged with the aid on.
  await id(page, 'aid-on').click();
  expect(await soundStates(page)).toEqual(before);
  expect((await settings(page)).aid.left.gains.every((g) => g === 0)).toBe(true);
  // Original mode stays Original when the aid toggles during playback.
  await startPlaying(page);
  await id(page, 'mode-original').click();
  await expect.poll(async () => (await playback(page)).mode).toBe('original');
  await id(page, 'aid-off').click();
  await id(page, 'aid-on').click();
  expect((await playback(page)).mode).toBe('original');
  await expect(id(page, 'mode-original')).toContainText(copy.player.original);
});
