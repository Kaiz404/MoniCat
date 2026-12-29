'use client';

import { useValue } from '@legendapp/state/react';
import {
  activityIdsByDebt,
  autoAddRuleItems,
  buildMoneyMonth,
  compactWalletNames,
  createCalendar,
  debtsWithBalance,
  liveAutoAddRules,
  loadStateOf,
  categoryPrefsFromRows,
  merchantAliasesFromRows,
  mainCurrencyOf,
  moneyLedger,
  pendingProposals,
  projectCategories,
  recurringOverridesFromRows,
  reviewedLately,
  toFinanceBudget,
  toFinanceDebt,
  toFinanceDebtActivity,
  toFinanceProposal,
  toFinanceSplit,
  toFinanceTransaction,
  toFinanceWallet,
  toProposal,
  transactionIdsByWallet,
  walletBalance,
  walletsForUser,
  type AutoAddRuleItem,
  type BudgetRow,
  type Calendar,
  type CategoryPrefs,
  type FinanceProjection,
  type FinanceProposal,
  type FinanceTransaction,
  type FinanceWallet,
  type MoneyLedger,
  type MoneyLedgerRows,
  type MoneyMonth,
  type ReviewedProposal,
  type StoredRow,
  type SyncedTable,
  type TableRead,
} from '@repo/core';
import type { CurrencyCode, MerchantAlias, MinorAmount } from '@repo/types';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useShellApi } from '@/components/shell/shell-context';
import { browserZone } from '@/lib/browser-zone';
import { moniStore } from '@/lib/moni-store';
import { adaptedRows, storedRows } from './table-view';

export type Ledger = {
  /** False until the first pull lands, so a screen shows its loading blocks rather than empty states. */
  loaded: boolean;
  /** False on the server and in the first browser render, before the clock is read. */
  mounted: boolean;
  userId: string;
  currency: CurrencyCode;
  now: Date;
  calendar: Calendar;
  projection: FinanceProjection;
  /** The user's rows, every currency, newest first. */
  transactions: FinanceTransaction[];
  /** Active wallets in the user's order. */
  wallets: FinanceWallet[];
  balances: Record<string, MinorAmount>;
  walletNames: Record<string, string>;
  aliases: MerchantAlias[];
  /** The user's category order and hidden flags, for Reorder's plan; `projection` already ranks by them. */
  categoryPrefs: CategoryPrefs;
  moneyRows: MoneyLedgerRows;
  money: MoneyLedger;
  /** This month in the main currency. */
  month: MoneyMonth;
  /** Captures waiting for a decision, newest first. */
  waiting: FinanceProposal[];
  /** Recently reviewed: the last 30 days of Approve and Not mine, newest first. */
  reviewed: ReviewedProposal[];
  /** Budget rows as stored, soft-deleted ones included, for the budget plans. */
  budgetRows: BudgetRow[];
  autoAddRules: AutoAddRuleItem[];
  defaultWalletId: string | null;
  /** Where each part's first pull stands and how many rows it holds, so a card can say it couldn't load. */
  reads: Record<LedgerPart, TableRead>;
};

export type LedgerPart = 'wallets' | 'transactions' | 'captures';

const OUT: Record<LedgerPart, TableRead> = {
  wallets: { pull: 'out', rows: 0 },
  transactions: { pull: 'out', rows: 0 },
  captures: { pull: 'out', rows: 0 },
};

/** A view of each table a screen reads, over the tab's one store. */
function tableViews() {
  const store = moniStore();
  return {
    wallets: adaptedRows(store.wallets$, toFinanceWallet),
    transactions: adaptedRows(store.transactions$, toFinanceTransaction),
    categories: storedRows(store.categories$),
    // Not in `loaded`: it waits on its migration, and until it pulls the lists keep the catalogue order.
    categoryPrefs: storedRows(store.categoryPrefs$),
    budgets: adaptedRows(store.categoryBudgets$, toFinanceBudget),
    budgetRows: storedRows(store.categoryBudgets$),
    debts: adaptedRows(store.debts$, toFinanceDebt),
    debtActivities: adaptedRows(store.debtActivities$, toFinanceDebtActivity),
    waiting: adaptedRows(store.proposedTransactions$, toFinanceProposal),
    captures: adaptedRows(store.proposedTransactions$, toProposal),
    overrides: storedRows(store.recurringOverrides$),
    aliases: storedRows(store.merchantAliases$),
    rules: storedRows(store.autoAddRules$),
    // Not in `loaded`: it waits on its migration; until it pulls, split bills read as their full amount.
    splits: adaptedRows(store.splits$, toFinanceSplit),
  };
}

type TableViews = ReturnType<typeof tableViews>;
type Tables = { [View in keyof TableViews]: ReturnType<TableViews[View]> };

let views: TableViews | null = null;

const NO_ROWS = {};
/** Before the browser reads the store: every table with no rows. */
const NO_TABLES: Tables = {
  wallets: NO_ROWS,
  transactions: NO_ROWS,
  categories: NO_ROWS,
  categoryPrefs: NO_ROWS,
  budgets: NO_ROWS,
  budgetRows: NO_ROWS,
  debts: NO_ROWS,
  debtActivities: NO_ROWS,
  waiting: NO_ROWS,
  captures: NO_ROWS,
  overrides: NO_ROWS,
  aliases: NO_ROWS,
  rules: NO_ROWS,
  splits: NO_ROWS,
};

/** Every table a screen reads, a table no change touched as the same object, and where the first pulls stand. */
function useTables() {
  return useValue(() => {
    if (typeof window === 'undefined') return null;
    const store = moniStore();
    const read = (table: SyncedTable): TableRead => ({
      pull: store.firstPull(table),
      rows: Object.keys((store.tables[table].get() as object | undefined) ?? NO_ROWS).length,
    });
    const unanswered = (read: TableRead): TableRead => (read.pull === 'lost' ? { ...read, pull: 'unanswered' } : read);
    const reads = { wallets: read('wallets'), transactions: read('transactions'), captures: read('proposed_transactions') };
    const preferences = store.profilePreferences$.get();
    views ??= tableViews();
    return {
      ...(Object.fromEntries(Object.entries(views).map(([name, view]) => [name, view()])) as Tables),
      // Every table a screen reads, the merchant names too: they pull last, behind a migration probe and a
      // second page, and a screen that called itself loaded without them reshuffled its rows once they came.
      // The phone's rule (`loadStateOf`), with wallets as the table a screen is drawn from: a table settles
      // once its pull lands or is refused, and one with no answer stops holding the screens once wallets
      // hold rows, so a pull that never answers can't keep every screen on its blocks. Wallets and
      // transactions make the balances, so a lost pull of either says it couldn't load: drawn alone, each
      // wallet would show only its opening balance.
      loaded:
        loadStateOf([reads.wallets, reads.transactions]) !== 'loading' &&
        (
          [
            'categories',
            'category_budgets',
            'debts',
            'debt_activities',
            'proposed_transactions',
            'recurring_overrides',
            'merchant_aliases',
          ] as const
        ).every((table) => loadStateOf([reads.wallets, unanswered(read(table))]) !== 'loading'),
      reads,
      currency: preferences?.currency,
      monthlyBudget: preferences?.monthly_budget ?? null,
      defaultWalletId: preferences?.default_wallet_id ?? null,
    };
  });
}

/** What the clock's parts read until it is known. */
const BEFORE_CLOCK = new Date(0);

/** The clock screens read: a new minute re-renders them, so Today rolls over at midnight. */
function useNow(): Date | null {
  // Null until the page has hydrated, so it matches the server's HTML whatever the two clocks say.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const LedgerContext = createContext<Ledger | null>(null);

/** The shared read model over the synced store, for the signed-in user in their main currency. */
export function useLedger(): Ledger {
  const ledger = useContext(LedgerContext);
  if (!ledger) throw new Error('useLedger needs the app shell');
  return ledger;
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  return <LedgerContext.Provider value={useBuiltLedger()}>{children}</LedgerContext.Provider>;
}

function useBuiltLedger(): Ledger {
  const { user } = useShellApi();
  const clock = useNow();
  const synced = useTables();
  const tables = clock ? synced : null;
  const calendar = useMemo(() => {
    try {
      return createCalendar(user.zone ?? browserZone());
    } catch {
      return createCalendar(browserZone());
    }
  }, [user.zone]);

  // Each part below is derived from the tables it names, so a change to one table leaves the others' parts alone.
  const rows = tables ?? NO_TABLES;
  const newestFirst = useMemo(
    () =>
      Object.values(rows.transactions)
        .map((transaction) => ({ transaction, at: Date.parse(transaction.transactionDate) }))
        .sort((a, b) => b.at - a.at)
        .map(({ transaction }) => transaction),
    [rows.transactions],
  );
  const transactions = useMemo(() => newestFirst.filter((transaction) => transaction.userId === user.id), [newestFirst, user.id]);
  const transactionsByWallet = useMemo(() => transactionIdsByWallet(newestFirst), [newestFirst]);
  const debtActivityIdsByDebt = useMemo(() => activityIdsByDebt(rows.debtActivities), [rows.debtActivities]);
  const categoriesById = useMemo(() => projectCategories(rows.categories, rows.categoryPrefs), [rows.categories, rows.categoryPrefs]);
  const projection = useMemo<FinanceProjection>(
    () => ({
      walletsById: rows.wallets,
      transactionsById: rows.transactions,
      transactionsByWallet,
      categoriesById,
      budgetsById: rows.budgets,
      debtsById: rows.debts,
      debtActivitiesById: rows.debtActivities,
      debtActivityIdsByDebt,
      proposalsById: rows.waiting,
      splitsById: rows.splits,
    }),
    [rows.wallets, rows.transactions, transactionsByWallet, categoriesById, rows.budgets, rows.debts, rows.debtActivities, debtActivityIdsByDebt, rows.waiting, rows.splits],
  );

  const wallets = useMemo(() => walletsForUser(rows.wallets, user.id), [rows.wallets, user.id]);
  const balances = useMemo(
    () =>
      Object.fromEntries(
        wallets.map((wallet): [string, MinorAmount] => [
          wallet.id,
          walletBalance(wallet, (transactionsByWallet[wallet.id] ?? []).map((id) => rows.transactions[id]!)),
        ]),
      ),
    [wallets, transactionsByWallet, rows.transactions],
  );
  const walletNames = useMemo(() => compactWalletNames(Object.values(rows.wallets)), [rows.wallets]);
  const aliases = useMemo(() => merchantAliasesFromRows(rows.aliases, user.id), [rows.aliases, user.id]);
  const categoryPrefs = useMemo(() => categoryPrefsFromRows(rows.categoryPrefs), [rows.categoryPrefs]);
  const waiting = useMemo(() => pendingProposals(rows.waiting, user.id), [rows.waiting, user.id]);
  const budgetRows = useMemo(() => Object.values(rows.budgetRows).filter(Boolean) as BudgetRow[], [rows.budgetRows]);
  const autoAddRules = useMemo(
    () =>
      autoAddRuleItems(liveAutoAddRules(Object.values(rows.rules).filter(Boolean) as StoredRow<'auto_add_rules'>[], user.id), {
        aliases: new Map(aliases.map((alias) => [alias.rawKey, alias.displayName])),
        categoryNames: Object.fromEntries(Object.values(categoriesById).map((category) => [category.id, category.name])),
      }),
    [rows.rules, user.id, aliases, categoriesById],
  );
  const monthlyBudget = tables?.monthlyBudget ?? null;
  const moneyRows = useMemo<MoneyLedgerRows>(
    () => ({
      userId: user.id,
      transactions,
      categoriesById,
      budgetsById: rows.budgets,
      monthlyBudget,
      overrides: recurringOverridesFromRows(rows.overrides, user.id),
      debts: debtsWithBalance(rows.debts, user.id, (debtId) =>
        (debtActivityIdsByDebt[debtId] ?? []).map((id) => rows.debtActivities[id]!),
      ),
    }),
    [user.id, transactions, categoriesById, rows.budgets, monthlyBudget, rows.overrides, rows.debts, debtActivityIdsByDebt, rows.debtActivities],
  );

  // The store's preferences once pulled, so a first wallet's currency shows before the server's page catches up.
  const currency = mainCurrencyOf(tables?.currency ?? (user.currencyStored ? user.currency : null), wallets);
  const now = clock ?? BEFORE_CLOCK;
  const money = useMemo(() => moneyLedger(moneyRows, now, calendar), [moneyRows, now, calendar]);
  const month = useMemo(
    () => buildMoneyMonth(money, { month: calendar.monthKey(now), currency, now, calendar }),
    [money, currency, now, calendar],
  );
  const reviewed = useMemo(
    () => reviewedLately(Object.values(rows.captures).filter((proposal) => proposal.userId === user.id), now),
    [rows.captures, user.id, now],
  );

  const mounted = clock !== null;
  const loaded = mounted && (tables?.loaded ?? false);
  const defaultWalletId = tables?.defaultWalletId ?? null;
  // By value: the table reader runs on every render of the shell, and a ledger nothing changed stays the same object.
  const { wallets: w, transactions: t, captures: c } = tables?.reads ?? OUT;
  const reads = useMemo<Ledger['reads']>(
    () => ({
      wallets: { pull: w.pull, rows: w.rows },
      transactions: { pull: t.pull, rows: t.rows },
      captures: { pull: c.pull, rows: c.rows },
    }),
    [w.pull, w.rows, t.pull, t.rows, c.pull, c.rows],
  );
  return useMemo(
    () => ({
      loaded,
      mounted,
      userId: user.id,
      currency,
      now,
      calendar,
      projection,
      transactions,
      wallets,
      balances,
      walletNames,
      aliases,
      categoryPrefs,
      moneyRows,
      money,
      month,
      waiting,
      reviewed,
      budgetRows,
      autoAddRules,
      defaultWalletId,
      reads,
    }),
    [loaded, mounted, user.id, currency, now, calendar, projection, transactions, wallets, balances, walletNames, aliases, categoryPrefs, moneyRows, money, month, waiting, reviewed, budgetRows, autoAddRules, defaultWalletId, reads],
  );
}
