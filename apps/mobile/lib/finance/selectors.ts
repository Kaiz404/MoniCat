import { computed, ObservableHint, type Observable } from '@legendapp/state';
import type { MinorAmount } from '@repo/types';
import {
  budgetProgress,
  categoryList,
  createCalendar,
  debtsWithBalance,
  newestFirst,
  pendingProposals,
  projectCategories,
  recentExpenseCategories,
  userCategoriesById,
  walletBalance,
  walletsForUser,
  type FinanceCategory,
  type FinanceTransaction,
  type RawTable,
} from '@repo/core';
import { categories$, categoryPrefs$ } from '@/lib/store';
import { financeProjection$ } from './projection';

/** One shared result per set of arguments, so screens reading the same thing work it out once. */
function perArgs<Args extends unknown[], T>(make: (...args: Args) => T): (...args: Args) => T {
  const made = new Map<string, T>();
  return (...args) => {
    const key = JSON.stringify(args);
    let one = made.get(key);
    if (one === undefined) made.set(key, (one = make(...args)));
    return one;
  };
}

const selector = <Args extends unknown[], T>(read: (...args: Args) => T) =>
  perArgs((...args: Args) => computed((() => read(...args)) as () => any) as unknown as Observable<T>);

/** One value to Legend-State, which would otherwise compare a list row by row and keep a node for each. */
const asOne = <T extends object>(value: T) => ObservableHint.plain(ObservableHint.opaque(value));

/** A selector of transactions, read as any other. One new payment moves every row of a list; the same rows again wake nobody. */
const transactionSelector = <Args extends unknown[]>(read: (...args: Args) => FinanceTransaction[]) =>
  perArgs((...args: Args) => {
    let list = asOne({ rows: [] as FinanceTransaction[] });
    const list$ = computed(() => {
      const rows = read(...args);
      if (rows.length !== list.rows.length || rows.some((row, index) => row !== list.rows[index])) list = asOne({ rows });
      return list;
    });
    const get = () => list$.get().rows;
    return Object.assign(get, { get, peek: () => list$.peek().rows });
  });

/** Every transaction, newest first; those of one instant keep the order they came in. */
const ledger$ = computed(() => asOne({ rows: Object.values(financeProjection$.transactionsById.get()).sort(newestFirst) }));

function walletTransactions(walletId: string): FinanceTransaction[] {
  const byId = financeProjection$.transactionsById.get();
  const ids = financeProjection$.transactionsByWallet.get()[walletId] ?? [];
  return ids.map((id) => byId[id]).filter((row) => row !== undefined);
}

/** From the synced tables, not the projection, so system presets reach forms right after a full sync or reseed. */
function syncedCategoriesForUser(userId: string | null): FinanceCategory[] {
  const rows = (categories$.get() ?? {}) as RawTable;
  const prefs = (categoryPrefs$.get() ?? {}) as RawTable;
  return Object.values(userCategoriesById(projectCategories(rows, prefs), userId));
}

export const walletsForUser$ = selector((userId: string | null) =>
  walletsForUser(financeProjection$.walletsById.get(), userId),
);

export const walletById$ = selector((walletId: string) => financeProjection$.walletsById[walletId].get() ?? null);

export const walletBalanceMinor$ = selector((walletId: string): MinorAmount => {
  const wallet = financeProjection$.walletsById[walletId].get();
  return wallet ? walletBalance(wallet, walletTransactions(walletId)) : (0 as MinorAmount);
});

const walletBalancesMinor$ = selector(
  (userId: string | null): Record<string, MinorAmount> =>
    Object.fromEntries(
      walletsForUser$(userId)
        .get()
        .map(({ id }) => [id, walletBalanceMinor$(id).get()]),
    ),
);

type TransactionFilter = { userId: string | null; walletId?: string; limit?: number };

/** The user's transactions, or those of one wallet, newest first. */
export const transactions$ = transactionSelector(({ userId, walletId, limit }: TransactionFilter) => {
  const rows = walletId ? walletTransactions(walletId) : ledger$.get().rows;
  return rows.filter((row) => row.userId === userId).slice(0, limit);
});

export const transactionById$ = selector(
  (transactionId: string) => financeProjection$.transactionsById[transactionId].get() ?? null,
);

const categoriesById$ = selector((userId: string | null) =>
  userCategoriesById(financeProjection$.categoriesById.get(), userId),
);

export const categoriesForUser$ = selector((userId: string | null) => categoryList(syncedCategoriesForUser(userId)));

export const recentExpenseCategories$ = selector((userId: string | null) =>
  recentExpenseCategories(syncedCategoriesForUser(userId), ledger$.get().rows, userId),
);

export const financeOverview$ = selector((userId: string | null) =>
  ObservableHint.opaque({
    wallets: walletsForUser$(userId).get(),
    balancesByWallet: walletBalancesMinor$(userId).get(),
    transactions: transactions$({ userId }).get(),
    categoriesById: categoriesById$(userId).get(),
  }),
);

export const budgetProgress$ = selector((userId: string | null, timezone: string) =>
  budgetProgress({
    categoriesById: financeProjection$.categoriesById.get(),
    budgetsById: financeProjection$.budgetsById.get(),
    transactions: transactions$({ userId }).get(),
    userId,
    calendar: createCalendar(timezone),
    now: new Date(),
  }),
);

export const debtsWithBalance$ = selector((userId: string | null) => {
  const activitiesById = financeProjection$.debtActivitiesById.get();
  const idsByDebt = financeProjection$.debtActivityIdsByDebt.get();
  return debtsWithBalance(financeProjection$.debtsById.get(), userId, (debtId) =>
    (idsByDebt[debtId] ?? []).flatMap((id) => activitiesById[id] ?? []),
  );
});

export const pendingProposals$ = selector((userId: string | null) =>
  pendingProposals(financeProjection$.proposalsById.get(), userId),
);
