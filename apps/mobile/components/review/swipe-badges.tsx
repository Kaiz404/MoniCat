import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { swipeBadge, type SwipeSide } from '@/lib/proposals/review-card-state';

import type { SwipeLook } from './use-swipe-look';

const SIZE = 88;
/** From the badge's own edge to the screen's, once the option engages. */
const INSET = 40;
const LIFT = '0 8px 24px rgba(23,24,26,0.18)';

function Badge({
  side,
  swipe,
  top,
  icon,
  fill,
  ink,
}: {
  side: SwipeSide;
  swipe: SwipeLook;
  top: number;
  icon: IconSymbolName;
  fill: string;
  ink: string;
}) {
  const look = useAnimatedStyle(() => {
    const sign = side === 'right' ? 1 : -1;
    const badge = swipeBadge({
      toward: sign * swipe.pull.get(),
      leaving: sign * swipe.carry.get(),
      engaged: swipe.engaged[side].get(),
    });
    return {
      opacity: badge.opacity,
      transform: [
        { translateX: sign * (1 - badge.travel) * (SIZE + INSET) },
        { scale: badge.scale },
      ],
    };
  });
  return (
    <Animated.View
      className="items-center justify-center rounded-full"
      style={[
        {
          position: 'absolute',
          top,
          [side]: INSET,
          width: SIZE,
          height: SIZE,
          backgroundColor: fill,
          boxShadow: LIFT,
        },
        look,
      ]}
    >
      <IconSymbol
        name={icon}
        size={44}
        color={ink}
      />
    </Animated.View>
  );
}

/** What letting go would do: a badge that comes in from the edge the card is heading for. */
export function SwipeBadges({
  swipe,
  centerY,
  canApprove,
}: {
  swipe: SwipeLook;
  centerY: number;
  canApprove: boolean;
}) {
  const tokens = useThemeTokens();
  const top = centerY - SIZE / 2;
  return (
    <View
      pointerEvents="none"
      className="absolute inset-0"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Badge
        side="right"
        swipe={swipe}
        top={top}
        icon={canApprove ? 'check' : 'wallet-outline'}
        fill={canApprove ? tokens.mint : tokens.lemon}
        ink={tokens.onCategory}
      />
      <Badge
        side="left"
        swipe={swipe}
        top={top}
        icon="close"
        fill={tokens.primary}
        ink={tokens.primaryForeground}
      />
    </View>
  );
}
