import { formatMoney, paymentName, monthName, type ReviewedProposal, sumInCurrency } from '@repo/core';
import type { MinorAmount } from '@repo/types';

type Capture = { id: string; title?: string | null; merchant: string | null; description: string | null; amountMinor: MinorAmount | null; currency: string };

/**
 * What Home's Review drawer shows (#104), from `?review=`: one capture at a time, every waiting capture
 * as a list, or Recently reviewed. No value means the drawer is shut.
 */
export type ReviewView = 'deck' | 'list' | 'recent';

export function parseReviewView(value: string | null): ReviewView | null {
  if (value === null) return null;
  return value === 'list' || value === 'recent' ? value : 'deck';
}

export function reviewHref(captureId?: string): string {
  return captureId ? `/home?review=deck&capture=${encodeURIComponent(captureId)}` : '/home?review=deck';
}

export const RECENTLY_REVIEWED_HREF = '/home?review=recent';

/** Where an old `/review` link lands: `?view=recent` was Recently reviewed, `?capture=` one capture. */
export function oldReviewHref(view: string | null, capture: string | null): string {
  return view === 'recent' ? RECENTLY_REVIEWED_HREF : reviewHref(capture ?? undefined);
}

type Names = Parameters<typeof paymentName>[1];

/** The name the user gave this payment, when they gave one, else its merchant's. */
export function captureName({ title = null, merchant, description }: Pick<Capture, 'title' | 'merchant' | 'description'>, names: Names): string {
  return paymentName({ title, merchant: merchant?.trim() || null, description }, names)?.trim() || 'Capture';
}

/** The header's line: what the waiting captures add up to in the main currency, or that nothing waits. */
export function waitingLine(waiting: readonly Capture[], currency: string): string {
  if (waiting.length === 0) return 'Nothing waiting';
  return `${formatMoney(sumInCurrency(waiting, currency), currency)} not counted yet`;
}

export function waitingCount(count: number): string {
  return `${count} waiting`;
}

export function approvedText({
  approved,
  category,
  ruleSaved,
  skipped,
  names,
}: {
  approved: readonly Pick<Capture, 'title' | 'merchant' | 'description'>[];
  category: string | null;
  ruleSaved: boolean;
  skipped: readonly Pick<Capture, 'title' | 'merchant' | 'description'>[];
  names: Names;
}): string {
  const head =
    approved.length === 1 ? (category ? `Added to ${category}` : `${captureName(approved[0]!, names)} approved`) : `${approved.length} approved`;
  const rule = ruleSaved && approved.length === 1 ? ', similar ones will be added for you' : '';
  const wait = skipped.length ? `. ${captureName(skipped[0]!, names)} still needs a wallet` : '';
  return `${head}${rule}${wait}`;
}

export function notMineText(count: number): string {
  return `${count} not mine`;
}

/** All caught up's line: today's decisions and what Approve added to this month, in the main currency. */
export function caughtUpLine(reviewed: readonly ReviewedProposal[], today: string, dayOf: (at: string) => string, currency: string): string {
  const todays = reviewed.filter((proposal) => dayOf(proposal.reviewedAt) === today);
  const approved = todays.filter((proposal) => proposal.status === 'approved');
  const notMine = todays.length - approved.length;
  if (todays.length === 0) return 'Nothing waiting. New captures land here.';
  const added = sumInCurrency(approved, currency);
  const counts = [approved.length ? `${approved.length} approved` : null, notMine ? `${notMine} not mine` : null].filter(Boolean).join(', ');
  return approved.length ? `${counts}, ${formatMoney(added, currency)} added to ${monthName(today.slice(0, 7))}` : counts;
}
