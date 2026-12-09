// Playback. Give play() only render() output: nothing here limits the level.
const VOLUME = 0.25;

export function createPlayer({ createContext, onEnded = () => {} }) {
  let context = null;
  let output = null;
  let node = null;
  let mode = null;
  let startedAt = 0;

  // Call from a click: browsers only allow audio that a gesture started.
  function unlock() {
    if (!context) {
      context = createContext();
      output = context.createGain();
      output.gain.value = VOLUME * VOLUME;
      output.connect(context.destination);
    }
    if (context.state !== 'running') context.resume();
  }

  function stop() {
    if (!node) return;
    node.onended = null;
    node.stop();
    node.disconnect();
    node = null;
  }

  function play({ left, right, sampleRate }, nextMode) {
    unlock();
    stop();
    if (!left.length) return;
    const buffer = context.createBuffer(2, left.length, sampleRate);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(output);
    source.onended = () => {
      node = null;
      onEnded();
    };
    source.start();
    node = source;
    mode = nextMode;
    startedAt = context.currentTime;
  }

  function state() {
    const position = node ? Math.min(context.currentTime - startedAt, node.buffer.length / node.buffer.sampleRate) : 0;
    return { playing: node !== null, mode, position, volume: VOLUME };
  }

  return { unlock, play, stop, state };
}
