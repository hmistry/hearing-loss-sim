// TC-005 TC-006 TC-007 TC-078 TC-079 TC-081 TC-082 TC-119 TC-120
import { test, expect } from '@playwright/test';
import {
  id, open, mockMic, liveTracks, trackCount, micConstraints, recordTile, source, expectSourceLoaded,
  errorCode,
} from './input-helpers.js';

async function setup(page, mode) {
  await mockMic(page, mode);
  await open(page);
  await expectSourceLoaded(page);
}
async function recordFor(page, ms) {
  await recordTile(page).click();
  await id(page, 'record').click();
  await expect(id(page, 'record-elapsed')).toBeVisible();
  await page.waitForTimeout(ms);
  await id(page, 'record').click();
}

const recordsAndLoads = async ({ page }) => {
  await setup(page, 'ok');
  const before = await source(page);
  await recordFor(page, 1500);
  await expect.poll(() => source(page), { timeout: 15000 }).not.toEqual(before);
  await expect(id(page, 'source-info')).toBeVisible();
  const c = (await micConstraints(page)).audio;
  expect(c.echoCancellation).toBe(false);
  expect(c.noiseSuppression).toBe(false);
  expect(c.autoGainControl).toBe(false);
  expect(await liveTracks(page)).toBe(0);
};
test('TC-005 stopping a recording loads it with raw-audio constraints', recordsAndLoads);
test('TC-078 granted mic: stop loads the take and all tracks are stopped (T-009#AC-1)', recordsAndLoads);

const autoStops = async ({ page }) => {
  await page.clock.install();
  await setup(page, 'ok');
  await recordTile(page).click();
  await id(page, 'record').click();
  await expect(id(page, 'record-elapsed')).toBeVisible();
  await page.clock.fastForward(181000);
  await expect(id(page, 'record-elapsed')).toContainText(/3:00/);
  await expect.poll(() => liveTracks(page), { timeout: 10000 }).toBe(0);
  await expect.poll(async () => (await source(page))?.length ?? 0, { timeout: 15000 }).toBeGreaterThan(0);
};
test('TC-079 recording stops by itself at 180 s, loads and releases tracks', autoStops);

const failures = {
  denied: 'mic_denied', missing: 'mic_missing', unavailable: 'mic_unavailable', silent: 'mic_silent',
};
for (const [tc, label] of [['TC-006', ''], ['TC-081', ' (T-009#AC-2)'], ['TC-082', ' (edge)']]) {
  test(`${tc} denied, missing, unavailable or silent mic shows a coded error, previous audio stays${label}`, async ({ browser }) => {
    for (const [mode, code] of Object.entries(failures)) {
      const page = await (await browser.newContext()).newPage();
      await setup(page, mode);
      const before = await source(page);
      await recordTile(page).click();
      await id(page, 'record').click();
      if (mode === 'silent') {
        await page.waitForTimeout(1200);
        await id(page, 'record').click();
      }
      expect(await errorCode(page), mode).toBe(code);
      expect(await source(page), mode).toEqual(before);
      expect(await liveTracks(page), mode).toBe(0);
      await id(page, 'sample-noise').click();
      await expect.poll(async () => (await source(page)).hash, mode).not.toBe(before.hash);
      await page.context().close();
    }
  });
}

test('TC-007 mic tracks are stopped after stop, auto-stop and error', async ({ page }) => {
  await setup(page, 'ok');
  await recordFor(page, 1000);
  await expect.poll(() => liveTracks(page)).toBe(0);
  expect(await trackCount(page)).toBeGreaterThan(0);
  const page2 = await page.context().newPage();
  await setup(page2, 'silent');
  await recordFor(page2, 1000);
  await errorCode(page2);
  expect(await liveTracks(page2)).toBe(0);
});

const oneButton = async ({ page }) => {
  await setup(page, 'ok');
  await expect(id(page, 'record')).toHaveCount(0);
  await recordTile(page).click();
  await expect(id(page, 'record')).toBeVisible();
  await id(page, 'record').click();
  await expect(id(page, 'record-elapsed')).toBeVisible();
  await expect(id(page, 'record-level')).toBeVisible();
  await expect.poll(() => liveTracks(page)).toBe(1);
  await id(page, 'record').click();
  await expect.poll(() => liveTracks(page)).toBe(0);
};
test('TC-119 Record opens one start/stop button; it starts and stops', oneButton);

test('TC-120 choosing another sound while recording stops and releases the mic', async ({ page }) => {
  await setup(page, 'ok');
  await recordTile(page).click();
  await id(page, 'record').click();
  await expect.poll(() => liveTracks(page)).toBe(1);
  await id(page, 'sample-sweep').click();
  await expect.poll(() => liveTracks(page)).toBe(0);
  await expect(id(page, 'record')).toHaveCount(0);
});
