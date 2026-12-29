import type { UpcomingBill } from '@repo/types';
import { View } from 'react-native';

import { RowText } from '@/components/transaction/row-text';
import { IconBubble } from '@/components/ui/icon-bubble';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ListCard } from '@/components/ui/list-card';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { TintBubble } from '@/components/ui/transaction-row';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';
import { daysBetween, formatMoney, parseDayKey } from '@repo/core';

import { deviceCalendar } from '@/lib/dates/device-calendar';

export type BillLook = {
  wallet: string | null;
  icon: string | null;
  color: string | null;
};

type DueTone = 'late' | 'soon' | 'plain';

/** Counted in local days. */
function dueLabel(
  dueDate: string,
  now: Date,
): { text: string; tone: DueTone } {
  const today = deviceCalendar.dayKey(now);
  const days = daysBetween(today, parseDayKey(dueDate) ?? today);
  if (days < 0) return { text: 'Overdue', tone: 'late' };
  if (days === 0) return { text: 'Today', tone: 'soon' };
  if (days === 1) return { text: 'Tomorrow', tone: 'soon' };
  return { text: `${days} days left`, tone: 'plain' };
}

const toneClass: Record<DueTone, string> = {
  late: 'text-over',
  soon: 'text-state-attention',
  plain: 'text-foreground',
};

type BillsListProps = {
  bills: readonly UpcomingBill[];
  looks: Record<string, BillLook>;
  now: Date;
  currency: string;
  /** Without it the header shows no total. */
  monthEnd?: string;
  onOpen: (bill: UpcomingBill) => void;
  onAdd?: () => void;
};

export function BillsList({
  bills,
  looks,
  now,
  currency,
  monthEnd,
  onOpen,
  onAdd,
}: BillsListProps) {
  const tokens = useThemeTokens();
  const total = bills.reduce(
    (sum, bill) => sum + Number(bill.amountMinor),
    0,
  );
  if (!bills.length && !onAdd) return null;
  return (
    <View className="gap-2">
      <View className="flex-row items-baseline justify-between">
        <Text
          variant="sectionTitle"
          className="text-foreground"
          accessibilityRole="header"
        >
          Bills
        </Text>
        {bills.length && monthEnd ? (
          <Text
            variant="meta"
            className="text-muted"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {`${formatMoney(total, currency)} due by ${monthEnd}`}
          </Text>
        ) : null}
      </View>
      <ListCard>
        {bills.map((bill) => {
          const look = looks[bill.seriesKey];
          const due = dueLabel(bill.dueDate, now);
          const amount = formatMoney(bill.amountMinor, bill.currency);
          return (
            <Press
              key={bill.seriesKey}
              testID={tid('budget', 'bills', 'row', bill.name)}
              accessibilityLabel={`${bill.name}, ${amount}, ${due.text}${look?.wallet ? `, from ${look.wallet}` : ''}`}
              onPress={() => onOpen(bill)}
              className="min-h-[66px] flex-row items-center gap-3.5 py-3 pl-[18px] pr-3"
            >
              <TintBubble
                icon={resolveTransactionIcon(
                  look?.icon ?? 'repeat',
                  'expense',
                )}
                color={look?.color ?? null}
              />
              <RowText
                title={bill.name}
                meta={
                  <>
                    <Text
                      className={`font-display-bold ${toneClass[due.tone]}`}
                    >
                      {due.text}
                    </Text>
                    {look?.wallet ? `, ${look.wallet}` : ''}
                  </>
                }
              />
              <Text
                className="text-[15px] leading-5 text-ink-2"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {amount}
              </Text>
              <IconSymbol
                name="chevron-right"
                size={20}
                color={tokens.muted}
              />
            </Press>
          );
        })}
        {onAdd ? (
          <Press
            testID={tid('budget', 'add-bill')}
            accessibilityLabel="Add a bill"
            onPress={onAdd}
            className="min-h-[66px] flex-row items-center gap-3.5 py-3 pl-[18px] pr-3"
          >
            <IconBubble
              name="plus"
              fill="border-[1.5px] border-dashed border-inactive"
            />
            <Text
              variant="rowTitle"
              className="min-w-0 flex-1 text-foreground"
            >
              Add a bill
            </Text>
            <IconSymbol
              name="chevron-right"
              size={20}
              color={tokens.muted}
            />
          </Press>
        ) : null}
      </ListCard>
    </View>
  );
}
