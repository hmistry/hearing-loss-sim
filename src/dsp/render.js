import { scaleToScene } from './level.js';
import { simulateLoss } from './loss.js';
import { limit } from './safety.js';
import { checkTone, makeSample } from './samples.js';

const MODES = ['original', 'loss'];
export const LOSS_SHARE = 0.9; // the rest of the progress bar is the limiter, which reports nothing

// Every returned buffer is limit() output.
export function render(source, settings, mode, onProgress = () => {}) {
  if (!MODES.includes(mode)) throw new RangeError(`mode ${mode}`);
  onProgress(0);
  let audio = scaleToScene(source, settings.scene);
  if (mode === 'loss') audio = simulateLoss(audio, settings.ears, (f) => onProgress(f * LOSS_SHARE));
  const out = limit(audio);
  onProgress(1);
  return out;
}

// The sounds of sound setup: 'left', 'right' or 'reference'. They take no settings, so their level is fixed.
export function setupSound(name) {
  return limit(name === 'reference' ? scaleToScene(makeSample('voice'), 65) : checkTone(name));
}
