'use client';

import { useFirstWalletCurrencyKept } from '@/lib/main-currency';

export function FirstWalletCurrency() {
  useFirstWalletCurrencyKept();
  return null;
}
