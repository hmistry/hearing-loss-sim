import { BANDS } from '../dsp/constants.js';

// Positions after the familiar-sounds chart, as in mockups/v5/v5.js: Hz, dB HL, Ling Six flag.
const speech = (id, hz, level, ling) => (ling ? { id, hz, level, ling: true } : { id, hz, level });

export const SPEECH = [
  speech('z', 300, 47), speech('v', 500, 36), speech('ee', 185, 41, 1), speech('j', 260, 41),
  speech('oo', 370, 41, 1), speech('b', 530, 43), speech('d', 520, 50), speech('m', 230, 53, 1),
  speech('n', 350, 53), speech('ng', 230, 60), speech('ah', 720, 49, 1), speech('o', 1000, 49),
  speech('l', 520, 58), speech('r', 760, 57), speech('p', 2100, 36), speech('h', 2100, 43),
  speech('g', 2300, 50), speech('ch', 1550, 48), speech('sh', 1550, 56, 1), speech('k', 3000, 38),
  speech('f', 4000, 32), speech('s', 5200, 38, 1), speech('th', 6200, 30),
];

export const EVERYDAY = [
  { id: 'leaves', hz: 1000, level: -2 }, { id: 'birds', hz: 4000, level: 5 },
  { id: 'drip', hz: 200, level: 12 }, { id: 'watch', hz: 2000, level: 28 },
  { id: 'baby', hz: 900, level: 60 }, { id: 'dog', hz: 200, level: 68 },
  { id: 'piano', hz: 900, level: 80 }, { id: 'phone', hz: 2600, level: 82 },
  { id: 'mower', hz: 260, level: 98 }, { id: 'helicopter', hz: 3500, level: 100 },
  { id: 'truck', hz: 180, level: 110 }, { id: 'band', hz: 1000, level: 114 },
  { id: 'plane', hz: 4000, level: 112 },
];

// Linear on log frequency between band values, held at the ends.
function at(values, hz) {
  const last = BANDS.length - 1;
  if (hz <= BANDS[0]) return values[0];
  for (let i = 1; i <= last; i++) {
    if (hz <= BANDS[i]) {
      const t = Math.log(hz / BANDS[i - 1]) / Math.log(BANDS[i] / BANDS[i - 1]);
      return values[i - 1] + (values[i] - values[i - 1]) * t;
    }
  }
  return values[last];
}

// Heard if, for either ear, level plus aid gain (when enabled) exceeds the threshold. Compression ignored.
export function heard(sound, settings) {
  return ['left', 'right'].some((ear) => {
    const gain = settings.aid.enabled ? at(settings.aid[ear].gains, sound.hz) : 0;
    return sound.level + gain > at(settings.ears[ear], sound.hz);
  });
}
