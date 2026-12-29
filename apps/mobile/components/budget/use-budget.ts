import { useValue } from '@legendapp/state/react';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { useUserId } from '@/lib/auth/use-user-id';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { useMainCurrency } from '@/lib/finance/main-currency';
import { financeProjection$ } from '@/lib/finance/projection';
import { categoriesForUser$, debtsWithBalance$, transactions$, walletsForUser$ } from '@/lib/finance/selectors';
import { profilePreferences$ } from '@/lib/store';
import { buildMoneyMonth, compactWalletNames, moneyLedger, monthName, type MoneyMonth, type MonthKey } from '@repo/core';
import { useMerchantAliases, useRecurringOverrides } from '@/hooks/use-user-lists';

export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
    }, []),
  );
  return now;
}

export function useBudgetData() {
  const userId = useUserId();
  const now = useNow();
  const currency = useMainCurrency();
  const transactions = useValue(transactions$({ userId }));
  const wallets = useValue(walletsForUser$(userId));
  const debts = useValue(debtsWithBalance$(userId));
  // Legend changes a record in place; the copy is a new reference for the ledger's useMemo.
  const categoriesById = useValue(() => ({ ...financeProjection$.categoriesById.get() }));
  const everyCategory = useValue(categoriesForUser$(userId));
  const budgetsById = useValue(() => ({ ...financeProjection$.budgetsById.get() }));
  const aliases = useMerchantAliases(userId);
  const monthlyBudget = useValue(() => profilePreferences$.get()?.monthly_budget ?? null);
  const overrides = useRecurringOverrides(userId);
  const ledger = useMemo(
    () =>
      moneyLedger(
        { userId, transactions, categoriesById, budgetsById, monthlyBudget, overrides, debts },
        now,
        deviceCalendar,
      ),
    [userId, transactions, categoriesById, budgetsById, monthlyBudget, overrides, debts, now],
  );
  const walletNames = useMemo(
    () => compactWalletNames(wallets),
    [wallets],
  );
  return {
    ...ledger,
    userId,
    now,
    currency,
    wallets,
    walletNames,
    aliases,
    /** Deleted ones too, for spending that still belongs to them. */
    everyCategory,
  };
}

/** "October", or "October 2025" outside this year. */
export function monthInWords(month: MonthKey, now: Date): string {
  const year = month.slice(0, 4);
  const thisYear = deviceCalendar.monthKey(now).slice(0, 4);
  return year === thisYear ? monthName(month) : `${monthName(month)} ${year}`;
}

export type BudgetData = ReturnType<typeof useBudgetData>;

export function useBudgetMonth(data: BudgetData, month: MonthKey): MoneyMonth {
  const { transactions, categories, budgets, monthlyTotalMinor, bills, overrides, debts, currency, now } = data;
  return useMemo(
    () =>
      buildMoneyMonth(
        { transactions, categories, budgets, monthlyTotalMinor, bills, overrides, debts },
        { month, currency, now, calendar: deviceCalendar },
      ),
    [month, now, currency, transactions, categories, budgets, monthlyTotalMinor, bills, overrides, debts],
  );
}
