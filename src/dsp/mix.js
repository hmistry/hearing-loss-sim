// Voice in noise: the voice over babble made of the talkers.
import { gatedRms } from './level.js';

export const NOISE_SNR_DB = [20, 15, 10, 5]; // easy to difficult

// The talkers, summed over the length of the voice and given one gain, sit snrDb below the voice (gated RMS).
// The voice is added unchanged.
export function mixBabble(voice, talkers, snrDb) {
  if (!talkers?.length) throw new RangeError('talkers');
  if (!Number.isFinite(snrDb)) throw new RangeError(`snr ${snrDb}`);
  const { sampleRate } = voice;
  const length = voice.left.length;
  const sum = { left: new Float32Array(length), right: new Float32Array(length), sampleRate };
  for (const talker of talkers) {
    if (talker.sampleRate !== sampleRate) throw new RangeError('sample rate');
    if (talker.left.length < length) throw new RangeError('talker_short');
    for (let i = 0; i < length; i++) {
      sum.left[i] += talker.left[i];
      sum.right[i] += talker.right[i];
    }
  }
  const speech = gatedRms(voice);
  const babble = gatedRms(sum);
  const gain = speech > 0 && babble > 0 ? (speech / babble) * 10 ** (-snrDb / 20) : 0;
  const add = (own, other) => own.map((v, i) => v + gain * other[i]);
  return { left: add(voice.left, sum.left), right: add(voice.right, sum.right), sampleRate };
}
