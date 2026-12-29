import { useValue } from '@legendapp/state/react';
import { View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { applyCategoryChange, undoCategoryChange } from '@/lib/ai/chat/draft-actions';
import type { ChatMessage } from '@/lib/ai/chat/messages';
import { financeProjection$ } from '@/lib/finance/projection';
import * as haptics from '@/lib/haptics';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';
import { formatMoney } from '@repo/core';

import { CardButton, CardFoot, useCardAction } from './card-foot';
import { SoftBubble } from './ink-card';

type CategoryMessage = Extract<ChatMessage, { kind: 'assistant_category_change' }>;

function CategoryLine({ id, name }: { id: string | null; name: string }) {
  const category = useValue(() => (id ? (financeProjection$.categoriesById[id].get() ?? null) : null));
  return (
    <View className="min-w-0 flex-1 flex-row items-center gap-2">
      <SoftBubble
        icon={resolveTransactionIcon(category?.icon ?? null, 'expense')}
        tint={{ color: category?.color ?? null }}
        size={36}
      />
      <Text
        variant="rowTitle"
        className="shrink text-foreground"
        numberOfLines={1}
      >
        {name}
      </Text>
    </View>
  );
}

export function CategoryChangeCard({ message }: { message: CategoryMessage }) {
  const tokens = useThemeTokens();
  const act = useCardAction();
  const { draft, applied } = message;
  const count = draft.rows.length;
  const firstId = draft.rows[0]?.id ?? '';
  const currency = useValue(() => financeProjection$.transactionsById[firstId].get()?.currency);
  const title = currency
    ? `${count} ${count === 1 ? 'payment' : 'payments'}, ${formatMoney(draft.totalMinor, currency)}`
    : `${count} ${count === 1 ? 'payment' : 'payments'}`;

  return (
    <View
      accessibilityLabel={`Move ${title} to ${draft.to.name}`}
      className="gap-3 rounded-card bg-card px-[18px] pb-[18px] pt-4"
    >
      <Text
        variant="rowTitle"
        className="text-foreground"
      >
        {title}
      </Text>
      <View className="flex-row items-center gap-2">
        <CategoryLine
          id={draft.from?.id ?? null}
          name={draft.from?.name ?? 'Several categories'}
        />
        <IconSymbol
          name="arrow-right"
          size={18}
          color={tokens.muted}
        />
        <CategoryLine
          id={draft.to.id}
          name={draft.to.name}
        />
      </View>
      <CardFoot
        done={applied ? `Moved to ${draft.to.name}` : null}
        undo={{
          testID: tid('chat', 'category-change', 'undo'),
          accessibilityLabel: 'Undo the move',
          onPress: () => void act(() => undoCategoryChange(message)),
        }}
      >
        <CardButton
          testID={tid('chat', 'category-change', 'confirm')}
          accessibilityLabel={`Move them to ${draft.to.name}`}
          label="Confirm"
          primary
          onPress={() => {
            haptics.approve();
            void act(() => applyCategoryChange(message));
          }}
        />
      </CardFoot>
    </View>
  );
}
