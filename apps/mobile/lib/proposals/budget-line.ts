import type { MinorAmount } from '@repo/types';

import { type BudgetProgress, formatMoney } from '@repo/core';

export type BudgetTone = 'onTrack' | 'near' | 'over' | 'review';
export type BudgetLine = { tone: BudgetTone; text: string };

/** Forward-looking money is whole ringgit, rounded down. */
export function budgetLine(
  categoryName: string,
  progress: BudgetProgress | undefined,
  amountMinor: MinorAmount,
  currency: string,
): BudgetLine {
  const budget = progress?.budgetAmountMinor ?? null;
  if (budget === null) return { tone: 'review', text: `No budget for ${categoryName} yet` };
  const spent = Number(progress?.spentMinor ?? 0);
  const left = Number(budget) - spent - Number(amountMinor);
  const money = (minor: number) => formatMoney(minor, currency);
  if (left < 0) {
    return spent > Number(budget)
      ? { tone: 'over', text: `${categoryName}: ${money(-left)} over after this` }
      : { tone: 'over', text: `${categoryName} goes ${money(-left)} over` };
  }
  return {
    tone: left < Number(budget) * 0.15 ? 'near' : 'onTrack',
    text: `${categoryName}: ${money(left)} left after this`,
  };
}
