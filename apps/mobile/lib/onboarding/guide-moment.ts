import { observable, observe } from '@legendapp/state';
import { useValue } from '@legendapp/state/react';
import { GUIDE_MOMENTS, momentFor, type GuideNow } from '@repo/core';

import { preferencesMMKV } from '@/lib/mmkv/preferences';
import { guide$ } from '@/lib/onboarding/guide-store';
import { undoWindowMs } from '@/lib/toast/toast-store';

export type GuideMoment =
  | { kind: 'first-entry'; id: number }
  | { kind: 'finished'; id: number }
  | { kind: 'caught'; id: number; app: string | null; open: Caught };

export type Caught = { kind: 'transaction'; id: string } | { kind: 'review'; id: string };

export const MOMENT_MS = undoWindowMs(3200);

const moment$ = observable<GuideMoment | null>(null);
let nextId = 1;

export function useGuideMoment(): GuideMoment | null {
  return useValue(moment$);
}

export function currentMoment(): GuideMoment | null {
  return moment$.peek();
}

export function endGuideMoment(id: number): void {
  if (moment$.peek()?.id === id) moment$.set(null);
}

/** These hold until the next tap or scroll, not a timer, so they are read. */
export function holdsUntilTouch(moment: GuideMoment): boolean {
  return moment.kind !== 'finished';
}

const AFTER_TOUCH_MS = 400;

/** Waits a beat, so a tap on See it still lands on the bar first. */
export function touchedWhileMoment(): void {
  const moment = moment$.peek();
  if (!moment || !holdsUntilTouch(moment)) return;
  setTimeout(() => endGuideMoment(moment.id), AFTER_TOUCH_MS);
}

let watching = false;

/** Safe to call on every mount. */
export function watchGuideMoments(): void {
  if (watching) return;
  watching = true;
  let last: GuideNow | undefined;
  observe(() => {
    const value = guide$.get();
    const kind = momentFor(last, value);
    last = value;
    if (kind) moment$.set({ kind, id: nextId++ });
  });
}

const caughtKey = (userId: string) => `onboarding.caught-moment.${userId}`;

/** Once per account, and only where the guide turned alerts on, so older accounts never see it. */
export function celebrateCaught(userId: string, app: string | null, open: Caught): void {
  if (preferencesMMKV.getBoolean(caughtKey(userId))) return;
  preferencesMMKV.set(caughtKey(userId), true);
  moment$.set({ kind: 'caught', id: nextId++, app, open });
}

export function momentText(moment: GuideMoment): string {
  switch (moment.kind) {
    case 'first-entry':
    case 'finished':
      return GUIDE_MOMENTS[moment.kind];
    case 'caught':
      return moment.app ? `Caught from ${moment.app}` : 'Caught from your bank';
  }
}
