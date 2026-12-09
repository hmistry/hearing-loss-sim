import { checkClip } from './state.js';

// The line under the sound tiles: what is loaded and how long it is.
export function describeSource(name, seconds) {
  const whole = Math.floor(seconds);
  return `${name}, ${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// Past this a decoded file would not fit in memory next to its renders (error code memory).
export const MAX_FILE_BYTES = 200 * 1024 * 1024;
const FS = 48000;

const fail = (code) => new RangeError(code);
const outOfMemory = (error) => /allocation|out of memory/i.test(error?.message ?? '');

// decode(ArrayBuffer) → {sampleRate: 48000, channels: Float32Array[]}. Resolves to {name, audio}; every
// failure is a RangeError whose message is the error code, so the previous source is never touched.
export async function loadAudioFile(file, decode) {
  if (file.size > MAX_FILE_BYTES) throw fail('memory');
  if (!(file.size > 0)) throw fail('file_read');
  let decoded;
  try {
    decoded = await decode(await file.arrayBuffer());
  } catch (error) {
    throw fail(outOfMemory(error) ? 'memory' : 'file_read');
  }
  const [left, second] = decoded?.channels ?? [];
  if (!left?.length || decoded.sampleRate !== FS) throw fail('file_read');
  checkClip(left.length / FS);
  try {
    // The decoded arrays are ours alone; only a mono file needs a copy, so the two channels never alias.
    return { name: file.name, audio: { left, right: second ?? left.slice(), sampleRate: FS } };
  } catch (error) {
    throw fail(outOfMemory(error) ? 'memory' : 'file_read');
  }
}
