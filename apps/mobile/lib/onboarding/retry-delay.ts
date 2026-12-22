export const RETRY_START_MS = 15_000;
export const RETRY_CAP_MS = 300_000;

/**
 * `failures` counts from 1. Up to 20 % jitter so phones that failed together don't retry together.
 * `random` is in [0, 1).
 */
export function retryDelay(failures: number, random: number): number {
  const doubled = RETRY_START_MS * 2 ** Math.max(0, failures - 1);
  return Math.min(RETRY_CAP_MS, Math.round(doubled * (1 + 0.2 * random)));
}
