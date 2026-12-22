import { computed, observable } from '@legendapp/state';
import { useValue } from '@legendapp/state/react';
import { guideAt, type Guide, type GuideNow } from '@repo/core';
import {
  onboardingChoiceStepSchema,
  onboardingOutcomeSchema,
  onboardingProgressSchema,
  onboardingStepSchema,
  type OnboardingMark,
  type OnboardingProgress,
} from '@repo/types';
import { Platform } from 'react-native';
import { z } from 'zod';

import { onboardingMMKV } from '@/lib/mmkv/onboarding';
import { store, transactions$, wallets$ } from '@/lib/store';
import { getRecordValues } from '@/lib/store/helpers';

const markSchema = z.union([
  z.tuple([onboardingStepSchema.exclude(['alerts', 'battery'])]),
  z.tuple([onboardingChoiceStepSchema, onboardingOutcomeSchema]),
]);
const pendingSchema = z.object({ mark: markSchema, at: z.string() });
type Pending = z.infer<typeof pendingSchema>;

const cachedSchema = z.object({
  progress: onboardingProgressSchema,
  /** Not yet answered by the server, oldest first. */
  pending: z.array(pendingSchema).catch([]),
});
type Cached = z.infer<typeof cachedSchema>;

const cacheKey = (userId: string) => `record.${userId}`;

export function readCachedRecord(userId: string): Cached | null {
  const raw = onboardingMMKV.getString(cacheKey(userId));
  if (!raw) return null;
  try {
    const parsed = cachedSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeCachedRecord(userId: string, cached: Cached): void {
  onboardingMMKV.set(cacheKey(userId), JSON.stringify(cached));
}

/**
 * `progress` is null when there is no cache and no server answer yet. `read` is this launch's server
 * read; a failed one leaves the cached record standing, or the guide off when there is none.
 */
type GuideRecord = {
  userId: string;
  progress: OnboardingProgress | null;
  read: 'reading' | 'failed' | 'done';
};

const record$ = observable<GuideRecord | null>(null);

const OFF: Guide = { kind: 'off' };
const LOADING: GuideNow = { kind: 'loading' };

/** Mirrors the server: the first answer to a step stands. */
function withMark(progress: OnboardingProgress, { mark: [step, outcome], at }: Pending): OnboardingProgress {
  return { [step]: { at, platform: 'android', ...(outcome ? { outcome } : {}) }, ...progress };
}

const withPending = (progress: OnboardingProgress, pending: Pending[]) => pending.reduce(withMark, progress);

let last: GuideNow = OFF;
/** The same object for the same place, so a transaction write doesn't wake every guide reader. */
function steady(next: GuideNow): GuideNow {
  const same =
    next.kind === last.kind && (next.kind !== 'step' || (last.kind === 'step' && last.step === next.step));
  if (!same) last = next;
  return last;
}

/**
 * The wallet and the first entry count once they are on the phone, ahead of the server's record.
 * An account outside onboarding never reads the tables.
 */
export const guide$ = computed<GuideNow>(() => {
  const record = record$.get();
  if (!record) return steady(OFF);
  const { progress } = record;
  if (!progress) return steady(record.read === 'reading' ? LOADING : OFF);
  if (!progress.signed_up || progress.finished) return steady(OFF);
  return steady(
    guideAt(progress, {
      hasWallet: getRecordValues(wallets$).length > 0,
      hasEntry: getRecordValues(transactions$).length > 0,
      readsAlerts: Platform.OS === 'android',
    }),
  );
});

export function useGuide(): GuideNow {
  return useValue(guide$);
}

/** `unknown` while this phone has no record of the guide. */
export const guidePhase$ = computed<'unknown' | 'on' | 'off'>(() => {
  if (record$.get()?.progress == null) return 'unknown';
  const kind = guide$.get().kind;
  return kind === 'off' ? 'off' : kind === 'loading' ? 'unknown' : 'on';
});

const isCurrent = (userId: string) => record$.peek()?.userId === userId;

function settle(userId: string, stored: OnboardingProgress, pending: Pending[]): void {
  writeCachedRecord(userId, { progress: stored, pending });
  record$.progress.set(withPending(stored, pending));
}

let sending: Promise<unknown> = Promise.resolve();

function sendPending(userId: string): Promise<void> {
  const run = sending.then(async () => {
    for (;;) {
      const next = readCachedRecord(userId)?.pending[0];
      if (!next || !isCurrent(userId)) return;
      const stored = await store.recordOnboardingStep(...next.mark);
      if (!isCurrent(userId)) return;
      const left = (readCachedRecord(userId)?.pending ?? []).slice(1);
      settle(userId, stored, left);
    }
  });
  sending = run.catch(() => {});
  return run;
}

let loads = 0;

/** The read records `signed_up`, so the server's clock alone decides whether the account is new. */
export async function loadGuide(userId: string): Promise<void> {
  const load = ++loads;
  const cached = readCachedRecord(userId);
  record$.set({
    userId,
    progress: cached ? withPending(cached.progress, cached.pending) : null,
    read: 'reading',
  });
  try {
    const stored = await store.recordOnboardingStep('signed_up');
    if (load !== loads) return;
    settle(userId, stored, readCachedRecord(userId)?.pending ?? []);
    record$.read.set('done');
  } catch {
    if (load === loads) record$.read.set('failed');
    return;
  }
  await sendPending(userId).catch(() => {});
}

export function retryGuide(): void {
  const record = record$.peek();
  if (!record || record.read === 'reading') return;
  if (record.read === 'failed') void loadGuide(record.userId);
  else void sendPending(record.userId).catch(() => {});
}

export function guideReadFailed(): boolean {
  return record$.peek()?.read === 'failed';
}

export function clearGuide(): void {
  loads += 1;
  record$.set(null);
}

/** The server keeps the first answer and ignores a repeat, so resending after a restart is safe. */
export function markGuideStep(...mark: OnboardingMark): void {
  const record = record$.peek();
  if (!record?.progress) return;
  const { userId } = record;
  const pending: Pending = { mark, at: new Date().toISOString() };
  const cached = readCachedRecord(userId) ?? { progress: record.progress, pending: [] };
  writeCachedRecord(userId, { ...cached, pending: [...cached.pending, pending] });
  record$.progress.set(withMark(record.progress, pending));
  void sendPending(userId).catch(() => {});
}

export const alertsOutcome$ = computed(() => record$.get()?.progress?.alerts?.outcome ?? null);

export function currentGuide(): GuideNow {
  return guide$.peek();
}
