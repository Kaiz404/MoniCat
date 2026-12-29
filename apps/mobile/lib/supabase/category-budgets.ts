import { planCategoryBudget, type StoredRow } from '@repo/core';
import { updateProfilePreferences } from '@repo/data';
import { userPreferencesSchema, type MinorAmount } from '@repo/types';
import { categoryBudgets$, profilePreferences$ } from '@/lib/store';
import { commit, planContext } from '@/lib/store/writes';
import { supabase } from '@/lib/supabase/client';
import { everyRow } from './every-row';

async function setCategoryBudget(categoryId: string, currency: string, amountMinor: MinorAmount | null) {
  const ctx = await planContext();
  const rows = everyRow<StoredRow<'category_budgets'>>(categoryBudgets$);
  commit(planCategoryBudget(rows, { categoryId, currency: currency.toUpperCase(), amountMinor }, ctx));
}

export function upsertCategoryBudget(
  categoryId: string,
  currency: string,
  amountMinor: MinorAmount,
): Promise<void> {
  return setCategoryBudget(categoryId, currency, amountMinor);
}

export function deleteCategoryBudget(categoryId: string, currency: string): Promise<void> {
  return setCategoryBudget(categoryId, currency, null);
}

/** Whole units in the main currency; null falls back to the sum of category budgets. */
export async function setMonthlyBudget(total: number | null): Promise<void> {
  const previous = profilePreferences$.peek();
  profilePreferences$.set({ ...(previous ?? userPreferencesSchema.parse({})), monthly_budget: total });
  try {
    await updateProfilePreferences(supabase, { monthly_budget: total });
  } catch (error) {
    profilePreferences$.set(previous);
    throw error;
  }
}
