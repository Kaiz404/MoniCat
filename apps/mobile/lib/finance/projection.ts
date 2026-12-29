import { batch, observable, ObservableHint, type Observable } from '@legendapp/state';
import {
  categoryBudgets$,
  categories$,
  categoryPrefs$,
  debtActivities$,
  debts$,
  proposedTransactions$,
  splits$,
  transactions$,
  wallets$,
} from '@/lib/store';
import {
  activityIdsByDebt,
  emptyProjection,
  newestFirst,
  projectCategories,
  projectFinance,
  projectRows,
  sortedInsert,
  toFinanceBudget,
  toFinanceDebt,
  toFinanceDebtActivity,
  toFinanceProposal,
  toFinanceSplit,
  toFinanceTransaction,
  toFinanceWallet,
  transactionIdsByWallet,
  transactionWalletIds,
  type FinanceDebtActivity,
  type FinanceProjection,
  type FinanceTransaction,
  type RawTable,
  type RowAdapter,
} from '@repo/core';

type Rows<T> = Record<string, T>;
type Lists = Record<string, string[]>;

/** The lists of ids a table's rows are held in, each newest first. */
type Index<T> = {
  lists$: Observable<Lists>;
  build: (rows: Rows<T>) => Lists;
  listsOf: (row: T) => string[];
  dateOf: (row: T) => string;
};

/**
 * Not persisted: the synced tables stay the only source of truth. Legend-State keeps a node for every
 * value it can see, so a transaction and both id indexes are leaves: read a transaction whole
 * (`transactionsById[id].get()`), since its fields have no nodes, and replace it whole.
 */
export const financeProjection$ = observable<FinanceProjection>(ObservableHint.plain(emptyProjection()));

const leaf = ObservableHint.opaque;
const toLeafTransaction: RowAdapter<FinanceTransaction> = (raw) => {
  const row = toFinanceTransaction(raw);
  return row && leaf(row);
};

const byWallet: Index<FinanceTransaction> = {
  lists$: financeProjection$.transactionsByWallet,
  build: (rows) => transactionIdsByWallet(Object.values(rows).sort(newestFirst)),
  listsOf: transactionWalletIds,
  dateOf: (row) => row.transactionDate,
};

const byDebt: Index<FinanceDebtActivity> = {
  lists$: financeProjection$.debtActivityIdsByDebt,
  build: activityIdsByDebt,
  listsOf: (row) => [row.debtId],
  dateOf: (row) => row.activityDate,
};

const readRaw = (table$: Observable<any>): RawTable => table$.peek() ?? {};

export function rehydrateFinanceProjection(): void {
  const projection = projectFinance({
    wallets: readRaw(wallets$),
    transactions: readRaw(transactions$),
    categories: readRaw(categories$),
    categoryPrefs: readRaw(categoryPrefs$),
    budgets: readRaw(categoryBudgets$),
    debts: readRaw(debts$),
    debtActivities: readRaw(debtActivities$),
    proposals: readRaw(proposedTransactions$),
    splits: readRaw(splits$),
  });
  Object.values(projection.transactionsById).forEach(leaf);
  leaf(projection.transactionsByWallet);
  leaf(projection.debtActivityIdsByDebt);
  financeProjection$.set(projection);
}

/**
 * Keeps `rows$` on its synced table: a change to the whole table projects it again, any other only the rows it names.
 * The table is the listener's `value`, because after a row is added a `peek` walks every field of every row.
 */
function followRows<T>(
  table$: Observable<any>,
  adapter: RowAdapter<T>,
  rows$: Observable<any>,
  index?: Index<T>,
): () => void {
  return table$.onChange(({ value, changes }) => {
    const raw: RawTable = value ?? {};
    batch(() => {
      if (changes.some(({ path }) => path.length === 0)) {
        const rows = projectRows(raw, adapter);
        rows$.set(rows);
        index?.lists$.set(leaf(index.build(rows)));
        return;
      }
      const rows = rows$.peek() as Rows<T>;
      const lists: Lists = { ...index?.lists$.peek() };
      for (const id of new Set(changes.map(({ path }) => path[0]!))) {
        const before = rows[id];
        for (const list of index && before ? index.listsOf(before) : []) {
          lists[list] = lists[list]!.filter((held) => held !== id);
          if (!lists[list].length) delete lists[list];
        }
        const row = raw[id];
        const after = row && !row.deleted ? adapter({ ...row, id }) : null;
        if (after) rows$[id].set(after);
        else rows$[id].delete();
        for (const list of index && after ? index.listsOf(after) : [])
          lists[list] = sortedInsert(lists[list] ?? [], id, (held) => index!.dateOf(rows[held]!));
      }
      index?.lists$.set(leaf(lists));
    });
  });
}

let stopProjection: (() => void) | null = null;

/** Callers must run the returned cleanup on sign-out. */
export function startFinanceProjection(): () => void {
  stopProjection?.();
  rehydrateFinanceProjection();
  const stops = [
    followRows(wallets$, toFinanceWallet, financeProjection$.walletsById),
    followRows(transactions$, toLeafTransaction, financeProjection$.transactionsById, byWallet),
    followRows(categoryBudgets$, toFinanceBudget, financeProjection$.budgetsById),
    followRows(debts$, toFinanceDebt, financeProjection$.debtsById),
    followRows(debtActivities$, toFinanceDebtActivity, financeProjection$.debtActivitiesById, byDebt),
    followRows(proposedTransactions$, toFinanceProposal, financeProjection$.proposalsById),
    followRows(splits$, toFinanceSplit, financeProjection$.splitsById),
    // One change can move every category's rank, so the few dozen are projected again together.
    ...[categories$, categoryPrefs$].map((table$) =>
      table$.onChange(() =>
        financeProjection$.categoriesById.set(projectCategories(readRaw(categories$), readRaw(categoryPrefs$))),
      ),
    ),
  ];
  stopProjection = () => {
    for (const stop of stops) stop();
    stopProjection = null;
    financeProjection$.set(emptyProjection());
  };
  return stopProjection;
}
