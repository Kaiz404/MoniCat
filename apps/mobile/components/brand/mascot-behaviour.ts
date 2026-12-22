import { catRig } from '@repo/brand';

import type { MascotMood } from '@/components/brand/mascot-art.generated';

export const MASCOT_ACTS = ['hop', 'toss', 'peek'] as const;
export type MascotAct = (typeof MASCOT_ACTS)[number];

export type MascotMove = MascotAct | 'twitch' | 'blink';

/** The wait in ms between two of the same idle move, picked at random in this range. */
export type Every = readonly [number, number];

export type Idle = {
  readonly breathMs: number;
  /** Null when the eyes are shut or hidden. */
  readonly blinkEvery: Every | null;
  readonly twitchEvery: Every;
};

export function idleFor(
  mood: MascotMood,
  { alive, reduceMotion }: { alive: boolean; reduceMotion: boolean },
): Idle | null {
  if (!alive || reduceMotion) return null;
  const sleepy = mood === 'sleepy';
  return {
    breathMs: sleepy ? 4200 : 3000,
    blinkEvery: catRig(mood).blinks ? [2400, 6000] : null,
    twitchEvery: sleepy ? [9000, 16000] : [5000, 11000],
  };
}

export function tapMove(mood: MascotMood): MascotMove {
  if (mood === 'celebrate') return 'toss';
  if (mood === 'sleepy') return 'twitch';
  return 'hop';
}

export function reducedMove(move: MascotMove): 'fade' | null {
  return move === 'peek' ? 'fade' : null;
}

/** How far the eyes travel toward a finger, in 240-grid units. */
export const GAZE = { x: 5, y: 4 } as const;

export function gazeOffset(dx: number, dy: number, reach: number): readonly [number, number] {
  'worklet';
  const length = Math.hypot(dx, dy);
  if (length === 0) return [0, 0];
  const pull = Math.min(1, length / reach);
  return [(dx / length) * pull * GAZE.x, (dy / length) * pull * GAZE.y];
}
