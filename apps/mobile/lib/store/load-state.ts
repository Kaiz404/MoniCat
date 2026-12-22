import { useValue } from '@legendapp/state/react';
import { loadStateOf, type LoadState } from '@repo/core';

import { store } from '@/lib/store';
import { getRecordValues } from '@/lib/store/helpers';

type ScreenTable = 'wallets' | 'transactions';

/** The first table is the one the screen is drawn from. */
export function useLoadState(tables: readonly ScreenTable[]): LoadState {
  return useValue(() =>
    loadStateOf(tables.map((table) => ({ pull: store.firstPull(table), rows: getRecordValues(store.tables[table]).length }))),
  );
}
