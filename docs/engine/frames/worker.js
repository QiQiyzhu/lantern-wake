import { runFrame, compare } from './probe.js';
self.onmessage = (e) => {
  const { args, rendered } = e.data;
  try {
    const start = performance.now();
    const y = runFrame(args);
    const elapsed = performance.now() - start;
    const delta = compare(y, rendered);
    self.postMessage({ elapsed, delta });
  } catch {
    self.postMessage({ error: true });
  }
};
