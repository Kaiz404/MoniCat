import type { ReactNode } from 'react';
import {
  Easing,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useReducedMotion,
  withTiming,
} from 'react-native-reanimated';

import { springs } from '@repo/design';

import { LayoutView } from '@/components/ui/layout-view';

const EXIT_MS = 160;
const EXIT = { duration: EXIT_MS, easing: Easing.bezier(0.23, 1, 0.32, 1) };

export const listSettle = LinearTransition.springify()
  .stiffness(springs.sheet.stiffness)
  .damping(springs.sheet.damping)
  .mass(springs.sheet.mass)
  .delay(EXIT_MS - 40);

function rowExit() {
  'worklet';
  return {
    initialValues: { opacity: 1, transform: [{ scale: 1 }] },
    animations: {
      opacity: withTiming(0, EXIT),
      transform: [{ scale: withTiming(0.97, EXIT) }],
    },
  };
}

const rowFadeOut = FadeOut.duration(EXIT_MS).reduceMotion(ReduceMotion.Never);

export function ListItemMotion({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <LayoutView
      exiting={reduceMotion ? rowFadeOut : rowExit}
      layout={listSettle}
    >
      {children}
    </LayoutView>
  );
}
