// TC-015 TC-016 TC-050 TC-051 TC-053 TC-054 TC-056 TC-057 TC-059 TC-060
import { test, expect } from '@playwright/test';
import {
  copy, id, open, playback, sourceCount, delayWorker, waitPlaying, startPlaying, openAdvanced,
  bufferStats, matchesRendered, expectSafeBuffer, expectOneAtATime,
} from './page-helpers.js';

const lastSource = (page) => page.evaluate(() => {
  const s = globalThis.__spy.sources.at(-1);
  return { offset: s.offset };
});

// Run an action and check that playback restarts at the position it had.
async function keepsPosition(page, action) {
  const count = await sourceCount(page);
  const before = (await playback(page)).position;
  const started = Date.now();
  await action();
  await expect.poll(() => sourceCount(page)).toBeGreaterThan(count);
  await waitPlaying(page);
  const elapsed = (Date.now() - started) / 1000;
  const { offset } = await lastSource(page);
  const after = (await playback(page)).position;
  for (const p of [offset, after]) {
    expect(p).toBeGreaterThanOrEqual(before - 0.15);
    expect(p).toBeLessThanOrEqual(before + elapsed + 0.3);
  }
}

test('TC-015 toggling Original/processed or scene during playback keeps position', async ({ page }) => {
  await open(page);
  await startPlaying(page);
  await openAdvanced(page);
  await page.waitForTimeout(800);
  await keepsPosition(page, () => id(page, 'mode-original').click());
  expect((await playback(page)).mode).toBe('original');
  await keepsPosition(page, () => id(page, 'mode-processed').click());
  expect((await playback(page)).mode).toBe('loss');
  await keepsPosition(page, () => id(page, 'scene-soft').click());
});

test('TC-016 stop, volume, meter and the quiet note are available during playback', async ({ page }) => {
  await open(page);
  await startPlaying(page);
  for (const name of ['stop', 'volume', 'meter']) await expect(id(page, name)).toBeVisible();
  await expect(id(page, 'stop')).toBeEnabled();
  await expect(id(page, 'volume')).toBeEnabled();
  await expect(id(page, 'quiet-note')).toBeHidden();
  await openAdvanced(page);
  await id(page, 'scene-soft').click();
  await id(page, 'kind-overall').click();
  const severity = id(page, 'severity');
  await severity.fill((await severity.getAttribute('max')) ?? '3');
  await severity.blur();
  await expect(id(page, 'quiet-note')).toBeVisible({ timeout: 10000 });
  await expect(id(page, 'quiet-note')).toContainText(copy.play.quiet);
  if (!(await playback(page)).playing) await id(page, 'play').click();
  await waitPlaying(page);
  await id(page, 'stop').click();
  await waitPlaying(page, false);
});

test('TC-050 offline: voice sample plays original and loss from render output only', async ({ page, context }) => {
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await open(page);
  await context.setOffline(true);
  await startPlaying(page);
  await id(page, 'mode-original').click();
  await expect.poll(async () => (await playback(page)).mode).toBe('original');
  await expect.poll(() => matchesRendered(page, 'original')).toBe(true);
  expectSafeBuffer(await bufferStats(page));
  await id(page, 'mode-processed').click();
  await expect.poll(async () => (await playback(page)).mode).toBe('loss');
  await expect.poll(() => matchesRendered(page, 'loss')).toBe(true);
  expectSafeBuffer(await bufferStats(page));
  expect(requests.filter((u) => !/^(file|blob|data):/.test(u))).toEqual([]);
});

test('TC-051 offline edge: pause, resume, loudest settings; every buffer is safe', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await context.setOffline(true);
  await startPlaying(page);
  await id(page, 'volume').fill('1');
  await id(page, 'play').click();
  await waitPlaying(page, false);
  await id(page, 'play').click();
  await waitPlaying(page);
  await openAdvanced(page);
  await id(page, 'scene-loud').click();
  await id(page, 'mode-original').click();
  await id(page, 'mode-processed').click();
  await page.waitForTimeout(1000);
  const count = await sourceCount(page);
  for (let i = 0; i < count; i++) expectSafeBuffer(await bufferStats(page, i));
  expect(errors).toEqual([]);
});

test('TC-053 mode or scene change fades 50 ms and keeps one source at a time', async ({ page }) => {
  await open(page);
  await startPlaying(page);
  await openAdvanced(page);
  for (const name of ['mode-original', 'mode-processed', 'scene-loud']) {
    await page.waitForTimeout(400);
    const count = await sourceCount(page);
    await keepsPosition(page, () => id(page, name).click());
    const old = await page.evaluate((i) => {
      const s = globalThis.__spy.sources[i];
      return { called: s.stopCalled, at: s.stopAt };
    }, count - 1);
    expect(old.at - old.called, `${name}: old source stops after the fade`).toBeGreaterThanOrEqual(0.04);
    expect(old.at - old.called).toBeLessThanOrEqual(0.12);
  }
  await expectOneAtATime(page);
});

test('TC-054 edge: rapid toggling and re-clicking never overlaps sources', async ({ page }) => {
  await open(page);
  await startPlaying(page);
  await openAdvanced(page);
  for (const name of ['mode-original', 'mode-processed', 'mode-original', 'mode-original',
    'scene-soft', 'scene-loud', 'mode-processed', 'play', 'play', 'mode-original']) {
    await id(page, name).click();
  }
  await page.waitForTimeout(1500);
  await expectOneAtATime(page);
  const state = await playback(page);
  expect(state.playing).toBe(true);
  expect(state.mode).toBe('original');
  await expect.poll(() => matchesRendered(page, 'original')).toBe(true);
});

const paramsSince = (page, i) => page.evaluate((n) => globalThis.__spy.params.slice(n), i);
const paramCount = (page) => page.evaluate(() => globalThis.__spy.params.length);
const peakOf = (p) => p.max ?? p.value;

test('TC-056 volume gain is slider squared, ramped over 50 ms and never above 1', async ({ page }) => {
  await open(page);
  await startPlaying(page);
  for (const slider of [0.6, 0.3, 0.9]) {
    const start = await paramCount(page);
    await id(page, 'volume').fill(String(slider));
    await page.waitForTimeout(200);
    const calls = await paramsSince(page, start);
    const ramp = calls.find((p) => p.name !== 'value' && p.name !== 'setValueAtTime'
      && Math.abs(p.value - slider * slider) < 0.005);
    expect(ramp, `ramp to ${slider * slider}: ${JSON.stringify(calls)}`).toBeTruthy();
    expect((await playback(page)).volume).toBeCloseTo(slider, 5);
  }
  for (const p of await paramsSince(page, 0)) expect(peakOf(p)).toBeLessThanOrEqual(1);
});

test('TC-057 volume edge: 0, 1, out-of-range values and fast movement', async ({ page }) => {
  await open(page);
  await startPlaying(page);
  const slider = id(page, 'volume');
  for (const v of ['0', '1', '0.5', '0', '1']) await slider.fill(v);
  for (const v of ['5', '-3', 'abc']) {
    await slider.evaluate((el, value) => {
      el.value = value;
      el.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
      el.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    }, v);
    const { volume } = await playback(page);
    expect(volume).toBeGreaterThanOrEqual(0);
    expect(volume).toBeLessThanOrEqual(1);
  }
  await slider.fill('0');
  await page.waitForTimeout(200);
  expect((await playback(page)).volume).toBe(0);
  for (const p of await paramsSince(page, 0)) {
    expect(Number.isFinite(peakOf(p))).toBe(true);
    expect(peakOf(p)).toBeLessThanOrEqual(1);
  }
});

test('TC-059 cancel stops playback and stale audio is not played as the new setting', async ({ page }) => {
  await open(page);
  await startPlaying(page);
  await openAdvanced(page);
  const oldRms = (await bufferStats(page)).left.rms;
  await delayWorker(page, 3000);
  await id(page, 'scene-soft').click();
  await expect(id(page, 'busy')).toBeVisible();
  await id(page, 'cancel').click();
  await waitPlaying(page, false);
  await expect(id(page, 'busy')).toBeHidden();
  const count = await sourceCount(page);
  await page.waitForTimeout(3500);
  expect(await sourceCount(page)).toBe(count);
  await delayWorker(page, 0);
  await id(page, 'play').click();
  await waitPlaying(page);
  const scene = await page.evaluate(() => globalThis.__hearingSim.getSettings().scene);
  if (scene === 50) expect((await bufferStats(page)).left.rms).toBeLessThan(oldRms - 10);
});

test('TC-060 edge: a newer change supersedes a pending render; old audio plays meanwhile', async ({ page }) => {
  await open(page);
  await startPlaying(page);
  await openAdvanced(page);
  const oldRms = (await bufferStats(page)).left.rms;
  const count = await sourceCount(page);
  await delayWorker(page, 1500);
  await id(page, 'scene-soft').click();
  await expect(id(page, 'busy')).toBeVisible();
  expect((await playback(page)).playing).toBe(true);
  expect(await sourceCount(page)).toBe(count);
  await id(page, 'scene-loud').click();
  await expect(id(page, 'busy')).toBeHidden({ timeout: 15000 });
  await waitPlaying(page);
  // loud is 15 dB above normal; the superseded soft render must never be started
  const total = await sourceCount(page);
  expect(total).toBeGreaterThan(count);
  for (let i = count; i < total; i++) expect((await bufferStats(page, i)).left.rms).toBeGreaterThan(oldRms + 5);
  await expectOneAtATime(page);
});
