// TC-176 TC-177 TC-178 TC-182 TC-198 TC-200 TC-202 (FR-6 AC-4, T-039): the progress bar
import { test, expect } from '@playwright/test';
import {
  copy, id, open, playback, sourceCount, delayWorker, waitPlaying, openAdvanced, bufferStats, expectOneAtATime,
} from './page-helpers.js';
import { wavFile, fileTile } from '../audio-input/input-helpers.js';

const bar = (page) => id(page, 'position');
const readout = (page) => id(page, 'position-time');
const barValue = async (page) => Number(await bar(page).inputValue());
const offsetOf = (page, i = -1) => page.evaluate((n) => globalThis.__spy.sources.at(n).offset, i);
const near = (actual, expected, tol, what) =>
  expect(Math.abs(actual - expected), `${what}: ${actual} near ${expected}`).toBeLessThanOrEqual(tol);
const settled = (page) => expect(id(page, 'busy')).toBeHidden({ timeout: 30000 });

async function loadWav(page, name, seconds) {
  await fileTile(page).click();
  await id(page, 'file-input').setInputFiles(wavFile(name, seconds));
  await expect(id(page, 'source-info')).toContainText(name);
}
// Pass setup without starting playback.
async function passSetup(page) {
  await id(page, 'setup-reopen').click();
  await id(page, 'setup-skip').click();
  await expect(id(page, 'setup')).toBeHidden();
}
async function play(page) {
  await id(page, 'play').click();
  await settled(page);
  await waitPlaying(page);
}
async function pause(page) {
  await id(page, 'play').click();
  await waitPlaying(page, false);
}
async function expectStoppedAtZero(page, total) {
  await waitPlaying(page, false);
  await expect.poll(async () => (await playback(page)).position).toBe(0);
  await expect.poll(() => barValue(page)).toBe(0);
  await expect(readout(page)).toHaveText(`0:00 / ${total}`);
}
// A point of the bar's track, as a fraction of its width.
async function at(page, fraction) {
  const box = await bar(page).boundingBox();
  return { x: box.x + box.width * fraction, y: box.y + box.height / 2 };
}

async function showsAndFollows({ page }) {
  await open(page);
  await id(page, 'sample-sweep').click();
  await expect(readout(page)).toHaveText('0:00 / 0:10');
  await expect(bar(page)).toHaveAttribute('type', 'range');
  await expect(bar(page)).toHaveAttribute('min', '0');
  await expect(bar(page)).toHaveAttribute('max', '10');
  await expect(bar(page)).toHaveAttribute('step', '0.1');
  await expect(bar(page)).toHaveAttribute('aria-valuetext',
    copy.play.position_value.replace('{time}', '0:00').replace('{total}', '0:10'));
  await expect(bar(page)).toHaveAccessibleName(new RegExp(copy.play.position, 'i'));
  const playBox = await id(page, 'play').boundingBox();
  expect((await bar(page).boundingBox()).y).toBeGreaterThanOrEqual(playBox.y + playBox.height - 1);

  await passSetup(page);
  await play(page);
  await expect.poll(() => barValue(page)).toBeGreaterThan(1.5);
  near(await barValue(page), (await playback(page)).position, 0.5, 'bar follows playback');
  await expect(readout(page)).toHaveText(/^0:0[1-9] \/ 0:10$/);
  await pause(page);
  const held = await barValue(page);
  await page.waitForTimeout(700);
  near(await barValue(page), held, 0.15, 'bar holds while paused');
  near(held, (await playback(page)).position, 0.3, 'bar at the paused position');

  await expect(id(page, 'sample-voice')).toBeEnabled({ timeout: 30000 });
  await id(page, 'sample-voice').click();
  await expect(readout(page)).toHaveText(/^0:00 \/ 0:3[23]$/);
  await loadWav(page, 'long.wav', 75);
  await expect(readout(page)).toHaveText('0:00 / 1:15');
  await loadWav(page, 'short.wav', 2);
  await expect(readout(page)).toHaveText('0:00 / 0:02');
  await play(page);
  await expectStoppedAtZero(page, '0:02');
}
test('TC-176 the bar shows position and total and follows playback', showsAndFollows);
test('TC-198 a loaded sound shows position and total; the bar follows playback (T-039#AC-1)', showsAndFollows);

async function moves({ page }) {
  test.setTimeout(90000);
  await open(page);
  await loadWav(page, 'seek.wav', 30);
  await passSetup(page);

  // Stopped, before any render: arrow keys move 5 s and Play starts there.
  await bar(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(readout(page)).toHaveText('0:05 / 0:30');
  await page.keyboard.press('ArrowRight');
  await expect(readout(page)).toHaveText('0:10 / 0:30');
  await page.keyboard.press('ArrowLeft');
  await expect(readout(page)).toHaveText('0:05 / 0:30');
  expect(await sourceCount(page)).toBe(0);
  await play(page);
  near(await offsetOf(page, 0), 5, 0.2, 'play starts at the keyed position');

  // Playing, by key. A seek needs no render, so a slow worker does not delay it.
  await delayWorker(page, 5000);
  let count = await sourceCount(page);
  const before = (await playback(page)).position;
  await bar(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => sourceCount(page), { timeout: 2000 }).toBeGreaterThan(count);
  near(await offsetOf(page), before + 5, 1, 'arrow while playing');
  await expect(id(page, 'busy')).toBeHidden();
  await waitPlaying(page);

  // Playing, by pointer.
  count = await sourceCount(page);
  const click = await at(page, 0.5);
  await page.mouse.click(click.x, click.y);
  await expect.poll(() => sourceCount(page), { timeout: 2000 }).toBeGreaterThan(count);
  near(await offsetOf(page), 15, 1.5, 'click while playing');

  // Drag: only the readout moves until release.
  count = await sourceCount(page);
  const from = await at(page, 0.5);
  const to = await at(page, 0.8);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  const held = await barValue(page);
  near(held, 24, 2, 'thumb under the pointer');
  await expect(readout(page)).toHaveText(/^0:2[2-6] \/ 0:30$/);
  await page.waitForTimeout(700);
  expect(await barValue(page), 'ticks do not move a held thumb').toBe(held);
  expect(await sourceCount(page), 'no seek before release').toBe(count);
  await page.mouse.up();
  await expect.poll(() => sourceCount(page), { timeout: 2000 }).toBeGreaterThan(count);
  near(await offsetOf(page), held, 0.3, 'released position');
  await waitPlaying(page);

  // Paused: moving only sets where Play starts.
  await pause(page);
  count = await sourceCount(page);
  const low = await at(page, 0.3);
  await page.mouse.click(low.x, low.y);
  const target = await barValue(page);
  near(target, 9, 1.5, 'click while paused');
  await page.waitForTimeout(500);
  expect(await sourceCount(page)).toBe(count);
  expect((await playback(page)).playing).toBe(false);
  await play(page);
  near(await offsetOf(page), target, 0.2, 'play starts at the new position');
  await expectOneAtATime(page);
}
test('TC-177 moving the bar by pointer or keys plays or starts there', moves);
test('TC-200 pointer or 5 s keys, applied on release, while playing or paused (T-039#AC-2)', moves);

// At or past the end it stops at 0.
async function pastTheEnd(page) {
  await open(page);
  await id(page, 'sample-sweep').click();
  await passSetup(page);
  await play(page);
  await bar(page).fill('10');
  await expectStoppedAtZero(page, '0:10');
  await play(page);
  near(await offsetOf(page), 0, 0.2, 'starts from the beginning');
  await pause(page);
  const count = await sourceCount(page);
  await bar(page).fill('10');
  await expectStoppedAtZero(page, '0:10');
  expect(await sourceCount(page)).toBe(count);
  // Arrow key past the end.
  await bar(page).fill('8');
  await bar(page).focus();
  await page.keyboard.press('ArrowRight');
  await expectStoppedAtZero(page, '0:10');
}
// A position set before setup survives it.
async function beforeSetup(page) {
  await open(page);
  await id(page, 'sample-sweep').click();
  await bar(page).fill('6');
  await expect(readout(page)).toHaveText('0:06 / 0:10');
  await id(page, 'play').click();
  await expect(id(page, 'setup')).toBeVisible();
  expect(await sourceCount(page)).toBe(0);
  await id(page, 'setup-done').click();
  await page.waitForTimeout(700);
  await settled(page);
  if (!(await playback(page)).playing) await id(page, 'play').click();
  await waitPlaying(page);
  near(await offsetOf(page, 0), 6, 0.2, 'position survives setup');
}
// A seek during a render moves the old audio; the new render starts from the latest position.
async function duringRender(page) {
  await open(page);
  await loadWav(page, 'during.wav', 30);
  await passSetup(page);
  await play(page);
  await openAdvanced(page);
  const oldRms = (await bufferStats(page)).left.rms;
  let count = await sourceCount(page);
  await delayWorker(page, 3000);
  await id(page, 'scene-soft').click();
  await expect(id(page, 'busy')).toBeVisible();
  const started = Date.now();
  await bar(page).fill('12');
  await expect.poll(() => sourceCount(page), { timeout: 2000 }).toBe(count + 1);
  near(await offsetOf(page), 12, 0.2, 'old audio moves');
  near((await bufferStats(page)).left.rms, oldRms, 0.1, 'still the old render');
  await expect(id(page, 'busy')).toBeVisible();
  await expect.poll(() => sourceCount(page), { timeout: 30000 }).toBe(count + 2);
  const elapsed = (Date.now() - started) / 1000;
  const offset = await offsetOf(page);
  expect(offset).toBeGreaterThanOrEqual(12);
  expect(offset).toBeLessThanOrEqual(12 + elapsed + 0.3);
  expect((await bufferStats(page)).left.rms).toBeLessThan(oldRms - 5);

  // The old audio ends before the render does: the render is kept, not played.
  await settled(page);
  count = await sourceCount(page);
  await id(page, 'scene-loud').click();
  await expect(id(page, 'busy')).toBeVisible();
  await bar(page).fill('29.5');
  await expect.poll(() => sourceCount(page), { timeout: 2000 }).toBe(count + 1);
  await expectStoppedAtZero(page, '0:30');
  await settled(page);
  await page.waitForTimeout(500);
  expect(await sourceCount(page)).toBe(count + 1);
  expect((await playback(page)).playing).toBe(false);
  await delayWorker(page, 0);
  await play(page);
  near(await offsetOf(page), 0, 0.2, 'starts from the beginning');
  expect((await bufferStats(page)).left.rms).toBeGreaterThan(oldRms + 5);
  await expectOneAtATime(page);
}
// A new sound is stopped at 0:00.
async function newSound(page) {
  await open(page);
  await loadWav(page, 'first.wav', 30);
  await passSetup(page);
  await expect(id(page, 'sample-voice')).toBeEnabled({ timeout: 30000 });
  for (const [name, total] of [['sweep', /^0:00 \/ 0:10$/], ['voice', /^0:00 \/ 0:3[23]$/], ['noise', /^0:00 \/ 0:3[23]$/]]) {
    for (const playing of [true, false]) {
      await loadWav(page, `before-${name}-${playing}.wav`, 30);
      await play(page);
      await bar(page).fill('12');
      if (!playing) await pause(page);
      await id(page, `sample-${name}`).click();
      await waitPlaying(page, false);
      await expect.poll(() => barValue(page)).toBe(0);
      expect((await playback(page)).position).toBe(0);
      await expect(readout(page)).toHaveText(total);
    }
  }
  // A new file, from a moved position.
  await bar(page).fill('7');
  await loadWav(page, 'next.wav', 20);
  await expectStoppedAtZero(page, '0:20');
  await page.waitForTimeout(500);
  await settled(page);
  expect((await playback(page)).playing).toBe(false);
  await play(page);
  near(await offsetOf(page), 0, 0.2, 'new sound starts at 0');
}

test('TC-178 seek past the end stops at 0:00', async ({ page }) => pastTheEnd(page));
test('TC-178 a position set before setup survives it', async ({ page }) => beforeSetup(page));
test('TC-178 a seek during a render moves the old audio and the new render follows', async ({ page }) => {
  test.setTimeout(90000);
  await duringRender(page);
});
test('TC-182 choosing a new sound stops playback at 0:00', async ({ page }) => {
  test.setTimeout(120000);
  await newSound(page);
});
test('TC-202 end of the bar (T-039#AC-3)', async ({ page }) => pastTheEnd(page));
test('TC-202 before setup (T-039#AC-3)', async ({ page }) => beforeSetup(page));
test('TC-202 during a render (T-039#AC-3)', async ({ page }) => {
  test.setTimeout(90000);
  await duringRender(page);
});
test('TC-202 a new sound (T-039#AC-3)', async ({ page }) => {
  test.setTimeout(120000);
  await newSound(page);
});
