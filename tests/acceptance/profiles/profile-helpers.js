// Helpers for profiles acceptance tests. Code under test is imported inside tests only.
import { expect } from '@playwright/test';

export { copy, id, open, playback, waitPlaying, startPlaying, openAdvanced } from '../simulation/page-helpers.js';
import { id } from '../simulation/page-helpers.js';

export const settings = (page) => page.evaluate(() => globalThis.__hearingSim.getSettings());
export const BANDS = [125, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000];

export async function presets() {
  return (await import('../../../src/dsp/constants.js')).PRESETS;
}
export async function expectEars(page, thresholds) {
  const s = await settings(page);
  expect(s.ears.left).toEqual(thresholds);
  expect(s.ears.right).toEqual(thresholds);
}
export async function setBand(page, hz, value) {
  const input = id(page, `band-${hz}`);
  await input.fill(String(value));
  await input.press('Enter');
}
// Reads every sound dot: {soundId: heard}
export const soundStates = (page) => page.evaluate(() =>
  Object.fromEntries([...document.querySelectorAll('[data-testid^="sound-"]')]
    .map((e) => [e.dataset.testid.slice(6), e.dataset.heard === 'true'])));

export async function expectPictureMatchesHeard(page) {
  const { SPEECH, EVERYDAY, heard } = await import('../../../src/core/picture.js');
  const s = await settings(page);
  const states = await soundStates(page);
  for (const [view, list] of [['speech', SPEECH], ['every', EVERYDAY]]) {
    await id(page, `view-${view}`).click();
    for (const sound of list) {
      const el = id(page, `sound-${sound.id}`);
      await expect(el, sound.id).toHaveAttribute('data-heard', String(heard(sound, s)));
    }
    const n = list.filter((x) => heard(x, s)).length;
    await expect(id(page, 'heard-count')).toContainText(new RegExp(`\\b${n}\\b.*\\b${list.length}\\b`));
  }
  // Leave the picture on the default (speech) tab, where callers read soundStates.
  await id(page, 'view-speech').click();
  return states;
}
