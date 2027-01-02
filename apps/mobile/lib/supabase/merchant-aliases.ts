import {
  merchantAliasesFromRows,
  planForgetMerchantNames,
  planMerchantNames,
  type MerchantAliasRow,
} from '@repo/core';
import type { MerchantAlias } from '@repo/types';
import { merchantAliases$ } from '@/lib/store';
import { commit, planContext } from '@/lib/store/writes';
import { everyRow } from './every-row';

const aliasRows = () => everyRow<MerchantAliasRow>(merchantAliases$);

export function listMerchantAliases(userId: string): MerchantAlias[] {
  return merchantAliasesFromRows(merchantAliases$.get() ?? {}, userId);
}

export async function nameMerchant(rawKey: string, displayName: string): Promise<void> {
  const ctx = await planContext();
  commit(planMerchantNames(aliasRows(), [rawKey], displayName, ctx));
}

/** Names a merchant on every payment from it, and returns what puts the old name back, or no name. */
export async function renameMerchant(
  rawKey: string,
  displayName: string,
  aliases: readonly Pick<MerchantAlias, 'rawKey' | 'displayName'>[],
): Promise<() => Promise<void>> {
  const previous = aliases.find((alias) => alias.rawKey === rawKey)?.displayName;
  await nameMerchant(rawKey, displayName);
  return () => (previous ? nameMerchant(rawKey, previous) : forgetMerchantName(rawKey));
}

export async function forgetMerchantName(rawKey: string): Promise<void> {
  const ctx = await planContext();
  commit(planForgetMerchantNames(aliasRows(), [rawKey], ctx));
}
