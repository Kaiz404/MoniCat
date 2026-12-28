import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';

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
