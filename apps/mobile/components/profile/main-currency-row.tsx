import { useValue } from '@legendapp/state/react';
import { addMinor, type MinorAmount } from '@repo/types';
import { View } from 'react-native';

import { PROFILE_TINT_CLASS, type ProfileTint } from '@/components/profile/profile-row';
import { saveSetting, SettingOption, SettingRow } from '@/components/profile/setting-row';
import { RowText } from '@/components/transaction/row-text';
import { ListCard } from '@/components/ui/list-card';
import { Text } from '@/components/ui/text';
import { useUserId } from '@/lib/auth/use-user-id';
import { useMainCurrency } from '@/lib/finance/main-currency';
import { walletBalanceMinor$, walletsForUser$ } from '@/lib/finance/selectors';
import { tid } from '@/lib/test-ids';
import { currencyInfo, currencySymbol, formatMoney } from '@repo/core';

const TINTS: ProfileTint[] = ['lemon', 'aqua', 'mint', 'peach', 'lilac'];

type Held = { currency: string; wallets: number; totalMinor: MinorAmount };

function useHeldCurrencies(selected: string): Held[] {
  const userId = useUserId();
  return useValue(() => {
    const held = new Map<string, Held>();
    for (const wallet of walletsForUser$(userId).get()) {
      const entry = held.get(wallet.currency) ?? {
        currency: wallet.currency,
        wallets: 0,
        totalMinor: 0 as MinorAmount,
      };
      entry.wallets += 1;
      entry.totalMinor = addMinor(
        entry.totalMinor,
        walletBalanceMinor$(wallet.id).get(),
      );
      held.set(wallet.currency, entry);
    }
    if (!held.has(selected)) {
      held.set(selected, {
        currency: selected,
        wallets: 0,
        totalMinor: 0 as MinorAmount,
      });
    }
    return [...held.values()].sort(
      (a, b) =>
        b.wallets - a.wallets || a.currency.localeCompare(b.currency),
    );
  });
}

function HeldCurrencies({
  selected,
  onPick,
}: {
  selected: string;
  onPick: (currency: string) => void;
}) {
  const held = useHeldCurrencies(selected);
  return held.map((entry, index) => {
    const { name } = currencyInfo(entry.currency);
    const meta = `${entry.wallets} ${entry.wallets === 1 ? 'wallet' : 'wallets'} with ${formatMoney(entry.totalMinor, entry.currency)}`;
    return (
      <SettingOption
        key={entry.currency}
        testID={tid('profile', 'currency', entry.currency)}
        selected={entry.currency === selected}
        accessibilityLabel={`${name}, ${meta}`}
        onPress={() => onPick(entry.currency)}
      >
        <View
          className={`h-[42px] w-[42px] items-center justify-center rounded-full ${PROFILE_TINT_CLASS[TINTS[index % TINTS.length]]}`}
        >
          <Text className="text-[15px] font-display-bold text-on-category">
            {currencySymbol(entry.currency)}
          </Text>
        </View>
        <RowText
          title={name}
          meta={meta}
        />
      </SettingOption>
    );
  });
}

export function MainCurrencyRow() {
  const main = useMainCurrency();
  return (
    <ListCard>
      <SettingRow
        testID={tid('profile', 'main-currency')}
        icon="cash-multiple"
        tint="aqua"
        title="Main currency"
        value={main}
        strongValue
        note="The whole app uses this currency."
      >
        {(close) => (
          <HeldCurrencies
            selected={main}
            onPick={(currency) => {
              close();
              if (currency !== main) void saveSetting({ currency }, "Couldn't change the main currency. Try again.");
            }}
          />
        )}
      </SettingRow>
    </ListCard>
  );
}
