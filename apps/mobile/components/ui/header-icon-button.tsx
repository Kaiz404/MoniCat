import { View, type GestureResponderEvent } from 'react-native';

import {
  IconSymbol,
  type IconSymbolName,
} from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { TestId } from '@/lib/test-ids';

const PRESSED_CORNERS = { rest: 22, pressed: 16 };

/** Brings the 44 circle to Android's 48 dp touch target. */
const TOUCH_SLOP = 2;

type HeaderIconButtonProps = {
  testID: TestId;
  icon: IconSymbolName;
  accessibilityLabel: string;
  onPress: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  active?: boolean;
  glyphSize?: 20 | 22;
  filled?: boolean;
  onField?: boolean;
};

export function HeaderIconButton({
  testID,
  icon,
  accessibilityLabel,
  onPress,
  disabled = false,
  active = false,
  glyphSize = 20,
  filled = false,
  onField = false,
}: HeaderIconButtonProps) {
  const tokens = useThemeTokens();
  const edge = onField
    ? 'border-transparent bg-on-field/15'
    : disabled
    ? 'border-sand-light'
    : active
      ? 'border-primary bg-primary'
      : filled
        ? 'border-card bg-card'
        : 'border-hairline';
  return (
    <Press
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected: active }}
      radius={PRESSED_CORNERS}
      hitSlop={TOUCH_SLOP}
      pressedClassName={active ? 'bg-primary-pressed' : 'bg-sand'}
      className={`h-11 w-11 items-center justify-center border-[1.5px] ${edge}`}
    >
      <View pointerEvents="none">
        <IconSymbol
          name={icon}
          size={glyphSize}
          color={
            onField
              ? tokens.onField
              : disabled
              ? tokens.muted
              : active
                ? tokens.primaryForeground
                : tokens.foreground
          }
        />
      </View>
    </Press>
  );
}
