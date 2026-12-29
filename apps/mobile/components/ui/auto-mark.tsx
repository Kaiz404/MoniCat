import type { ReactNode } from 'react';
import { View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeTokens } from '@/hooks/use-theme-tokens';

/** The bolt that means Moni adds it without asking, on a row it added. */
function AutoMark() {
  const tokens = useThemeTokens();
  return (
    <View className="h-4 w-4 items-center justify-center rounded-full bg-foreground">
      <IconSymbol
        name="lightning-bolt"
        size={11}
        color={tokens.canvas}
      />
    </View>
  );
}

/** A transaction's bubble with the bolt on its corner when Moni added it. */
export function AutoBadge({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <View>
      {children}
      {on ? (
        <View className="absolute -bottom-1 -right-1 rounded-full bg-card p-0.5">
          <AutoMark />
        </View>
      ) : null}
    </View>
  );
}
