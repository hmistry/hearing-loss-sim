// TC-179 TC-188 (FR-7 AC-2, T-037#AC-3): the setup reference is the first 6 s of Voice at a fixed level
import { test, expect } from '@playwright/test';
import { id, open, sourceCount, bufferStats, expectSafeBuffer } from './page-helpers.js';
import { VOICE, decodeAsset } from '../audio-input/recording-helpers.js';

const FS = 48000;

async function reference({ page }) {
  await open(page);
  // another sound being chosen does not change the reference
  await id(page, 'sample-sweep').click();
  await id(page, 'play').click();
  await expect(id(page, 'setup')).toBeVisible();
  await expect(id(page, 'reference')).toBeEnabled({ timeout: 30000 });
  await id(page, 'reference').click();
  await expect.poll(() => sourceCount(page)).toBeGreaterThan(0);
  const stats = await bufferStats(page);
  expect(stats.length).toBe(6 * FS);
  expect(stats.sampleRate).toBe(FS);
  expectSafeBuffer(stats);

  await decodeAsset(page, VOICE, '__asset');
  const got = await page.evaluate(() => {
    const { buffer } = globalThis.__spy.sources.at(-1);
    const x = buffer.getChannelData(0);
    const r = buffer.getChannelData(Math.min(1, buffer.numberOfChannels - 1));
    const y = globalThis.__asset.left;
    let xy = 0;
    let xx = 0;
    let yy = 0;
    for (let i = 0; i < x.length; i++) {
      xy += x[i] * y[i];
      xx += x[i] * x[i];
      yy += y[i] * y[i];
    }
    const blocks = [];
    for (let from = 0; from + 19200 <= x.length; from += 19200) {
      let p = 0;
      for (let k = from; k < from + 19200; k++) p += x[k] ** 2 + r[k] ** 2;
      blocks.push(p / 38400);
    }
    const floor = Math.max(...blocks) / 1000;
    const kept = blocks.filter((p) => p >= floor);
    return {
      correlation: xy / Math.sqrt(xx * yy),
      gatedDb: 10 * Math.log10(kept.reduce((a, p) => a + p, 0) / kept.length),
    };
  });
  expect(got.correlation, 'the first 6 s of the recording').toBeGreaterThan(0.98);
  // scaled to 65 dB SPL (-35 dBFS gated) plus 14 dB playback makeup; the limiter may only lower it
  expect(got.gatedDb).toBeGreaterThan(-22);
  expect(got.gatedDb).toBeLessThan(-20.5);
}
test('TC-179 the reference plays the first 6 s of Voice at the fixed level', reference);
test('TC-188 reference is the first 6 s of Voice at the fixed level (T-037#AC-3)', reference);
