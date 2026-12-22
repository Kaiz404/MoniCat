import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import {
  View,
  type ViewProps,
  type ViewStyle,
  type ViewInstance,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { springs, type SpringToken } from '@repo/design';

const RISE = 8;
const FADE = { duration: 200 };
const MAX_RISING = 6;
const FIRST_LOAD_WINDOW_MS = 600;
/** Outlasts the fade and every spring a list rises on. */
const REST_AFTER_MS = 600;

type Entrance = {
  mountedAt: number;
  delay: number;
  stagger: number;
  spring: SpringToken;
};

const EntranceContext = createContext<Entrance | null>(null);

export function RiseInGroup({
  delay = 0,
  stagger = 30,
  spring = 'press',
  children,
}: {
  delay?: number;
  stagger?: number;
  spring?: SpringToken;
  children: ReactNode;
}) {
  const [mountedAt] = useState(() => Date.now());
  const entrance = useMemo(
    () => ({ mountedAt, delay, stagger, spring }),
    [mountedAt, delay, stagger, spring],
  );
  return (
    <EntranceContext.Provider value={entrance}>
      {children}
    </EntranceContext.Provider>
  );
}

type Arrival = 'rise' | 'fade' | 'none';

const RESTED: ViewStyle = { opacity: 1 };

/** Reanimated's copy of a finished style can go missing or stay at its first frame, so a rested row drops it. */
function RowView({
  rested,
  style,
  children,
  ref,
  collapsable,
  nativeID,
}: ViewProps & { rested: boolean; ref?: Ref<ViewInstance> }) {
  return (
    <View
      ref={ref}
      collapsable={collapsable}
      nativeID={nativeID}
      style={rested ? RESTED : style}
    >
      {children}
    </View>
  );
}

const AnimatedRowView = Animated.createAnimatedComponent(RowView);

export function RiseIn({
  index,
  children,
}: {
  index: number;
  children: ReactNode;
}) {
  const entrance = useContext(EntranceContext);
  const reduceMotion = useReducedMotion();
  const [{ arrival, delay, spring }] = useState(() =>
    arrive(entrance, index, reduceMotion),
  );
  const [rested, setRested] = useState(false);
  const shown = useSharedValue(arrival === 'none' ? 1 : 0);
  const settled = useSharedValue(arrival === 'rise' ? 0 : 1);

  useEffect(() => {
    if (arrival === 'none') return;
    shown.set(withDelay(delay, withTiming(1, FADE)));
    if (arrival === 'rise') {
      settled.set(withDelay(delay, withSpring(1, springs[spring])));
    }
    const timer = setTimeout(() => {
      shown.set(1);
      settled.set(1);
      setRested(true);
    }, delay + REST_AFTER_MS);
    return () => clearTimeout(timer);
  }, [arrival, delay, spring, settled, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: RISE * (1 - settled.get()) }],
  }));

  if (arrival === 'none') return children;
  return (
    <AnimatedRowView
      rested={rested}
      style={style}
    >
      {children}
    </AnimatedRowView>
  );
}

function arrive(
  entrance: Entrance | null,
  index: number,
  reduceMotion: boolean,
): { arrival: Arrival; delay: number; spring: SpringToken } {
  const spring = entrance?.spring ?? 'press';
  const there = { arrival: 'none', delay: 0, spring } as const;
  if (!entrance || reduceMotion) return there;
  if (Date.now() - entrance.mountedAt >= FIRST_LOAD_WINDOW_MS)
    return { arrival: 'fade', delay: 0, spring };
  if (index >= MAX_RISING) return there;
  return {
    arrival: 'rise',
    delay: entrance.delay + index * entrance.stagger,
    spring,
  };
}
