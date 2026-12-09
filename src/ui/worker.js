// Runs the DSP off the main thread. render() ends in the limiter, and is all this sends back.
import { render } from '../dsp/render.js';

self.onmessage = ({ data: { id, source, settings, mode } }) => {
  try {
    const audio = render(source, settings, mode);
    self.postMessage({ id, audio }, [audio.left.buffer, audio.right.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
