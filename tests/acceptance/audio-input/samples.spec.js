// TC-001 TC-072
import { test, expect } from '@playwright/test';
import { id, open, expectSourceLoaded, expectPlays, source } from './input-helpers.js';

test('TC-001 voice is loaded on open; each sample loads and plays', async ({ page }) => {
  await open(page);
  await expectSourceLoaded(page);
  const voice = await source(page);
  // the recording, 32.8 s +-0.2
  expect(voice.length).toBeGreaterThanOrEqual(32.6 * 48000);
  expect(voice.length).toBeLessThanOrEqual(33.0 * 48000);
  await id(page, 'sample-noise').click();
  await expect.poll(async () => (await source(page)).hash).not.toBe(voice.hash);
  const noise = await source(page);
  expect(noise.length).toBe(voice.length);
  await id(page, 'sample-sweep').click();
  await expect.poll(async () => (await source(page)).hash).not.toBe(noise.hash);
  expect((await source(page)).length).toBe(10 * 48000);
  await expectPlays(page);
  await id(page, 'sample-voice').click();
  await expect.poll(async () => (await source(page)).hash).toBe(voice.hash);
});

test('TC-072 picking a sample twice loads identical audio', async ({ page }) => {
  await open(page);
  for (const name of ['noise', 'sweep']) {
    await id(page, `sample-${name}`).click();
    await expectSourceLoaded(page);
    const first = await source(page);
    await id(page, 'sample-voice').click();
    await id(page, `sample-${name}`).click();
    await expect.poll(() => source(page)).toEqual(first);
  }
});
