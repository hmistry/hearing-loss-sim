import { FS_SPL } from './constants.js';

const SCENES = [50, 65, 80];
const BLOCK_SECONDS = 0.4;
const GATE = 10 ** (-30 / 10);
const MAX_GAIN = 10 ** (40 / 20);

// Mean square of the blocks within 30 dB of the loudest, both channels together.
function gatedPower({ left, right, sampleRate }) {
  const size = Math.round(BLOCK_SECONDS * sampleRate);
  const blocks = [];
  for (let start = 0; start < left.length; start += size) {
    const end = Math.min(start + size, left.length);
    let energy = 0;
    for (let i = start; i < end; i++) energy += left[i] * left[i] + right[i] * right[i];
    blocks.push({ energy, count: 2 * (end - start) });
  }
  const floor = GATE * blocks.reduce((max, b) => Math.max(max, b.energy / b.count), 0);
  let energy = 0;
  let count = 0;
  for (const b of blocks) {
    if (b.energy / b.count < floor) continue;
    energy += b.energy;
    count += b.count;
  }
  return count ? energy / count : 0;
}

// RMS over those blocks: the level that scaling and mixing work to.
export const gatedRms = (audio) => Math.sqrt(gatedPower(audio));

export function scaleToScene(audio, spl) {
  if (!SCENES.includes(spl)) throw new RangeError(`scene level ${spl}`);
  const finite = (x) => x.map((v) => (Number.isFinite(v) ? v : 0));
  const clean = { left: finite(audio.left), right: finite(audio.right), sampleRate: audio.sampleRate };
  const gain = Math.min(10 ** ((spl - FS_SPL) / 20) / gatedRms(clean), MAX_GAIN);
  const scale = (x) => x.map((v) => v * gain);
  return { left: scale(clean.left), right: scale(clean.right), sampleRate: clean.sampleRate };
}
