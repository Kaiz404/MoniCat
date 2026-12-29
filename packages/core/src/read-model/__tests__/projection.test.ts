import { describe, expect, it } from 'vitest';
import { projectFinance, projectRows, sortedInsert, type RawTable } from '../projection';
import { toFinanceTransaction } from '../rows';

const user = '00000000-0000-4000-8000-000000000001';

function transaction(walletId: string, date: string, extra: Record<string, unknown> = {}) {
  return {
    user_id: user,
    wallet_id: walletId,
    type: 'expense',
    amount: '10.00',
    currency: 'MYR',
    transaction_date: date,
    created_at: date,
    updated_at: date,
    ...extra,
  };
}

function activity(debtId: string, date: string, extra: Record<string, unknown> = {}) {
  return {
    user_id: user,
    debt_id: debtId,
    kind: 'repayment',
    amount: '5.00',
    activity_date: date,
    created_at: date,
    updated_at: date,
    ...extra,
  };
}

const transactions: RawTable = {
  lunch: transaction('cash', '2026-03-10T04:00:00.000Z'),
  rent: transaction('bank', '2026-03-01T00:00:00.000Z'),
  coffee: transaction('cash', '2026-03-12T01:00:00.000Z'),
  toSavings: transaction('bank', '2026-03-10T04:00:00.000Z', {
    type: 'transfer',
    transfer_to_wallet_id: 'savings',
  }),
  taxi: transaction('cash', '2026-03-10T04:00:00.000Z'),
  salary: transaction('bank', '2026-03-12T01:00:00.000Z', { type: 'income' }),
  topUp: transaction('bank', '2026-03-10T04:00:00.000Z', {
    type: 'transfer',
    transfer_to_wallet_id: 'cash',
  }),
  refund: transaction('cash', '2026-02-20T09:30:00.000Z', { type: 'income' }),
  deleted: transaction('cash', '2026-03-11T00:00:00.000Z', { deleted: true }),
  groceries: transaction('bank', '2026-03-10T04:00:00.000Z'),
  interest: transaction('savings', '2026-03-12T01:00:00.000Z', { type: 'income' }),
  unreadable: transaction('cash', '2026-03-11T00:00:00.000Z', { amount: 'lots' }),
  selfMove: transaction('cash', '2026-03-13T00:00:00.000Z', {
    type: 'transfer',
    transfer_to_wallet_id: 'cash',
  }),
};

const debtActivities: RawTable = {
  second: activity('ali', '2026-03-05T00:00:00.000Z'),
  lent: activity('ali', '2026-03-01T00:00:00.000Z', { kind: 'principal' }),
  sameDay: activity('ali', '2026-03-05T00:00:00.000Z'),
  borrowed: activity('bea', '2026-03-05T00:00:00.000Z', { kind: 'principal' }),
  last: activity('ali', '2026-03-09T00:00:00.000Z'),
  gone: activity('ali', '2026-03-07T00:00:00.000Z', { deleted: true }),
  forgiven: activity('bea', '2026-03-05T00:00:00.000Z', { kind: 'write_off' }),
};

function project() {
  return projectFinance({
    wallets: {},
    transactions,
    categories: {},
    categoryPrefs: {},
    budgets: {},
    debts: {},
    debtActivities,
    proposals: {},
    splits: {},
  });
}

describe('projectFinance', () => {
  it('lists each wallet’s transactions newest first, rows of one instant in table order', () => {
    expect(project().transactionsByWallet).toEqual({
      cash: ['selfMove', 'coffee', 'lunch', 'taxi', 'topUp', 'refund'],
      bank: ['salary', 'toSavings', 'topUp', 'groceries', 'rent'],
      savings: ['interest', 'toSavings'],
    });
  });

  it('lists each debt’s activities newest first, rows of one instant in table order', () => {
    expect(project().debtActivityIdsByDebt).toEqual({
      ali: ['last', 'second', 'sameDay', 'lent'],
      bea: ['borrowed', 'forgiven'],
    });
  });

  it('leaves deleted and unreadable rows out of the rows and the lists', () => {
    const projection = project();
    expect(Object.keys(projection.transactionsById)).toEqual([
      'lunch',
      'rent',
      'coffee',
      'toSavings',
      'taxi',
      'salary',
      'topUp',
      'refund',
      'groceries',
      'interest',
      'selfMove',
    ]);
    expect(Object.keys(projection.debtActivitiesById)).toEqual([
      'second',
      'lent',
      'sameDay',
      'borrowed',
      'last',
      'forgiven',
    ]);
  });
});

describe('sortedInsert', () => {
  const dates: Record<string, string> = { a: '2026-03-12', b: '2026-03-10', c: '2026-03-10', d: '2026-03-01' };
  const insert = (id: string, date: string) => sortedInsert(['a', 'b', 'c', 'd'], id, (each) => ({ ...dates, [id]: date })[each]!);

  it('puts a new id by its date, after the others of that date', () => {
    expect(insert('new', '2026-03-13')).toEqual(['new', 'a', 'b', 'c', 'd']);
    expect(insert('new', '2026-03-10')).toEqual(['a', 'b', 'c', 'new', 'd']);
    expect(insert('new', '2026-02-01')).toEqual(['a', 'b', 'c', 'd', 'new']);
  });

  it('moves an id it already holds, and leaves the list it was given alone', () => {
    const ids = ['a', 'b', 'c', 'd'];
    expect(sortedInsert(ids, 'a', (id) => ({ ...dates, a: '2026-03-05' })[id]!)).toEqual(['b', 'c', 'a', 'd']);
    expect(insert('b', '2026-03-10')).toEqual(['a', 'c', 'b', 'd']);
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('projectRows', () => {
  it('reads only the changed rows again and keeps the others, a deleted or unreadable one dropped', () => {
    const before = projectRows(transactions, toFinanceTransaction);
    const changed: RawTable = {
      ...transactions,
      lunch: transaction('cash', '2026-03-10T04:00:00.000Z', { amount: '11.00' }),
      rent: transaction('bank', '2026-03-01T00:00:00.000Z', { deleted: true }),
      taxi: undefined,
      coffee: transaction('cash', '2026-03-12T01:00:00.000Z', { amount: '99.00' }),
    };
    const after = projectRows(changed, toFinanceTransaction, before, new Set(['lunch', 'rent', 'taxi']));
    expect(after.lunch!.amountMinor).toBe(1100);
    expect(after).not.toHaveProperty('rent');
    expect(after).not.toHaveProperty('taxi');
    expect(after.coffee).toBe(before.coffee);
    expect(before).toHaveProperty('rent');
  });

  it('puts a row back in its table order when its deletion is undone', () => {
    const without = projectRows({ ...transactions, lunch: { ...transactions.lunch, deleted: true } }, toFinanceTransaction);
    const undone = projectRows(transactions, toFinanceTransaction, without, new Set(['lunch']));
    expect(Object.keys(undone)).toEqual(Object.keys(projectRows(transactions, toFinanceTransaction)));
  });
});
