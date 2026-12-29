import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { PagedTransactions } from '@/components/activity/paged-transactions';
import { TotalCard } from '@/components/budget/total-card';
import {
  useBudgetData,
  type BudgetData,
  monthInWords,
} from '@/components/budget/use-budget';
import { usePagedScroll } from '@/components/transaction/use-paged-scroll';
import { useTransactionHold } from '@/components/transaction/use-transaction-hold';
import { EmptyTile, NotFound } from '@/components/ui/empty-tile';
import {
  Page,
  PageScroll,
} from '@/components/ui/page';
import { rowLookups } from '@/lib/finance/named-rows';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';
import {
  NO_CATEGORY_NAME,
  readSpendingParams,
  spendingChange,
  spendingRows,
  totalMinor,
  type SpendingParams,
  type SpendingScope,
  dateLabel,
  formatMoney,
  type MonthKey,
  parseDayKey,
} from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';

export default function SpendingScreen() {
  const params = useLocalSearchParams<SpendingParams>();
  const data = useBudgetData();
  const link = readSpendingParams(
    params,
    deviceCalendar.monthKey(data.now),
  );
  if (!link)
    return (
      <Page
        screen="budget"
        kind="pushed"
        title="Budget"
      >
        <NotFound
          icon="chart-box"
          title="These payments are gone"
          body="Go back to Budget and pick a row."
        />
      </Page>
    );
  return (
    <Spending
      scope={link.scope}
      month={link.month}
      data={data}
    />
  );
}

function Spending({
  scope,
  month,
  data,
}: {
  scope: SpendingScope;
  month: MonthKey;
  data: BudgetData;
}) {
  const {
    transactions,
    currency,
    aliases,
    now,
    everyCategory,
    wallets,
  } = data;
  const hold = useTransactionHold('budget');
  const { page, turnPage, scroll, onListLayout } = usePagedScroll(JSON.stringify([month, scope]));
  const rows = useMemo(
    () =>
      spendingRows(
        scope,
        month,
        transactions,
        aliases,
        deviceCalendar,
      ),
    [scope, month, transactions, aliases],
  );
  const change = useMemo(
    () =>
      spendingChange(
        scope,
        month,
        now,
        transactions,
        currency,
        aliases,
        deviceCalendar,
      ),
    [scope, month, now, transactions, currency, aliases],
  );
  const lookups = useMemo(
    () => rowLookups(everyCategory, wallets),
    [everyCategory, wallets],
  );

  const categoryOf = (id: string | null | undefined) =>
    id ? lookups.categoriesById[id] : undefined;
  const category = categoryOf(
    scope.kind === 'category'
      ? scope.categoryId
      : rows[0]?.categoryId,
  );
  const title =
    scope.kind === 'category'
      ? (category?.name ?? NO_CATEGORY_NAME)
      : scope.kind === 'merchant'
        ? scope.name
        : dateLabel(
            parseDayKey(scope.day) ?? deviceCalendar.dayKey(now),
            deviceCalendar.dayKey(now),
          );
  const monthLabel = monthInWords(month, now);
  const meta = [
    scope.kind === 'day' ? null : monthLabel,
    scope.kind === 'merchant'
      ? categoryOf(scope.categoryId)?.name
      : null,
    rows.length === 1 ? '1 payment' : `${rows.length} payments`,
  ]
    .filter(Boolean)
    .join(', ');
  const total = formatMoney(totalMinor(rows, currency), currency);


  return (
    <Page
      headerScrolls
      screen="budget"
      kind="pushed"
      title={title}
    >
      <PageScroll
        ref={scroll}
        className="flex-1"
        contentContainerClassName="gap-3 px-5 pb-8"
        showsVerticalScrollIndicator={false}
      >
        <TotalCard
          testIDs={{
            total: tid('budget', 'spending', 'total'),
            meta: tid('budget', 'spending', 'meta'),
            change: tid('budget', 'spending', 'change'),
          }}
          total={total}
          meta={meta}
          change={change}
          icon={
            scope.kind === 'day'
              ? null
              : resolveTransactionIcon(category?.icon ?? null, 'expense')
          }
          color={scope.kind === 'day' ? null : (category?.color ?? null)}
        />
        {rows.length ? (
          <View
            className="gap-3.5"
            onLayout={onListLayout}
          >
            <PagedTransactions
              screen="budget"
              transactions={rows}
              lookups={lookups}
              currency={currency}
              now={now}
              page={page}
              onPage={turnPage}
              onOpen={(transaction) =>
                router.push({
                  pathname: '/transaction/[id]',
                  params: { id: transaction.id },
                })
              }
              holdFor={hold.holdFor}
            />
          </View>
        ) : (
          <EmptyTile
            icon="format-list-bulleted"
            tone="quiet"
            title="No payments left here"
            body={`Nothing counts here in ${monthLabel} any more.`}
          />
        )}
      </PageScroll>
      {hold.menu}
    </Page>
  );
}
