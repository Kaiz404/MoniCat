import { useMemo, useRef, type ReactNode } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { chartStep } from '@/lib/haptics';
import { tickGovernor, type TickKind } from '@/lib/haptics/tick-governor';

import { uAt, type Frame, type Zoom } from './zoom';

/** `at` is in the zoom's data space; `ids` is a day or a bar's bucket; `marks` flags points with transactions, which tick strong. */
export type ScrubPoints = { at: Float64Array; ids: Float64Array; marks: Uint8Array };

const HOLD_MS = 200;
const SCROLL_PX = 12;

const TIP_IN = FadeIn.duration(100);
const TIP_OUT = FadeOut.duration(150);

export function scrubPoints(
  points: readonly (readonly [at: number, id: number, marked: boolean])[],
): ScrubPoints {
  return {
    at: Float64Array.from(points, ([at]) => at),
    ids: Float64Array.from(points, ([, id]) => id),
    marks: Uint8Array.from(points, ([, , marked]) => (marked ? 1 : 0)),
  };
}

/** Steps only through points with transactions and the last one, so a year is not 365 swipes. */
export function readerStep({ ids, marks }: ScrubPoints, selected: number, by: 1 | -1): number | null {
  const last = ids.length - 1;
  for (let i = ids.indexOf(selected) + by; i >= 0 && i <= last; i += by) {
    if (marks[i] === 1 || i === last) return ids[i]!;
  }
  return null;
}

/** `at` is ascending and not empty; a tie goes left. */
export function nearestPoint(at: Float64Array, u: number): number {
  'worklet';
  let low = 0;
  let high = at.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (at[middle]! < u) low = middle + 1;
    else high = middle;
  }
  return low > 0 && u - at[low - 1]! <= at[low]! - u ? low - 1 : low;
}

/** With `keeps`, the point outlasts the finger, so a tap stays the chart's own. */
export function useChartScrub({
  testID,
  points,
  zoom: { from, to },
  frame,
  onPoint,
  keeps,
}: {
  testID: string;
  points: ScrubPoints;
  zoom: Pick<Zoom, 'from' | 'to'>;
  frame: Frame;
  onPoint: (id: number | null) => void;
  keeps?: { picked: number | null };
}): { gesture: ReturnType<typeof Gesture.Race>; point: SharedValue<number>; shown: SharedValue<number> } {
  const point = useSharedValue(points.at.length - 1);
  const shown = useSharedValue(0);
  const holding = useSharedValue(false);
  const reachedU = useSharedValue(NaN);
  const latest = useRef(onPoint);
  latest.current = onPoint;
  const kept = useRef(keeps);
  kept.current = keeps;
  const sticky = keeps !== undefined;
  const ticks = useRef(tickGovernor());
  const reach = (id: number, landed: boolean, kind: TickKind) => {
    if (landed && kept.current?.picked === id) return;
    const play = landed ? ticks.current.land(Date.now()) : ticks.current.offer(Date.now(), kind);
    if (play) chartStep(play === 'light');
    latest.current(id);
  };
  const lift = () => latest.current(null);

  const gesture = useMemo(() => {
    const { at, ids, marks } = points;
    const move = (x: number, first: boolean) => {
      'worklet';
      const f = from.get();
      const t = to.get();
      const next = nearestPoint(at, uAt(x, f, t, frame));
      // Compared by position, not index, so a target rebuilt mid-touch still counts one change.
      const before = reachedU.get();
      if (!first && at[next] === before) return;
      point.set(next);
      reachedU.set(at[next]!);
      if (first) {
        scheduleOnRN(reach, ids[next]!, true, 'data');
        return;
      }
      // One touch update a frame, so one tick offer a frame however many days it passed.
      const was = nearestPoint(at, before);
      const low = Math.min(was, next);
      const high = Math.max(was, next);
      let data = false;
      for (let i = low; i <= high; i++) if (i !== was && marks[i] === 1) data = true;
      scheduleOnRN(reach, ids[next]!, false, data ? 'data' : 'quiet');
    };
    const end = (scrolled: boolean) => {
      'worklet';
      if (scrolled) shown.set(0);
      if (!sticky) scheduleOnRN(lift);
    };
    const drag = Gesture.Pan()
      .withTestId(`${testID}.drag`)
      .activeOffsetX([-6, 6])
      .failOffsetY([-SCROLL_PX, SCROLL_PX])
      .onBegin((event) => {
        if (sticky) return;
        shown.set(1);
        move(event.x, true);
      })
      .onStart((event) => {
        if (sticky) move(event.x, true);
      })
      .onUpdate((event) => move(event.x, false))
      .onFinalize((event) => {
        if (!holding.get()) end(Math.abs(event.translationY) >= SCROLL_PX);
      });
    const hold = Gesture.Pan()
      .withTestId(`${testID}.hold`)
      .activateAfterLongPress(HOLD_MS)
      .onStart((event) => {
        holding.set(true);
        move(event.x, sticky);
      })
      .onUpdate((event) => move(event.x, false))
      .onFinalize(() => {
        if (!holding.get()) return;
        holding.set(false);
        end(false);
      });
    return Gesture.Race(hold, drag);
  }, [points, from, to, frame, point, shown, holding, reachedU, sticky, testID]);

  return { gesture, point, shown };
}

/** `shown` drops to 0 on a scroll, so the fade-out never flashes it back. */
export function Tip({ shown, children }: { shown: SharedValue<number>; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <Animated.View
      entering={TIP_IN}
      exiting={TIP_OUT}
      pointerEvents="none"
      className="absolute inset-0"
    >
      <Animated.View
        className="absolute inset-0"
        style={style}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}
