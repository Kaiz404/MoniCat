import { useValue } from '@legendapp/state/react';
import { formatMoney, merchantName, type FinanceTransaction } from '@repo/core';
import { View } from 'react-native';

import { RowText } from '@/components/transaction/row-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { TintBubble } from '@/components/ui/transaction-row';
import { useMerchantAliases } from '@/hooks/use-user-lists';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { categoriesForUser$ } from '@/lib/finance/selectors';
import type { TestId } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';

type Bill = {
  transaction: FinanceTransaction;
  userId: string | null;
  meta: string;
};

function useBillLook(transaction: FinanceTransaction, userId: string | null) {
  const categories = useValue(categoriesForUser$(userId));
  const aliases = useMerchantAliases(userId);
  const category = categories.find((each) => each.id === transaction.categoryId) ?? null;
  return {
    name: merchantName(transaction.merchant, aliases) ?? transaction.description ?? category?.name,
    bubble: (
      <TintBubble
        icon={resolveTransactionIcon(category?.icon, transaction.type)}
        color={category?.color ?? null}
      />
    ),
  };
}

function BillAmount({ children }: { children: string }) {
  return (
    <Text
      variant="rowTitle"
      className="text-foreground"
      style={{ fontVariant: ['tabular-nums'] }}
    >
      {children}
    </Text>
  );
}

/** The one bill a split is for, as its own card. */
export function BillCard({ transaction, userId, meta }: Bill) {
  const { name = 'Transaction', bubble } = useBillLook(transaction, userId);
  return (
    <View
      accessible
      className="min-h-[76px] flex-row items-center gap-3.5 rounded-card bg-card px-[18px] py-3"
    >
      {bubble}
      <RowText
        title={name}
        meta={meta}
      />
      <BillAmount>{formatMoney(transaction.amountMinor, transaction.currency)}</BillAmount>
    </View>
  );
}

/** One of a split's bills in a list, showing `amountMinor` of it. */
export function BillRow({
  testID,
  transaction,
  userId,
  meta,
  amountMinor,
  untitled,
  onPress,
}: Bill & {
  testID: TestId;
  amountMinor: number;
  /** What a bill with no shop, note or category is called. */
  untitled: string;
  onPress: () => void;
}) {
  const tokens = useThemeTokens();
  const { name = untitled, bubble } = useBillLook(transaction, userId);
  const amount = formatMoney(amountMinor, transaction.currency);
  return (
    <Press
      testID={testID}
      accessibilityLabel={`${name}, ${meta}, ${amount}`}
      onPress={onPress}
      className="min-h-[66px] flex-row items-center gap-3.5 py-3 pl-[18px] pr-3"
    >
      {bubble}
      <RowText
        title={name}
        meta={meta}
      />
      <BillAmount>{amount}</BillAmount>
      <IconSymbol
        name="chevron-right"
        size={20}
        color={tokens.muted}
      />
    </Press>
  );
}
