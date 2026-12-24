import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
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
  const [height, setHeight] = useState(0);

  if (shown && (phase === 'closed' || phase === 'closing')) setPhase(still ? 'open' : 'opening');
  if (!shown && (phase === 'open' || phase === 'opening')) setPhase(still ? 'closed' : 'closing');

  useEffect(() => {
    if (phase === 'open' || phase === 'closed') return;
    const timer = setTimeout(() => setPhase(phase === 'opening' ? 'open' : 'closed'), REST_AFTER_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase === 'closed') return null;
  const card = (
    <View
      style={{ paddingTop: gap }}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {kept.current}
    </View>
  );
  // Reanimated writes a view's last animated height back on every commit until that view unmounts, and
  // the blocks below then cover the card. So a card at rest is a new view that was never animated.
  if (phase === 'open')
    return (
      <View
        key="open"
        style={{ marginTop: -gap }}
      >
        {card}
      </View>
    );
  return (
    <Growing
      key={phase}
      opening={phase === 'opening'}
      gap={gap}
      cardHeight={height}
    >
      {card}
    </Growing>
  );
}

function Growing({
  opening,
  gap,
  cardHeight,
  children,
}: {
  opening: boolean;
  gap: number;
  cardHeight: number;
  children: ReactNode;
}) {
  const height = useSharedValue(opening ? 0 : cardHeight);
  const opacity = useSharedValue(opening ? 0 : 1);

  useEffect(() => {
    if (opening && !cardHeight) return;
    height.set(withSpring(opening ? cardHeight : 0, springs.sheet));
    opacity.set(withTiming(opening ? 1 : 0, FADE));
  }, [opening, cardHeight, height, opacity]);

  const style = useAnimatedStyle(() => ({ height: height.get(), opacity: opacity.get() }));
  return <Animated.View style={[{ marginTop: -gap, overflow: 'hidden' }, style]}>{children}</Animated.View>;
}
