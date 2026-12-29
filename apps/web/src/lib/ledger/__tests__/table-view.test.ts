import { batch, observable } from '@legendapp/state';
import { toFinanceTransaction } from '@repo/core';
import { describe, expect, it, vi } from 'vitest';

import { adaptedRows, storedRows } from '../table-view';

const row = (id: string, amount: string) => ({
  id,
  user_id: 'kai',
  wallet_id: 'maybank',
  type: 'expense',
  amount,
  currency: 'MYR',
  transaction_date: '2026-10-08T12:30:00+00:00',
});

function transactions() {
  const table$ = observable<Record<string, Record<string, unknown>>>({ lunch: row('lunch', '12.50'), coffee: row('coffee', '9.00') });
  const adapter = vi.fn(toFinanceTransaction);
  const view = adaptedRows(table$, adapter);
  const amounts = () => Object.fromEntries(Object.entries(view()).map(([id, { amountMinor }]) => [id, amountMinor]));
  return { table$, adapter, view, amounts };
}

describe('a synced table as the ledger reads it', () => {
  it('stays the same object until the table changes', () => {
    const { table$, view } = transactions();
    const before = view();
    expect(view()).toBe(before);
    table$.lunch!.amount!.set('13.00');
    expect(view()).not.toBe(before);
  });

  it('adapts only the row a change in place touched, and keeps the others', () => {
    const { table$, adapter, view, amounts } = transactions();
    const before = view();
    adapter.mockClear();
    table$.lunch!.amount!.set('13.00');
    expect(amounts()).toEqual({ lunch: 1300, coffee: 900 });
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(view().coffee).toBe(before.coffee);
  });

  it('follows rows added, soft-deleted and dropped in one batch', () => {
    const { table$, amounts } = transactions();
    amounts();
    batch(() => {
      table$.tea!.set(row('tea', '4.00'));
      table$.lunch!.deleted!.set(true);
      table$.coffee!.delete();
    });
    expect(amounts()).toEqual({ tea: 400 });
  });

  it('reads every row again when the whole table is replaced', () => {
    const { table$, amounts } = transactions();
    amounts();
    table$.set({ rent: row('rent', '900.00') });
    expect(amounts()).toEqual({ rent: 90000 });
    table$.set({});
    expect(amounts()).toEqual({});
  });

  it('keeps soft-deleted rows in the stored view', () => {
    const table$ = observable<Record<string, Record<string, unknown>>>({ food: { id: 'food', amount: '180.00' } });
    const view = storedRows(table$);
    const before = view();
    table$.food!.deleted!.set(true);
    expect(view()).not.toBe(before);
    expect(view()).toEqual({ food: { id: 'food', amount: '180.00', deleted: true } });
  });
});
