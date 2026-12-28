import type { ReactNode } from 'react';
import { View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';

/** A section's title, above its card, with the section's one control on the right. */
export function SectionHead({
  title,
  nativeID,
  children,
}: {
  title: string;
  nativeID?: string;
  children?: ReactNode;
}) {
  return (
    <View
      nativeID={nativeID}
      className="flex-row items-center justify-between gap-3"
    >
      <Text
        variant="sectionTitle"
        className="min-w-0 flex-1 text-foreground"
        accessibilityRole="header"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A section head's way into its own page: plain words and a chevron, with no fill when pressed. */
export function SectionLink({
  testID,
  label,
  accessibilityLabel,
  onPress,
}: {
  testID: TestId;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const tokens = useThemeTokens();
  return (
    <Press
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      pressedClassName="bg-transparent"
      hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }}
      className="flex-row items-center gap-0.5"
    >
      <Text className="text-[15px] leading-[21px] font-display-semibold text-deep-mint">
        {label}
      </Text>
      <IconSymbol
        name="chevron-right"
        size={18}
        color={tokens.deepMint}
      />
    </Press>
  );
}
