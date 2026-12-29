import {
  minorToDecimal,
  setRecurringOverrideInputSchema,
  type MinorAmount,
  type RecurringOverride,
  type SetRecurringOverrideInput,
} from '@repo/types';
import {
  planAddBill,
  recurringOverridesFromRows,
  type NewBill,
  type RecurringOverrideRow,
} from '@repo/core';
import { recurringOverrides$ } from '@/lib/store';
import { patchRow } from '@/lib/store/helpers';
import { commit, planContext } from '@/lib/store/writes';
import { everyRow } from './every-row';

export function listRecurringOverrides(userId: string): RecurringOverride[] {
  return recurringOverridesFromRows(recurringOverrides$.get() ?? {}, userId);
}

/**
 * Only the columns `data` names: writing one from the bills migration before it runs would stall
 * the table's sync.
 */
function billColumns(data: Partial<SetRecurringOverrideInput>): Partial<RecurringOverrideRow> {
  const columns: Partial<RecurringOverrideRow> = {};
  if (data.status !== undefined) columns.status = data.status;
  if (data.expectedAmountMinor != null) columns.expected_amount = minorToDecimal(data.expectedAmountMinor);
  if (data.expectedDay != null) columns.expected_day = data.expectedDay;
  if (data.skipPeriod !== undefined) columns.skip_period = data.skipPeriod;
  if (data.remind !== undefined) columns.remind = data.remind;
  if (data.name !== undefined) columns.name = data.name;
  if (data.walletId !== undefined) columns.wallet_id = data.walletId;
  if (data.categoryId !== undefined) columns.category_id = data.categoryId;
  if (data.dueOnce !== undefined) columns.due_once = data.dueOnce;
  return columns;
}

export type BillPatch = Omit<
  Partial<SetRecurringOverrideInput>,
  'seriesKey' | 'currency' | 'kind' | 'expectedAmountMinor' | 'expectedDay'
> & { expectedAmountMinor?: MinorAmount; expectedDay?: number };

export async function updateBill(
  bill: { seriesKey: string; currency: string; amountMinor: MinorAmount; dueDate: string },
  patch: BillPatch,
): Promise<void> {
  const { userId, now, newId } = await planContext();
  const existing = everyRow<RecurringOverrideRow>(recurringOverrides$).find(
    (row) => row.user_id === userId && row.series_key === bill.seriesKey,
  );
  if (existing && !existing.deleted) {
    patchRow(recurringOverrides$, existing.id, { ...billColumns(patch), updated_at: now });
    return;
  }
  // The first edit of a bill Moni only detected confirms it, with the amount and day it shows.
  const data = setRecurringOverrideInputSchema.parse({
    seriesKey: bill.seriesKey,
    status: 'confirmed',
    currency: bill.currency,
    expectedAmountMinor: bill.amountMinor,
    expectedDay: Number(bill.dueDate.slice(8, 10)),
    ...patch,
  });
  const row = existing
    ? { ...existing, updated_at: now }
    : { id: newId(), user_id: userId, series_key: data.seriesKey };
  recurringOverrides$[row.id].set({
    ...row,
    ...billColumns(data),
    status: data.status,
    kind: 'bill',
    currency: data.currency,
    deleted: false,
  });
}

export async function addBill(bill: NewBill): Promise<string> {
  const rows = everyRow<RecurringOverrideRow>(recurringOverrides$);
  return commit(planAddBill(rows, bill, await planContext())).seriesKey;
}
