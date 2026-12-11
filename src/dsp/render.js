import { applyAid } from './aid.js';
import { scaleToScene } from './level.js';
import { simulateLoss } from './loss.js';
import { addTinnitus, limit } from './safety.js';
import { checkTone } from './samples.js';

const MODES = ['original', 'loss', 'aided'];
// Playback makeup, after the loss and aid and before the tinnitus and `limit`: the same for every mode and
// for the setup sounds. The tinnitus is added after it, so its level is the output level (FR-11 AC-2). The 65 dB scene is -35 dBFS RMS, too quiet for speakers; the loss is -43.6.
export const MAKEUP_DB = 14;
const MAKEUP = 10 ** (MAKEUP_DB / 20);
const amplify = ({ left, right, sampleRate }) => ({
  left: left.map((v) => v * MAKEUP),
  right: right.map((v) => v * MAKEUP),
  sampleRate,
});
export const LOSS_SHARE = 0.9; // the rest of the progress bar is the limiter, which reports nothing

// Every returned buffer is limit() output.
export function render(source, settings, mode, onProgress = () => {}) {
  if (!MODES.includes(mode)) throw new RangeError(`mode ${mode}`);
  onProgress(0);
  let audio = scaleToScene(source, settings.scene);
  if (mode === 'loss') audio = simulateLoss(audio, settings.ears, (f) => onProgress(f * LOSS_SHARE));
  if (mode === 'aided') {
    // The aid and the loss share the progress bar, half each.
    audio = applyAid(audio, settings.aid, (f) => onProgress((f * LOSS_SHARE) / 2));
    audio = simulateLoss(audio, settings.ears, (f) => onProgress(((1 + f) * LOSS_SHARE) / 2));
  }
  audio = amplify(audio);
  if (mode !== 'original' && settings.tinnitus?.enabled) audio = addTinnitus(audio, settings.tinnitus);
  const out = limit(audio);
  onProgress(1);
  return out;
}

const REFERENCE_SECONDS = 6;

const opening = ({ left, right, sampleRate }) => {
  const end = REFERENCE_SECONDS * sampleRate;
  return { left: left.subarray(0, end), right: right.subarray(0, end), sampleRate };
};

// The sounds of sound setup: 'left', 'right' or 'reference' (the start of `voice`, the Voice recording). They take
// no settings, so their level is fixed.
export function setupSound(name, voice) {
  if (name !== 'reference') return limit(amplify(checkTone(name)));
  if (!voice) throw new RangeError('no voice');
  return limit(amplify(scaleToScene(opening(voice), 65)));
}
