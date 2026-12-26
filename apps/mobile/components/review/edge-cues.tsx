import { View, type ViewStyle } from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  type AnimatedStyle,
} from 'react-native-reanimated';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { SwipeSide } from '@/lib/proposals/review-card-state';

import type { SwipeLook } from './use-swipe-look';

const SIDE_WIDTH = 28;
const SIDE_LENGTH = 128;

type CueProps = { swipe: SwipeLook; canApprove: boolean };

type Look = { canvas: string; border: string; hex: string };

function useCue(side: SwipeSide, { swipe, canApprove }: CueProps, look: Look) {
  const { lean } = swipe;
  const engaged = swipe.engaged[side];
  const read = () => {
    'worklet';
    const toward = side === 'right' ? lean.get() : -lean.get();
    const p = Math.max(0, toward);
    const on = engaged.get();
    return { p, on, away: Math.max(0, -toward), fill: 0.8 * p + (1 - 0.8 * p) * on };
  };

  const wrap = useAnimatedStyle(() => {
    const cue = read();
    const drawn = 1 + 0.18 * cue.p;
    return {
      opacity: 1 - cue.away,
      transform: [{ scale: canApprove || side === 'left' ? drawn + (1.3 - drawn) * cue.on : drawn }],
    };
  });
  const face = useAnimatedStyle(() => {
    const cue = read();
    return {
      backgroundColor: interpolateColor(cue.fill, [0, 1], [look.canvas, look.hex]),
      borderColor: interpolateColor(Math.max(cue.p, cue.on), [0, 1], [look.border, look.hex]),
    };
  });
  const rest = useAnimatedStyle(() => ({ opacity: interpolate(read().fill, [0, 0.2], [1, 0], 'clamp') }));
  const moving = useAnimatedStyle(() => ({
    opacity: interpolate(read().fill, [0, 0.2, 0.45, 0.65], [0, 1, 1, 0], 'clamp'),
  }));
  const movingOn = useAnimatedStyle(() => {
    const cue = read();
    return { opacity: interpolate(cue.fill, [0.45, 0.65], [0, 1], 'clamp') * (1 - cue.on) };
  });
  const full = useAnimatedStyle(() => ({ opacity: read().on }));
  return { wrap, face, layers: { rest, moving, movingOn, full } };
}

function CueContent({
  icon,
  label,
  ink,
  vertical,
  style,
}: {
  icon: IconSymbolName;
  label: string;
  ink: string;
  vertical: 'up' | 'down';
  style: AnimatedStyle<ViewStyle>;
}) {
  return (
    <Animated.View
      className={`${vertical === 'up' ? 'flex-row-reverse' : 'flex-row'} items-center justify-center gap-1.5`}
      style={[
        {
          position: 'absolute',
          width: SIDE_LENGTH,
          height: SIDE_WIDTH,
          left: (SIDE_WIDTH - SIDE_LENGTH) / 2,
          top: (SIDE_LENGTH - SIDE_WIDTH) / 2,
          transform: [{ rotate: vertical === 'down' ? '90deg' : '-90deg' }],
        },
        style,
      ]}
    >
      {/* The rail turns its label, and the arrow stays upright at the top so it points the way to swipe. */}
      <View style={{ transform: [{ rotate: vertical === 'down' ? '-90deg' : '90deg' }] }}>
        <IconSymbol
          name={icon}
          size={18}
          color={ink}
        />
      </View>
      <Text
        className="text-[13px] leading-[18px] font-display-bold"
        style={{ color: ink }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Animated.View>
  );
}

function Cue({
  side,
  position,
  props,
  look,
  arrow,
  action,
  label,
  onInk,
}: {
  side: SwipeSide;
  position: ViewStyle;
  props: CueProps;
  look: Look;
  arrow: IconSymbolName;
  action: IconSymbolName;
  label: string;
  onInk: string;
}) {
  const tokens = useThemeTokens();
  const cue = useCue(side, props, look);
  const vertical = side === 'right' ? 'down' : 'up';
  const layers = [
    { key: 'rest', icon: arrow, ink: tokens.muted, style: cue.layers.rest },
    { key: 'moving', icon: arrow, ink: tokens.foreground, style: cue.layers.moving },
    { key: 'movingOn', icon: arrow, ink: onInk, style: cue.layers.movingOn },
    { key: 'full', icon: action, ink: onInk, style: cue.layers.full },
  ] as const;
  return (
    <Animated.View style={[position, cue.wrap]}>
      <Animated.View
        className="h-32 w-7 rounded-full border-[1.5px]"
        style={cue.face}
      >
        {layers.map((layer) => (
          <CueContent
            key={layer.key}
            icon={layer.icon}
            label={label}
            ink={layer.ink}
            vertical={vertical}
            style={layer.style}
          />
        ))}
      </Animated.View>
    </Animated.View>
  );
}

export function EdgeCues(props: CueProps & { centerY: number }) {
  const tokens = useThemeTokens();
  const base = { canvas: tokens.canvas, border: tokens.border };
  const sideTop = props.centerY - SIDE_LENGTH / 2;

  return (
    <View
      pointerEvents="none"
      className="absolute inset-0"
      importantForAccessibility="no-hide-descendants"
    >
      <Cue
        side="right"
        position={{ position: 'absolute', right: 4, top: sideTop, transformOrigin: '100% 50%' }}
        props={props}
        look={{ ...base, hex: props.canApprove ? tokens.mint : tokens.lemon }}
        arrow="arrow-right"
        action={props.canApprove ? 'check' : 'wallet-outline'}
        label={props.canApprove ? 'Approve' : 'Pick wallet'}
        onInk={tokens.onCategory}
      />
      <Cue
        side="left"
        position={{ position: 'absolute', left: 4, top: sideTop, transformOrigin: '0% 50%' }}
        props={props}
        look={{ ...base, hex: tokens.primary }}
        arrow="arrow-left"
        action="close"
        label="Not mine"
        onInk={tokens.primaryForeground}
      />
    </View>
  );
}
