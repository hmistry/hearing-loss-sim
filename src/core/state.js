import { BANDS, PRESETS } from '../dsp/constants.js';
import { nalrGains } from '../dsp/aid.js';
import { TINNITUS_MIN_DB, TINNITUS_MAX_DB, TINNITUS_MIN_HZ, TINNITUS_MAX_HZ } from '../dsp/safety.js';

// Aid gains follow nalrGains of the ears, rounded to whole dB, until edited; ratio is the user's and is kept when the gains refit.
const fitted = (thresholds, ratio = 1) => ({ gains: nalrGains(thresholds).map(Math.round), ratio });
const refit = (settings) => ({
  ...settings,
  aid: {
    ...settings.aid,
    left: fitted(settings.ears.left, settings.aid.left.ratio),
    right: fitted(settings.ears.right, settings.aid.right.ratio),
  },
});

// Tinnitus defaults: shared by the initial settings and Reset.
export const TINNITUS_DEFAULTS = { freq: 4000, levelDb: -45, ear: 'both' };

export function initialSettings() {
  return {
    profile: 'age',
    linkEars: true,
    ears: { left: [...PRESETS.age], right: [...PRESETS.age] },
    custom: null,
    scene: 65,
    aid: { enabled: false, left: fitted(PRESETS.age), right: fitted(PRESETS.age) },
    tinnitus: { enabled: false, ...TINNITUS_DEFAULTS },
  };
}

// A preset fills both ears; 'custom' brings back the stored values, or keeps the current ears if none.
// Ears and custom are always copies, so a later edit never reaches a preset or the stored values.
export function selectProfile(settings, id) {
  const pair = ({ left, right }) => ({ left: [...left], right: [...right] });
  const custom = settings.custom && pair(settings.custom);
  if (id === 'custom') return refit({ ...settings, profile: id, ears: pair(custom ?? settings.ears), custom });
  if (!Object.hasOwn(PRESETS, id)) throw new RangeError(`profile ${id}`);
  return refit({ ...settings, profile: id, ears: pair({ left: PRESETS[id], right: PRESETS[id] }), custom });
}

export const MIN_THRESHOLD = -10;
export const MAX_THRESHOLD = 120;
export const CAP = 90; // the simulation treats anything above this as this

// Digits only, with an optional sign and decimals: no hex, exponent, blank or boolean.
function parseNumber(value, min, max, code = 'value_range') {
  const text = typeof value === 'string' ? value.trim() : value;
  const number = typeof text === 'string' && /^[+-]?\d+(\.\d+)?$/.test(text) ? Number(text) : text;
  if (typeof number !== 'number' || !(number >= min && number <= max)) throw new RangeError(code);
  return number;
}
const parseThreshold = (value) => Math.round(parseNumber(value, MIN_THRESHOLD, MAX_THRESHOLD) / 5) * 5 + 0; // + 0: never -0

function checkEar(ear) {
  if (ear !== 'left' && ear !== 'right') throw new RangeError(`ear ${ear}`);
}
function checkBand(bandIndex) {
  if (!Number.isInteger(bandIndex) || bandIndex < 0 || bandIndex >= BANDS.length) throw new RangeError(`band ${bandIndex}`);
}

// The range applies to what was entered, then it is rounded to 5. The edit becomes the stored Custom audiogram.
export function setThreshold(settings, ear, bandIndex, value) {
  checkEar(ear);
  checkBand(bandIndex);
  const rounded = parseThreshold(value);
  const ears = { left: [...settings.ears.left], right: [...settings.ears.right] };
  for (const side of settings.linkEars ? ['left', 'right'] : [ear]) ears[side][bandIndex] = rounded;
  return refit({ ...settings, profile: 'custom', ears, custom: { left: [...ears.left], right: [...ears.right] } });
}

// Linking ears that differ copies `ear`'s curve to both, as a Custom audiogram; otherwise only the flag changes.
export function setLinkEars(settings, linked, ear = 'left') {
  if (typeof linked !== 'boolean') throw new RangeError(`link ${linked}`);
  checkEar(ear);
  const { left, right } = settings.ears;
  if (!linked || left.every((value, i) => value === right[i])) return { ...settings, linkEars: linked };
  const source = settings.ears[ear];
  const ears = { left: [...source], right: [...source] };
  return refit({ ...settings, linkEars: linked, profile: 'custom', ears, custom: { left: [...source], right: [...source] } });
}

export function setAidEnabled(settings, enabled) {
  if (typeof enabled !== 'boolean') throw new RangeError(`aid ${enabled}`);
  return { ...settings, aid: { ...settings.aid, enabled } };
}

export const MAX_AID_GAIN = 50;
export const MIN_RATIO = 1;
export const MAX_RATIO = 3;

// Aid edits apply to the chosen ear only, whatever linkEars says; out-of-range values are rejected, not clamped.
export function setAidGain(settings, ear, bandIndex, value) {
  checkEar(ear);
  checkBand(bandIndex);
  const gain = parseNumber(value, 0, MAX_AID_GAIN, 'aid_gain_range');
  const gains = [...settings.aid[ear].gains];
  gains[bandIndex] = gain;
  return { ...settings, aid: { ...settings.aid, [ear]: { ...settings.aid[ear], gains } } };
}

export function setAidRatio(settings, ear, value) {
  checkEar(ear);
  const ratio = parseNumber(value, MIN_RATIO, MAX_RATIO, 'aid_ratio_range');
  return { ...settings, aid: { ...settings.aid, [ear]: { ...settings.aid[ear], ratio } } };
}

// Back to the automatic fit and ratio 1, in both ears.
export const resetAid = (settings) => ({
  ...settings,
  aid: { ...settings.aid, left: fitted(settings.ears.left), right: fitted(settings.ears.right) },
});

const setTinnitus = (settings, change) => ({ ...settings, tinnitus: { ...settings.tinnitus, ...change } });

export function setTinnitusEnabled(settings, enabled) {
  if (typeof enabled !== 'boolean') throw new RangeError(`tinnitus ${enabled}`);
  return setTinnitus(settings, { enabled });
}

// Numbers outside the range are clamped to it; what is not a number is rejected.
// Back to the default pitch, level and ear; tinnitus stays on or off as it was.
export const resetTinnitus = (settings) => setTinnitus(settings, TINNITUS_DEFAULTS);

export const setTinnitusFreq = (settings, value) =>
  setTinnitus(settings, { freq: Math.max(TINNITUS_MIN_HZ, Math.min(TINNITUS_MAX_HZ, parseNumber(value, -Infinity, Infinity, 'tinnitus_value'))) });

export const setTinnitusLevel = (settings, value) =>
  setTinnitus(settings, { levelDb: Math.max(TINNITUS_MIN_DB, Math.min(TINNITUS_MAX_DB, parseNumber(value, -Infinity, Infinity, 'tinnitus_value'))) });

export function setTinnitusEar(settings, ear) {
  if (!['left', 'right', 'both'].includes(ear)) throw new RangeError(`tinnitus ear ${ear}`);
  return setTinnitus(settings, { ear });
}

export const exceedsCap = (settings) => [...settings.ears.left, ...settings.ears.right].some((value) => value > CAP);

export const MAX_CLIP_SECONDS = 180;

export function checkClip(durationSeconds) {
  if (!(durationSeconds <= MAX_CLIP_SECONDS)) throw new RangeError('file_long');
}
