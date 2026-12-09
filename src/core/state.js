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

export const MAX_CLIP_SECONDS = 300;

export function checkClip(durationSeconds) {
  if (!(durationSeconds <= MAX_CLIP_SECONDS)) throw new RangeError('file_long');
}
