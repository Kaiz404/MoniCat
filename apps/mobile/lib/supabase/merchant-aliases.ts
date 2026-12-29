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

export async function forgetMerchantName(rawKey: string): Promise<void> {
  const ctx = await planContext();
  commit(planForgetMerchantNames(aliasRows(), [rawKey], ctx));
}
