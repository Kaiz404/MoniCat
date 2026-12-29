import { View } from 'react-native';

import { Toggle } from '@/components/ui/toggle';
import type { AccessState } from '@/components/capture-sources/use-phone-access';
import { RowText } from '@/components/transaction/row-text';
import { Button } from '@/components/ui/button';
import { IconBubble } from '@/components/ui/icon-bubble';
import type { IconSymbolName } from '@/components/ui/icon-symbol';
import { Text } from '@/components/ui/text';
import { tid, type TestId } from '@/lib/test-ids';

export function PermissionRow({
  testID,
  icon,
  title,
  meta,
  state,
  onChange,
}: {
  testID: TestId;
  icon: IconSymbolName;
  title: string;
  meta?: string;
  state: AccessState;
  onChange: () => void;
}) {
  const on = state === 'on';
  const unavailable = state === 'unavailable';
  return (
    <View className="min-h-[66px] flex-row items-center gap-3.5 px-[18px] py-3">
      <IconBubble
        name={icon}
        fill={on ? 'bg-primary-muted' : 'bg-sand'}
      />
      <RowText
        title={title}
        meta={meta}
        metaLines={0}
      />
      <Toggle
        testID={testID}
        accessibilityLabel={title}
        value={on}
        disabled={unavailable || state === 'checking'}
        onChange={onChange}
      />
    </View>
  );
}

export function NotificationsDenied({
  onOpenSettings,
  onByHand,
}: {
  onOpenSettings: () => void;
  onByHand: () => void;
}) {
  return (
    <View className="gap-2.5 px-[18px] py-3">
      <View className="flex-row items-center justify-between">
        <IconBubble
          name="bell-off-outline"
          fill="bg-pending-fill"
        />
        <View className="h-6 justify-center rounded-full bg-sand px-2.5">
          <Text className="text-[12px] leading-[16px] font-display-bold text-foreground">
            Android
          </Text>
        </View>
      </View>
      <Text
        variant="cardTitle"
        className="text-foreground"
      >
        {"Moni can't see notifications"}
      </Text>
      <Button
        testID={tid('sources', 'notifications', 'open-settings')}
        label="Open settings"
        onPress={onOpenSettings}
      />
      <Button
        testID={tid('sources', 'notifications', 'by-hand')}
        label="Add spends by hand"
        variant="tertiary"
        onPress={onByHand}
      />
    </View>
  );
}
