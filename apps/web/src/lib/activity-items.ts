import { firstDayOf, merchantName, transactionRow, type FinanceTransaction, type TransactionRow } from '@repo/core';
import { DEFAULT_QUERY, selectActivity, type ActivityItem, type ActivityQuery } from './activity-query';
import { sourceOf } from './ledger/format';
import type { Ledger } from './ledger/use-ledger';

export type ActivityEntry = ActivityItem & { row: TransactionRow };

/** A transaction as every list draws it: under the user's name for its merchant, with its category and wallets by name. */
export function rowOf({ aliases, projection, walletNames }: Pick<Ledger, 'aliases' | 'projection' | 'walletNames'>, transaction: FinanceTransaction): TransactionRow {
  return transactionRow({ ...transaction, merchant: merchantName(transaction.merchant, aliases) }, { categoriesById: projection.categoriesById, walletNames });
}

/** Activity's rows in every currency, as its list and Moni chat both read them. */
export function activityItems(ledger: Ledger): ActivityEntry[] {
  const { transactions, calendar } = ledger;
  return transactions.map((transaction) => {
    const row = rowOf(ledger, transaction);
    return {
      id: transaction.id,
      at: transaction.transactionDate,
      day: calendar.dayKey(transaction.transactionDate),
      title: row.title,
      merchant: row.merchant,
      kind: transaction.type,
      categoryId: transaction.categoryId,
      category: row.category,
      walletId: transaction.walletId,
      toWalletId: transaction.transferToWalletId,
      wallet: row.wallet,
      source: sourceOf(transaction.metadata),
      auto: transaction.autoAdded,
      amountMinor: Number(row.amountMinor),
      currency: transaction.currency,
      hasPlace: transaction.locationLatitude !== null || transaction.locationName !== null,
      notes: transaction.notes,
      debt: row.debt,
      row,
    };
  });
}

export function monthSoFar(ledger: Pick<Ledger, 'calendar' | 'now'>): { from: string; to: string } {
  return { from: firstDayOf(ledger.calendar.monthKey(ledger.now)), to: ledger.calendar.dayKey(ledger.now) };
}

/**
 * The rows a person is looking at: on Activity the ticked rows, or else every row its view selects;
 * anywhere else this month so far.
 */
export function rowsInView(items: readonly ActivityItem[], query: ActivityQuery | null, ticked: readonly string[], range: { from: string; to: string }): ActivityItem[] {
  if (query && ticked.length) return items.filter((item) => ticked.includes(item.id));
  return selectActivity(items, query ?? DEFAULT_QUERY, range);
}
