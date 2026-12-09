// Promise interface to the render worker.
export function createRenderer(worker) {
  const waiting = new Map();
  let last = 0;
  let crashed = null;

  worker.onmessage = ({ data: { id, audio, error } }) => {
    const request = waiting.get(id);
    waiting.delete(id);
    if (error) request?.reject(new Error(error));
    else request?.resolve(audio);
  };
  worker.onerror = (event) => {
    crashed = new Error(event.message || 'worker');
    for (const { reject } of waiting.values()) reject(crashed);
    waiting.clear();
  };

  return {
    render(source, settings, mode) {
      if (crashed) return Promise.reject(crashed);
      return new Promise((resolve, reject) => {
        const id = ++last;
        waiting.set(id, { resolve, reject });
        worker.postMessage({ id, source, settings, mode });
      });
    },
  };
}
