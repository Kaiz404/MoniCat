import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { View, type ViewProps, type ViewInstance, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { springs } from '@repo/design';

/** Outlasts the sheet spring and the fade. */
const REST_AFTER_MS = 600;
const FADE = { duration: 200 };

type Phase = 'closed' | 'opening' | 'open' | 'closing';

/** Reanimated's copy of a finished style can stay at its first frame, so a rested view drops it. */
function GrowView({
  rested,
  restStyle,
  style,
  children,
  ref,
}: ViewProps & { rested: boolean; restStyle: ViewStyle; ref?: Ref<ViewInstance> }) {
  return (
    <View
      ref={ref}
      style={rested ? restStyle : style}
    >
      {children}
    </View>
  );
}

const AnimatedGrowView = Animated.createAnimatedComponent(GrowView);

/** `gap` is the parent's gap, carried inside the card so a closed card adds no space. */
export function GrowIn({
  shown,
  gap,
  instant = false,
  children,
}: {
  shown: boolean;
  gap: number;
  instant?: boolean;
  children: ReactNode;
}) {
  const still = useReducedMotion() || instant;
  const [phase, setPhase] = useState<Phase>(shown ? 'open' : 'closed');
  const kept = useRef(children);
  if (shown) kept.current = children;
  const measured = useRef(0);
  const height = useSharedValue(0);
  const opacity = useSharedValue(0);

  if (shown && (phase === 'closed' || phase === 'closing')) setPhase(still ? 'open' : 'opening');
  if (!shown && (phase === 'open' || phase === 'opening')) setPhase(still ? 'closed' : 'closing');

  const grow = useCallback(() => {
    height.set(withSpring(measured.current, springs.sheet));
    opacity.set(withTiming(1, FADE));
  }, [height, opacity]);

  useEffect(() => {
    if (phase === 'open' || phase === 'closed') return;
    if (phase === 'closing') {
      height.set(measured.current);
      height.set(withSpring(0, springs.sheet));
      opacity.set(1);
      opacity.set(withTiming(0, FADE));
    } else if (measured.current) {
      grow();
    }
    const timer = setTimeout(() => setPhase(phase === 'opening' ? 'open' : 'closed'), REST_AFTER_MS);
    return () => clearTimeout(timer);
  }, [phase, height, opacity, grow]);

  const style = useAnimatedStyle(() => ({ height: height.get(), opacity: opacity.get() }));

  if (phase === 'closed') return null;
  const restStyle = { marginTop: -gap };
  return (
    <AnimatedGrowView
      rested={phase === 'open'}
      restStyle={restStyle}
      style={[restStyle, { overflow: 'hidden' }, style]}
    >
      <View
        style={{ paddingTop: gap }}
        onLayout={(event) => {
          measured.current = event.nativeEvent.layout.height;
          if (phase === 'opening') grow();
        }}
      >
        {kept.current}
      </View>
    </AnimatedGrowView>
  );
}
