import { PermissionRow } from '@/components/capture-sources/permission-row';
import { useBatteryExemption } from '@/components/capture-sources/use-battery-exemption';
import type { AccessState } from '@/components/capture-sources/use-phone-access';
import { RowText } from '@/components/transaction/row-text';
import { IconBubble } from '@/components/ui/icon-bubble';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ListSection } from '@/components/ui/list-card';
import { Press } from '@/components/ui/press';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import {
  askForAutostart,
  askForBatteryExemption,
  hasAutostartSetting,
  openBatterySettings,
  phoneBrand,
  type BatteryExemption,
} from '@/lib/notifications/battery';
import { tid } from '@/lib/test-ids';

const BATTERY_ACCESS: Record<BatteryExemption | 'checking', AccessState> = {
  exempt: 'on',
  not_exempt: 'off',
  unavailable: 'unavailable',
  checking: 'checking',
};

export function KeepCaptureRunning() {
  const tokens = useThemeTokens();
  const exemption = useBatteryExemption();
  return (
    <ListSection label="Keep capture running">
      <PermissionRow
        testID={tid('sources', 'battery')}
        icon="battery-charging-outline"
        title="Battery"
        meta="Catches payments while your phone sleeps"
        state={BATTERY_ACCESS[exemption]}
        onChange={() =>
          void (exemption === 'exempt' ? openBatterySettings() : askForBatteryExemption())
        }
      />
      {hasAutostartSetting(phoneBrand()) ? (
        <Press
          testID={tid('sources', 'autostart')}
          onPress={() => void askForAutostart()}
          accessibilityLabel="Autostart, see how to turn it on"
          className="min-h-[66px] flex-row items-center gap-3.5 py-3 pl-[18px] pr-3"
        >
          <IconBubble name="restart" />
          <RowText
            title="Autostart"
            meta="Keeps capture on after your phone restarts"
            metaLines={0}
          />
          <IconSymbol
            name="chevron-right"
            size={20}
            color={tokens.muted}
          />
        </Press>
      ) : null}
    </ListSection>
  );
}
