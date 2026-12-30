import type { ReactNode } from 'react';
import { View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeTokens } from '@/hooks/use-theme-tokens';

const GLYPH = { 16: 11, 24: 15 } as const;

/** The bolt that means Moni adds it without asking: on a row it added, and as the tick of Don't ask about similar. */
export function AutoMark({ size, on = true }: { size: keyof typeof GLYPH; on?: boolean }) {
  const tokens = useThemeTokens();
  return (
    <View
      className={`items-center justify-center rounded-full ${on ? 'bg-foreground' : 'border-2 border-hairline'}`}
      style={{ width: size, height: size }}
    >
      <IconSymbol
        name="lightning-bolt"
        size={GLYPH[size]}
        color={on ? tokens.canvas : tokens.muted}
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
          <AutoMark size={16} />
        </View>
      ) : null}
    </View>
  );
}
