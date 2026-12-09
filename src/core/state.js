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

export const MAX_CLIP_SECONDS = 300;

export function checkClip(durationSeconds) {
  if (!(durationSeconds <= MAX_CLIP_SECONDS)) throw new RangeError('file_long');
}
