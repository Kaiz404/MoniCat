import { useValue } from '@legendapp/state/react';

import { listMerchantAliases } from '@/lib/supabase/merchant-aliases';
import { listPlaceMemories } from '@/lib/supabase/place-memories';
import { listRecurringOverrides } from '@/lib/supabase/recurring-overrides';

/** The user's merchant renames, live; none while signed out. */
export function useMerchantAliases(userId: string | null) {
  return useValue(() => (userId ? listMerchantAliases(userId) : []));
}

/** The user's bill verdicts, live; none while signed out. */
export function useRecurringOverrides(userId: string | null) {
  return useValue(() => (userId ? listRecurringOverrides(userId) : []));
}

/** The places the user picked on Review cards, live; none while signed out. */
export function usePlaceMemories(userId: string | null) {
  return useValue(() => (userId ? listPlaceMemories(userId) : []));
}
