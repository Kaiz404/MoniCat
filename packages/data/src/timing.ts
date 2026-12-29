/**
 * A signal that fires after `ms`, or when `cut` does. React Native's fetch on Android never gives up
 * on its own, so every request carries one. `done` stops the clock once the answer is in.
 */
export function deadline(ms: number, cut?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const request = new AbortController();
  const stop = () => request.abort();
  const timer = setTimeout(stop, ms);
  if (cut?.aborted) stop();
  cut?.addEventListener('abort', stop);
  return {
    signal: request.signal,
    done: () => {
      clearTimeout(timer);
      cut?.removeEventListener('abort', stop);
    },
  };
}

/** Waits `ms`, or until one of `cuts` fires. */
export function sleep(ms: number, ...cuts: AbortSignal[]): Promise<void> {
  return new Promise((resolve) => {
    const end = () => {
      clearTimeout(timer);
      cuts.forEach((cut) => cut.removeEventListener('abort', end));
      resolve();
    };
    const timer = setTimeout(end, ms);
    cuts.forEach((cut) => (cut.aborted ? end() : cut.addEventListener('abort', end)));
  });
}
