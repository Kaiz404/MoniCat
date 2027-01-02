import {
  merchantChoices,
  merchantKey,
  merchantLabel,
  merchantName,
  type FinanceTransaction,
} from '@repo/core';
import type { MerchantAlias } from '@repo/types';

import { openSheet } from '@/lib/sheet/sheet-store';
import { renameMerchant } from '@/lib/supabase/merchant-aliases';
import { showToast } from '@/lib/toast/toast-store';

type Aliases = readonly Pick<MerchantAlias, 'rawKey' | 'displayName'>[];

/** Asks who a payment is with. `alert` is the bank's own text for it and whether every alert from it starts out taking the name. */
export async function pickMerchant({
  type,
  merchant,
  alert,
  transactions,
  aliases,
}: {
  type: 'expense' | 'income';
  merchant: string | null;
  alert: { raw: string; always: boolean } | null;
  transactions: readonly FinanceTransaction[];
  aliases: Aliases;
}): Promise<{ name: string | null; always: boolean } | null> {
  const { choices, chosen } = merchantChoices(transactions, aliases, type, merchant);
  return openSheet({
    kind: 'merchant',
    type,
    choices,
    selectedId: chosen,
    always:
      alert && merchantKey(alert.raw) ? { code: merchantLabel(alert.raw, []), on: alert.always } : null,
  });
}

/** Gives every payment the bank writes as `raw` this merchant. Null when they have it already. */
export async function nameEverywhere(raw: string, name: string, aliases: Aliases): Promise<{ text: string; undo: () => void } | null> {
  const key = merchantKey(raw);
  if (!key || name === merchantLabel(raw, aliases) || name === merchantName(raw, aliases)) return null;
  const putBack = await renameMerchant(key, name, aliases);
  return {
    text: `${merchantLabel(raw, [])} is now ${name}`,
    undo: () => void putBack().catch(() => showToast({ text: "Couldn't save the name.", tone: 'removed' })),
  };
}
