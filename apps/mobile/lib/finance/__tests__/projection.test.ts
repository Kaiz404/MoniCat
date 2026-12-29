import { batch, observe, type Observable } from '@legendapp/state';
import { projectFinance, type FinanceTransaction } from '@repo/core';

import { financeProjection$, startFinanceProjection } from '../projection';
import { transactions$ as ledger$, walletBalanceMinor$ } from '../selectors';

jest.mock('@/lib/store', () => {
  const { observable } = jest.requireActual('@legendapp/state');
  const names = ['wallets$', 'transactions$', 'categories$', 'categoryPrefs$', 'categoryBudgets$', 'debts$', 'debtActivities$', 'proposedTransactions$', 'splits$'];
  return Object.fromEntries(names.map((name) => [name, observable({})]));
});

type Row = Record<string, unknown>;
type Tables = Record<
  'wallets$' | 'transactions$' | 'categories$' | 'categoryPrefs$' | 'categoryBudgets$' | 'debts$' | 'debtActivities$' | 'proposedTransactions$' | 'splits$',
  Observable<Record<string, Row>>
>;
const raw = jest.requireMock('@/lib/store') as Tables;

const USER = 'user-1';
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1) + minute * 60_000).toISOString();
const wallet = (id: string): Row => ({ id, user_id: USER, name: id, type: 'cash', currency: 'MYR', initial_balance: '100.00', is_active: true });
const spend = (id: string, minute: number, over: Row = {}): Row => ({
  id,
  user_id: USER,
  wallet_id: 'cash',
  type: 'expense',
  amount: '1.00',
  currency: 'MYR',
  transaction_date: at(minute),
  deleted: false,
  ...over,
});
const byId = (rows: Row[]) => Object.fromEntries(rows.map((row) => [row.id as string, row]));

let stop: () => void;

beforeEach(() => {
  for (const table$ of Object.values(raw)) table$.set({});
  raw.wallets$.set(byId([wallet('cash'), wallet('bank')]));
  raw.transactions$.set(byId([spend('t1', 1), spend('t2', 2), spend('t3', 3, { wallet_id: 'bank' })]));
  stop = startFinanceProjection();
});

afterEach(() => stop());

function projectedAfresh() {
  const table = (table$: Observable<Record<string, Row>>) => table$.peek() ?? {};
  return projectFinance({
    wallets: table(raw.wallets$),
    transactions: table(raw.transactions$),
    categories: table(raw.categories$),
    categoryPrefs: table(raw.categoryPrefs$),
    budgets: table(raw.categoryBudgets$),
    debts: table(raw.debts$),
    debtActivities: table(raw.debtActivities$),
    proposals: table(raw.proposedTransactions$),
    splits: table(raw.splits$),
  });
}

it('holds what projecting the tables afresh would, whatever rows change and however many at once', () => {
  let seed = 11;
  const random = (below: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed % below;
  };
  // Each payment gets a minute of its own, so newest first has one answer.
  let minute = 10;
  const wallets = ['cash', 'bank', 'gone'];
  const payment = (id: string) => {
    const transfer = random(4) === 0;
    return spend(id, (minute += 1), {
      wallet_id: wallets[random(3)],
      amount: `${random(90) + 1}.00`,
      ...(transfer ? { type: 'transfer', transfer_to_wallet_id: wallets[random(3)] } : {}),
    });
  };
  const activity = (id: string): Row => ({ id, user_id: USER, debt_id: `d${random(3)}`, kind: 'principal', amount: '5.00', activity_date: at((minute += 1)) });

  for (let step = 0; step < 300; step += 1) {
    const id = `t${random(40)}`;
    const roll = random(10);
    if (roll < 4) raw.transactions$[id].set(payment(id));
    else if (roll < 5) raw.transactions$[id].delete();
    else if (roll < 6 && raw.transactions$[id].peek()) raw.transactions$[id].assign({ deleted: true });
    else if (roll < 7) batch(() => ['t1', 't5', id, 't9'].forEach((each) => raw.transactions$[each].set(payment(each))));
    else if (roll < 8) raw.transactions$.set({ ...raw.transactions$.peek(), [id]: payment(id) });
    else if (roll < 9) raw.debtActivities$[`a${random(12)}`].set(activity(`a${random(12)}`));
    else raw.wallets$[wallets[random(3)]!].set({ ...wallet(wallets[random(3)]!), initial_balance: `${random(500)}.00` });
    expect(financeProjection$.peek()).toEqual(projectedAfresh());
  }
});

describe('a transaction is one leaf', () => {
  const woken = (read: () => unknown) => {
    const calls = jest.fn();
    const dispose = observe(() => {
      calls(read());
    });
    calls.mockClear();
    return { calls, dispose };
  };

  it('wakes whoever reads that row, several rows, or every row, and nobody reading another row', () => {
    const row = woken(() => financeProjection$.transactionsById.t1.get()?.amountMinor);
    const rows = woken(() => ['t2', 't1'].map((id) => financeProjection$.transactionsById[id].get()?.amountMinor));
    const every = woken(() => Object.keys(financeProjection$.transactionsById.get()).length);
    const other = woken(() => financeProjection$.transactionsById.t2.get()?.amountMinor);

    raw.transactions$.t1.assign({ amount: '9.00' });

    expect(row.calls.mock.calls).toEqual([[900]]);
    expect(rows.calls.mock.calls).toEqual([[[100, 900]]]);
    expect(every.calls).toHaveBeenCalledTimes(1);
    expect(other.calls).not.toHaveBeenCalled();

    raw.transactions$.t1.assign({ deleted: true });
    expect(row.calls).toHaveBeenLastCalledWith(undefined);
    expect(every.calls).toHaveBeenLastCalledWith(2);
    for (const { dispose } of [row, rows, every, other]) dispose();
  });

  it('is replaced by an edit, never changed in place', () => {
    const before = financeProjection$.transactionsById.t1.peek() as FinanceTransaction;
    const listed = ledger$({ userId: USER }).get();
    raw.transactions$.t1.assign({ amount: '9.00' });
    expect(before.amountMinor).toBe(100);
    expect(financeProjection$.transactionsById.t1.peek()).not.toBe(before);
    expect(ledger$({ userId: USER }).get()).not.toBe(listed);
    expect(walletBalanceMinor$('cash').get()).toBe(10_000 - 900 - 100);
  });
});

it('empties when it stops, and follows the tables no longer', () => {
  stop();
  raw.transactions$.t9.set(spend('t9', 9));
  expect(Object.values(financeProjection$.peek()).every((rows) => Object.keys(rows).length === 0)).toBe(true);
});
