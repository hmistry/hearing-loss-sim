import { BANDS, PRESETS } from '../dsp/constants.js';

// The aid is off and unfitted here: nalrGains arrives with the aid (T-012).
const unfitted = () => ({ gains: BANDS.map(() => 0), ratio: 1 });

export function initialSettings() {
  return {
    profile: 'age',
    linkEars: true,
    ears: { left: [...PRESETS.age], right: [...PRESETS.age] },
    custom: null,
    scene: 65,
    aid: { enabled: false, left: unfitted(), right: unfitted() },
    tinnitus: { enabled: false, freq: 4000, levelDb: -45, ear: 'both' },
  };
}

// A preset fills both ears; 'custom' brings back the stored values, or keeps the current ears if none.
// Ears and custom are always copies, so a later edit never reaches a preset or the stored values.
export function selectProfile(settings, id) {
  const pair = ({ left, right }) => ({ left: [...left], right: [...right] });
  const custom = settings.custom && pair(settings.custom);
  if (id === 'custom') return { ...settings, profile: id, ears: pair(custom ?? settings.ears), custom };
  if (!Object.hasOwn(PRESETS, id)) throw new RangeError(`profile ${id}`);
  return { ...settings, profile: id, ears: pair({ left: PRESETS[id], right: PRESETS[id] }), custom };
}

export const MIN_THRESHOLD = -10;
export const MAX_THRESHOLD = 120;
export const CAP = 90; // the simulation treats anything above this as this

// Digits only, with an optional sign and decimals: no hex, exponent, blank or boolean.
function parseThreshold(value) {
  const text = typeof value === 'string' ? value.trim() : value;
  const number = typeof text === 'string' && /^[+-]?\d+(\.\d+)?$/.test(text) ? Number(text) : text;
  if (typeof number !== 'number' || !(number >= MIN_THRESHOLD && number <= MAX_THRESHOLD)) throw new RangeError('value_range');
  return Math.round(number / 5) * 5 + 0; // + 0: never -0
}

// The range applies to what was entered, then it is rounded to 5. The edit becomes the stored Custom audiogram.
export function setThreshold(settings, ear, bandIndex, value) {
  if (ear !== 'left' && ear !== 'right') throw new RangeError(`ear ${ear}`);
  if (!Number.isInteger(bandIndex) || bandIndex < 0 || bandIndex >= BANDS.length) throw new RangeError(`band ${bandIndex}`);
  const rounded = parseThreshold(value);
  const ears = { left: [...settings.ears.left], right: [...settings.ears.right] };
  for (const side of settings.linkEars ? ['left', 'right'] : [ear]) ears[side][bandIndex] = rounded;
  return { ...settings, profile: 'custom', ears, custom: { left: [...ears.left], right: [...ears.right] } };
}

export function setLinkEars(settings, linked) {
  if (typeof linked !== 'boolean') throw new RangeError(`link ${linked}`);
  return { ...settings, linkEars: linked };
}

export const exceedsCap = (settings) => [...settings.ears.left, ...settings.ears.right].some((value) => value > CAP);

export const MAX_CLIP_SECONDS = 300;

export function checkClip(durationSeconds) {
  if (!(durationSeconds <= MAX_CLIP_SECONDS)) throw new RangeError('file_long');
}
