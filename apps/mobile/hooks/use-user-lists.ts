import { useValue } from '@legendapp/state/react';

import { listMerchantAliases } from '@/lib/supabase/merchant-aliases';
import { listPlaceMemories } from '@/lib/supabase/place-memories';
import { listRecurringOverrides } from '@/lib/supabase/recurring-overrides';

export function useMerchantAliases(userId: string | null) {
  return useValue(() => (userId ? listMerchantAliases(userId) : []));
}

export function useRecurringOverrides(userId: string | null) {
  return useValue(() => (userId ? listRecurringOverrides(userId) : []));
}

export function usePlaceMemories(userId: string | null) {
  return useValue(() => (userId ? listPlaceMemories(userId) : []));
}
