// TC-018 TC-020 TC-062 TC-063 TC-065 TC-066
import { test, expect } from '@playwright/test';
import {
  copy, id, open, playback, sourceCount, waitPlaying, startPlaying, openAdvanced,
  bufferStats, expectSafeBuffer,
} from './page-helpers.js';

test('TC-018 first play shows setup with checks and reference; skip and reopen; volume starts low', async ({ page }) => {
  await open(page);
  await expect(id(page, 'volume')).toHaveValue('0.25');
  await id(page, 'play').click();
  const setup = id(page, 'setup');
  await expect(setup).toBeVisible();
  await expect(setup).toContainText(copy.setup.headphones);
  await expect(setup).toContainText(copy.setup.device);
  await expect(setup).toContainText(copy.setup.volume);
  for (const name of ['check-left', 'check-right', 'reference', 'setup-skip', 'setup-done']) {
    await expect(id(page, name)).toBeVisible();
  }
  await id(page, 'setup-skip').click();
  await expect(setup).toBeHidden();
  expect((await playback(page)).volume).toBe(0.25);
  await id(page, 'setup-reopen').click();
  await expect(setup).toBeVisible();
  await id(page, 'setup-done').click();
  await expect(setup).toBeHidden();
});

test('TC-020 the disclaimer is visible', async ({ page }) => {
  await open(page);
  await expect(id(page, 'disclaimer')).toBeVisible();
  await expect(id(page, 'disclaimer')).toContainText(copy.app.disclaimer);
});

test('TC-062 no audio before setup is passed; opening setup stops playback', async ({ page }) => {
  await open(page);
  await id(page, 'sample-sweep').click();
  await id(page, 'play').click();
  await expect(id(page, 'setup')).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await sourceCount(page)).toBe(0);
  expect((await playback(page)).playing).toBe(false);
  await id(page, 'setup-done').click();
  await page.waitForTimeout(700);
  await expect(id(page, 'busy')).toBeHidden({ timeout: 30000 });
  if (!(await playback(page)).playing) await id(page, 'play').click();
  await waitPlaying(page);
  await id(page, 'setup-reopen').click();
  await expect(id(page, 'setup')).toBeVisible();
  await waitPlaying(page, false);
});

test('TC-063 edge: other controls and dismissing setup start no audio', async ({ page }) => {
  await open(page);
  await openAdvanced(page);
  await id(page, 'mode-original').click();
  await id(page, 'scene-loud').click();
  await id(page, 'sample-voice').click();
  await page.waitForTimeout(700);
  expect(await sourceCount(page)).toBe(0);
  await id(page, 'play').click();
  await expect(id(page, 'setup')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  expect(await sourceCount(page)).toBe(0);
  expect((await playback(page)).playing).toBe(false);
});

const rmsOf = (stats) => [stats.left.rms, stats.right.rms];

// Press a setup button and return the statistics of the buffer it played.
async function heard(page, name) {
  const count = await sourceCount(page);
  await id(page, name).click();
  await expect.poll(() => sourceCount(page)).toBeGreaterThan(count);
  const stats = await bufferStats(page);
  expectSafeBuffer(stats);
  return stats;
}
async function setupSounds(page) {
  return {
    left: await heard(page, 'check-left'),
    right: await heard(page, 'check-right'),
    reference: await heard(page, 'reference'),
  };
}
async function changeSettings(page) {
  await id(page, 'setup-skip').click();
  await openAdvanced(page);
  await id(page, 'scene-loud').click();
  await id(page, 'kind-noise').click();
  await id(page, 'volume').fill('1');
  await id(page, 'setup-reopen').click();
}

test('TC-065 check tones and reference have fixed levels regardless of settings', async ({ page }) => {
  await open(page);
  await id(page, 'play').click();
  const before = await setupSounds(page);
  // 1 s tone at -21 dBFS RMS, other channel silent
  expect(before.left.length).toBe(48000);
  expect(before.left.left.rms).toBeGreaterThan(-25);
  expect(before.left.left.rms).toBeLessThan(-20);
  expect(before.left.right.peak).toBe(0);
  // voice scaled to 65 dB SPL; ungated RMS is a little below the gated -21 dBFS
  expect(before.reference.left.rms).toBeGreaterThan(-28);
  expect(before.reference.left.rms).toBeLessThan(-19);
  await changeSettings(page);
  const after = await setupSounds(page);
  for (const name of ['left', 'right', 'reference']) {
    expect(after[name].length).toBe(before[name].length);
    expect(rmsOf(after[name])).toEqual(rmsOf(before[name]));
  }
});

test('TC-066 edge: right tone is right only; repeated presses stay at the same level', async ({ page }) => {
  await open(page);
  await id(page, 'play').click();
  const first = await heard(page, 'check-right');
  expect(first.right.rms).toBeGreaterThan(-25);
  expect(first.right.rms).toBeLessThan(-20);
  expect(first.left.peak).toBe(0);
  for (let i = 0; i < 4; i++) await id(page, 'check-right').click();
  await changeSettings(page);
  const again = await heard(page, 'check-right');
  expect(rmsOf(again)).toEqual(rmsOf(first));
  const count = await sourceCount(page);
  for (let i = 0; i < count; i++) expectSafeBuffer(await bufferStats(page, i));
});
