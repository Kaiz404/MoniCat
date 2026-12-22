import { ME } from '@repo/types';

import { andList, formatMoney } from '../glossary';

/**
 * What the thread shows when a turn fails, from the gateway's reason, which stays in the console.
 * Each app checks its own "no AI here" reason first.
 */
export function failureLine(reason: string): string {
  if (/network request failed|failed to fetch|timed? ?out|keys are not loaded|backend error \(5\d\d\)/i.test(reason))
    return "Moni can't answer right now. Check your connection and try again.";
  if (/rate limit|too many/i.test(reason)) return 'Moni is busy right now. Try again in a minute.';
  if (/not authenticated|invalid or expired token|missing bearer/i.test(reason)) return 'Sign in again, then try once more.';
  return "Moni couldn't answer that. Try asking another way.";
}

type RecordedSplit = { currency: string; people: readonly { key: string; name: string; amountMinor: number }[] };

/**
 * Moni's line once a split is recorded: where your share counts and who is in Debts. With no one
 * category, the web says "Spending now counts your RM10.84." and the phone "Your share of RM10.84 now counts."
 */
export function recordedLine(split: RecordedSplit, categoryName: string | null, noCategory: 'spending' | 'share'): string {
  const mine = formatMoney(split.people.find((person) => person.key === ME)?.amountMinor ?? 0, split.currency);
  // planSplitRecord writes no debt for a zero share, so those people are not in Debts.
  const owing = split.people.filter((person) => person.key !== ME && person.amountMinor > 0).map((person) => person.name);
  const counts = categoryName
    ? `${categoryName} now counts your ${mine}.`
    : noCategory === 'spending'
      ? `Spending now counts your ${mine}.`
      : `Your share of ${mine} now counts.`;
  if (!owing.length) return counts;
  return `${counts} ${andList(owing)} ${owing.length === 1 ? 'is' : 'are'} in Debts.`;
}
