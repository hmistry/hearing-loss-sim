// TC-003 TC-004 TC-074 TC-076 TC-117
import { test, expect } from '@playwright/test';
import { id, open, wavFile, junkFile, fileTile, source, expectSourceLoaded, expectPlays, errorCode } from './input-helpers.js';

async function choose(page, path) {
  await fileTile(page).click();
  await id(page, 'file-input').setInputFiles(path);
}
const loadsWav = async ({ page }) => {
  await open(page);
  await choose(page, wavFile('hello-clip.wav', 2));
  const info = id(page, 'source-info');
  await expect(info).toContainText('hello-clip.wav');
  await expect(info).toContainText(/(0:0?2|\b2(\.\d+)?\s*(s|sec))/i);
  await expectSourceLoaded(page);
  expect((await source(page)).length).toBeGreaterThanOrEqual(2 * 48000 - 100);
  expect((await source(page)).length).toBeLessThanOrEqual(2 * 48000 + 100);
  await expectPlays(page);
};
test('TC-003 a chosen WAV shows name and duration and plays', loadsWav);
test('TC-074 a chosen WAV shows name and duration and plays (T-008#AC-1)', loadsWav);

const keepsPrevious = async ({ page }) => {
  await open(page);
  await expectSourceLoaded(page);
  const before = await source(page);
  await fileTile(page).click();
  await id(page, 'file-input').setInputFiles(junkFile('broken.wav'));
  expect(await errorCode(page)).toBe('file_read');
  await expect(id(page, 'error')).toContainText(/wav|mp3|m4a/i);
  expect(await source(page)).toEqual(before);
  await id(page, 'file-input').setInputFiles(wavFile('too-long.wav', 181));
  await expect(id(page, 'error')).toHaveAttribute('data-code', 'file_long');
  expect(await source(page)).toEqual(before);
};
test('TC-004 unreadable or over-180 s file shows an error and keeps the previous audio', keepsPrevious);
test('TC-076 coded errors file_read and file_long; previous source stays (T-008#AC-2)', keepsPrevious);

test('TC-117 choosing Your file opens a picker that also accepts drops', async ({ page }) => {
  await open(page);
  await expect(id(page, 'file-input')).toHaveCount(0);
  await fileTile(page).click();
  await expect(id(page, 'file-input')).toBeAttached();
  await expectSourceLoaded(page);
  const before = await source(page);
  const path = wavFile('dropped.wav', 1);
  const b64 = (await import('node:fs')).readFileSync(path).toString('base64');
  const data = await page.evaluateHandle(async (s) => {
    const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'dropped.wav', { type: 'audio/wav' }));
    return dt;
  }, b64);
  const input = id(page, 'file-input');
  const zone = page.locator(`xpath=(//*[@data-testid="file-input"]/ancestor::*[self::label or self::div or self::section])[1]`);
  await zone.dispatchEvent('drop', { dataTransfer: data });
  await expect(id(page, 'source-info')).toContainText('dropped.wav');
  expect(await source(page)).not.toEqual(before);
  await input.setInputFiles(wavFile('picked.wav', 1));
  await expect(id(page, 'source-info')).toContainText('picked.wav');
});
