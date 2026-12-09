// Microphone recording: raw audio in, one take out. Every failure is a RangeError whose message is the
// error code, and the microphone is released on every path, so the previous source is never touched.
export const MAX_SECONDS = 180;
const FS = 48000;
const SILENT_PEAK = 10 ** (-60 / 20); // a take with a peak below -60 dBFS counts as silent
const RAW = { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } };

const fail = (code) => new RangeError(code);
const outOfMemory = (error) => /allocation|out of memory/i.test(error?.message ?? '');

export function micErrorCode(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'mic_denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'mic_missing';
    case 'SecurityError':
    case 'TypeError':
      return 'mic_unavailable';
    default:
      return 'generic';
  }
}

const peakOf = (channels) => {
  let peak = 0;
  for (const channel of channels) for (let i = 0; i < channel.length; i++) peak = Math.max(peak, Math.abs(channel[i]));
  return peak;
};

// Resolves once the microphone is open and recording: {stream, stop(), cancel(), elapsed(), result}.
// result resolves to {left, right, sampleRate: 48000}, or to null after cancel, or rejects with the code.
// setTimer/clearTimer are the page's timers. decode(ArrayBuffer) → {sampleRate: 48000, channels: Float32Array[]}.
export async function startRecording({
  media, Recorder, decode, setTimer, clearTimer, now = Date.now,
}) {
  if (!media?.getUserMedia || !Recorder) throw fail('mic_unavailable');
  let stream;
  try {
    stream = await media.getUserMedia(RAW);
  } catch (error) {
    throw fail(micErrorCode(error));
  }
  const release = () => {
    for (const track of stream.getTracks()) track.stop();
  };
  let recorder;
  try {
    recorder = new Recorder(stream);
  } catch {
    release();
    throw fail('generic');
  }
  const chunks = [];
  let failed = false;
  let cancelled = false;
  let timer = null;
  const startedAt = now();
  let endedAt = null;
  const finished = new Promise((resolve) => {
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data?.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener('error', () => {
      failed = true;
      endNow();
      release();
      resolve();
    });
    recorder.addEventListener('stop', () => {
      endNow();
      release();
      resolve();
    });
  });
  function endNow() {
    endedAt ??= now();
    if (timer !== null) clearTimer(timer);
    timer = null;
  }
  try {
    recorder.start();
  } catch {
    release();
    throw fail('generic');
  }
  function stop() {
    if (endedAt !== null) return;
    endNow();
    try {
      recorder.stop(); // the tracks are released on its stop event, so the tail of the take is kept
    } catch {
      release(); // already inactive: no stop event will come
    }
  }
  timer = setTimer(stop, MAX_SECONDS * 1000);

  const take = async () => {
    if (cancelled) return null;
    if (failed) throw fail('generic');
    if (!chunks.length) throw fail('mic_silent');
    let decoded;
    try {
      const parts = await Promise.all(chunks.map((chunk) => chunk.arrayBuffer()));
      const bytes = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
      let at = 0;
      for (const part of parts) {
        bytes.set(new Uint8Array(part), at);
        at += part.byteLength;
      }
      decoded = await decode(bytes.buffer);
    } catch (error) {
      // A take with no audio frames in it (a dead mic) cannot be decoded: to the user that is silence.
      throw fail(outOfMemory(error) ? 'memory_record' : 'mic_silent');
    }
    const [first, second] = decoded?.channels ?? [];
    if (!first?.length) throw fail('mic_silent');
    if (decoded.sampleRate !== FS) throw fail('generic');
    if (peakOf(decoded.channels.slice(0, 2)) < SILENT_PEAK) throw fail('mic_silent');
    const length = Math.min(first.length, MAX_SECONDS * FS);
    try {
      // Cut to the limit; the copy also keeps the two channels from aliasing.
      return { left: first.slice(0, length), right: (second ?? first).slice(0, length), sampleRate: FS };
    } catch (error) {
      throw fail(outOfMemory(error) ? 'memory_record' : 'generic');
    }
  };
  return {
    stream,
    stop,
    cancel() {
      cancelled = true;
      stop();
    },
    elapsed: () => Math.min(MAX_SECONDS, ((endedAt ?? now()) - startedAt) / 1000),
    result: finished.then(take),
  };
}

// A hidden page must not keep the microphone: stop the session on hide. Returns the function that removes the listeners.
export function stopOnPageHide(session, { doc, win }) {
  const onVisibility = () => {
    if (doc.visibilityState === 'hidden') session.stop();
  };
  const onHide = () => session.stop();
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pagehide', onHide);
  return () => {
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pagehide', onHide);
  };
}
