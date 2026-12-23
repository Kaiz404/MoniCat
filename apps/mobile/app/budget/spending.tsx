import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef } from 'react';
import {
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { PagedTransactions } from '@/components/activity/paged-transactions';
import {
  useBudgetData,
  type BudgetData,
} from '@/components/budget/use-budget';
import { CategoryIcon } from '@/components/categories/category-icon';
import { useTransactionHold } from '@/components/transaction/use-transaction-hold';
import { EmptyTile, NotFound } from '@/components/ui/empty-tile';
import type { IconSymbolName } from '@/components/ui/icon-symbol';
import {
  Page,
  PageScroll,
  usePageContentTop,
} from '@/components/ui/page';
import { Text } from '@/components/ui/text';
import { usePageNumber } from '@/lib/finance/paged';
import { glyphOn } from '@/lib/theme/glyph-on';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';
import {
  type RowLookups,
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
  monthName,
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
    walletNames,
  } = data;
  const scroll = useRef<ScrollViewInstance>(null);
  const listY = useRef(0);
  const reduceMotion = useReducedMotion();
  const contentTop = usePageContentTop();
  const hold = useTransactionHold('budget');
  const [page, setPage] = usePageNumber(
    JSON.stringify([month, scope]),
  );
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
  const lookups = useMemo<RowLookups>(
    () => ({
      categoriesById: Object.fromEntries(
        everyCategory.map((item) => [item.id, item]),
      ),
      walletNames,
    }),
    [everyCategory, walletNames],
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
  const year = month.slice(0, 4);
  const monthLabel =
    year === deviceCalendar.monthKey(now).slice(0, 4)
      ? monthName(month)
      : `${monthName(month)} ${year}`;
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

  const turnPage = (next: number) => {
    setPage(next);
    scroll.current?.scrollTo({
      y: contentTop + listY.current,
      animated: !reduceMotion,
    });
  };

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
        <SpendingTotal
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
            onLayout={(event) => {
              listY.current = event.nativeEvent.layout.y;
            }}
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

/** Solid in its category's colour, so it never reads as one of the payment rows under it. */
function SpendingTotal({
  total,
  meta,
  change,
  icon,
  color,
}: {
  total: string;
  meta: string;
  change: string | null;
  /** Null on a day's page, which covers every category. */
  icon: IconSymbolName | null;
  color: string | null;
}) {
  const ink = color ? { color: glyphOn(color) } : null;
  return (
    <View
      className={`flex-row items-center gap-3.5 rounded-card p-[18px] ${color ? '' : 'bg-sand'}`}
      style={color ? { backgroundColor: color } : null}
    >
      <View className="min-w-0 flex-1 gap-1">
        <Text
          testID={tid('budget', 'spending', 'total')}
          className="text-[40px] leading-[44px] font-display-bold text-foreground"
          style={[{ letterSpacing: -1.2, fontVariant: ['tabular-nums'] }, ink]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {total}
        </Text>
        <Text
          testID={tid('budget', 'spending', 'meta')}
          className="text-[15px] leading-5 font-display-semibold text-foreground"
          style={ink}
          numberOfLines={2}
        >
          {meta}
        </Text>
        {change ? (
          <Text
            testID={tid('budget', 'spending', 'change')}
            variant="meta"
            className="text-foreground"
            style={ink}
            numberOfLines={2}
          >
            {change}
          </Text>
        ) : null}
      </View>
      {icon ? (
        <CategoryIcon
          icon={icon}
          on={color}
          size={76}
        />
      ) : null}
    </View>
  );
}
