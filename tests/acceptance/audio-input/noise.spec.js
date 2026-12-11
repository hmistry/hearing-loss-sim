// TC-171 TC-174 TC-181 TC-194 TC-196 (FR-1, T-038): Voice in noise and its background noise steps
import { test, expect } from '@playwright/test';
import {
  copy, id, open, playback, waitPlaying, source, wavFile, fileTile, recordTile,
} from './input-helpers.js';
import { sourceCount, delayWorker, matchesRendered, expectOneAtATime } from '../simulation/page-helpers.js';
import { TALKERS, decodeAsset, keepSource, voiceReady } from './recording-helpers.js';

const FS = 48000;
const SNR = [20, 15, 10, 5];
const STEPS = ['easy', 'moderate', 'challenging', 'difficult'];

async function chooseNoise(page) {
  await id(page, 'sample-noise').click();
  await expect(id(page, 'noise-level')).toBeVisible();
}
async function setStep(page, step) {
  const before = (await source(page)).hash;
  await id(page, 'noise-level').fill(String(step));
  await expect.poll(async () => (await source(page)).hash, { timeout: 15000 }).not.toBe(before);
}
const label = (page, name) => page.getByText(copy.input[name], { exact: true }).filter({ visible: true });

async function slider(page) {
  await open(page);
  await voiceReady(page);
  const level = id(page, 'noise-level');
  await expect(level).toBeHidden();
  await chooseNoise(page);
  await expect(level).toHaveAttribute('type', 'range');
  await expect(level).toHaveAttribute('min', '0');
  await expect(level).toHaveAttribute('max', '3');
  await expect(level).toHaveValue('1');
  await expect(level).toHaveAccessibleName(new RegExp(copy.input.noise_level, 'i'));
  const bar = await level.boundingBox();
  for (let i = 0; i < STEPS.length; i++) {
    await expect(label(page, STEPS[i])).toHaveCount(1);
    const box = await label(page, STEPS[i]).boundingBox();
    expect(box.y, `${STEPS[i]} under the slider`).toBeGreaterThanOrEqual(bar.y + bar.height / 2);
    const centre = box.x + box.width / 2;
    expect(Math.abs(centre - (bar.x + (bar.width * i) / 3)), `${STEPS[i]} position`).toBeLessThanOrEqual(bar.width * 0.12);
  }
  for (const name of ['voice', 'sweep']) {
    await id(page, `sample-${name}`).click();
    await expect(level).toBeHidden();
    await chooseNoise(page);
  }
  await fileTile(page).click();
  await id(page, 'file-input').setInputFiles(wavFile('noise-hidden.wav', 1));
  await expect(level).toBeHidden();
  await chooseNoise(page);
  await recordTile(page).click();
  await expect(level).toBeHidden();
}

test('TC-171 Voice in noise shows 4 steps, default Moderate; hidden for other sounds', async ({ page }) => slider(page));

test('TC-194 the step is labelled, defaults to Moderate, is kept across tile switches, hidden elsewhere', async ({ page }) => {
  await slider(page);
  await chooseNoise(page);
  await setStep(page, 3);
  const mix = await source(page);
  for (const name of ['voice', 'sweep']) {
    await id(page, `sample-${name}`).click();
    await chooseNoise(page);
    await expect(id(page, 'noise-level')).toHaveValue('3');
    await expect.poll(() => source(page)).toEqual(mix);
  }
});

test('TC-181 the babble is 20, 15, 10 and 5 dB below the unchanged voice, as long as the voice', async ({ page }) => {
  test.setTimeout(90000);
  await open(page);
  await voiceReady(page);
  await expect.poll(async () => (await source(page))?.length ?? 0).toBeGreaterThan(30 * FS);
  await keepSource(page, '__voice');
  const voice = await source(page);
  for (let i = 0; i < TALKERS.length; i++) await decodeAsset(page, TALKERS[i], `__talker${i}`);
  await chooseNoise(page);
  await expect.poll(async () => (await source(page)).hash).not.toBe(voice.hash);

  // babble = mix - voice; its gated RMS (400 ms blocks, -30 dB gate, both channels) against the voice's,
  // and its fit to one gain times the sum of the four talkers.
  const measure = () => page.evaluate(() => {
    const g = globalThis;
    const mix = g.__hearingSim.getSource();
    const v = g.__voice;
    const n = v.left.length;
    const gated = (a) => {
      const blocks = [];
      for (let from = 0; from + 19200 <= n; from += 19200) {
        let p = 0;
        for (let k = from; k < from + 19200; k++) p += a.left[k] ** 2 + a.right[k] ** 2;
        blocks.push(p / 38400);
      }
      const floor = Math.max(...blocks) / 1000;
      const kept = blocks.filter((p) => p >= floor);
      return 10 * Math.log10(kept.reduce((s, p) => s + p, 0) / kept.length);
    };
    const babble = {
      left: mix.left.map((x, k) => x - v.left[k]),
      right: mix.right.map((x, k) => x - v.right[k]),
    };
    let rs = 0;
    let ss = 0;
    let rr = 0;
    for (let k = 0; k < n; k++) {
      let sum = 0;
      for (let t = 0; t < 4; t++) sum += g[`__talker${t}`].left[k];
      rs += babble.left[k] * sum;
      ss += sum * sum;
      rr += babble.left[k] ** 2;
    }
    return {
      length: mix.left.length,
      voiceLength: n,
      snr: gated(v) - gated(babble),
      misfit: (rr - (rs * rs) / ss) / rr,
      gain: rs / ss,
    };
  });
  const check = async (step) => {
    const got = await measure();
    expect(got.length).toBe(got.voiceLength);
    expect(Math.abs(got.snr - SNR[step]), `step ${step}: ${got.snr} dB`).toBeLessThanOrEqual(0.5);
    expect(got.gain).toBeGreaterThan(0);
    expect(got.misfit, `step ${step}: babble is one gain times the four talkers`).toBeLessThan(0.001);
  };
  await check(1);
  for (const step of [0, 2, 3, 1]) {
    await setStep(page, step);
    await check(step);
  }
});

const lastOffset = (page) => page.evaluate(() => globalThis.__spy.sources.at(-1).offset);

async function playingKeeps(page) {
  await open(page);
  await voiceReady(page);
  await chooseNoise(page);
  await id(page, 'setup-reopen').click();
  await id(page, 'setup-skip').click();
  await id(page, 'play').click();
  await waitPlaying(page);
  await page.waitForTimeout(2000);
  const count = await sourceCount(page);
  const oldMix = await source(page);
  await delayWorker(page, 2000);
  const before = (await playback(page)).position;
  const started = Date.now();
  await id(page, 'noise-level').fill('3');
  await expect(id(page, 'busy')).toBeVisible();
  expect((await playback(page)).playing).toBe(true);
  expect(await sourceCount(page), 'old audio plays until the new render').toBe(count);
  await expect.poll(() => sourceCount(page), { timeout: 30000 }).toBeGreaterThan(count);
  await expect(id(page, 'busy')).toBeHidden({ timeout: 30000 });
  const elapsed = (Date.now() - started) / 1000;
  await waitPlaying(page);
  const offset = await lastOffset(page);
  expect(offset).toBeGreaterThanOrEqual(before + 1.5);
  expect(offset).toBeLessThanOrEqual(before + elapsed + 0.3);
  expect(await source(page)).not.toEqual(oldMix);
  await expect.poll(() => matchesRendered(page, 'loss')).toBe(true);
  await expectOneAtATime(page);
}

async function pausedKeeps(page) {
  await id(page, 'play').click();
  await waitPlaying(page, false);
  await delayWorker(page, 0);
  const before = (await playback(page)).position;
  const count = await sourceCount(page);
  await setStep(page, 0);
  await expect(id(page, 'busy')).toBeHidden({ timeout: 30000 });
  await page.waitForTimeout(500);
  expect((await playback(page)).playing).toBe(false);
  expect((await playback(page)).position).toBeCloseTo(before, 0);
  expect(await sourceCount(page)).toBe(count);
  await id(page, 'play').click();
  await waitPlaying(page);
  expect(Math.abs((await lastOffset(page)) - before)).toBeLessThanOrEqual(0.3);
  await expect.poll(() => matchesRendered(page, 'loss')).toBe(true);
}

test('TC-174 a noise step keeps the position while playing and while paused', async ({ page }) => {
  test.setTimeout(120000);
  await playingKeeps(page);
  await pausedKeeps(page);
});

test('TC-196 noise step keeps position and state; a mode toggle waits for it; Cancel stops at 0:00', async ({ page }) => {
  test.setTimeout(120000);
  await playingKeeps(page);
  await pausedKeeps(page);

  // A mode toggle during the step waits for the new render.
  await delayWorker(page, 2000);
  let count = await sourceCount(page);
  await id(page, 'noise-level').fill('2');
  await expect(id(page, 'busy')).toBeVisible();
  await id(page, 'mode-original').click();
  await page.waitForTimeout(500);
  expect(await sourceCount(page)).toBe(count);
  await expect(id(page, 'busy')).toBeHidden({ timeout: 30000 });
  await expect.poll(() => matchesRendered(page, 'original')).toBe(true);
  await waitPlaying(page);

  // Cancel stops at 0:00 and keeps the new source.
  const old = await source(page);
  count = await sourceCount(page);
  await delayWorker(page, 3000);
  await id(page, 'noise-level').fill('1');
  await expect(id(page, 'busy')).toBeVisible();
  await id(page, 'cancel').click();
  await waitPlaying(page, false);
  expect((await playback(page)).position).toBe(0);
  await expect(id(page, 'position-time')).toHaveText(/^0:00 \/ 0:3[23]$/);
  await page.waitForTimeout(3500);
  expect(await sourceCount(page)).toBe(count);
  expect(await source(page)).not.toEqual(old);
});
