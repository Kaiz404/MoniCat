import { useCallback, useState } from 'react';

import { useRefreshOnReturn } from '@/components/capture-sources/use-refresh-on-return';
import { readBatteryExemption, type BatteryExemption } from '@/lib/notifications/battery';

/** Read live, because the answer changes in a system dialog Moni does not see close. */
export function useBatteryExemption(): BatteryExemption | 'checking' {
  const [state, setState] = useState<BatteryExemption | 'checking'>('checking');
  const refresh = useCallback(() => {
    void readBatteryExemption().then(setState);
  }, []);

  useRefreshOnReturn(refresh);

  return state;
}
