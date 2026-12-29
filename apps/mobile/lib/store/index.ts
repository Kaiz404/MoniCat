import { createMoniStore } from '@repo/data';
import { randomUUID } from 'expo-crypto';

import { legendMMKV, legendPersistPlugin } from '@/lib/mmkv/legend-store';
import { supabase } from '@/lib/supabase/client';

export const store = createMoniStore({
  supabase,
  persist: { plugin: legendPersistPlugin, flags: legendMMKV },
  uuid: randomUUID,
  platform: 'android',
});
legendPersistPlugin.onLoss = store.oweFullPull;

export const {
  authReady$,
  wallets$,
  transactions$,
  categories$,
  tags$,
  transactionTags$,
  categoryBudgets$,
  debts$,
  debtActivities$,
  proposedTransactions$,
  recurringOverrides$,
  autoAddRules$,
  merchantAliases$,
  placeMemories$,
  categoryPrefs$,
  splits$,
  profilePreferences$,
  enableStoreSync,
  whenStoreSynced,
  clearStore,
} = store;

