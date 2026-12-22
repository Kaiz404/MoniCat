import { createMMKV } from 'react-native-mmkv';
import { observablePersistMMKV } from '@legendapp/state/persist-plugins/mmkv';

export const legendMMKV = createMMKV({ id: 'legend-store' });

export const legendPersistPlugin = observablePersistMMKV({
  id: 'legend-store',
});
