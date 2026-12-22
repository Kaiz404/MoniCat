import { useLayoutEffect, useRef } from 'react';

let requestedAt: number | null = null;
const waiters = new Set<() => void>();

/** Times out because `system` can resolve to the theme already showing, and then no commit comes. */
export function nextThemeCommit(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      waiters.delete(done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    waiters.add(done);
  });
}

export function markThemeRequested(): void {
  if (__DEV__) requestedAt = performance.now();
}

export function useThemeCommit(theme: string): void {
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    for (const done of [...waiters]) done();
    if (!__DEV__ || requestedAt === null) return;
    const start = requestedAt;
    requestedAt = null;
    const committed = performance.now() - start;
    requestAnimationFrame(() => {
      console.log(
        `[theme] ${theme}: commit ${committed.toFixed(0)} ms, next frame ${(performance.now() - start).toFixed(0)} ms`,
      );
    });
  }, [theme]);
}
