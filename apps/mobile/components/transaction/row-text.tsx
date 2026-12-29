import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';

/** A list row's name, and the quiet line under it. `lines` of 0 lets the words wrap freely. */
export function RowText({
  title,
  meta,
  lines = 1,
  metaLines = lines,
}: {
  title: string;
  meta?: ReactNode;
  lines?: number;
  metaLines?: number;
}) {
  return (
    <View className="min-w-0 flex-1">
      <Text
        variant="rowTitle"
        className="text-foreground"
        numberOfLines={lines}
      >
        {title}
      </Text>
      {meta ? (
        <Text
          variant="meta"
          className="text-muted"
          numberOfLines={metaLines}
        >
          {meta}
        </Text>
      ) : null}
    </View>
  );
}
