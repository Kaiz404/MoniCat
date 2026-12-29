import { liveAutoAddRules, type StoredRow } from '@repo/core';
import { randomUUID } from 'expo-crypto';
import {
  createAutoAddRuleInputSchema,
  type AutoAddRule,
  type CreateAutoAddRuleInput,
} from '@repo/types';
import { autoAddRules$ } from '@/lib/store';
import { getRecordValues, patchRow } from '@/lib/store/helpers';
import { getUserId } from '@/lib/supabase/client';
import { everyRow } from './every-row';

export type AutoAddRuleRow = StoredRow<'auto_add_rules'>;

export function listAutoAddRules(userId: string): AutoAddRule[] {
  return liveAutoAddRules(getRecordValues<AutoAddRuleRow>(autoAddRules$), userId);
}

export async function createAutoAddRule(input: CreateAutoAddRuleInput): Promise<void> {
  const userId = await getUserId();
  if (!userId) throw new Error('Not authenticated');
  const data = createAutoAddRuleInputSchema.parse(input);
  const fields = {
    merchant_key: data.merchantKey,
    source_app: data.sourceApp,
    wallet_id: data.walletId,
    category_id: data.categoryId,
  };

  const existing = everyRow<AutoAddRuleRow>(autoAddRules$).find(
    (row) => row.user_id === userId && row.source_app === data.sourceApp && row.merchant_key === data.merchantKey,
  );
  const row = existing
    ? { ...existing, updated_at: new Date().toISOString() }
    : { id: randomUUID(), user_id: userId };
  autoAddRules$[row.id].set({ ...row, ...fields, deleted: false });
}

export function deleteAutoAddRule(id: string): void {
  patchRow(autoAddRules$, id, { deleted: true, updated_at: new Date().toISOString() });
}
