import { useValue } from '@legendapp/state/react';
import { VIEW_PREF_DEFAULTS, type ViewPrefKey, type ViewPrefs } from '@repo/types';

import { store } from '@/lib/store';

/** Read from MMKV before the first frame, so a saved pick never flashes the default. */
export function useViewPref<K extends ViewPrefKey>(key: K): [ViewPrefs[K], (value: ViewPrefs[K]) => void] {
  const value = useValue(() => store.viewPref(key)) ?? VIEW_PREF_DEFAULTS[key];
  return [value, (next) => store.setViewPref(key, next)];
}
