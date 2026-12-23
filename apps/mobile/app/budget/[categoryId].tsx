import { useValue } from '@legendapp/state/react';
import type { MinorAmount } from '@repo/types';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import {
  BillsList,
  type BillLook,
} from '@/components/budget/bills-list';
import { MerchantList } from '@/components/budget/merchant-list';
import { CardBudgetBar, CardButton, TotalCard } from '@/components/budget/total-card';
import { MoniGlyph } from '@/components/brand/mascot';
import { openSpending } from '@/components/budget/open-spending';
import { useMerchantNames } from '@/components/merchants/use-merchant-names';
import { useBudgetData } from '@/components/budget/use-budget';
import { PaceChart } from '@/components/charts/pace-chart';
import { Button } from '@/components/ui/button';
import { NotFound } from '@/components/ui/empty-tile';
import { HeaderIconButton } from '@/components/ui/header-icon-button';
import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  InPlaceField,
  InPlaceGroup,
  type Saved,
} from '@/components/ui/in-place-field';
import { ListCard } from '@/components/ui/list-card';
import { Page, PageScroll } from '@/components/ui/page';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Text } from '@/components/ui/text';
import { TransactionRow } from '@/components/ui/transaction-row';
import {
  lastPaymentBySeries,
  budgetNote,
  cumulativeSpend,
  dailySpend,
  merchantKey,
  monthSpend,
  topMerchants,
  currencySymbol,
  daysInMonth,
  formatMoney,
  isMonthKey,
  monthName,
  plural,
  transactionRow,
} from '@repo/core';
import { PLAN_LIMIT_MINOR } from '@/lib/finance/money';
import { pendingProposals$ } from '@/lib/finance/selectors';
import { openSheet } from '@/lib/sheet/sheet-store';
import {
  forgetMerchantName,
  nameMerchant,
} from '@/lib/supabase/merchant-aliases';
import {
  deleteCategoryBudget,
  upsertCategoryBudget,
} from '@/lib/supabase/category-budgets';
import { tid } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';
import { resolveTransactionIcon } from '@/lib/transactions/icon';
import { proposalRow } from '@/lib/transactions/row';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { withMerchantNames } from '@/lib/finance/named-rows';

const SHOWN_ROWS = 5;

export default function CategoryBudgetScreen() {
  const params = useLocalSearchParams<{
    categoryId: string;
    month?: string;
  }>();
  const data = useBudgetData();
  const { currency, now } = data;
  const month = isMonthKey(params.month) ? params.month : deviceCalendar.monthKey(now);
  const isCurrent = month === deviceCalendar.monthKey(now);
  const category = data.categories.find(
    (item) => item.id === params.categoryId,
  );
  const budgetMinor =
    data.budgets.find(
      (budget) =>
        budget.categoryId === params.categoryId &&
        budget.currency === currency,
    )?.amountMinor ?? null;
  const proposals = useValue(pendingProposals$(data.userId));

  const spend = useMemo(
    () =>
      withMerchantNames(
        monthSpend(data.transactions, month, currency, deviceCalendar, params.categoryId),
        data.aliases,
      ),
    [data.transactions, data.aliases, month, currency, params.categoryId],
  );
  const { toName } = useMerchantNames();
  const { series, chartSeries } = useMemo(() => {
    const { daily, throughDay } = dailySpend(spend, month, now, deviceCalendar);
    return {
      series: cumulativeSpend(daily, throughDay),
      chartSeries: { month, values: daily.slice(0, throughDay) },
    };
  }, [spend, month, now]);
  const spentMinor = series[series.length - 1] ?? (0 as MinorAmount);
  const { merchants, count: merchantCount } = useMemo(
    () => topMerchants(spend, 3),
    [spend],
  );
  const pending = proposals.filter(
    (proposal) =>
      proposal.categoryId === params.categoryId &&
      proposal.currency === currency &&
      isCurrent,
  );
  const latest = useMemo(
    () => lastPaymentBySeries(data.transactions),
    [data.transactions],
  );
  const bills = isCurrent
    ? data.bills.filter(
        (bill) =>
          bill.status === 'due' &&
          bill.currency === currency &&
          latest.get(bill.seriesKey)?.categoryId ===
            params.categoryId,
      )
    : [];

  if (!category)
    return (
      <Page
        screen="budget"
        kind="pushed"
        title="Budget"
      >
        <NotFound
          icon="chart-box"
          title="This category is gone"
          body="It may have been deleted on another device."
        />
      </Page>
    );

  const name = monthName(month);
  const look = { icon: category.icon, color: category.color };
  const note =
    budgetMinor === null
      ? null
      : budgetNote(spentMinor, budgetMinor, currency);
  const daysLeft = daysInMonth(month) - now.getDate() + 1;
  const bubbleIcon = resolveTransactionIcon(category.icon, 'expense');
  const billLooks: Record<string, BillLook> = Object.fromEntries(
    bills.map((bill) => {
      const payment = latest.get(bill.seriesKey);
      return [
        bill.seriesKey,
        {
          wallet: payment
            ? (data.walletNames[payment.walletId] ?? null)
            : null,
          ...look,
        },
      ];
    }),
  );
  const lookup = {
    categoriesById: { [category.id]: category },
    walletNames: data.walletNames,
  };

  const save = async (typedMinor: MinorAmount): Promise<Saved | void> => {
    const before = budgetMinor;
    if (typedMinor === before) return;
    await upsertCategoryBudget(category.id, currency, typedMinor);
    return {
      text: `${category.name} budget is ${formatMoney(typedMinor, currency)} from ${monthName(deviceCalendar.monthKey(now))}`,
      undo: () =>
        void (before === null
          ? deleteCategoryBudget(category.id, currency)
          : upsertCategoryBudget(category.id, currency, before)),
    };
  };
  const removeBudget = async () => {
    if (budgetMinor === null) return;
    const confirmed = await openSheet({
      kind: 'confirm',
      title: `Remove the ${category.name} budget?`,
      message:
        'Spending in this category still counts toward the month.',
      confirmLabel: 'Remove budget',
      destructive: true,
    });
    if (!confirmed) return;
    await deleteCategoryBudget(category.id, currency);
    showToast({
      text: `${category.name} budget removed`,
      tone: 'removed',
      undo: () =>
        void upsertCategoryBudget(category.id, currency, budgetMinor),
    });
  };

  const color = category.color ?? null;
  const card = (foot: ReactNode) => (
    <TotalCard
      testIDs={{
        total: tid('budget', 'category', 'spent'),
        meta: tid('budget', 'category', 'meta'),
      }}
      total={formatMoney(spentMinor, currency)}
      meta={`${name}, ${plural(spend.length, 'payment')}`}
      icon={bubbleIcon}
      color={color}
    >
      {foot}
    </TotalCard>
  );

  return (
    <Page
      headerScrolls
      screen="budget"
      kind="pushed"
      title={category.name}
      trailing={
        <View className="flex-row">
          {category.userId ? (
            <HeaderIconButton
              testID={tid('budget', 'category', 'edit')}
              icon="pencil-outline"
              accessibilityLabel={`Edit ${category.name}`}
              onPress={() =>
                router.push({ pathname: '/categories/form', params: { id: category.id } })
              }
            />
          ) : null}
          {budgetMinor !== null ? (
            <HeaderIconButton
              testID={tid('budget', 'category', 'more')}
              icon="dots-horizontal"
              accessibilityLabel={`More actions for ${category.name}: remove budget`}
              onPress={removeBudget}
            />
          ) : null}
        </View>
      }
    >
      <InPlaceGroup>
      <PageScroll
        className="flex-1"
        contentContainerClassName="gap-3.5 px-5 pb-8"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <InPlaceField
          testID={tid('budget', 'category-budget')}
          label={`Monthly budget for ${category.name}`}
          kind="amount"
          currency={currency}
          prefix={currencySymbol(currency)}
          whole
          max={PLAN_LIMIT_MINOR}
          value={budgetMinor}
          hint={(typedMinor) =>
            typedMinor !== null ? (
              <ProgressBar
                spentMinor={spentMinor}
                budgetMinor={typedMinor}
                currency={currency}
                title={`Spent ${formatMoney(spentMinor, currency)} of ${formatMoney(typedMinor, currency)}`}
              />
            ) : (
              <Text className="pl-1 text-[13px] leading-[18px] text-muted">
                {`Type an amount above ${formatMoney(0, currency)}.`}
              </Text>
            )
          }
          onSave={save}
        >
          {({ editor, open }) =>
            editor ? (
              <View className="gap-3.5">
                {card(null)}
                <View className="gap-2 rounded-card bg-card p-3.5">
                  <Text className="pl-1 text-[13px] leading-[18px] text-muted">
                    {`Monthly budget for ${category.name}`}
                  </Text>
                  {editor}
                </View>
              </View>
            ) : budgetMinor !== null && note ? (
              card(
                <>
                  <CardBudgetBar
                    note={note}
                    color={color}
                    daysLeft={isCurrent ? `${plural(daysLeft, 'day')} left` : null}
                    accessibilityLabel={`${formatMoney(spentMinor, currency)} of ${formatMoney(budgetMinor, currency)}, ${note.label}`}
                    leftTestID={tid('budget', 'category', 'left')}
                  />
                  <View className="flex-row">
                    <CardButton
                      testID={tid('budget', 'category-budget', 'edit')}
                      label={`Budget ${formatMoney(budgetMinor, currency)}`}
                      accessibilityLabel={`Monthly budget ${formatMoney(budgetMinor, currency)}. Edit`}
                      color={color}
                      onPress={open}
                      glyph={(ink) => (
                        <IconSymbol
                          name="pencil-outline"
                          size={18}
                          color={ink}
                        />
                      )}
                    />
                  </View>
                </>,
              )
            ) : (
              card(
                <View className="flex-row gap-2">
                  <CardButton
                    testID={tid('budget', 'category', 'set-budget')}
                    label="Set a budget"
                    accessibilityLabel={`Set a budget for ${category.name}`}
                    color={color}
                    strong
                    onPress={open}
                    glyph={(ink) => (
                      <IconSymbol
                        name="plus"
                        size={20}
                        color={ink}
                      />
                    )}
                  />
                  <CardButton
                    testID={tid('budget', 'category', 'ask-moni')}
                    label="Ask Moni"
                    accessibilityLabel={`Ask Moni to suggest a budget for ${category.name}`}
                    color={color}
                    onPress={() => router.push({ pathname: '/chat', params: { suggest: category.id } })}
                    glyph={(ink) => (
                      <MoniGlyph
                        size={18}
                        color={ink}
                      />
                    )}
                  />
                </View>,
              )
            )
          }
        </InPlaceField>

        <View className="gap-2 rounded-card bg-card px-[18px] pb-3.5 pt-3">
          <Text
            variant="caps"
            className="py-[7px] text-muted"
          >
            {`${name} so far`}
          </Text>
          <PaceChart
            screen="budget"
            mode="pace"
            series={chartSeries}
            budget={budgetMinor}
            currency={currency}
            endsToday={isCurrent}
            what={`${category.name} spending so far in ${name}`}
            color={category.color ?? undefined}
          />
        </View>

        {bills.length ? (
          <View className="mt-1.5">
            <BillsList
              bills={bills}
              looks={billLooks}
              now={now}
              currency={currency}
              onOpen={(bill) =>
                router.push({
                  pathname: '/bill/[seriesKey]',
                  params: { seriesKey: bill.seriesKey },
                })
              }
            />
          </View>
        ) : null}

        {spend.length || pending.length ? (
          <View className="mt-1.5 gap-2">
            <View className="min-h-11 flex-row items-center justify-between">
              <Text
                variant="sectionTitle"
                className="text-foreground"
                accessibilityRole="header"
              >
                Transactions
              </Text>
              {spend.length > SHOWN_ROWS ? (
                <Button
                  testID={tid('budget', 'category', 'see-all')}
                  variant="tertiary"
                  label="See all"
                  icon="chevron-right"
                  className="-mr-3.5"
                  onPress={() => openSpending({ kind: 'category', categoryId: category.id }, month)}
                />
              ) : null}
            </View>
            <ListCard>
              {pending.map((proposal) => (
                <TransactionRow
                  key={proposal.id}
                  testID={tid(
                    'budget',
                    'category',
                    'pending',
                    proposal.id,
                  )}
                  row={proposalRow(proposal, lookup)}
                  metaLead="date"
                  now={now}
                  onPress={() =>
                    router.push({
                      pathname: '/review',
                      params: { id: proposal.id },
                    })
                  }
                />
              ))}
              {spend.slice(0, SHOWN_ROWS).map((transaction) => (
                <TransactionRow
                  key={transaction.id}
                  testID={tid(
                    'budget',
                    'category',
                    'row',
                    transaction.id,
                  )}
                  row={transactionRow(transaction, lookup)}
                  metaLead="date"
                  now={now}
                  onPress={() =>
                    router.push({
                      pathname: '/transaction/[id]',
                      params: { id: transaction.id },
                    })
                  }
                />
              ))}
            </ListCard>
          </View>
        ) : null}

        <View className="mt-1.5">
          <MerchantList
            merchants={merchants}
            note={
              merchantCount > merchants.length
                ? `${merchantCount} merchants`
                : undefined
            }
            onSeeAll={() =>
              router.push({
                pathname: '/budget/merchants',
                params: { month, categoryId: category.id },
              })
            }
            currency={currency}
            walletNames={data.walletNames}
            look={() => look}
            onOpen={(merchant) =>
              openSpending(
                { kind: 'merchant', name: merchant.name, categoryId: category.id },
                month,
              )
            }
            codeKey={(merchant) => {
              const key = merchantKey(merchant.name);
              return key && toName.some((entry) => entry.key === key) ? key : null;
            }}
            onName={async (key, raw, typed) => {
              await nameMerchant(key, typed);
              return {
                text: `${raw} is now ${typed}`,
                undo: () => void forgetMerchantName(key),
              };
            }}
          />
        </View>
      </PageScroll>
      </InPlaceGroup>
    </Page>
  );
}
