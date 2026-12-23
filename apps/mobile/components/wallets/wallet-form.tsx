import { useValue } from '@legendapp/state/react';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';
import { createWalletSchema, updateWalletSchema } from '@repo/types';

import { Button } from '@/components/ui/button';
import { HeaderIconButton } from '@/components/ui/header-icon-button';
import { Page, PageActions } from '@/components/ui/page';
import { WalletColourSwatches } from '@/components/wallets/wallet-colour-swatches';
import { type CardBalance, WalletEditCard } from '@/components/wallets/wallet-edit-card';
import { WalletFinishPicker } from '@/components/wallets/wallet-finish-picker';
import { WalletNotificationLinkSection } from '@/components/wallets/wallet-notification-link-section';
import { WalletAlerts, WalletDefault } from '@/components/wallets/wallet-sections';
import { getWalletCardStyle } from '@/constants/wallet-card-styles';
import { getWalletTypeIcon, type WalletKind } from '@/constants/wallet-form';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { openSheet } from '@/lib/sheet/sheet-store';
import { currentGuide } from '@/lib/onboarding/guide-store';
import { walletBalanceMinor$ } from '@/lib/finance/selectors';
import { adoptFirstWalletCurrency, useHasWallet } from '@/lib/finance/main-currency';
import { createWallet, editWallet } from '@/lib/supabase/wallets';
import { tid } from '@/lib/test-ids';
import { groupTypedAmount } from '@/lib/amount/amount-input';
import { confirmDeleteWallet } from '@/lib/wallets/delete-wallet';
import { saveWalletBalance } from '@/lib/wallets/save-balance';
import {
  useWalletNamesLinkedTo,
  type WalletAlertLink,
} from '@/lib/wallets/wallet-link';
import { amountDraft, type FinanceWallet, fitTypedAmount, formChanged, parseTypedAmount, walletTint } from '@repo/core';
import { DEFAULT_WALLET_FINISH, type WalletFinish } from '@repo/design';

type WalletFormValues = {
  name: string;
  type: WalletKind;
  currency: string;
  cardStyleId: string;
  finish: WalletFinish;
  link: WalletAlertLink;
};

/** Edit's Alerts and Use as default save as they change; Save changes writes what the card and its rows hold. */
type WalletFormMode =
  | { kind: 'new' }
  | {
      kind: 'edit';
      wallet: FinanceWallet;
      link: WalletAlertLink;
      transactionCount: number;
    };

const NO_LINK: WalletAlertLink = {
  notificationPackage: null,
  notificationAppLabel: null,
  notificationAccountHint: null,
};

export function newWalletValues(currency: string): WalletFormValues {
  return {
    name: '',
    type: 'bank',
    currency,
    cardStyleId: 'violet-dusk',
    finish: DEFAULT_WALLET_FINISH,
    link: NO_LINK,
  };
}

export function WalletForm({
  mode,
  initial,
}: {
  mode: WalletFormMode;
  initial: WalletFormValues;
}) {
  const tokens = useThemeTokens();
  const editing = mode.kind === 'edit';
  const [opened] = useState(initial);
  const [values, setValues] = useState(initial);
  const [startingBalance, setStartingBalance] = useState('');
  // Null until typed in, so an untouched card follows a payment that lands while it is open.
  const [typedBalance, setTypedBalance] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<WalletFormValues>) =>
    setValues((current) => ({ ...current, ...patch }));

  const app = mode.kind === 'edit' ? mode.link.notificationPackage : values.link.notificationPackage;
  const editedId = mode.kind === 'edit' ? mode.wallet.id : null;
  const balanceMinor = useValue(() => (editedId ? walletBalanceMinor$(editedId).get() : null));
  const sharedWith = useWalletNamesLinkedTo(values.link.notificationPackage, null);
  const style = getWalletCardStyle(values.cardStyleId);
  const name = values.name.trim();
  // Read once: saving moves the guide on while the form is still sliding away.
  const [trimmed] = useState(() => {
    const guide = currentGuide();
    return mode.kind === 'new' && guide.kind === 'step' && guide.step === 'wallet_made';
  });
  const hasWallet = useHasWallet();
  const [firstWallet] = useState(() => mode.kind === 'new' && !hasWallet);
  const newBalanceMinor =
    typedBalance === null
      ? balanceMinor
      : parseTypedAmount(typedBalance, values.currency, { signed: true, allowZero: true });
  const balanceChanged = newBalanceMinor !== balanceMinor;
  const leave = useDiscardGuard(formChanged(opened, values) || startingBalance !== '' || balanceChanged);

  const pickType = async () => {
    const picked = await openSheet({
      kind: 'walletType',
      selected: values.type,
    });
    if (picked) set({ type: picked });
  };

  const pickCurrency = async () => {
    const picked = await openSheet({
      kind: 'currency',
      selected: values.currency,
      // The guide's first wallet picks the main currency, so none is named yet.
      markMain: !trimmed,
    });
    if (picked) {
      set({ currency: picked });
      setStartingBalance((typed) => fitTypedAmount(typed, picked));
    }
  };

  const fields = () => ({
    name,
    type: values.type,
    color: style.swatchHex,
    icon: getWalletTypeIcon(values.type),
    cardStyleId: values.cardStyleId,
  });

  const cardBalance: CardBalance =
    balanceMinor === null
      ? { kind: 'starting', value: startingBalance, onChange: setStartingBalance }
      : {
          kind: 'current',
          value:
            typedBalance ??
            groupTypedAmount(amountDraft(balanceMinor, values.currency), '', values.currency, { signed: true }),
          onChange: setTypedBalance,
        };

  const save = async () => {
    if (mode.kind === 'new') {
      const balance = parseTypedAmount(startingBalance || '0', values.currency, { allowZero: true });
      if (balance === null) {
        Alert.alert(
          'Check the starting balance',
          'Type an amount of zero or more, such as 120.50.',
        );
        return;
      }
      const parsed = createWalletSchema.safeParse({
        ...fields(),
        finish: values.finish,
        ...values.link,
        currency: values.currency,
        initialBalanceMinor: balance,
      });
      if (!parsed.success) {
        Alert.alert(
          'Check this wallet',
          parsed.error.errors[0]?.message ?? 'Enter a valid wallet.',
        );
        return;
      }
      setSaving(true);
      try {
        await createWallet(parsed.data);
        if (trimmed || firstWallet) void adoptFirstWalletCurrency(parsed.data.currency);
        leave(() => router.back());
      } catch (error) {
        setSaving(false);
        Alert.alert(
          'Could not create wallet',
          error instanceof Error
            ? error.message
            : 'Please try again.',
        );
      }
      return;
    }
    const parsed = updateWalletSchema.safeParse(fields());
    if (!parsed.success) {
      Alert.alert(
        'Check this wallet',
        parsed.error.errors[0]?.message ?? 'Enter a valid wallet.',
      );
      return;
    }
    setSaving(true);
    try {
      await editWallet(mode.wallet.id, { ...fields(), finish: values.finish });
      if (balanceChanged && balanceMinor !== null && newBalanceMinor !== null) {
        await saveWalletBalance(mode.wallet, balanceMinor, newBalanceMinor);
      }
      leave(() => router.back());
    } catch (error) {
      setSaving(false);
      Alert.alert(
        'Could not save wallet',
        error instanceof Error ? error.message : 'Please try again.',
      );
    }
  };

  const remove = async () => {
    if (mode.kind !== 'edit') return;
    const deleted = await confirmDeleteWallet(
      mode.wallet,
      mode.transactionCount,
    );
    if (deleted) leave(() => router.back());
  };

  return (
    <Page
      screen="wallet"
      kind="pushed"
      title={editing ? 'Edit wallet' : 'New wallet'}
      trailing={
        editing ? (
          <HeaderIconButton
            testID={tid('wallet', 'form', 'delete')}
            icon="trash-can-outline"
            accessibilityLabel={`Delete ${initial.name}`}
            onPress={() => void remove()}
          />
        ) : undefined
      }
    >
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-5 px-5 pb-6 pt-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <WalletEditCard
            walletId={editedId}
            app={app}
            name={values.name}
            onName={(text) => set({ name: text })}
            type={values.type}
            onPickType={() => void pickType()}
            cardStyleId={values.cardStyleId}
            finish={values.finish}
            currency={values.currency}
            onPickCurrency={editing ? undefined : () => void pickCurrency()}
            balance={cardBalance}
          />

          <WalletColourSwatches
            value={values.cardStyleId}
            onChange={(cardStyleId) => set({ cardStyleId })}
          />

          <WalletFinishPicker
            value={values.finish}
            color={tokens[walletTint(values.cardStyleId, values.type)]}
            onChange={(finish) => set({ finish })}
          />

          {mode.kind === 'new' && !trimmed ? (
            <WalletNotificationLinkSection
              value={values.link}
              onChange={(next) => set({ link: next })}
              sharedPackageWalletNames={sharedWith}
            />
          ) : null}

          {mode.kind === 'edit' ? (
            <>
              <WalletAlerts
                wallet={mode.wallet}
                link={mode.link}
              />
              <View className="pt-2">
                <WalletDefault wallet={mode.wallet} />
              </View>
            </>
          ) : null}
        </ScrollView>
        <PageActions>
          <Button
            testID={tid('wallet', 'form', 'submit')}
            className="flex-1"
            pinned
            label={editing ? 'Save changes' : 'Create wallet'}
            loading={saving}
            loadingLabel={editing ? 'Saving…' : 'Creating…'}
            disabled={!name || (editing && newBalanceMinor === null)}
            onPress={() => void save()}
          />
        </PageActions>
      </KeyboardAvoidingView>
    </Page>
  );
}
