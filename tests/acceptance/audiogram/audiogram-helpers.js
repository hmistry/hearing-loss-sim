// Helpers for audiogram acceptance tests. Code under test is imported inside tests only.
export { copy, id, open, playback, waitPlaying, startPlaying, openAdvanced, settings, setBand, BANDS } from '../profiles/profile-helpers.js';
import { id, settings, BANDS } from '../profiles/profile-helpers.js';

export async function setLink(page, on) {
  await id(page, 'link-ears').setChecked(on);
}
export const selectEar = (page, ear) => id(page, `ear-${ear}`).click();
export const band = async (page, ear, hz) => (await settings(page)).ears[ear][BANDS.indexOf(hz)];
// Every band value of both ears, flat, to see which changed.
export async function snapshot(page) {
  const s = await settings(page);
  return { left: [...s.ears.left], right: [...s.ears.right], profile: s.profile };
}
export const changedBands = (a, b, ear) => a[ear].map((v, i) => (v !== b[ear][i] ? i : -1)).filter((i) => i >= 0);

// errors.value_range is a template; the allowed range is -10..120 dB HL (PRD).
export const valueRangeText = (copy) => copy.errors.value_range.replace('{lo}', '-10').replace('{hi}', '120');
