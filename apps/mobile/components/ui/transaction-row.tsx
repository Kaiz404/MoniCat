import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { CategoryIcon } from '@/components/categories/category-icon';
import { AutoBadge } from '@/components/ui/auto-mark';
import { useHold, type HoldAnchor } from '@/components/ui/hold-menu';
import {
  IconSymbol,
  type IconSymbolName,
} from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { blockId, Bone, BoneLine } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/ui/status-pill';
import { Text, useNameLines } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';
import type { TransactionRowData } from '@/lib/transactions/row';
import { dayLabel, formatMoney, formatSignedMoney, rowBill } from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';

type MetaLead = 'category' | 'date';

type TransactionRowProps = {
  testID: TestId;
  row: TransactionRowData;
  metaLead: MetaLead;
  onPress: () => void;
  onHold?: (anchor: HoldAnchor) => void;
  now?: Date;
  /** Null for a row that can't be picked. */
  selected?: boolean | null;
};

export function rowMeta(
  row: TransactionRowData,
  metaLead: MetaLead,
  now?: Date,
): string {
  if (row.kind === 'transfer') return `${row.wallet} to ${row.toWallet}`;
  const wallet = row.wallet ?? 'no wallet yet';
  if (metaLead === 'category' && row.kind !== 'pending' && row.debt && !row.category) return wallet;
  const merchant = row.kind === 'pending' ? null : row.merchant;
  if (merchant && metaLead === 'category') return `${merchant}, ${wallet}`;
  const lead =
    metaLead === 'category'
      ? (row.category ??
        (row.kind === 'income' ? 'Income' : 'No category'))
      : dayLabel(deviceCalendar.dayKey(row.date), deviceCalendar.dayKey(now ?? new Date()));
  // A row with no shop is titled by its category, so the category doesn't lead its meta too.
  return lead === row.title ? wallet : [lead, merchant, wallet].filter(Boolean).join(', ');
}

export function rowAmount(row: TransactionRowData): string {
  return row.kind === 'pending' || row.kind === 'transfer'
    ? formatMoney(row.amountMinor, row.currency)
    : formatSignedMoney(row.kind, row.amountMinor, row.currency);
}

function billOf(row: TransactionRowData): string | null {
  return row.kind === 'pending' ? null : rowBill(row);
}

function rowStatus(row: TransactionRowData): string | null {
  if (row.kind === 'pending') return 'To review';
  return row.autoAdded ? 'Added automatically' : null;
}

const amountTone: Record<TransactionRowData['kind'], string> = {
  expense: 'text-foreground',
  income: 'text-deep-mint',
  transfer: 'text-muted',
  pending: 'text-ink-2',
};

export function TransactionRow({
  testID,
  row,
  metaLead,
  onPress,
  onHold,
  now,
  selected,
}: TransactionRowProps) {
  const hold = useHold(onHold);
  const meta = rowMeta(row, metaLead, now);
  const amount = rowAmount(row);
  return (
    <View
      ref={hold?.ref}
      collapsable={false}
    >
      <Press
        testID={testID}
        accessibilityLabel={[row.title, rowStatus(row), meta, amount, billOf(row)]
          .filter(Boolean)
          .join(', ')}
        accessibilityRole={selected === undefined ? undefined : 'checkbox'}
        accessibilityState={selected === undefined ? undefined : { checked: selected === true, disabled: selected === null }}
        disabled={selected === null}
        accessibilityActions={
          hold
            ? [{ name: 'quickActions', label: 'Quick actions' }]
            : undefined
        }
        onAccessibilityAction={
          hold ? () => hold.openFromCenter() : undefined
        }
        onPress={() => {
          if (!hold || hold.releasedBeforeBloom()) onPress();
        }}
        {...hold?.pressProps}
      >
        {hold ? (
          <Animated.View
            pointerEvents="none"
            className="absolute bg-bloom"
            style={hold.bloomStyle}
          />
        ) : null}
        <TransactionRowBody
          row={row}
          meta={meta}
          amount={amount}
          selected={selected}
        />
      </Press>
    </View>
  );
}

export function TransactionRowBody({
  row,
  meta,
  amount,
  selected,
}: {
  row: TransactionRowData;
  meta: string;
  amount: string;
  selected?: boolean | null;
}) {
  const titleLines = useNameLines();
  return (
    <View
      nativeID={ROW_BLOCK}
      className={selected === null ? `${ROW_FRAME} opacity-40` : ROW_FRAME}
    >
      {selected === undefined ? null : <Tick on={selected === true} />}
      <AutoBadge on={row.kind !== 'pending' && row.autoAdded}>
        <RowBubble row={row} />
      </AutoBadge>
      <View className="min-w-0 flex-1">
        <Text
          variant="rowTitle"
          className="text-foreground"
          numberOfLines={titleLines}
        >
          {row.title}
        </Text>
        <View className={row.kind === 'transfer' ? 'flex-row flex-wrap items-center gap-x-1.5' : 'flex-row items-center gap-1.5'}>
          {row.kind === 'pending' ? (
            <StatusPill
              tone="review"
              label="To review"
            />
          ) : null}
          {row.kind === 'transfer' ? (
            <TransferMeta
              from={row.wallet}
              to={row.toWallet}
            />
          ) : (
            <Text
              variant="meta"
              className="min-w-0 flex-shrink text-muted"
              numberOfLines={titleLines}
            >
              {meta}
            </Text>
          )}
        </View>
      </View>
      <RowAmount
        row={row}
        amount={amount}
      />
    </View>
  );
}

const ROW_FRAME = 'min-h-[66px] flex-row items-center gap-3.5 px-[18px] py-3';
const ROW_BLOCK = blockId('transaction-row');

/** Widths vary so a blank list reads as rows, not a pattern. */
const BLANK_ROWS = [
  { title: '60%', meta: '40%', amount: 60 },
  { title: '48%', meta: '32%', amount: 48 },
  { title: '52%', meta: '38%', amount: 56 },
] as const;

export function TransactionRowBlank({ index }: { index: number }) {
  const widths = BLANK_ROWS[index % BLANK_ROWS.length];
  return (
    <View
      nativeID={ROW_BLOCK}
      className={ROW_FRAME}
    >
      <Bone className="h-[42px] w-[42px] rounded-full" />
      <View className="min-w-0 flex-1">
        <BoneLine
          variant="rowTitle"
          width={widths.title}
        />
        <BoneLine
          variant="meta"
          width={widths.meta}
        />
      </View>
      <BoneLine
        variant="rowTitle"
        width={widths.amount}
      />
    </View>
  );
}

const HALF = { maxWidth: '50%' } as const;

function RowAmount({ row, amount }: { row: TransactionRowData; amount: string }) {
  const bill = billOf(row);
  const text = (
    <Text
      variant="rowTitle"
      className={amountTone[row.kind]}
      style={[{ fontVariant: ['tabular-nums'] }, bill ? null : HALF]}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {amount}
    </Text>
  );
  if (!bill) return text;
  return (
    <View
      className="items-end"
      style={HALF}
    >
      {text}
      <Text
        variant="meta"
        className="text-muted"
        style={{ fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {bill}
      </Text>
    </View>
  );
}

function Tick({ on }: { on: boolean | null }) {
  const tokens = useThemeTokens();
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(120)}
      className={`h-6 w-6 items-center justify-center rounded-[7px] ${on ? 'bg-foreground' : 'border-2 border-hairline'}`}
    >
      {on ? (
        <IconSymbol
          name="check"
          size={18}
          color={tokens.canvas}
        />
      ) : null}
    </Animated.View>
  );
}

/** The arrow stays with the wallet it points to, so a long pair breaks before the arrow. */
function TransferMeta({ from, to }: { from: string; to: string }) {
  const tokens = useThemeTokens();
  return (
    <>
      <Text
        variant="meta"
        className="min-w-0 flex-shrink text-muted"
        numberOfLines={1}
      >
        {from}
      </Text>
      <View className="min-w-0 flex-shrink flex-row items-center gap-1">
        <IconSymbol
          name="arrow-right"
          size={14}
          color={tokens.muted}
        />
        <Text
          variant="meta"
          className="min-w-0 flex-shrink text-muted"
          numberOfLines={1}
        >
          {to}
        </Text>
      </View>
    </>
  );
}

function RowBubble({ row }: { row: TransactionRowData }) {
  const tokens = useThemeTokens();
  // Rows only carry names that passed transactionIcon's MDI check.
  const icon = row.icon as IconSymbolName;
  if (row.kind === 'pending') {
    return (
      <View
        className="h-[42px] w-[42px] items-center justify-center rounded-full border-[1.5px] border-dashed bg-card"
        style={{ borderColor: row.color ?? tokens.sky }}
      >
        <CategoryIcon
          icon={icon}
          on={null}
        />
      </View>
    );
  }
  return (
    <TintBubble
      icon={icon}
      color={row.color}
    />
  );
}

const BUBBLE_GLYPH = {
  22: 14,
  24: 15,
  32: 17,
  42: 20,
  44: 22,
  52: 24,
} as const;

type TintBubbleSize = keyof typeof BUBBLE_GLYPH;

export function TintBubble({
  icon,
  color,
  size = 42,
}: {
  icon: IconSymbolName;
  color: string | null;
  size?: TintBubbleSize;
}) {
  return (
    <View
      className={`items-center justify-center rounded-full ${color ? '' : 'bg-sand'}`}
      style={[
        { width: size, height: size },
        color ? { backgroundColor: color } : null,
      ]}
    >
      <CategoryIcon
        icon={icon}
        on={color}
        size={BUBBLE_GLYPH[size]}
      />
    </View>
  );
}
