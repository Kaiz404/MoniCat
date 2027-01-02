import { merchantKey, merchantLabel, planMerchantNames, type MerchantAliasRow } from '@repo/core';
import { commit, planContext } from '@/lib/ledger/commit';
import { moniStore } from '@/lib/moni-store';

/** Every merchant name the store holds, soft-deleted ones too, for a plan to revive rather than add. */
export function aliasRows(): MerchantAliasRow[] {
  return Object.values((moniStore().merchantAliases$.peek() ?? {}) as Record<string, MerchantAliasRow | undefined>).filter(
    (row): row is MerchantAliasRow => row != null,
  );
}

/** Names the merchant a bank alert wrote as `raw`, on every payment from it. False when `raw` has no letters to go by. */
export function nameAlertMerchant(userId: string, raw: string | null, name: string): boolean {
  const key = merchantKey(raw);
  if (!key) return false;
  commit(planMerchantNames(aliasRows(), [key], name, planContext(userId)), `${merchantLabel(raw!, [])} is now ${name}`);
  return true;
}
