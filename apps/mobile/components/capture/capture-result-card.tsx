import { useValue } from '@legendapp/state/react';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useReducedMotion } from 'react-native-reanimated';

import { TextTile } from '@/components/amount/text-tile';
import { MoniGlyph } from '@/components/brand/mascot';
import { WalletBubble } from '@/components/ui/field-bubble';
import { LocationField } from '@/components/capture/location-field';
import {
  useReceiptFlight,
  type WindowFrame,
} from '@/components/capture/receipt-flight';
import { HEADER_H, ReceiptPhoto } from '@/components/capture/receipt-photo';
import { Button } from '@/components/ui/button';
import {
  IconSymbol,
  type IconSymbolName,
} from '@/components/ui/icon-symbol';
import { InPlaceField, InPlaceGroup } from '@/components/ui/in-place-field';
import { Page } from '@/components/ui/page';
import { FieldGrid } from '@/components/ui/field-grid';
import { PickerField } from '@/components/ui/picker-field';
import { Text } from '@/components/ui/text';
import { TintBubble } from '@/components/ui/transaction-row';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { useUserId } from '@/lib/auth/use-user-id';
import type {
  CaptureDraft,
  CaptureQuote,
} from '@/lib/capture/capture-stage';
import { dayAndTime } from '@/lib/capture/clock-time';
import {
  applyPlacePick,
  locationFieldState,
  phoneMayLocate,
  savedLocation,
} from '@/lib/capture/entry-place';
import { useMainCurrency } from '@/lib/finance/main-currency';
import {
  budgetProgress$,
  categoriesForUser$,
  transactions$,
  walletsForUser$,
} from '@/lib/finance/selectors';
import { toCategoryTiles } from '@/lib/sheet/category-tiles';
import { pickDate as pickNativeDate } from '@/lib/sheet/pick-date';
import { openSheet } from '@/lib/sheet/sheet-store';
import { ensureFinanceTimezone } from '@/lib/supabase/profile';
import { tid, type TestId } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';
import { TRANSACTION_TYPE_COPY } from '@/lib/transactions/type-change';
import type { EntryLocation } from '@/lib/transactions/prefetch-location';
import {
  compactWalletNames,
  currencySymbol,
  dayLabel,
  formatMoney,
  formatSignedMoney,
  moneySign,
  parseDayKey,
  spokenAmount,
  walletChoices,
  type FinanceWallet,
} from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { useMerchantAliases } from '@/hooks/use-user-lists';

type CaptureResultProps = {
  quote: CaptureQuote;
  draft: CaptureDraft;
  /** The phone's position, which the entry follows until the user picks a place. */
  here: EntryLocation;
  onEdit: (patch: Partial<CaptureDraft>) => void;
  again: { label: string; icon: IconSymbolName; onPress: () => void };
  onApprove: () => void;
  approving: boolean;
  receiptFrom?: WindowFrame | null;
};

export function CaptureResult({
  quote,
  draft,
  here,
  onEdit,
  again,
  onApprove,
  approving,
  receiptFrom = null,
}: CaptureResultProps) {
  const reduceMotion = useReducedMotion();
  const flight = useReceiptFlight(quote.source === 'camera' ? quote.imageUri : null, receiptFrom);
  const userId = useUserId();
  const tokens = useThemeTokens();
  const mainCurrency = useMainCurrency();
  const [editing, setEditing] = useState<TestId | null>(null);
  const read = useRef(draft).current;
  const allWallets = useValue(walletsForUser$(userId));
  const wallets = walletChoices(allWallets, mainCurrency);
  const categories = useValue(categoriesForUser$(userId)).filter(
    (category) => category.isActive && category.type === draft.kind,
  );
  const transactions = useValue(transactions$({ userId }));
  const aliases = useMerchantAliases(userId);
  const [timezone, setTimezone] = useState('UTC');
  const progress = useValue(budgetProgress$(userId, timezone));

  useEffect(() => {
    void ensureFinanceTimezone()
      .then(setTimezone)
      .catch(() => {});
  }, []);

  const category = categories.find((item) => item.id === draft.categoryId);
  const wallet = wallets.find((item) => item.id === draft.walletId) ?? null;
  const currency = wallet?.currency ?? wallets[0]?.currency ?? mainCurrency;
  const transfer = draft.kind === 'transfer';
  const landingWallets = walletChoices(allWallets, mainCurrency, { lockedTo: currency, exclude: draft.walletId });
  const toWallet = transfer ? (landingWallets.find((item) => item.id === draft.toWalletId) ?? null) : null;
  const walletName = (item: FinanceWallet | null) =>
    item ? (compactWalletNames(allWallets)[item.id] ?? item.name) : '';
  const entryPlace = {
    place: draft.place,
    here,
    phoneAllowed: phoneMayLocate(
      wallet,
      deviceCalendar.dayKey(draft.transactionDate),
    ),
  };
  const row = progress.find(
    (item) =>
      item.categoryId === draft.categoryId && item.currency === currency,
  );
  const left =
    draft.kind === 'expense' && category && row?.budgetAmountMinor != null
      ? Number(row.budgetAmountMinor) - Number(row.spentMinor) - Number(draft.amountMinor)
      : null;
  const sentence =
    left === null || !category
      ? null
      : left < 0
        ? {
            text: `Puts ${category.name} ${formatMoney(-left, currency)} over`,
            over: true,
          }
        : {
            text: `${formatMoney(left, currency)} left in ${category.name} after this`,
            over: false,
          };
  const voice = quote.source === 'voice';
  const readAmount = formatMoney(read.amountMinor, currency);
  const said = voice ? spokenAmount(quote.text, read.amountMinor) : null;
  const amountRead = said
    ? `you said ${said}`
    : `${voice ? 'Moni heard' : 'the receipt says'} ${readAmount}`;
  const amountText = formatSignedMoney(
    draft.kind,
    draft.amountMinor,
    currency,
  );

  const pickCategory = async () => {
    const picked = await openSheet({
      kind: 'category',
      title: 'Choose category',
      currency,
      categories: toCategoryTiles(categories, progress, currency),
      selectedId: draft.categoryId,
    });
    if (picked) onEdit({ categoryId: picked });
  };

  const pickType = async () => {
    const picked = await openSheet({ kind: 'transactionType', selected: draft.kind });
    if (picked && picked !== draft.kind) onEdit({ kind: picked, categoryId: null, toWalletId: null });
  };

  const pickWallet = async (side: 'from' | 'to' = 'from') => {
    const picked = await openSheet({
      kind: 'wallet',
      title: transfer ? (side === 'to' ? 'To' : 'From') : draft.kind === 'income' ? 'Paid into' : 'Paid with',
      wallets: (side === 'to' ? landingWallets : wallets).map((item) => ({
        id: item.id,
        name: item.name,
        currency: item.currency,
        type: item.type,
        icon: item.icon,
        color: item.color,
        cardStyleId: item.cardStyleId,
      })),
      selectedId: side === 'to' ? draft.toWalletId : draft.walletId,
    });
    if (picked?.walletId) onEdit(side === 'to' ? { toWalletId: picked.walletId } : { walletId: picked.walletId });
  };

  const pickDate = async () => {
    const picked = await pickNativeDate(deviceCalendar.dayKey(draft.transactionDate));
    if (!picked) return;
    onEdit({
      transactionDate:
        picked === deviceCalendar.dayKey(new Date())
          ? new Date().toISOString()
          : parseDayKey(picked)
            ? deviceCalendar.startOfDay(picked).toISOString()
            : draft.transactionDate,
    });
  };

  const pickPlace = async () => {
    const picked = await openSheet({
      kind: 'place',
      start:
        savedLocation(entryPlace) ??
        (here.status === 'found' ? here.location : null),
      past: { transactions, currency, aliases },
    });
    if (!picked) return;
    const next = applyPlacePick(picked, draft.merchant);
    onEdit({ place: next.place, merchant: next.note });
  };

  const categoryField = {
    name: 'category',
    node: (
      <PickerField
        testID={tid('capture', 'result', 'category')}
        className="flex-1"
        label="Category"
        value={category?.name ?? ''}
        icon="shape-outline"
        leading={
          category ? (
            <TintBubble
              size={32}
              icon={resolveTransactionIcon(category.icon ?? 'shape-outline', draft.kind)}
              color={category.color}
            />
          ) : undefined
        }
        onPress={() => void pickCategory()}
      />
    ),
  };
  const walletField = {
    name: 'wallet',
    node: (
      <PickerField
        testID={tid('capture', 'result', 'wallet')}
        className="flex-1"
        label={transfer ? 'From' : draft.kind === 'income' ? 'Into' : 'Paid with'}
        value={walletName(wallet)}
        spokenValue={wallet?.name}
        icon="wallet-outline"
        leading={wallet ? <WalletBubble wallet={wallet} /> : undefined}
        onPress={() => void pickWallet()}
      />
    ),
  };
  const toWalletField = {
    name: 'to',
    node: (
      <PickerField
        testID={tid('capture', 'result', 'to-wallet')}
        className="flex-1"
        label="To"
        value={walletName(toWallet)}
        spokenValue={toWallet?.name}
        icon="wallet-outline"
        leading={toWallet ? <WalletBubble wallet={toWallet} /> : undefined}
        onPress={() => void pickWallet('to')}
      />
    ),
  };
  const dateField = {
    name: 'date',
    node: (
      <PickerField
        testID={tid('capture', 'result', 'date')}
        className="flex-1"
        label="Date"
        value={dayLabel(deviceCalendar.dayKey(draft.transactionDate), deviceCalendar.dayKey(new Date()))}
        spokenValue={dayAndTime(draft.transactionDate)}
        icon="calendar-today"
        onPress={() => void pickDate()}
      />
    ),
  };
  const typeField = {
    name: 'type',
    node: (
      <PickerField
        testID={tid('capture', 'result', 'type')}
        className="flex-1"
        label="Type"
        value={TRANSACTION_TYPE_COPY[draft.kind].label}
        icon={resolveTransactionIcon(null, draft.kind)}
        onPress={() => void pickType()}
      />
    ),
  };
  const placeField = {
    name: 'place',
    node: (
      <LocationField
        state={locationFieldState(entryPlace)}
        onOpen={() => void pickPlace()}
        onClear={() => onEdit({ place: { kind: 'off' } })}
      />
    ),
  };
  const typeFields = voice ? [typeField] : [];
  const fields = transfer
    ? [walletField, toWalletField, dateField, ...typeFields]
    : [categoryField, walletField, dateField, ...typeFields, placeField];

  return flight.stage(
    <Page
      screen="capture"
      kind="task"
      title="Check and approve"
    >
      <InPlaceGroup
        editing={editing}
        onEditingChange={setEditing}
      >
      <Animated.View
        entering={
          reduceMotion
            ? FadeIn.duration(180).reduceMotion(ReduceMotion.Never)
            : FadeIn.delay(flight.flying ? 200 : 0).duration(280)
        }
        className="flex-1"
      >
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-2 px-5 pb-3"
        keyboardShouldPersistTaps="handled"
      >
        {voice ? (
          <View
            className="items-center justify-center gap-3 rounded-tile bg-sand px-6"
            style={{ height: HEADER_H }}
          >
            <View className="h-11 w-11 items-center justify-center rounded-full bg-primary">
              <IconSymbol
                name="microphone"
                size={22}
                color={tokens.primaryForeground}
              />
            </View>
            <Text
              testID={tid('capture', 'quote')}
              variant="sectionTitle"
              className="text-center text-foreground"
              numberOfLines={4}
              adjustsFontSizeToFit
            >
              {`“${quote.text}”`}
            </Text>
          </View>
        ) : null}
        {quote.source === 'camera' ? (
          <ReceiptPhoto
            uri={quote.imageUri}
            {...flight.photo}
          />
        ) : null}
        <View className="min-h-16 justify-center py-1">
          <InPlaceField
            testID={tid('capture', 'amount')}
            label="Amount"
            kind="amount"
            currency={currency}
            prefix={`${moneySign(draft.kind)}${currencySymbol(currency)}`}
            hint={
              read.amountMinor > 0
                ? `${currency}, ${amountRead}`
                : currency
            }
            value={draft.amountMinor > 0 ? draft.amountMinor : null}
            onSave={(amountMinor) => onEdit({ amountMinor })}
          >
            {({ editable, editor }) =>
              editor ??
              editable(
                <Text
                  testID={tid('capture', 'result', 'amount')}
                  variant="amountHero"
                  className={
                    draft.kind === 'income'
                      ? 'text-deep-mint'
                      : 'text-foreground'
                  }
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{ textAlign: 'center' }}
                >
                  {amountText}
                </Text>,
                // pl-10 mirrors the pencil and its gap, so the amount sits on the page's centre line.
                { className: 'min-h-11 w-full flex-row items-center gap-2 pl-10' },
              )
            }
          </InPlaceField>
        </View>
        <FieldGrid fields={fields} />
        <TextTile
          testID={tid('capture', 'shop')}
          label="Shop or note"
          icon="pencil-outline"
          autoCapitalize="words"
          placeholder="Optional"
          value={draft.merchant}
          onChangeText={(merchant) => onEdit({ merchant })}
        />
        {/* A voice capture's quote card already says what was heard. */}
        {voice && !sentence ? null : (
          <View className="flex-row gap-1.5 px-1 pt-1">
            <View className="mt-px">
              <MoniGlyph
                size={16}
                color={tokens.ink2}
              />
            </View>
            <View className="flex-1 gap-1">
              {voice ? null : (
                <Text
                  testID={tid('capture', 'evidence')}
                  variant="meta"
                  className="text-ink-2"
                >
                  {draft.evidence}
                </Text>
              )}
              {sentence ? (
                <Text
                  variant="meta"
                  className={sentence.over ? 'text-over' : 'text-ink-2'}
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {sentence.text}
                </Text>
              ) : null}
            </View>
          </View>
        )}
      </ScrollView>
      </Animated.View>
      </InPlaceGroup>
      <View className="flex-row gap-2 px-5 pb-3">
        <Button
          testID={tid('capture', 'again')}
          className="flex-[2]"
          pinned
          variant="secondary"
          icon={again.icon}
          label={again.label}
          onPress={again.onPress}
        />
        <Button
          testID={tid('capture', 'approve')}
          className="flex-[3]"
          pinned
          variant="approve"
          icon="check"
          label="Approve"
          loading={approving}
          loadingLabel="Adding"
          disabled={!draft.walletId || (transfer && !toWallet) || draft.amountMinor <= 0 || !!editing}
          onPress={onApprove}
        />
      </View>
    </Page>,
  );
}
