'use client';

import { merchantChoices, merchantKey, merchantLabel } from '@repo/core';
import type { ReactNode } from 'react';
import { nameAlertMerchant } from '@/lib/merchant-aliases';
import type { Ledger } from '@/lib/ledger/use-ledger';
import { MerchantPicker } from './merchant-picker';

/** The merchant of one payment: named for every alert the bank writes the same way, or changed on this one. */
export function MerchantField({
  ledger,
  type,
  merchant,
  alert = null,
  onThis,
  onEvery,
  ...look
}: {
  ledger: Ledger;
  type: 'expense' | 'income';
  merchant: string | null;
  /** The bank's own text for the merchant, and whether every alert from it starts out taking the name. */
  alert?: { raw: string; always: boolean } | null;
  onThis: (name: string | null) => void;
  onEvery?: () => void;
  disabled?: boolean;
  className: string;
  children: (name: string | null, color: string | null) => ReactNode;
}) {
  const { transactions, aliases, projection, userId } = ledger;
  const { choices, chosen } = merchantChoices(transactions, aliases, type, merchant);
  const name = merchant ? merchantLabel(merchant, aliases) : null;
  const colorOf = (categoryId: string | null) => projection.categoriesById[categoryId ?? '']?.color ?? null;
  return (
    <MerchantPicker
      type={type}
      choices={choices}
      chosen={chosen}
      name={name}
      always={alert && merchantKey(alert.raw) ? { code: merchantLabel(alert.raw, []), on: alert.always } : null}
      colorOf={colorOf}
      disabled={look.disabled}
      className={look.className}
      onPick={(pick) => {
        if (pick.always && alert && pick.name) {
          if (pick.name !== merchantLabel(alert.raw, aliases)) nameAlertMerchant(userId, alert.raw, pick.name);
          onEvery?.();
        } else if (pick.name !== name) onThis(pick.name);
      }}
    >
      {look.children(name, colorOf(choices.find((choice) => choice.id === chosen)?.categoryId ?? null))}
    </MerchantPicker>
  );
}
