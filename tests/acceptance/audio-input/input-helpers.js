// Helpers for audio-input acceptance tests: WAV builder, microphone mock, tile and source helpers.
import { expect } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { id } from '../simulation/page-helpers.js';

export { copy, id, open, playback, waitPlaying, startPlaying } from '../simulation/page-helpers.js';

const dir = mkdtempSync(join(tmpdir(), 'hearing-sim-ai-'));

// Mono 16-bit PCM WAV of a 440 Hz tone, written to a temp dir. Low rate keeps long files small.
export function wavFile(name, seconds, rate = 8000) {
  const n = Math.round(seconds * rate);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  const path = join(dir, name);
  writeFileSync(path, buf);
  return path;
}
export function junkFile(name) {
  const path = join(dir, name);
  writeFileSync(path, Buffer.from('this is not audio at all, just text '.repeat(50)));
  return path;
}

// Install before open(). mode: 'ok' | 'silent' | 'denied' | 'missing' | 'unavailable'.
export async function mockMic(page, mode = 'ok') {
  await page.addInitScript((m) => {
    const g = globalThis;
    const log = (g.__mic = { calls: [], tracks: [] });
    const fail = (name) => Promise.reject(new DOMException('mock', name));
    const md = g.navigator.mediaDevices ?? {};
    if (m === 'unavailable') {
      Object.defineProperty(g.navigator, 'mediaDevices', { value: undefined, configurable: true });
      return;
    }
    const gum = (constraints) => {
      log.calls.push(constraints);
      if (m === 'denied') return fail('NotAllowedError');
      if (m === 'missing') return fail('NotFoundError');
      const ctx = new g.AudioContext();
      const dest = ctx.createMediaStreamDestination();
      if (m === 'ok') {
        const osc = ctx.createOscillator();
        osc.frequency.value = 300;
        const gain = ctx.createGain();
        gain.gain.value = 0.3;
        osc.connect(gain).connect(dest);
        osc.start();
      }
      for (const t of dest.stream.getAudioTracks()) {
        log.tracks.push(t);
      }
      return Promise.resolve(dest.stream);
    };
    Object.defineProperty(g.navigator, 'mediaDevices', {
      value: Object.assign(Object.create(md), { getUserMedia: gum }), configurable: true,
    });
  }, mode);
}
export const liveTracks = (page) =>
  page.evaluate(() => globalThis.__mic.tracks.filter((t) => t.readyState === 'live').length);
export const trackCount = (page) => page.evaluate(() => globalThis.__mic.tracks.length);
export const micConstraints = (page) => page.evaluate(() => globalThis.__mic.calls[0]);

export const tile = (page, name) =>
  page.getByRole('radio', { name }).or(page.getByRole('tab', { name })).or(
    page.locator('[data-testid^="sample-"], [data-testid^="tile-"]').filter({ hasText: name }),
  ).or(page.getByRole('button', { name, exact: true })).first();
export const fileTile = (page) => tile(page, /^your file/i);
export const recordTile = (page) => tile(page, /^record(?!ing)/i);

export const source = (page) => page.evaluate(() => {
  const s = globalThis.__hearingSim.getSource();
  if (!s) return null;
  const x = s.left;
  let h = 0;
  for (let i = 0; i < x.length; i += 97) h = (h * 31 + Math.round(x[i] * 1e6)) | 0;
  return { length: x.length, rate: s.sampleRate, hash: h };
});
export async function expectSourceLoaded(page) {
  await expect.poll(() => source(page), { timeout: 15000 }).not.toBeNull();
}
export async function expectPlays(page) {
  await id(page, 'play').click();
  if (await id(page, 'setup').isVisible()) await id(page, 'setup-skip').click();
  await expect.poll(async () => (await page.evaluate(() => globalThis.__hearingSim.getPlayback())).playing,
    { timeout: 10000 }).toBe(true);
}
export const errorCode = async (page) => {
  await expect(id(page, 'error')).toBeVisible();
  return id(page, 'error').getAttribute('data-code');
};
