// Helpers for the recorded-sample tests: decoder control, asset oracle, source capture.
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { id } from './input-helpers.js';

export const VOICE = 'hearing-sentences-female.mp3';
export const TALKERS = ['talker-1-female.mp3', 'talker-2-male.mp3', 'talker-3-female.mp3', 'talker-4-female.mp3'];
export const assetB64 = (name) =>
  readFileSync(new URL(`../../../src/assets/audio/${name}`, import.meta.url)).toString('base64');

// Install before open(). 'pending' holds every decode until releaseDecoding(); 'fail' rejects it.
export async function controlDecoding(page, mode) {
  await page.addInitScript((m) => {
    const g = globalThis;
    const control = (g.__decode = { mode: m, calls: 0, held: [] });
    const proto = (g.BaseAudioContext ?? g.AudioContext).prototype;
    const real = proto.decodeAudioData;
    proto.decodeAudioData = function (data, ok, bad) {
      control.calls++;
      const run = () => real.call(this, data, ok, bad);
      if (control.mode === 'pass') return run();
      if (control.mode === 'fail') {
        const error = new DOMException('mock', 'EncodingError');
        const result = Promise.reject(error);
        result.catch(() => {});
        if (bad) g.setTimeout(() => bad(error), 0);
        return result;
      }
      return new Promise((resolve, reject) => control.held.push(() => run().then(resolve, reject)));
    };
  }, mode);
}
export const decodeCalls = (page) => page.evaluate(() => globalThis.__decode.calls);
// Later decodes (files, takes) go to the real decoder; held ones stay held.
export const passDecoding = (page) => page.evaluate(() => { globalThis.__decode.mode = 'pass'; });
export const releaseDecoding = (page) => page.evaluate(() => {
  globalThis.__decode.mode = 'pass';
  for (const run of globalThis.__decode.held.splice(0)) run();
});

// Decode an asset with the browser's own decoder into globalThis[key] = {left, right}.
export async function decodeAsset(page, name, key) {
  await page.evaluate(async ([b64, k]) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.buffer);
    globalThis[k] = {
      left: buffer.getChannelData(0).slice(),
      right: buffer.getChannelData(Math.min(1, buffer.numberOfChannels - 1)).slice(),
    };
  }, [assetB64(name), key]);
}
// Copy the current source into globalThis[key].
export const keepSource = (page, key) => page.evaluate((k) => {
  const s = globalThis.__hearingSim.getSource();
  globalThis[k] = { left: s.left.slice(), right: s.right.slice() };
}, key);

export const voiceReady = (page) => expect(id(page, 'sample-voice')).toBeEnabled({ timeout: 30000 });
