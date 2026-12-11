// TC-170 TC-180 TC-184 TC-186 TC-190 (FR-1, T-037): recorded voice, 10 s sweep, decoding pending or failed
import { test, expect } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import {
  copy, id, open, source, expectSourceLoaded, expectPlays, waitPlaying, playback, mockMic, wavFile,
  fileTile, recordTile,
} from './input-helpers.js';
import { sourceCount, bufferStats } from '../simulation/page-helpers.js';
import {
  VOICE, TALKERS, assetB64, controlDecoding, decodeCalls, passDecoding, releaseDecoding, decodeAsset, voiceReady,
} from './recording-helpers.js';

const FS = 48000;
const html = new URL('../../../dist/hearing-loss-simulator.html', import.meta.url);

// Normalised correlation of the current source with the decoded voice recording.
async function likeRecording(page) {
  await decodeAsset(page, VOICE, '__asset');
  return page.evaluate(() => {
    const x = globalThis.__hearingSim.getSource().left;
    const y = globalThis.__asset.left;
    let xy = 0;
    let xx = 0;
    let yy = 0;
    for (let i = 0; i < Math.min(x.length, y.length); i++) {
      xy += x[i] * y[i];
      xx += x[i] * x[i];
      yy += y[i] * y[i];
    }
    return { correlation: xy / Math.sqrt(xx * yy), lengthDiff: Math.abs(x.length - y.length) };
  });
}
async function expectVoiceLength(page) {
  const { length, rate } = await source(page);
  expect(rate).toBe(FS);
  expect(length / FS).toBeGreaterThanOrEqual(32.6);
  expect(length / FS).toBeLessThanOrEqual(33.0);
}

test('TC-170 choosing Voice loads the recording (about 33 s) and plays it', async ({ page }) => {
  await open(page);
  await voiceReady(page);
  await id(page, 'sample-sweep').click();
  await expect.poll(async () => (await source(page)).length).toBe(10 * FS);
  await id(page, 'sample-voice').click();
  await expect.poll(async () => (await source(page)).length).toBeGreaterThan(30 * FS);
  await expectVoiceLength(page);
  const match = await likeRecording(page);
  expect(match.correlation).toBeGreaterThan(0.99);
  expect(match.lengthDiff).toBeLessThan(FS / 10);
  await expectPlays(page);
  await expect.poll(() => sourceCount(page)).toBeGreaterThan(0);
  expect((await bufferStats(page)).length / FS).toBeGreaterThan(32.5);
});

test('TC-184 Voice loads on open and plays; each recording is embedded once, page under 2 MB', async ({ page }) => {
  expect(statSync(html).size).toBeLessThanOrEqual(2 * 1024 * 1024);
  const built = readFileSync(html, 'utf8');
  for (const name of [VOICE, ...TALKERS]) {
    // a 200-character run from the middle of the file, on a base64 group boundary
    const b64 = assetB64(name);
    const from = Math.floor(b64.length / 8) * 4;
    expect(built.split(b64.slice(from, from + 200)).length - 1, name).toBe(1);
  }
  await open(page);
  await expectSourceLoaded(page);
  await expectVoiceLength(page);
  await expectPlays(page);
});

test('TC-186 Tone sweep is 10 s', async ({ page }) => {
  await open(page);
  await id(page, 'sample-sweep').click();
  await expect.poll(async () => (await source(page))?.length).toBe(10 * FS);
  expect((await source(page)).rate).toBe(FS);
  await expectPlays(page);
  expect((await bufferStats(page)).length).toBe(10 * FS);
});

async function pending({ page }) {
  await controlDecoding(page, 'pending');
  await open(page);
  await expect(id(page, 'busy')).toContainText(copy.play.processing);
  await expect(id(page, 'busy')).toBeVisible();
  await expect.poll(() => decodeCalls(page)).toBeGreaterThan(0);
  for (const name of ['sample-voice', 'sample-noise', 'play', 'position']) await expect(id(page, name)).toBeDisabled();
  await expect(id(page, 'position-time')).toHaveText('0:00 / 0:00');
  await expect(id(page, 'cancel')).toBeHidden();
  await expect(id(page, 'sample-sweep')).toBeEnabled();
  await id(page, 'setup-reopen').click();
  await expect(id(page, 'reference')).toBeDisabled();
  await id(page, 'setup-skip').click();
  await expect(id(page, 'setup')).toBeHidden();

  // A newer choice supersedes the pending voice.
  await passDecoding(page);
  await id(page, 'sample-sweep').click();
  await expect.poll(async () => (await source(page))?.length).toBe(10 * FS);
  await expect(id(page, 'play')).toBeEnabled();
  await id(page, 'play').click();
  await waitPlaying(page);
  await id(page, 'play').click();
  await waitPlaying(page, false);
  const sweep = await source(page);
  await releaseDecoding(page);
  await voiceReady(page);
  await expect(id(page, 'sample-noise')).toBeEnabled();
  await page.waitForTimeout(500);
  expect(await source(page)).toEqual(sweep);
  await id(page, 'setup-reopen').click();
  await expect(id(page, 'reference')).toBeEnabled();
}

async function readyAfterPending({ page }) {
  await controlDecoding(page, 'pending');
  await open(page);
  await expect(id(page, 'sample-voice')).toBeDisabled();
  await releaseDecoding(page);
  await voiceReady(page);
  await expectSourceLoaded(page);
  await expectVoiceLength(page);
  await expect(id(page, 'play')).toBeEnabled();
  await expect(id(page, 'busy')).toBeHidden();
}

async function failed({ page }) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await mockMic(page, 'ok');
  await controlDecoding(page, 'fail');
  await open(page);
  await expect(id(page, 'error')).toBeVisible({ timeout: 15000 });
  await expect(id(page, 'error')).toHaveAttribute('data-code', 'recordings_failed');
  await expect(id(page, 'error')).toContainText(copy.errors.recordings_failed);
  await expect(id(page, 'busy')).toBeHidden();
  for (const name of ['sample-voice', 'sample-noise']) await expect(id(page, name)).toBeDisabled();
  await passDecoding(page);

  await id(page, 'setup-reopen').click();
  await expect(id(page, 'reference')).toBeDisabled();
  await id(page, 'setup-done').click();
  await expect(id(page, 'setup')).toBeHidden();
  await id(page, 'setup-reopen').click();
  await id(page, 'setup-skip').click();
  await expect(id(page, 'setup')).toBeHidden();

  // Tone sweep, a file and Record still work.
  await id(page, 'sample-sweep').click();
  await expect.poll(async () => (await source(page))?.length).toBe(10 * FS);
  await id(page, 'play').click();
  await waitPlaying(page);
  await fileTile(page).click();
  await id(page, 'file-input').setInputFiles(wavFile('after-failure.wav', 2));
  await expect(id(page, 'source-info')).toContainText('after-failure.wav');
  const file = await source(page);
  await recordTile(page).click();
  await id(page, 'record').click();
  await expect(id(page, 'record-elapsed')).toBeVisible();
  await page.waitForTimeout(1500);
  await id(page, 'record').click();
  await expect.poll(() => source(page), { timeout: 15000 }).not.toEqual(file);
  expect((await playback(page)).playing).toBe(false);
  expect(errors).toEqual([]);
}

for (const tc of ['TC-180', 'TC-190']) {
  test(`${tc} while decoding, voice tiles, Play, bar and reference are disabled; sweep works`, pending);
  test(`${tc} when decoding finishes, the voice loads and the controls are enabled`, readyAfterPending);
  test(`${tc} when decoding fails, a message shows; sweep, file and record work`, failed);
}
