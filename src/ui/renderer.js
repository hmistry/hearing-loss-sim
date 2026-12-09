// Promise interface to the render worker. One render at a time: a new one, or cancel(), ends the
// worker, which stops the work and frees its memory.
export function createRenderer(createWorker) {
  let worker = null;
  let job = null;
  let last = 0;

  function discard() {
    worker?.terminate();
    worker = null;
  }

  function fail(error) {
    const failed = job;
    job = null;
    discard();
    failed?.reject(error);
  }

  function cancel() {
    if (job) fail(new Error('cancelled'));
  }

  function spawn() {
    const next = createWorker();
    next.onmessage = ({ data: { id, audio, progress, error } }) => {
      if (id !== job?.id) return;
      if (progress !== undefined) {
        job.onProgress(progress);
        return;
      }
      const { resolve, reject } = job;
      job = null;
      if (error) reject(new Error(error));
      else resolve(audio);
    };
    next.onerror = (event) => fail(new Error(event.message || 'worker'));
    return next;
  }

  return {
    cancel,
    render(source, settings, mode, onProgress = () => {}) {
      cancel();
      return new Promise((resolve, reject) => {
        const id = ++last;
        worker ??= spawn();
        worker.postMessage({ id, source, settings, mode });
        job = { id, resolve, reject, onProgress };
      });
    },
  };
}
