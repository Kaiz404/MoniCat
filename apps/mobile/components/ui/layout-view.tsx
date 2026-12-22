import type { ComponentProps } from 'react';
import Animated, { useReducedMotion } from 'react-native-reanimated';

/**
 * Every `layout=` goes through this. Reanimated 4.5 never mounts a layout transition's last frame, so
 * under Reduce Motion, where the first frame is the last, the view would keep its old frame.
 */
export function LayoutView({ layout, ...props }: ComponentProps<typeof Animated.View>) {
  return <Animated.View {...props} layout={useReducedMotion() ? undefined : layout} />;
}
