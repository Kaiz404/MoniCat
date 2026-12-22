import type { ReactNode } from 'react';
import { View } from 'react-native';

import { LayoutView } from '@/components/ui/layout-view';
import { listSettle } from '@/components/ui/list-motion';
import { PressRows } from '@/components/ui/press';
import { Text } from '@/components/ui/text';

export function ListCard({
  children,
  className,
  settles = false,
}: {
  children: ReactNode;
  className?: string;
  settles?: boolean;
}) {
  const card = (
    <LayoutView
      layout={settles ? listSettle : undefined}
      className={`overflow-hidden rounded-card bg-card ${className ?? ''}`}
    >
      <PressRows>{children}</PressRows>
    </LayoutView>
  );
  if (!settles) return card;
  // Flattened, the card's transition restarts with every block that appears above it, and Android
  // draws it out of place.
  return <View collapsable={false}>{card}</View>;
}

export function ListSection({
  label,
  children,
  gap = 10,
  className,
}: {
  label: string;
  children: ReactNode;
  gap?: 8 | 10;
  className?: string;
}) {
  return (
    <View
      className={className}
      style={{ gap }}
    >
      <Text
        variant="caps"
        className="pl-1 text-muted"
        accessibilityRole="header"
      >
        {label}
      </Text>
      <ListCard>{children}</ListCard>
    </View>
  );
}
