import { Canvas } from '@shopify/react-native-skia';
import { useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import {
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { walletFinishes, type WalletFinish } from '@repo/design';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { FinishArt } from '@/components/wallets/finish-art';
import {
  WALLET_TINT_CLASS,
  WalletBadge,
} from '@/components/wallets/wallet-icon';
import {
  WALLET_TYPE_OPTIONS,
  type WalletKind,
} from '@/constants/wallet-form';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { groupTypedAmount } from '@/lib/amount/amount-input';
import { tid, type TestId } from '@/lib/test-ids';
import { useMotionClock } from '@/lib/theme/motion-clock';
import {
  amountPlaceholder,
  currencyDecimals,
  currencySymbol,
  walletInk,
  walletTint,
} from '@repo/core';

const WALLET_EDIT_CARD_HEIGHT = 214;
const WALLET_NAME_MAX = 30;

/** `current` is a wallet's own balance, which can be below zero; `starting` is a new wallet's first one. */
export type CardBalance = {
  kind: 'current' | 'starting';
  value: string;
  onChange: (value: string) => void;
};

const PILL_FILL = 'rgba(255,253,248,0.45)';

const INK = {
  'on-category': { text: 'text-on-category', line: 'border-on-category' },
  foreground: { text: 'text-foreground', line: 'border-foreground' },
} as const;

/** The line a field on the card gets while typed in. Always there, so nothing moves when it shows. */
const UNDERLINE = '-mb-0.5 border-b-2';

export function WalletEditCard({
  walletId,
  app,
  name,
  onName,
  type,
  onPickType,
  cardStyleId,
  finish,
  currency,
  onPickCurrency,
  balance,
}: {
  walletId: string | null;
  app: string | null;
  name: string;
  onName: (name: string) => void;
  type: WalletKind;
  onPickType: () => void;
  cardStyleId: string;
  finish: WalletFinish;
  currency: string;
  onPickCurrency?: () => void;
  balance: CardBalance;
}) {
  const tokens = useThemeTokens();
  const tint = walletTint(cardStyleId, type);
  const color = tokens[tint];
  const [width, setWidth] = useState(0);
  const [naming, setNaming] = useState(false);
  const role = walletInk(tint);
  const ink = INK[role];
  const inkColor = role === 'foreground' ? tokens.foreground : tokens.onCategory;
  const nameInput = useRef<TextInputInstance>(null);
  const typeLabel =
    WALLET_TYPE_OPTIONS.find((option) => option.value === type)
      ?.label ?? type;
  const faint = `${inkColor}80`;

  return (
    <View
      testID={tid('wallet', 'form', 'card')}
      className="rounded-[30px]"
      style={{
        height: WALLET_EDIT_CARD_HEIGHT,
        boxShadow: '0 18px 40px rgba(23,24,26,0.18)',
      }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <View
        className={`flex-1 overflow-hidden rounded-[30px] ${WALLET_TINT_CLASS[tint]}`}
      >
        {width > 0 && finish !== 'plain' ? (
          <CardFinish
            finish={finish}
            color={color}
            width={width}
          />
        ) : null}

        <View className="absolute left-5 right-5 top-5 flex-row items-start gap-3">
          <WalletBadge
            wallet={{ id: walletId, type }}
            app={app}
            size={44}
            radius={14}
            tileClassName="bg-primary-foreground"
            glyphSize={22}
            glyphColor={tokens.primary}
          />

          <View className="min-w-0 flex-1 gap-1.5">
            <View className="flex-row items-center gap-1.5">
              <TextInput
                ref={nameInput}
                testID={tid('wallet', 'form', 'name')}
                accessibilityLabel="Name"
                className={`min-w-0 shrink p-0 text-[22px] leading-[28px] font-display-bold tracking-[-0.44px] ${ink.text} ${UNDERLINE} ${naming ? ink.line : 'border-transparent'}`}
                value={name}
                onChangeText={onName}
                placeholder="Wallet name"
                placeholderTextColor={faint}
                maxLength={WALLET_NAME_MAX}
                autoCapitalize="words"
                returnKeyType="done"
                onFocus={() => setNaming(true)}
                onBlur={() => setNaming(false)}
              />
              {naming ? null : (
                <Pencil
                  testID={tid('wallet', 'form', 'name-edit')}
                  label="Rename"
                  color={inkColor}
                  onPress={() => nameInput.current?.focus()}
                />
              )}
            </View>
            <Press
              testID={tid('wallet', 'type')}
              accessibilityRole="button"
              accessibilityLabel={`Type, ${typeLabel}`}
              pressedClassName="opacity-80"
              className="h-[26px] flex-row items-center gap-1 self-start rounded-full pl-3 pr-2.5"
              style={{ backgroundColor: PILL_FILL }}
              onPress={onPickType}
            >
              <Text className="text-[13px] leading-4 font-display-semibold text-on-category">
                {typeLabel}
              </Text>
              <IconSymbol
                name="chevron-down"
                size={14}
                color={tokens.onCategory}
              />
            </Press>
          </View>

          {onPickCurrency ? (
            <Press
              testID={tid('wallet', 'currency')}
              accessibilityRole="button"
              accessibilityLabel={`Currency, ${currency}`}
              pressedClassName="opacity-60"
              className="h-7 flex-row items-center gap-0.5 opacity-70"
              onPress={onPickCurrency}
            >
              <Text className={`text-[13px] leading-4 font-display-bold ${ink.text}`}>
                {currency}
              </Text>
              <IconSymbol
                name="chevron-down"
                size={14}
                color={inkColor}
              />
            </Press>
          ) : (
            <View
              accessible
              accessibilityLabel={`Currency, ${currency}. A wallet keeps its currency.`}
              className="h-7 flex-row items-center gap-0.5 opacity-70"
            >
              <Text className={`text-[13px] leading-4 font-display-bold ${ink.text}`}>
                {currency}
              </Text>
              <IconSymbol
                name="lock-outline"
                size={12}
                color={inkColor}
              />
            </View>
          )}
        </View>

        <View className="absolute bottom-[18px] left-[22px] right-5">
          <BalanceField
            balance={balance}
            currency={currency}
            ink={ink}
            color={inkColor}
            faint={faint}
          />
        </View>
      </View>
    </View>
  );
}

function Pencil({
  testID,
  label,
  color,
  onPress,
}: {
  testID: TestId;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Press
      testID={testID}
      accessibilityLabel={label}
      hitSlop={8}
      pressedClassName="opacity-60"
      className="h-7 w-7 items-center justify-center opacity-55"
      onPress={onPress}
    >
      <IconSymbol
        name="pencil-outline"
        size={16}
        color={color}
      />
    </Press>
  );
}

function BalanceField({
  balance: { kind, value, onChange },
  currency,
  ink,
  color,
  faint,
}: {
  balance: CardBalance;
  currency: string;
  ink: (typeof INK)[keyof typeof INK];
  color: string;
  faint: string;
}) {
  const input = useRef<TextInputInstance>(null);
  const [typing, setTyping] = useState(false);
  const current = kind === 'current';
  const whole = currencyDecimals(currency) === 0;
  const focus = () => input.current?.focus();
  // At rest a balance below zero reads as money does everywhere, "−RM15.50"; typed, its minus is in the field.
  const below = current && !typing && value.startsWith('−');
  return (
    <View className="flex-row items-center gap-1.5">
      <View className={`min-w-0 flex-row items-baseline ${current ? 'shrink' : 'flex-1'}`}>
        <Text
          className={`${BALANCE_TYPE} leading-[44px] ${ink.text}`}
          suppressHighlighting
          onPress={focus}
        >
          {`${below ? '−' : ''}${currencySymbol(currency)}`}
        </Text>
        <TextInput
          ref={input}
          testID={tid('wallet', 'form', current ? 'balance' : 'starting-balance')}
          accessibilityLabel={`${current ? 'Balance' : 'Starting balance'} in ${currency}`}
          className={`min-w-0 p-0 ${BALANCE_TYPE} ${ink.text} ${current ? `shrink ${UNDERLINE} ${typing ? ink.line : 'border-transparent'}` : 'flex-1'}`}
          style={{ fontVariant: ['tabular-nums'] }}
          value={below ? value.slice(1) : value}
          onChangeText={(text) => onChange(groupTypedAmount(text, value, currency, { signed: current }))}
          placeholder={amountPlaceholder(currency)}
          placeholderTextColor={faint}
          keyboardType={current ? 'numeric' : whole ? 'number-pad' : 'decimal-pad'}
          returnKeyType="done"
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
        />
      </View>
      {current && !typing ? (
        <Pencil
          testID={tid('wallet', 'form', 'balance-edit')}
          label="Edit amount"
          color={color}
          onPress={focus}
        />
      ) : null}
    </View>
  );
}

/** No line height: Android draws the "0.00" hint without the line-height span a typed value gets, which cuts the hint's top (#260). */
const BALANCE_TYPE =
  'text-[38px] font-display-bold tracking-[-1.5px]';

function CardFinish({
  finish,
  color,
  width,
}: {
  finish: WalletFinish;
  color: string;
  width: number;
}) {
  const clock = useMotionClock(
    useIsFocused() && walletFinishes[finish].moving,
  );
  return (
    <Canvas
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height: WALLET_EDIT_CARD_HEIGHT,
      }}
    >
      <FinishArt
        finish={finish}
        color={color}
        width={width}
        height={WALLET_EDIT_CARD_HEIGHT}
        clock={clock}
      />
    </Canvas>
  );
}
