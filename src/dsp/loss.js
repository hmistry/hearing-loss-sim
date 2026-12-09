import { BANDS, RETSPL, FS_SPL } from './constants.js';
import { checkBands, frameCount, frameCounter, processEar } from './stft.js';

const MAX_T = 90;
const TOP_HL = 100;

export function lossOutputHL(L, T) {
  const Tc = Math.min(T, MAX_T);
  if (Tc <= 0 || L >= TOP_HL) return L;
  if (L <= Tc) return -Infinity;
  return ((L - Tc) * TOP_HL) / (TOP_HL - Tc);
}

const noLoss = (thresholds) => thresholds.every((t) => t <= 0);

function simulateEar(x, thresholds, onFrame) {
  if (noLoss(thresholds)) return x.slice();
  return processEar(x, (smoothed, gain) => {
    for (let b = 0; b < BANDS.length; b++) {
      const L = 10 * Math.log10(smoothed[b]) + FS_SPL - RETSPL[b];
      const target = lossOutputHL(L, thresholds[b]);
      gain[b] = target === L ? 1 : 10 ** ((target - L) / 20);
    }
  }, onFrame);
}

export function simulateLoss(audio, { left, right }, onProgress = () => {}) {
  for (const t of [left, right]) {
    if (!checkBands(t)) throw new RangeError('thresholds');
  }
  const total = [[audio.left, left], [audio.right, right]]
    .reduce((sum, [x, t]) => sum + (noLoss(t) ? 0 : frameCount(x.length)), 0);
  const onFrame = frameCounter(total, onProgress);
  return {
    left: simulateEar(audio.left, left, onFrame),
    right: simulateEar(audio.right, right, onFrame),
    sampleRate: audio.sampleRate,
  };
}
