import { useValue } from '@legendapp/state/react';
import { mainCurrencyOf, suggestedCurrency, toFinanceWallet, type FinanceWallet } from '@repo/core';
import { adoptMainCurrency, fetchProfilePreferences } from '@repo/data';
import { userPreferencesSchema, type CurrencyCode } from '@repo/types';
import { profilePreferences$, wallets$ } from '@/lib/store';
import { getRecordValues } from '@/lib/store/helpers';
import { supabase } from '@/lib/supabase/client';

export function readMainCurrency(): CurrencyCode {
  const stored = profilePreferences$.get()?.currency;
  if (stored) return mainCurrencyOf(stored, []);
  const wallets = getRecordValues(wallets$).map(toFinanceWallet).filter((wallet): wallet is FinanceWallet => wallet !== null);
  return mainCurrencyOf(undefined, wallets);
}

export function useMainCurrency(): CurrencyCode {
  return useValue(readMainCurrency);
}

export function useHasWallet(): boolean {
  return useValue(() => getRecordValues<{ deleted?: boolean }>(wallets$).some((wallet) => !wallet.deleted));
}

export function deviceCurrency(): CurrencyCode {
  const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return (suggestedCurrency(locale, timeZone ?? '') ?? 'USD') as CurrencyCode;
}

/** Matches the web's wallet step: the server keeps a currency already stored, and a failed write puts the old one back. */
export async function adoptFirstWalletCurrency(currency: string): Promise<void> {
  const previous = profilePreferences$.peek();
  profilePreferences$.set({ ...userPreferencesSchema.parse(previous ?? {}), currency: currency.toUpperCase() });
  try {
    profilePreferences$.set((await adoptMainCurrency(supabase, currency)) ?? (await fetchProfilePreferences(supabase)));
  } catch {
    profilePreferences$.set(previous);
  }
}
