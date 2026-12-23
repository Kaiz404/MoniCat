import { lightColors } from '@repo/design';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { CategoryIcon } from '@/components/categories/category-icon';
import type { IconSymbolName } from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';
import { glyphOn, withAlpha } from '@/lib/theme/glyph-on';
import type { BudgetNote } from '@repo/core';

/** The text colour on a total card; a card with no colour is Sand. */
export function useCardInk(color: string | null): string {
  const tokens = useThemeTokens();
  return color ? glyphOn(color) : tokens.foreground;
}

/** Solid in its category's colour, so it never reads as one of the rows under it. */
export function TotalCard({
  total,
  meta,
  change = null,
  icon,
  color,
  testIDs,
  children,
}: {
  total: string;
  meta: string;
  change?: string | null;
  /** Null on a day's page, which covers every category. */
  icon: IconSymbolName | null;
  color: string | null;
  testIDs: { total: TestId; meta: TestId; change?: TestId };
  children?: ReactNode;
}) {
  const ink = { color: useCardInk(color) };
  return (
    <View
      className={`gap-4 rounded-card p-[18px] ${color ? '' : 'bg-sand'}`}
      style={color ? { backgroundColor: color } : null}
    >
      <View className="flex-row items-center gap-3.5">
        <View className="min-w-0 flex-1 gap-1">
          <Text
            testID={testIDs.total}
            className="text-[40px] leading-[44px] font-display-bold text-foreground"
            style={[{ letterSpacing: -1.2, fontVariant: ['tabular-nums'] }, ink]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {total}
          </Text>
          <Text
            testID={testIDs.meta}
            className="text-[15px] leading-5 font-display-semibold text-foreground"
            style={ink}
            numberOfLines={2}
          >
            {meta}
          </Text>
          {change ? (
            <Text
              testID={testIDs.change}
              variant="meta"
              className="text-foreground"
              style={ink}
              numberOfLines={2}
            >
              {change}
            </Text>
          ) : null}
        </View>
        {icon ? (
          <CategoryIcon
            icon={icon}
            on={color}
            size={76}
          />
        ) : null}
      </View>
      {children}
    </View>
  );
}

/**
 * On its panel it sits on Paper in both themes, since Coral disappears on a red or orange card. The
 * panel belongs to a saved budget that is over: it stays put while another amount is typed.
 */
export function CardBudgetBar({
  note,
  panel,
  color,
  daysLeft,
  accessibilityLabel,
  leftTestID,
}: {
  note: BudgetNote;
  panel: boolean;
  color: string | null;
  daysLeft: string | null;
  accessibilityLabel: string;
  leftTestID: TestId;
}) {
  const cardInk = useCardInk(color);
  const ink = panel ? lightColors.foreground : cardInk;
  const over = panel && note.tone === 'over';
  return (
    <View
      className={`gap-2 ${panel ? 'rounded-field p-3' : ''}`}
      style={panel ? { backgroundColor: lightColors.card } : null}
    >
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={accessibilityLabel}
        className="h-3 overflow-hidden rounded-full"
        style={{ backgroundColor: withAlpha(ink, 0.16) }}
      >
        <View
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${(note.ratio ?? 0) * 100}%`,
            backgroundColor: over ? lightColors.coral : ink,
          }}
        />
      </View>
      <View className="flex-row justify-between">
        <Text
          testID={leftTestID}
          className="text-[15px] leading-5 font-display-bold"
          style={{ color: over ? lightColors.over : ink }}
        >
          {note.label}
        </Text>
        {daysLeft ? (
          <Text
            className="text-[15px] leading-5"
            style={{ color: ink }}
          >
            {daysLeft}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function CardButton({
  testID,
  label,
  accessibilityLabel,
  color,
  strong = false,
  glyph,
  onPress,
}: {
  testID: TestId;
  label: string;
  accessibilityLabel: string;
  color: string | null;
  strong?: boolean;
  glyph: (color: string) => ReactNode;
  onPress: () => void;
}) {
  const ink = useCardInk(color);
  const text = strong ? glyphOn(ink) : ink;
  return (
    <Press
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      radius={{ rest: 22, pressed: 16 }}
      pressedClassName="bg-on-category/10"
      className="h-11 min-w-0 flex-1 flex-row items-center justify-center gap-1.5 px-3"
      style={{ backgroundColor: strong ? ink : withAlpha(ink, 0.16) }}
    >
      {glyph(text)}
      <Text
        className="shrink text-[15px] leading-5 font-display-semibold"
        style={{ color: text }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Press>
  );
}
