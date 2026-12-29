/** Deterministic rolling-window metrics for the chat snapshot. The LLM only narrates them. */
import {
  addMinor,
  minorToNumber,
  subtractMinor,
  type InsightMetricSnapshot,
  type MinorAmount,
} from '@repo/types';

import type { Calendar } from '../calendar';
import {
  countsAsCashFlow,
  countsAsIncome,
  countsAsSpending,
  type LedgerTransaction,
  spendOf,
} from '../ledger';

export type TxForMetrics = LedgerTransaction & {
  amountMinor: MinorAmount;
  myShareMinor: MinorAmount | null;
  currency?: string | null;
  categoryId?: string | null;
  merchant?: string | null;
  transactionDate: string;
};

const PERIOD_DAYS = 30;

type Window = { rows: TxForMetrics[]; expenseMinor: MinorAmount; incomeMinor: MinorAmount };

/** The income and spending from `startMs` up to `endMs`, and what each adds up to. */
function cashFlowIn(txs: readonly TxForMetrics[], startMs: number, endMs: number): Window {
  const rows = txs.filter((tx) => {
    if (!countsAsCashFlow(tx)) return false;
    const at = Date.parse(tx.transactionDate);
    return at >= startMs && at < endMs;
  });
  const total = (counts: (tx: TxForMetrics) => boolean) =>
    addMinor(rows.reduce((sum, tx) => (counts(tx) ? sum + spendOf(tx) : sum), 0));
  return { rows, expenseMinor: total(countsAsSpending), incomeMinor: total(countsAsIncome) };
}

/** The five names with the most spending. */
function topSpending(
  expenses: readonly TxForMetrics[],
  nameOf: (tx: TxForMetrics) => string,
): { name: string; amount: number }[] {
  const totals = new Map<string, number>();
  for (const tx of expenses) totals.set(nameOf(tx), (totals.get(nameOf(tx)) ?? 0) + spendOf(tx));
  return [...totals]
    .map(([name, amountMinor]) => ({ name, amount: minorToNumber(amountMinor) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
}

function largestExpense(
  expenses: readonly TxForMetrics[],
  categoryMap: Record<string, string>,
): InsightMetricSnapshot['largestExpense'] {
  if (!expenses.length) return null;
  const best = expenses.reduce((largest, tx) => (spendOf(tx) > spendOf(largest) ? tx : largest));
  return {
    amount: minorToNumber(spendOf(best)),
    merchant: best.merchant?.trim() || null,
    category: (best.categoryId && categoryMap[best.categoryId]) || null,
    date: best.transactionDate,
  };
}

function pctDelta(current: MinorAmount, prior: MinorAmount): number | null {
  if (prior <= 0) return null;
  return Math.round(((Number(current) - Number(prior)) / Number(prior)) * 1000) / 10;
}

export function buildInsightMetricSnapshot(
  transactions: readonly TxForMetrics[],
  categoryMap: Record<string, string>,
  currencyHint: string,
  now: Date,
  calendar: Calendar,
): InsightMetricSnapshot {
  const endMs = calendar.startOfDay(calendar.dayKey(now)).getTime() + 86400000;
  const currentStartMs = endMs - PERIOD_DAYS * 86400000;
  const priorStartMs = currentStartMs - PERIOD_DAYS * 86400000;
  const current = cashFlowIn(transactions, currentStartMs, endMs);
  const prior = cashFlowIn(transactions, priorStartMs, currentStartMs);
  const expenses = current.rows.filter(countsAsSpending);
  const { expenseMinor: curExp, incomeMinor: curInc } = current;
  const savingsMargin =
    curInc > 0
      ? Math.round(((Number(curInc) - Number(curExp)) / Number(curInc)) * 1000) / 10
      : null;

  return {
    periodDays: PERIOD_DAYS,
    currencyHint,
    generatedAt: now.toISOString(),
    current: {
      startIso: new Date(currentStartMs).toISOString(),
      endIso: new Date(endMs - 1).toISOString(),
      expenseTotal: minorToNumber(curExp),
      incomeTotal: minorToNumber(curInc),
      net: minorToNumber(subtractMinor(curInc, curExp)),
      transactionCount: current.rows.length,
    },
    prior: {
      startIso: new Date(priorStartMs).toISOString(),
      endIso: new Date(currentStartMs - 1).toISOString(),
      expenseTotal: minorToNumber(prior.expenseMinor),
      incomeTotal: minorToNumber(prior.incomeMinor),
      net: minorToNumber(subtractMinor(prior.incomeMinor, prior.expenseMinor)),
      transactionCount: prior.rows.length,
    },
    topCategories: topSpending(expenses, (tx) => (tx.categoryId && categoryMap[tx.categoryId]) || 'Uncategorized'),
    topMerchants: topSpending(expenses, (tx) => tx.merchant?.trim() || 'Unknown merchant'),
    largestExpense: largestExpense(expenses, categoryMap),
    deltas: {
      expensePctVsPrior: pctDelta(curExp, prior.expenseMinor),
      incomePctVsPrior: pctDelta(curInc, prior.incomeMinor),
    },
    rates: {
      dailyExpense: Math.round((minorToNumber(curExp) / PERIOD_DAYS) * 100) / 100,
      savingsMargin,
    },
  };
}
