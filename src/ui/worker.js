// Runs the DSP off the main thread. render() ends in the limiter, and is all this sends back.
import { render } from '../dsp/render.js';

const QUIET = 10 ** (-30 / 10); // power ratio: 30 dB below the original

const power = ({ left, right }) => [left, right].reduce((sum, x) => sum + x.reduce((p, v) => p + v * v, 0), 0);

self.onmessage = ({ data: { id, source, settings, mode } }) => {
  try {
    // The original first, so that its memory can be freed before the larger render.
    const reference = mode === 'original' ? 0 : power(render(source, settings, 'original'));
    const audio = render(source, settings, mode, (progress) => self.postMessage({ id, progress }));
    if (mode !== 'original') audio.quiet = power(audio) < reference * QUIET;
    self.postMessage({ id, audio }, [audio.left.buffer, audio.right.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
