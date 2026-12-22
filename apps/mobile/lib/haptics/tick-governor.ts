export type TickKind = 'data' | 'quiet';

export type TickPlay = 'strong' | 'light' | null;

/** Ticks closer than this blur into a buzz on a phone's motor. */
export const TICK_GAP_MS = 45;

export function tickGovernor(gapMs = TICK_GAP_MS) {
  let last = -Infinity;
  let held = false;
  return {
    land(now: number): TickPlay {
      last = now;
      held = false;
      return 'strong';
    },
    offer(now: number, kind: TickKind): TickPlay {
      if (now - last < gapMs) {
        if (kind === 'data') held = true;
        return null;
      }
      last = now;
      const strong = kind === 'data' || held;
      held = false;
      return strong ? 'strong' : 'light';
    },
  };
}
