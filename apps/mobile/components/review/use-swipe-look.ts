import { useDerivedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import {
  swipeLean,
  type SwipeRoom,
  type SwipeSelection,
  type SwipeSide,
} from '@/lib/proposals/review-card-state';

const FADE = { duration: 160 };

export type SwipeLook = {
  /** Where the card is between the two options, from -1 to 1. */
  pull: SharedValue<number>;
  /** The pull, plus what is left of the last card's as its option fades out. */
  lean: SharedValue<number>;
  /** 0 to 1 as an option turns on and off. */
  engaged: Record<SwipeSide, SharedValue<number>>;
  held: SharedValue<number>;
};

export function useSwipeLook({
  x,
  carry,
  selection,
  room,
  held,
  width,
  canApprove,
}: {
  x: SharedValue<number>;
  carry: SharedValue<number>;
  selection: SharedValue<SwipeSelection>;
  room: SharedValue<SwipeRoom>;
  held: SharedValue<boolean>;
  width: number;
  canApprove: boolean;
}): SwipeLook {
  const pull = useDerivedValue(() => swipeLean(x.get(), { width, room: room.get(), canApprove }));
  const lean = useDerivedValue(() => Math.min(1, Math.max(-1, pull.get() + carry.get())));
  const on = (side: SwipeSide) => {
    'worklet';
    const current = selection.get();
    return withTiming(current?.side === side && current.engaged ? 1 : 0, FADE);
  };
  const right = useDerivedValue<number>(() => on('right'));
  const left = useDerivedValue<number>(() => on('left'));
  const holding = useDerivedValue<number>(() => withTiming(held.get() ? 1 : 0, FADE));
  return { pull, lean, engaged: { right, left }, held: holding };
}
