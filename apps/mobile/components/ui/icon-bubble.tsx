import { View } from 'react-native';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useThemeTokens } from '@/hooks/use-theme-tokens';

/** The 42 circle that leads a row. A category's icon goes in `TintBubble`. */
export function IconBubble({ name, fill = 'bg-sand' }: { name: IconSymbolName; fill?: string }) {
  const tokens = useThemeTokens();
  return (
    <View className={`h-[42px] w-[42px] items-center justify-center rounded-full ${fill}`}>
      <IconSymbol
        name={name}
        size={20}
        color={tokens.foreground}
      />
    </View>
  );
}
