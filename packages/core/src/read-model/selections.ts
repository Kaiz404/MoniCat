import { addMinor, subtractMinor, type CurrencyCode, type MinorAmount } from '@repo/types';

import type { Calendar } from '../calendar';
import { compareKeys, newestFirst } from '../collections';
import { countsAsSpending, debtBalance, walletEffect, spendOf } from '../ledger';
import { byCategoryRank } from './category-order';
import { hideShadowedPresets } from './category-presets';
import type {
  FinanceBudget,
  FinanceCategory,
  FinanceDebt,
  FinanceDebtActivity,
  FinanceProposal,
  FinanceTransaction,
  FinanceWallet,
} from './types';

export type BudgetProgress = {
  categoryId: string;
  categoryName: string;
  categoryIcon: string | null;
  categoryColor: string | null;
  categoryIsActive: boolean;
  currency: CurrencyCode;
  budgetAmountMinor: MinorAmount | null;
  spentMinor: MinorAmount;
  remainingMinor: MinorAmount | null;
  percentage: number | null;
  status: 'unbudgeted' | 'on_track' | 'near_limit' | 'over';
};

export type CategoryChoice = { id: string; name: string; icon: string | null; color: string | null };

export type CategoryListRow = CategoryChoice & {
  userId: string | null;
  type: 'income' | 'expense' | null;
  isActive: boolean;
  hidden: boolean;
};

export type DebtWithBalance = { debt: FinanceDebt; balanceMinor: MinorAmount };

function values<T>(record: Record<string, T>): T[] {
  return Object.values(record);
}

/** The user's active wallets in the order they arranged them. */
export function walletsForUser(
  walletsById: Record<string, FinanceWallet>,
  userId: string | null,
): FinanceWallet[] {
  return values(walletsById)
    .filter((wallet) => wallet.isActive && wallet.userId === userId)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
}

export function walletBalance(
  wallet: FinanceWallet,
  transactions: readonly FinanceTransaction[],
): MinorAmount {
  return addMinor(transactions.reduce((total, transaction) => total + walletEffect(transaction, wallet.id), Number(wallet.initialBalanceMinor)));
}

export function userCategoriesById(
  categoriesById: Record<string, FinanceCategory>,
  userId: string | null,
): Record<string, FinanceCategory> {
  return Object.fromEntries(
    values(categoriesById)
      .filter((category) => category.userId === null || category.userId === userId)
      .map((category) => [category.id, category]),
  );
}

/** What pickers and lists show, by type, then the user's order; lookups by id use every category, since a row may point at any. */
export function categoryList(categories: readonly FinanceCategory[]): CategoryListRow[] {
  return hideShadowedPresets(categories, (category) => category)
    .sort(byCategoryRank)
    .map((category) => ({
      id: category.id,
      userId: category.userId,
      name: category.name,
      icon: category.icon,
      color: category.color,
      type: category.type,
      isActive: category.isActive,
      hidden: category.hidden,
    }));
}

/** Four most recently used active expense categories the user hasn't hidden, for the budget form and Add's first pick. */
export function recentExpenseCategories(
  categories: readonly FinanceCategory[],
  transactions: readonly FinanceTransaction[],
  userId: string | null,
): CategoryChoice[] {
  const byId = Object.fromEntries(categories.map((category) => [category.id, category]));
  const seen = new Set<string>();
  const recent = transactions
    .filter((transaction) => transaction.userId === userId && transaction.type === 'expense')
    .sort(newestFirst);
  const output: CategoryChoice[] = [];
  for (const transaction of recent) {
    if (!transaction.categoryId || seen.has(transaction.categoryId)) continue;
    const category = byId[transaction.categoryId];
    if (!category || !category.isActive || category.hidden || category.type !== 'expense') continue;
    seen.add(category.id);
    output.push({
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
    });
    if (output.length === 4) break;
  }
  return output;
}

/**
 * Spending against each budget in the month `now` falls in, per category and currency. A
 * category is near its limit from 75% of the budget.
 */
export function budgetProgress({
  categoriesById,
  budgetsById,
  transactions,
  userId,
  calendar,
  now,
}: {
  categoriesById: Record<string, FinanceCategory>;
  budgetsById: Record<string, FinanceBudget>;
  transactions: readonly FinanceTransaction[];
  userId: string | null;
  calendar: Calendar;
  now: Date;
}): BudgetProgress[] {
  const categories = userCategoriesById(categoriesById, userId);
  const budgets = values(budgetsById).filter((budget) => budget.userId === userId);
  const month = calendar.monthKey(now);
  const spent = new Map<string, MinorAmount>();
  for (const transaction of transactions) {
    if (!countsAsSpending(transaction) || !transaction.categoryId) continue;
    if (calendar.monthKey(transaction.transactionDate) !== month) continue;
    const key = `${transaction.categoryId}:${transaction.currency}`;
    spent.set(key, addMinor(spent.get(key) ?? 0, spendOf(transaction)));
  }
  const budgetByKey = new Map(
    budgets.map((budget) => [`${budget.categoryId}:${budget.currency}`, budget]),
  );
  return [...new Set([...spent.keys(), ...budgetByKey.keys()])]
    .map((key) => {
      const [categoryId, currency] = key.split(':') as [string, CurrencyCode];
      const budget = budgetByKey.get(key);
      const spentMinor = spent.get(key) ?? (0 as MinorAmount);
      const budgetAmountMinor = budget?.amountMinor ?? null;
      const remainingMinor =
        budgetAmountMinor === null ? null : subtractMinor(budgetAmountMinor, spentMinor);
      const percentage =
        budgetAmountMinor === null || budgetAmountMinor === 0
          ? null
          : Math.round((Number(spentMinor) / Number(budgetAmountMinor)) * 1000) / 10;
      return {
        categoryId,
        categoryName: categories[categoryId]?.name ?? 'Uncategorized',
        categoryIcon: categories[categoryId]?.icon ?? null,
        categoryColor: categories[categoryId]?.color ?? null,
        categoryIsActive: categories[categoryId]?.isActive ?? false,
        currency,
        budgetAmountMinor,
        spentMinor,
        remainingMinor,
        percentage,
        status:
          budgetAmountMinor === null
            ? 'unbudgeted'
            : Number(spentMinor) > Number(budgetAmountMinor)
              ? 'over'
              : Number(spentMinor) >= Number(budgetAmountMinor) * 0.75
                ? 'near_limit'
                : 'on_track',
      } satisfies BudgetProgress;
    })
    .sort(
      (a, b) =>
        (b.percentage ?? -1) - (a.percentage ?? -1) || Number(b.spentMinor) - Number(a.spentMinor),
    );
}

export function debtsWithBalance(
  debtsById: Record<string, FinanceDebt>,
  userId: string | null,
  activitiesOf: (debtId: string) => readonly FinanceDebtActivity[],
): DebtWithBalance[] {
  return values(debtsById)
    .filter((debt) => debt.userId === userId)
    .map((debt) => ({ debt, balanceMinor: debtBalance(activitiesOf(debt.id)) }));
}

/** Captures waiting for review that have an amount and a type, newest first. */
export function pendingProposals(
  proposalsById: Record<string, FinanceProposal>,
  userId: string | null,
): FinanceProposal[] {
  return values(proposalsById)
    .filter(
      (proposal) =>
        proposal.userId === userId && proposal.amountMinor !== null && proposal.type !== null,
    )
    .sort((a, b) => compareKeys(b.createdAt, a.createdAt));
}
