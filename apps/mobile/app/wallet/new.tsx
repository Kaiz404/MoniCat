import { deviceCurrency } from '@repo/core';

import {
  newWalletValues,
  WalletForm,
} from '@/components/wallets/wallet-form';
import { deviceZone } from '@/lib/dates/device-calendar';
import { useHasWallet, useMainCurrency } from '@/lib/finance/main-currency';

export default function NewWalletScreen() {
  const mainCurrency = useMainCurrency();
  // The first wallet sets the main currency, so it starts in the phone's own.
  const currency = useHasWallet()
    ? mainCurrency
    : deviceCurrency(Intl.DateTimeFormat().resolvedOptions().locale, deviceZone());
  return (
    <WalletForm
      mode={{ kind: 'new' }}
      initial={newWalletValues(currency)}
    />
  );
}
