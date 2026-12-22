import { CURRENCIES, type Currency } from '@repo/core';

/** Every currency a wallet can hold, by name, from the table the phone shares. */
export function currencyChoices(): Currency[] {
  return [...CURRENCIES].sort((a, b) => a.name.localeCompare(b.name));
}
