import { compareKeys, newestFirst } from '../collections';
import { arrangeCategories, categoryPrefsFromRows } from './category-order';
import {
  toFinanceBudget,
  toFinanceCategory,
  toFinanceDebt,
  toFinanceDebtActivity,
  toFinanceProposal,
  toFinanceSplit,
  toFinanceTransaction,
  toFinanceWallet,
} from './rows';
import type { FinanceDebtActivity, FinanceProjection, FinanceTransaction } from './types';

/** One synced table as stored: rows by id, soft-deleted rows included. */
export type RawTable = Record<string, Record<string, unknown> | undefined>;

export type RawFinanceTables = {
  wallets: RawTable;
  transactions: RawTable;
  categories: RawTable;
  /** The user's order and hidden flags (`user_category_prefs`). */
  categoryPrefs: RawTable;
  budgets: RawTable;
  debts: RawTable;
  debtActivities: RawTable;
  proposals: RawTable;
  splits: RawTable;
};

export function emptyProjection(): FinanceProjection {
  return {
    walletsById: {},
    transactionsById: {},
    transactionsByWallet: {},
    categoriesById: {},
    budgetsById: {},
    debtsById: {},
    debtActivitiesById: {},
    debtActivityIdsByDebt: {},
    proposalsById: {},
    splitsById: {},
  };
}

/** `ids`, already newest `dateForId` first, with `id` in place: after the others of its date. */
export function sortedInsert(
  ids: string[],
  id: string,
  dateForId: (id: string) => string,
): string[] {
  const next = ids.filter((current) => current !== id);
  const date = dateForId(id);
  let from = 0;
  let to = next.length;
  while (from < to) {
    const middle = (from + to) >> 1;
    if (dateForId(next[middle]!) < date) to = middle;
    else from = middle + 1;
  }
  next.splice(from, 0, id);
  return next;
}

/** The wallets a transaction moves: its own, and the one a transfer goes to. */
export function transactionWalletIds(
  transaction: Pick<FinanceTransaction, 'walletId' | 'transferToWalletId'>,
): string[] {
  return [
    ...new Set([transaction.walletId, transaction.transferToWalletId].filter(Boolean) as string[]),
  ];
}

/** Turns a stored row into the read model's, or null for one it can't read. */
export type RowAdapter<T> = (row: Record<string, unknown>) => T | null;

/**
 * A table's live rows through `adapter`, in table order. Given the rows `changed` since `before`, only those are read
 * again and the others stay the same objects.
 */
export function projectRows<T>(
  table: RawTable,
  adapter: RowAdapter<T>,
  before: Readonly<Record<string, T>> = {},
  changed: ReadonlySet<string> | null = null,
): Record<string, T> {
  const rows: Record<string, T> = {};
  for (const id of Object.keys(table)) {
    const row = table[id];
    if (!row || row.deleted) continue;
    const entity = changed && !changed.has(id) ? before[id] : adapter(row.id === id ? row : { ...row, id });
    if (entity) rows[id] = entity;
  }
  return rows;
}

export function projectCategories(categories: RawTable, categoryPrefs: RawTable) {
  return arrangeCategories(projectRows(categories, toFinanceCategory), categoryPrefsFromRows(categoryPrefs));
}

/** Each wallet's transaction ids, in the order given; a transfer is under both its wallets. */
export function transactionIdsByWallet(transactions: readonly FinanceTransaction[]): Record<string, string[]> {
  const byWallet: Record<string, string[]> = {};
  for (const transaction of transactions)
    for (const walletId of transactionWalletIds(transaction)) (byWallet[walletId] ??= []).push(transaction.id);
  return byWallet;
}

/** Each debt's activity ids, newest first. */
export function activityIdsByDebt(activitiesById: Record<string, FinanceDebtActivity>): Record<string, string[]> {
  const byDebt: Record<string, string[]> = {};
  for (const activity of Object.values(activitiesById).sort((a, b) => compareKeys(b.activityDate, a.activityDate)))
    (byDebt[activity.debtId] ??= []).push(activity.id);
  return byDebt;
}

/** The read model of every synced finance table, with transactions by wallet and activities by debt, newest first. */
export function projectFinance(tables: RawFinanceTables): FinanceProjection {
  const transactionsById = projectRows(tables.transactions, toFinanceTransaction);
  const debtActivitiesById = projectRows(tables.debtActivities, toFinanceDebtActivity);
  return {
    walletsById: projectRows(tables.wallets, toFinanceWallet),
    transactionsById,
    transactionsByWallet: transactionIdsByWallet(Object.values(transactionsById).sort(newestFirst)),
    categoriesById: projectCategories(tables.categories, tables.categoryPrefs),
    budgetsById: projectRows(tables.budgets, toFinanceBudget),
    debtsById: projectRows(tables.debts, toFinanceDebt),
    debtActivitiesById,
    debtActivityIdsByDebt: activityIdsByDebt(debtActivitiesById),
    proposalsById: projectRows(tables.proposals, toFinanceProposal),
    splitsById: projectRows(tables.splits, toFinanceSplit),
  };
}
