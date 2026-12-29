import type { ReactNode } from 'react';
import { View } from 'react-native';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { Press, PressRows } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';

export const MENU_SHADOW = {
  elevation: 12,
  shadowColor: '#17181A',
  shadowOpacity: 0.18,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 12 },
};

export type MenuItem<A extends string> = {
  action: A;
  label: string;
  icon: IconSymbolName;
  destructive?: boolean;
};

export function MenuRows({ children }: { children: ReactNode }) {
  return (
    <View className="overflow-hidden rounded-tile">
      <PressRows>{children}</PressRows>
    </View>
  );
}

export function MenuRow({
  testID,
  item,
  onPress,
}: {
  testID: TestId;
  item: MenuItem<string>;
  onPress: () => void;
}) {
  const tokens = useThemeTokens();
  return (
    <Press
      testID={testID}
      className="h-11 flex-row items-center gap-3 px-4"
      onPress={onPress}
    >
      <View pointerEvents="none">
        <IconSymbol
          name={item.icon}
          size={20}
          color={item.destructive ? tokens.over : tokens.foreground}
        />
      </View>
      <Text
        className={`text-[15px] leading-[21px] font-display-semibold ${item.destructive ? 'text-over' : 'text-foreground'}`}
      >
        {item.label}
      </Text>
    </Press>
  );
}
