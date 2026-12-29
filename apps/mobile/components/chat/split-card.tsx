import { useValue } from '@legendapp/state/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { PersonAvatar } from '@/components/debts/person-avatar';
import { RowText } from '@/components/transaction/row-text';
import { LayoutView } from '@/components/ui/layout-view';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import {
  askSplitAgain,
  recordSplitMessage,
  splitEditHref,
  undoSplitMessage,
} from '@/lib/ai/chat/draft-actions';
import type { ChatMessage } from '@/lib/ai/chat/messages';
import {
  recordedSplitId,
  splitCardView,
  type SplitCardView,
} from '@/lib/ai/chat/split-card';
import { useUserId } from '@/lib/auth/use-user-id';
import { financeProjection$ } from '@/lib/finance/projection';
import * as haptics from '@/lib/haptics';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';
import { ME } from '@repo/types';
import { formatMoney, recordedLine } from '@repo/core';

import { CardButton, CardFoot, showFailure, useCardAction } from './card-foot';
import { SoftBubble } from './ink-card';
import { useMerchantAliases } from '@/hooks/use-user-lists';

type SplitMessage = Extract<ChatMessage, { kind: 'assistant_split' }>;

const RESIZE = LinearTransition.duration(200);

function FoldedLine({ text, id }: { text: string; id: string }) {
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      className="rounded-tile bg-sand px-4 py-3"
    >
      <Text
        testID={tid('chat', 'split', 'folded', id)}
        variant="meta"
        className="text-ink-2"
      >
        {text}
      </Text>
    </Animated.View>
  );
}

function ChangedLine({ message }: { message: SplitMessage }) {
  const [asked, setAsked] = useState(false);
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      className="flex-row items-center gap-3 rounded-tile bg-sand py-2 pl-4 pr-2"
    >
      <Text
        testID={tid('chat', 'split', 'folded', message.id)}
        variant="meta"
        className="flex-1 text-ink-2"
      >
        {"This split's bill changed"}
      </Text>
      <Press
        testID={tid('chat', 'split', 'ask-again')}
        accessibilityLabel="Ask Moni again"
        disabled={asked}
        onPress={() => {
          setAsked(true);
          void askSplitAgain(message).catch(showFailure);
        }}
        radius={{ rest: 20, pressed: 14 }}
        className="h-10 items-center justify-center bg-card px-4"
      >
        <Text className="text-[14px] font-display-semibold text-foreground">Ask again</Text>
      </Press>
    </Animated.View>
  );
}

function Money({ minor, currency, strong }: { minor: number; currency: string; strong?: boolean }) {
  return (
    <Text
      className={`text-[15px] leading-[20px] ${strong ? 'font-display-bold' : 'font-display-semibold'} text-foreground`}
      style={{ fontVariant: ['tabular-nums'] }}
    >
      {formatMoney(minor, currency)}
    </Text>
  );
}

function PersonRow({ person, currency, first }: { person: SplitCardView['people'][number]; currency: string; first: boolean }) {
  const tokens = useThemeTokens();
  const mine = person.key === ME;
  return (
    <View className={`flex-row items-center gap-3 py-2.5 ${first ? '' : 'border-t border-hairline'}`}>
      <PersonAvatar name={person.name} />
      <RowText
        title={person.name}
        meta={person.had}
      />
      <View className="items-end">
        <View className="flex-row items-baseline gap-1.5">
          {person.beforeMinor !== null ? (
            <Text
              variant="meta"
              className="text-muted line-through"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {formatMoney(person.beforeMinor, currency)}
            </Text>
          ) : null}
          <Text
            className="text-[16px] leading-[22px] font-display-bold"
            style={{
              fontVariant: ['tabular-nums'],
              color: person.beforeMinor !== null ? tokens.deepMint : tokens.foreground,
            }}
          >
            {formatMoney(person.amountMinor, currency)}
          </Text>
        </View>
        <Text
          variant="smallest"
          className="text-muted"
        >
          {mine ? 'your share' : 'owes you'}
        </Text>
      </View>
    </View>
  );
}

function BillGrid({ view }: { view: SplitCardView }) {
  if (!view.grid) return null;
  const cell = 'w-[76px] items-end';
  return (
    <View className="gap-1.5 border-t border-hairline pt-3">
      <View className="flex-row items-center">
        <View className="flex-1" />
        {view.people.map((person) => (
          <View
            key={person.key}
            className={cell}
          >
            <PersonAvatar
              name={person.name}
              size={24}
            />
          </View>
        ))}
      </View>
      {view.grid.map(({ bill, shares }) => (
        <View
          key={bill.id}
          className="flex-row items-center"
        >
          <Text
            variant="meta"
            className="flex-1 text-ink-2"
            numberOfLines={1}
          >
            {bill.name}
          </Text>
          {shares.map((share, index) => (
            <View
              key={view.people[index]!.key}
              className={cell}
            >
              <Text
                variant="meta"
                className={share === null ? 'text-muted' : 'font-display-semibold text-foreground'}
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {share === null ? 'none' : formatMoney(share, view.currency)}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function SplitCard({ message }: { message: SplitMessage }) {
  const userId = useUserId();
  const act = useCardAction();
  const bills = useValue(() =>
    message.definition.sources.map((source) => financeProjection$.transactionsById[source.transactionId].get()),
  );
  const aliases = useMerchantAliases(userId);
  const view = splitCardView(
    message.definition,
    Object.fromEntries(bills.flatMap((tx) => (tx ? [[tx.id, tx]] : []))),
    aliases,
    message.before,
  );
  const firstCategoryId = view?.bills[0]?.categoryId ?? null;
  const category = useValue(() =>
    firstCategoryId ? (financeProjection$.categoriesById[firstCategoryId].get() ?? null) : null,
  );

  if (message.state === 'changed')
    return (
      <FoldedLine
        id={message.id}
        text="Earlier split, changed below"
      />
    );
  if (!view && bills.some((bill) => !bill))
    return (
      <FoldedLine
        id={message.id}
        text="This split's bill is gone"
      />
    );
  if (!view) return <ChangedLine message={message} />;

  const recordedAs = recordedSplitId(bills);
  const sameCategory = view.bills.every((bill) => bill.categoryId === firstCategoryId);

  return (
    <LayoutView
      layout={RESIZE}
      className="gap-3"
    >
      <View
        accessibilityLabel={`Split of ${view.title}, ${formatMoney(view.totalMinor, view.currency)}`}
        className="gap-1 rounded-card bg-card px-[18px] pb-[18px] pt-4"
      >
        <View className="flex-row items-center gap-3 pb-1">
          <SoftBubble
            icon={resolveTransactionIcon(category?.icon ?? null, 'expense')}
            tint={{ color: category?.color ?? null }}
            size={36}
          />
          <Text
            variant="rowTitle"
            className="flex-1 text-foreground"
            numberOfLines={1}
          >
            {view.title}
          </Text>
          <Money
            minor={view.totalMinor}
            currency={view.currency}
            strong
          />
        </View>
        {view.people.map((person, index) => (
          <PersonRow
            key={person.key}
            person={person}
            currency={view.currency}
            first={index === 0}
          />
        ))}
        <BillGrid view={view} />
        {view.extras ? (
          <Text
            variant="meta"
            className="pt-1 text-muted"
          >
            Tax and service shared by what each had
          </Text>
        ) : null}
        <View className="mt-2">
          <CardFoot
            done={recordedAs ? 'Recorded' : null}
            undo={{
              testID: tid('chat', 'split', 'undo'),
              accessibilityLabel: 'Undo the split',
              onPress: () => {
                if (recordedAs) void act(() => undoSplitMessage(message, recordedAs));
              },
            }}
          >
            <CardButton
              testID={tid('chat', 'split', 'record')}
              accessibilityLabel="Record the split"
              label="Record"
              primary
              onPress={() => {
                haptics.approve();
                void act(() => recordSplitMessage(message));
              }}
            />
            <CardButton
              testID={tid('chat', 'split', 'edit')}
              accessibilityLabel="Edit the split"
              label="Edit"
              onPress={() => router.push(splitEditHref(message))}
            />
          </CardFoot>
        </View>
      </View>
      {recordedAs ? (
        <Animated.View entering={FadeIn.duration(220)}>
          <Text
            variant="body"
            className="px-1 text-foreground"
          >
            {recordedLine(view, sameCategory ? (category?.name ?? null) : null, 'share')}
          </Text>
        </Animated.View>
      ) : null}
    </LayoutView>
  );
}
