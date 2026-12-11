// The recordings built into the page (__CLIPS__: base64 of the mp3 files, filled in by scripts/build.mjs).
const FS = 48000;

// decode(ArrayBuffer) → {sampleRate: 48000, channels: Float32Array[]}. Resolves to one recording as audio.
async function decodeClip(decode, base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const { sampleRate, channels: [left, second] } = await decode(bytes.buffer);
  if (!left?.length || sampleRate !== FS) throw new Error('recording');
  return { left, right: second ?? left.slice(), sampleRate };
}

export const decodeVoice = (decode, clips = __CLIPS__) => decodeClip(decode, clips.voice);

// The Voice recording and the talkers of Voice in noise. All of them, or a rejection.
export async function decodeRecordings(decode, clips = __CLIPS__) {
  const [voice, ...talkers] = await Promise.all([clips.voice, ...clips.talkers].map((clip) => decodeClip(decode, clip)));
  return { voice, talkers };
}

// What is enabled and shown. `voice`: the recording is decoded; `chosen`: some sound is loaded; `taking`: the
// microphone is in use.
export const soundControls = ({ voice, decoding, chosen, taking, rendering }) => ({
  voiceDisabled: !voice,
  referenceDisabled: !voice,
  playDisabled: !chosen || taking,
  busy: decoding || rendering,
  cancel: rendering,
});
