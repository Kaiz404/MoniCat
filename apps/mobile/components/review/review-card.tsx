import type { MinorAmount, ProposedTransaction, TransactionType } from '@repo/types';
import { memo } from 'react';
import {
  useWindowDimensions,
  View,
  type AccessibilityActionEvent,
} from 'react-native';

import { MoniGlyph } from '@/components/brand/mascot';
import { CaptureMap, NoLocation } from '@/components/review/capture-map';
import { FieldRow, FieldRows } from '@/components/review/field-row';
import type { ChipLook } from '@/components/review/picker-chip';
import { AutoMark } from '@/components/ui/auto-mark';
import { StatusText } from '@/components/ui/status-text';
import {
  NotificationAppIcon,
  useAppIcon,
} from '@/components/wallets/notification-source';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { InPlaceField, InPlaceGroup } from '@/components/ui/in-place-field';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { CapturePlace } from '@/lib/proposals/capture-place';
import {
  cardFit,
  isLongPlace,
  rowHeight,
  type EditField as EditFieldName,
  type ReviewDecision,
} from '@/lib/proposals/review-card-state';
import { MERCHANT_COPY, type ReviewStatus } from '@repo/core';
import { TITLE_MAX } from '@/lib/transactions/title';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';
import { TRANSACTION_TYPE_COPY } from '@/lib/transactions/type-change';
import { formatSignedMoney } from '@repo/core';

const FIELD = { name: tid('review', 'name'), amount: tid('review', 'amount') } as const;

/** A wallet row shows the compact name; the screen reader hears the full one (`XA-Review`). */
export type WalletLook = ChipLook & { fullName: string };

export type ReviewCardModel = {
  proposal: ProposedTransaction;
  /** The type as it will be written, the user's correction applied. */
  type: TransactionType | null;
  sourceLabel: string;
  time: string;
  ago: string | null;
  place: CapturePlace | null;
  /** The user took the place off, so the card doesn't say none was captured. */
  placeRemoved: boolean;
  status: ReviewStatus | null;
  /** The user's own name for the payment, else its merchant's. */
  name: string;
  merchant: string | null;
  amountMinor: MinorAmount;
  category: ChipLook | null;
  wallet: WalletLook | null;
  /** Approve has a wallet to write to. Without one it asks for one instead. */
  canApprove: boolean;
  /** Transfers only: the wallet the money moves to. */
  destination: WalletLook | null | undefined;
  evidence: string | null;
  pair: {
    kind: 'same-payment' | 'its-a-transfer' | 'not-same-payment' | 'not-a-transfer' | 'attach';
    label: string;
    hint: string | null;
  } | null;
  similar: boolean | null;
};

export type ReviewCardHandlers = {
  onEdit: (field: EditFieldName) => void;
  onCancelEdit: () => void;
  onSaveName: (value: string) => void;
  onSaveAmount: (value: MinorAmount) => void;
  onPickMerchant: () => void;
  onPickType: () => void;
  onPickCategory: () => void;
  onPickWallet: () => void;
  onPickDestination: () => void;
  onPickPlace: () => void;
  onRemovePlace: () => void;
  onToggleSimilar: () => void;
  onPair: () => void;
  onDecide: (decision: ReviewDecision) => void;
};

const SOURCE: Record<
  ProposedTransaction['sourceType'],
  { icon: IconSymbolName | 'moni'; tint: string; onPastel: boolean }
> = {
  notification: { icon: 'bell-outline', tint: 'bg-attention-fill', onPastel: false },
  text: { icon: 'moni', tint: 'bg-pending-fill', onPastel: false },
  image: { icon: 'receipt-text-outline', tint: 'bg-block-peach', onPastel: true },
};

function SourceIcon({ proposal }: { proposal: ProposedTransaction }) {
  const tokens = useThemeTokens();
  const source = SOURCE[proposal.sourceType];
  const iconUri = useAppIcon(proposal.sourceType === 'notification' ? proposal.sourceApp : null);
  if (iconUri) {
    return (
      <NotificationAppIcon
        iconUri={iconUri}
        size={36}
      />
    );
  }
  return (
    <View className={`h-9 w-9 items-center justify-center rounded-[12px] ${source.tint}`}>
      {source.icon === 'moni' ? (
        <MoniGlyph
          size={20}
          color={tokens.foreground}
        />
      ) : (
        <IconSymbol
          name={source.icon}
          size={20}
          color={source.onPastel ? tokens.onPastel : tokens.foreground}
        />
      )}
    </View>
  );
}

const PAIR_ICON: Record<NonNullable<ReviewCardModel['pair']>['kind'], IconSymbolName> = {
  'same-payment': 'link-variant',
  'not-same-payment': 'link-variant',
  'its-a-transfer': 'swap-horizontal',
  'not-a-transfer': 'swap-horizontal',
  attach: 'receipt-text-outline',
};

function moneyDirection(type: TransactionType | null) {
  return type === 'income' || type === 'transfer' ? type : 'expense';
}

/** The deck owns the gesture; this only draws and edits. */
export function reviewCardFit(model: ReviewCardModel, height: number, fontScale: number) {
  return cardFit(
    {
      place: !!model.place,
      longPlace: !!model.place && isLongPlace(model.place.line),
      evidence: !!model.evidence,
      pair: !!model.pair,
      similar: model.similar !== null,
      merchant: model.type !== 'transfer',
      ago: !!model.ago,
    },
    height,
    fontScale,
  );
}

export const ReviewCard = memo(function ReviewCard({
  model,
  editing,
  handlers,
  canDecide,
  height,
  interactive,
}: {
  model: ReviewCardModel;
  editing: EditFieldName | null;
  handlers: ReviewCardHandlers;
  /** Off while a field edits or a decision saves, and on the card waiting underneath. */
  canDecide: boolean;
  height: number;
  interactive: boolean;
}) {
  const tokens = useThemeTokens();
  const { fontScale } = useWindowDimensions();
  const { proposal } = model;
  const direction = moneyDirection(model.type);
  const typeLabel = TRANSACTION_TYPE_COPY[direction].label;
  const amountText = formatSignedMoney(direction, model.amountMinor, proposal.currency);
  const transfer = model.type === 'transfer';
  const fit = reviewCardFit(model, height, fontScale);
  const evidence = fit.evidenceLines > 0 ? model.evidence : null;
  const attach = model.pair?.kind === 'attach';
  const similar = fit.similar ? model.similar : null;
  const merchantRow = !transfer && fit.merchant ? MERCHANT_COPY[direction === 'income' ? 'income' : 'expense'].label : null;
  // A screen reader can't swipe, so the swipe's two decisions are this row's actions.
  const decisions: { name: ReviewDecision; label: string }[] = canDecide
    ? [
        { name: 'approve', label: model.canApprove ? `Approve ${amountText}` : 'Pick wallet' },
        { name: 'notMine', label: 'Not mine. Nothing gets added' },
      ]
    : [];
  // The summary reads as one element, so the place row inside it is reached as an action too.
  const actions = canDecide
    ? [...decisions, { name: 'place', label: model.place ? 'Change place' : 'Add place' }]
    : decisions;
  const onDecisionAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    if (nativeEvent.actionName === 'place') return handlers.onPickPlace();
    const decision = decisions.find((d) => d.name === nativeEvent.actionName);
    if (decision) handlers.onDecide(decision.name);
  };

  return (
    <View
      testID={tid('review', 'body')}
      className="gap-3 overflow-hidden rounded-card bg-card p-[18px]"
      style={{ height }}
    >
      {fit.headerHeight > 0 ? (
        <View className="-mx-[18px] -mt-[18px]">
          {model.place ? (
            <CaptureMap
              place={model.place}
              category={transfer ? null : model.category}
              height={fit.headerHeight}
              onPress={interactive && canDecide ? handlers.onPickPlace : null}
              onRemove={interactive && canDecide ? handlers.onRemovePlace : null}
            />
          ) : (
            <NoLocation
              removed={model.placeRemoved}
              height={fit.headerHeight}
              onAdd={interactive && canDecide ? handlers.onPickPlace : null}
            />
          )}
        </View>
      ) : null}
      <View
        testID={tid('review', 'summary')}
        className="flex-row items-center gap-2.5"
        accessible
        accessibilityLabel={[
          `${model.name}, ${amountText}, from ${model.sourceLabel}, ${model.time}${model.ago ? `, ${model.ago}` : ''}`,
          ...(model.place ? [`At ${model.place.line}`] : []),
          ...(model.status ? [model.status.label] : []),
        ].join('. ')}
        accessibilityActions={actions}
        onAccessibilityAction={onDecisionAction}
      >
        <SourceIcon proposal={proposal} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-2.5">
            <View className="min-w-0 flex-1">
              <Text
                className="text-[15px] leading-[20px] font-display-semibold text-foreground"
                numberOfLines={1}
              >
                {model.sourceLabel}
              </Text>
              <Text
                variant="meta"
                className="text-muted"
                numberOfLines={model.ago ? 2 : 1}
              >
                {model.time}
                {model.ago ? (
                  <Text className="font-display-semibold text-ink-2">{`, ${model.ago}`}</Text>
                ) : null}
              </Text>
            </View>
            {model.status ? (
              <StatusText
                tone={model.status.tone}
                label={model.status.label}
              />
            ) : null}
          </View>
          {model.place ? (
            <View className="flex-row gap-1">
              <View className="h-[18px] justify-center">
                <IconSymbol
                  name="map-marker-outline"
                  size={14}
                  color={tokens.muted}
                />
              </View>
              <Text
                testID={tid('review', 'place')}
                variant="meta"
                className="min-w-0 flex-1 text-muted"
                numberOfLines={isLongPlace(model.place.line) ? 2 : 1}
              >
                {model.place.line}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View className="min-h-0 flex-1 justify-center">
        <InPlaceGroup
          editing={editing ? FIELD[editing] : null}
          onEditingChange={(id) => {
            const field = id === FIELD.name ? 'name' : id === FIELD.amount ? 'amount' : null;
            if (field) handlers.onEdit(field);
            else handlers.onCancelEdit();
          }}
        >
          <View>
            {transfer ? null : (
              <InPlaceField
                testID={tid('review', 'name')}
                label="Name"
                kind="text"
                value={model.name}
                maxLength={TITLE_MAX}
                onSave={handlers.onSaveName}
              >
                {({ editable, editor }) =>
                  editor ?? (
                    <View className="-my-1.5">
                      {editable(
                        <Text
                          variant="cardTitle"
                          className="text-foreground"
                          numberOfLines={1}
                        >
                          {model.name}
                        </Text>,
                        { accessibilityLabel: `${model.name}. Edit name` },
                      )}
                    </View>
                  )
                }
              </InPlaceField>
            )}
            <InPlaceField
              testID={tid('review', 'amount')}
              label="Amount"
              kind="amount"
              currency={proposal.currency}
              prefix={amountText.replace(/[\d.,]/g, '')}
              value={model.amountMinor}
              onSave={handlers.onSaveAmount}
            >
              {({ editable, editor }) =>
                editor ??
                editable(
                  <Text
                    className="text-[44px] leading-[50px] font-display-bold text-foreground"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.5}
                  >
                    {amountText}
                  </Text>,
                  { accessibilityLabel: `Amount ${amountText}. Edit amount` },
                )
              }
            </InPlaceField>
          </View>
        </InPlaceGroup>
      </View>

      <FieldRows>
        {merchantRow ? (
          <FieldRow
            testID={tid('review', 'merchant')}
            label={merchantRow}
            look={{
              name: model.merchant ?? 'Add',
              icon: 'storefront-outline',
              mdi: true,
              color: model.merchant ? (model.category?.color ?? null) : null,
            }}
            accessibilityLabel={`${merchantRow} ${model.merchant ?? 'none'}. Change`}
            height={rowHeight(fit.merchant)}
            onPress={handlers.onPickMerchant}
          />
        ) : null}
        <FieldRow
          testID={tid('review', 'type')}
          label="Type"
          look={{
            name: typeLabel,
            icon: resolveTransactionIcon(null, direction),
            mdi: true,
            color: null,
          }}
          accessibilityLabel={`Type ${typeLabel}. Change type`}
          height={rowHeight(fit.merchant)}
          onPress={handlers.onPickType}
        />
        {transfer ? null : (
          <FieldRow
            testID={tid('review', 'category')}
            label="Category"
            look={model.category}
            empty={{ label: 'Pick a category', icon: 'shape-outline' }}
            accessibilityLabel={`Category ${model.category?.name ?? 'none'}. Change category`}
            height={rowHeight(fit.merchant)}
            onPress={handlers.onPickCategory}
          />
        )}
        <FieldRow
          testID={tid('review', 'wallet')}
          label="Wallet"
          look={model.wallet}
          accessibilityLabel={model.wallet ? `Wallet ${model.wallet.fullName}. Change wallet` : 'Pick a wallet'}
          height={rowHeight(fit.merchant)}
          onPress={handlers.onPickWallet}
        />
        {transfer ? (
          <FieldRow
            testID={tid('review', 'destination')}
            label="Moves to"
            look={model.destination ?? null}
            accessibilityLabel={
              model.destination
                ? `Moves to ${model.destination.fullName}. Change wallet`
                : 'Pick a wallet'
            }
            height={rowHeight(fit.merchant)}
            onPress={handlers.onPickDestination}
          />
        ) : null}
      </FieldRows>

      {evidence || model.pair || similar !== null ? (
        <View className="gap-1.5">
          {evidence ? (
            <Text
              variant="meta"
              className="text-ink-2"
              numberOfLines={fit.evidenceLines}
            >
              {evidence}
            </Text>
          ) : null}

          {model.pair ? (
            <View className="h-10 flex-row items-center gap-2.5">
              <Press
                testID={tid('review', model.pair.kind)}
                onPress={handlers.onPair}
                accessibilityLabel={model.pair.label}
                accessibilityHint={model.pair.hint ?? undefined}
                hitSlop={4}
                radius={{ rest: 20, pressed: 14 }}
                pressedClassName={attach ? 'bg-primary-pressed' : 'bg-hairline'}
                className={`h-10 flex-row items-center gap-1.5 px-3.5 ${attach ? 'bg-primary' : 'bg-sand'}`}
              >
                <IconSymbol
                  name={PAIR_ICON[model.pair.kind]}
                  size={18}
                  color={attach ? tokens.primaryForeground : tokens.foreground}
                />
                <Text
                  className={`text-[14px] leading-[19px] font-display-semibold ${attach ? 'text-primary-foreground' : 'text-foreground'}`}
                  numberOfLines={1}
                >
                  {model.pair.label}
                </Text>
              </Press>
              {model.pair.hint ? (
                <Text
                  variant="meta"
                  className="min-w-0 flex-1 text-muted"
                  numberOfLines={2}
                >
                  {model.pair.hint}
                </Text>
              ) : null}
            </View>
          ) : null}

          {similar !== null ? (
            <Press
              testID={tid('review', 'similar')}
              onPress={handlers.onToggleSimilar}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: similar }}
              accessibilityLabel="Don't ask about similar"
              radius={{ rest: 22, pressed: 16 }}
              pressedClassName="bg-hairline"
              className="h-11 flex-row items-center gap-2 self-start bg-sand pl-2.5 pr-4"
            >
              <AutoMark
                size={24}
                on={similar}
              />
              <Text
                className="text-[14px] leading-[19px] font-display-semibold text-foreground"
                numberOfLines={1}
              >
                Don&apos;t ask about similar
              </Text>
            </Press>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});
