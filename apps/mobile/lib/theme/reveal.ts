import { useSyncExternalStore } from 'react';
import { themeReveal } from 'moni-theme-reveal';
import { Uniwind } from 'uniwind';

import { setThemePreference, type ThemePreference } from '@/lib/theme/preference';
import { nextThemeCommit } from '@/lib/theme/theme-commit';

export const REVEAL_MS = 650;
export const REVEAL_CURVE = [0.5, 0, 0.75, 0] as const;
const COMMIT_WAIT_MS = 500;

/** A point in window dp, as `measureInWindow` reports it. */
export type RevealOrigin = { x: number; y: number };

type ShownTheme = 'light' | 'dark';

/** One reveal at a time: picks made during the screenshot wait in `wanted`; `shown` is what the status bar keeps until the circle opens. */
type RevealPhase =
  | { kind: 'idle' }
  | { kind: 'capturing'; wanted: ThemePreference; shown: ShownTheme }
  | { kind: 'revealing'; shown: ShownTheme };

let phase: RevealPhase = { kind: 'idle' };
const listeners = new Set<() => void>();

function enter(next: RevealPhase) {
  phase = next;
  for (const listener of listeners) listener();
}

/** A read the compiler cannot narrow away: picks made during the await land here. */
function pickedWhileCapturing(): ThemePreference | null {
  const now: RevealPhase = phase;
  return now.kind === 'capturing' ? now.wanted : null;
}

function twoFrames(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

export async function switchTheme(next: ThemePreference, origin?: RevealOrigin): Promise<void> {
  if (phase.kind === 'capturing') {
    enter({ ...phase, wanted: next });
    return;
  }
  if (phase.kind === 'revealing' || !origin || !themeReveal) {
    setThemePreference(next);
    return;
  }
  const shown = Uniwind.currentTheme === 'dark' ? 'dark' : 'light';
  enter({ kind: 'capturing', wanted: next, shown });
  try {
    const captured = await themeReveal.capture().catch(() => false);
    const committed = nextThemeCommit(COMMIT_WAIT_MS);
    const wanted = pickedWhileCapturing() ?? next;
    enter({ kind: 'revealing', shown });
    setThemePreference(wanted);
    if (!captured) return;
    await committed;
    await twoFrames();
    await themeReveal.reveal(origin.x, origin.y, REVEAL_MS, REVEAL_CURVE);
  } catch {
    // The native side fades a screenshot nobody opened, so a failed reveal only loses the circle.
  } finally {
    enter({ kind: 'idle' });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function heldBarTheme(): ShownTheme | null {
  return phase.kind === 'idle' ? null : phase.shown;
}

/** The theme the status bar keeps while a reveal runs, so its icons match the screenshot; null otherwise. */
export function useRevealHeldTheme(): ShownTheme | null {
  return useSyncExternalStore(subscribe, heldBarTheme, heldBarTheme);
}
