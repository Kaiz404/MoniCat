import { AppState } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { LogPersistPlugin } from './log-persist';

export const legendMMKV = createMMKV({ id: 'legend-store' });

export const legendPersistPlugin = new LogPersistPlugin(legendMMKV);

AppState.addEventListener('change', (state) => {
  if (state === 'background') legendPersistPlugin.writeSnapshots();
});
