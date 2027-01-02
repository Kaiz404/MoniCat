import { transactionTypeSchema, type MerchantAlias, type TransactionType } from '@repo/types';

import { type Calendar, isMonthKey, type MonthKey } from '../calendar';
import { newestFirst } from '../collections';
import { billPayments } from '../money-month/bills';
import { merchantGroups } from './merchants';
import { groupPlaces, placeRange, readMapFilters } from './places';
import type { FinanceTransaction } from './types';

/**
 * Which rows `/transactions` lists: the "See all" of a detail page, pushed under it so Back
 * returns there instead of jumping to the Activity tab.
 */
export type ListScope =
  | { kind: 'bill'; seriesKey: string }
  /** One merchant's rows of one type and currency in one month, from a transaction's page. */
  | {
      kind: 'merchant';
      merchant: string;
      type: TransactionType;
      currency: string;
      month: MonthKey;
    }
  | { kind: 'place'; placeId: string; range: string | null; filters?: string }
  | { kind: 'category'; categoryId: string; month: MonthKey | null };

export type ListParams = {
  title?: string;
  bill?: string;
  merchant?: string;
  type?: string;
  currency?: string;
  month?: string;
  placeId?: string;
  filters?: string;
  range?: string;
  categoryId?: string;
};

export function listParams(title: string, scope: ListScope): ListParams {
  switch (scope.kind) {
    case 'bill':
      return { title, bill: scope.seriesKey };
    case 'merchant':
      return {
        title,
        merchant: scope.merchant,
        type: scope.type,
        currency: scope.currency,
        month: scope.month,
      };
    case 'place':
      if (scope.filters) return { title, placeId: scope.placeId, filters: scope.filters };
      return scope.range
        ? { title, placeId: scope.placeId, range: scope.range }
        : { title, placeId: scope.placeId };
    case 'category':
      return scope.month
        ? { title, categoryId: scope.categoryId, month: scope.month }
        : { title, categoryId: scope.categoryId };
  }
}

/** The scope in the route's params, or null when they name none. */
export function readListScope(params: ListParams): ListScope | null {
  const month = isMonthKey(params.month) ? params.month : null;
  if (params.bill) return { kind: 'bill', seriesKey: params.bill };
  if (params.merchant) {
    const type = transactionTypeSchema.safeParse(params.type);
    if (!type.success || !params.currency || !month) return null;
    return {
      kind: 'merchant',
      merchant: params.merchant,
      type: type.data,
      currency: params.currency,
      month,
    };
  }
  if (params.placeId)
    return { kind: 'place', placeId: params.placeId, range: params.range ?? null, filters: params.filters };
  if (params.categoryId) return { kind: 'category', categoryId: params.categoryId, month };
  return null;
}

/** Whether a row falls in a category, in one month or in any. */
export function inCategory(
  transaction: FinanceTransaction,
  scope: Extract<ListScope, { kind: 'category' }>,
  calendar: Calendar,
): boolean {
  return (
    transaction.categoryId === scope.categoryId &&
    (scope.month === null || calendar.monthKey(transaction.transactionDate) === scope.month)
  );
}

/**
 * The scope's rows, newest first, and the currency its day totals count. A merchant or a category
 * lists rows in every currency; a bill keeps its payments' currency, a place the main currency.
 */
export function scopedRows(
  scope: ListScope,
  transactions: readonly FinanceTransaction[],
  aliases: readonly Pick<MerchantAlias, 'rawKey' | 'displayName'>[],
  mainCurrency: string,
  now: Date,
  calendar: Calendar,
): { rows: FinanceTransaction[]; currency: string } {
  switch (scope.kind) {
    case 'bill': {
      const rows = billPayments(transactions, scope.seriesKey);
      return { rows, currency: rows[0]?.currency ?? mainCurrency };
    }
    case 'merchant': {
      const groups = merchantGroups(aliases);
      const group = groups.named(scope.merchant);
      return {
        rows: transactions
          .filter(
            (row) =>
              row.merchant !== null &&
              groups.of(row.merchant) === group &&
              row.type === scope.type &&
              calendar.monthKey(row.transactionDate) === scope.month,
          )
          .sort(newestFirst),
        currency: scope.currency,
      };
    }
    case 'place': {
      const place = groupPlaces(
        transactions,
        {
          currency: mainCurrency,
          activity: readMapFilters(scope.filters),
          range: scope.range ? placeRange(scope.range, now, calendar).span : null,
        },
        calendar,
      ).find((candidate) => candidate.id === scope.placeId);
      return { rows: [...(place?.transactions ?? [])].sort(newestFirst), currency: mainCurrency };
    }
    case 'category':
      return {
        rows: transactions.filter((row) => inCategory(row, scope, calendar)).sort(newestFirst),
        currency: mainCurrency,
      };
  }
}
