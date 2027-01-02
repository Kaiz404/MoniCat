import type { MinorAmount } from '@repo/types';

import { findDuplicate, type LedgerEntry } from '@/lib/ai/duplicates';
import { clockTime, dayLabel, formatMoney } from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';

const TYPED_DUPLICATE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const dayOf = (entry: LedgerEntry) => deviceCalendar.dayKey(new Date(entry.at));

/**
 * With no shop typed, only the same wallet, day and category count, so a bare RM10 of transport is
 * not the RM10 lunch of the day before. A row with no category yet could be any.
 */
export function findTypedDuplicate(
  draft: LedgerEntry,
  existing: readonly LedgerEntry[],
): LedgerEntry | null {
  const pool = draft.merchant
    ? existing
    : existing.filter(
        (entry) =>
          entry.walletId === draft.walletId &&
          dayOf(entry) === dayOf(draft) &&
          (!entry.categoryId || !draft.categoryId || entry.categoryId === draft.categoryId),
      );
  const match = findDuplicate(draft, pool, {
    samePurchaseWindowMs: TYPED_DUPLICATE_WINDOW_MS,
  });
  return match?.kind === 'same_purchase' ? match.target : null;
}

export type DuplicateCopy = { title: string; message: string };

export function duplicateCopy(
  target: {
    kind: LedgerEntry['kind'];
    amountMinor: MinorAmount;
    currency: string;
    merchant: string | null;
    at: string;
    walletName: string | null;
    fromNotification: boolean;
  },
  now: Date = new Date(),
): DuplicateCopy {
  const at = new Date(target.at);
  const what = [
    formatMoney(target.amountMinor, target.currency),
    target.merchant ? `at ${target.merchant}` : null,
  ]
    .filter(Boolean)
    .join(' ');
  const day = dayLabel(deviceCalendar.dayKey(at), deviceCalendar.dayKey(now));
  const when =
    day === 'Today'
      ? `at ${clockTime(at, deviceCalendar)}`
      : `${day === 'Yesterday' ? 'yesterday' : `on ${day}`} at ${clockTime(at, deviceCalendar)}`;
  const twice = 'Adding this too would count it twice.';
  if (target.kind === 'proposal') {
    const from =
      target.fromNotification && target.walletName
        ? `from your ${target.walletName} notification`
        : null;
    return {
      title: 'Already in Review',
      message: `Moni caught ${[what, from, when].filter(Boolean).join(' ')}. ${twice}`,
    };
  }
  return {
    title: 'Already added',
    message: `You added ${what} ${when}. ${twice}`,
  };
}
