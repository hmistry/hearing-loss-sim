import { BANDS, FS_SPL } from './constants.js';
import { checkBands, frameCount, frameCounter, processEar } from './stft.js';

// NAL-R constants per band. 125 Hz uses the 250 Hz constant and 8000 Hz the 6000 Hz one; the 750 and 1500 Hz
// values are unconfirmed (README).
const K = [-17, -17, -8, -3, 1, 1, -1, -2, -2, -2, -2];
export const MAX_GAIN = 50;
const KNEE_SPL = 50;
const REF_SPL = 65;
const NORMAL_HL = 20;
const IDX = [BANDS.indexOf(500), BANDS.indexOf(1000), BANDS.indexOf(2000)];

export function nalrGains(thresholds) {
  if (!checkBands(thresholds)) throw new RangeError('thresholds');
  if (thresholds.every((h) => h <= NORMAL_HL)) return thresholds.map(() => 0);
  const X = 0.05 * IDX.reduce((sum, i) => sum + thresholds[i], 0);
  return thresholds.map((h, i) => (h <= 0 ? 0 : Math.min(MAX_GAIN, Math.max(0, X + 0.31 * h + K[i]))));
}

const checkEar = (ear) => {
  if (!checkBands(ear?.gains) || !(typeof ear.ratio === 'number' && ear.ratio >= 1 && ear.ratio <= 3)) throw new RangeError('aid');
};
const unfitted = ({ gains }) => gains.every((g) => g <= 0);

function aidEar(x, { gains, ratio }, onFrame) {
  if (unfitted({ gains })) return x.slice();
  const slope = 1 - 1 / ratio;
  return processEar(x, (smoothed, gain) => {
    for (let b = 0; b < BANDS.length; b++) {
      const level = 10 * Math.log10(smoothed[b]) + FS_SPL;
      const db = gains[b] <= 0 ? 0 : gains[b] + (REF_SPL - Math.max(level, KNEE_SPL)) * slope;
      gain[b] = 10 ** (Math.min(MAX_GAIN, Math.max(0, db)) / 20);
    }
  }, onFrame);
}

export function applyAid(audio, aid, onProgress = () => {}) {
  const { left, right } = aid ?? {};
  checkEar(left);
  checkEar(right);
  const total = [[audio.left, left], [audio.right, right]]
    .reduce((sum, [x, ear]) => sum + (unfitted(ear) ? 0 : frameCount(x.length)), 0);
  const onFrame = frameCounter(total, onProgress);
  return {
    left: aidEar(audio.left, left, onFrame),
    right: aidEar(audio.right, right, onFrame),
    sampleRate: audio.sampleRate,
  };
}
