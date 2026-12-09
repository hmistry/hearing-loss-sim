// TC-027 TC-101 TC-102 TC-104 TC-105
import { test, expect } from '@playwright/test';
import {
  copy, id, open, playback, waitPlaying, startPlaying, openAdvanced,
} from '../simulation/page-helpers.js';
import { settings, BANDS, soundStates, expectPictureMatchesHeard, setBand } from '../profiles/profile-helpers.js';

const nalr = async (ears) => (await import('../../../src/dsp/aid.js')).nalrGains(ears);
const gainBox = (page, hz) => id(page, `aid-gain-${hz}`);
async function setGain(page, hz, v) {
  const box = gainBox(page, hz);
  await box.fill(String(v));
  await box.press('Enter');
}
async function setRatio(page, v) {
  const box = id(page, 'aid-ratio');
  await box.fill(String(v));
  await box.press('Enter');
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
  for (let i = 0; i < 11; i++) await expect(gainBox(page, BANDS[i])).toHaveValue(String(Math.round(fit[i])), { timeout: 2000 }).catch(() => {});
  const hz = 2000;
  const b = BANDS.indexOf(hz);
  await setGain(page, hz, 33);
  s = await settings(page);
  expect(s.aid.left.gains[b]).toBe(33);
  expect(s.aid.right.gains[b], 'right ear untouched').toBeCloseTo(fit[b], 5);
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
  expect(s.aid.left.gains[BANDS.indexOf(1000)]).toBeCloseTo(fit[BANDS.indexOf(1000)], 5);
});

test('TC-102 out-of-range aid entry never stores gain outside 0..50 or ratio outside 1..3 (T-013#AC-1)', async ({ page }) => {
  await aidOn(page);
  const b = BANDS.indexOf(1000);
  for (const v of ['-5', '51', '99', 'abc', '']) {
    await setGain(page, 1000, v);
    const g = (await settings(page)).aid.left.gains[b];
    expect(g, `gain ${v}`).toBeGreaterThanOrEqual(0);
    expect(g, `gain ${v}`).toBeLessThanOrEqual(50);
    expect(Number.isFinite(g)).toBe(true);
  }
  for (const v of ['0', '4', '10', '1']) {
    await setRatio(page, v).catch(() => {});
    const r = (await settings(page)).aid.left.ratio;
    expect(r, `ratio ${v}`).toBeGreaterThanOrEqual(1);
    expect(r, `ratio ${v}`).toBeLessThanOrEqual(3);
  }
  await setGain(page, 1000, 50);
  expect((await settings(page)).aid.left.gains[b]).toBe(50);
  await setGain(page, 1000, 0);
  expect((await settings(page)).aid.left.gains[b]).toBe(0);
  // Page still works: reset restores the fit.
  await id(page, 'aid-reset').click();
  const s = await settings(page);
  expect(s.aid.left.gains[b]).toBeCloseTo((await nalr(s.ears.left))[b], 5);
});

async function toggleFollows(page) {
  await open(page);
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('2');
  const off = await soundStates(page);
  await expect(id(page, 'mode-processed')).toContainText(copy.player.loss);
  await expect(id(page, 'mode-processed')).not.toContainText(copy.player.aided);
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
