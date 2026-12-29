import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { useUniwind } from 'uniwind';

import {
  MASCOT_ART,
  MASCOT_MONO,
  type MascotMood,
} from '@/components/brand/mascot-art.generated';
import type { MascotAct } from '@/components/brand/mascot-behaviour';
import { MascotRig } from '@/components/brand/mascot-rig';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { springs } from '@repo/design';

export {
  MASCOT_MOODS,
  type MascotMood,
} from '@/components/brand/mascot-art.generated';
export {
  MASCOT_ACTS,
  type MascotAct,
} from '@/components/brand/mascot-behaviour';

type MascotProps = {
  mood?: MascotMood;
  size?: number;
  variant?: 'tile' | 'light' | 'dark';
  pop?: boolean;
  decorative?: boolean;
  alive?: boolean;
  act?: MascotAct;
  /** Change it to play the same act again. */
  actId?: number | string;
  interactive?: boolean;
  testID?: string;
};

const POP_FROM = 0.6;

/** `tile` stays still, drawn from the locked art (`scripts/brand/export.py`). */
export function Mascot({
  mood = 'neutral',
  size = 72,
  variant,
  pop = false,
  decorative = false,
  alive = false,
  act,
  actId,
  interactive = false,
  testID,
}: MascotProps) {
  const dark = useUniwind().theme === 'dark';
  const scale = useSharedValue(pop ? POP_FROM : 1);
  const shape = variant ?? (dark ? 'dark' : 'light');

  useEffect(() => {
    if (pop) scale.set(withSpring(1, springs.control));
  }, [pop, scale]);

  const popped = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View
      testID={testID}
      style={[{ width: size, height: size }, popped]}
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={
        decorative
          ? undefined
          : mood === 'neutral'
            ? 'Moni'
            : `Moni, ${mood}`
      }
      importantForAccessibility={
        decorative ? 'no-hide-descendants' : 'auto'
      }
    >
      {shape === 'tile' ? (
        <SvgXml
          xml={MASCOT_ART.tile[mood]}
          width={size}
          height={size}
        />
      ) : (
        <MascotRig
          mood={mood}
          size={size}
          ground={shape === 'dark' ? 'dark' : 'none'}
          alive={alive}
          act={act}
          actId={actId}
          interactive={interactive}
          testID={testID}
        />
      )}
    </Animated.View>
  );
}

export function MoniGlyph({ size = 18, color }: { size?: number; color?: string }) {
  const tokens = useThemeTokens();
  return (
    <SvgXml
      xml={MASCOT_MONO.neutral}
      width={size}
      height={size}
      color={color ?? tokens.foreground}
      accessible={false}
    />
  );
}
